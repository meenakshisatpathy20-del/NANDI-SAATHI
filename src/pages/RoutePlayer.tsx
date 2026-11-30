import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useStore } from '../state/store';
import { useT, fmtSec } from '../lib/i18n';
import { listen, speak, stopSpeaking, recognitionSupported, micBlocked } from '../lib/speech';
import { ROUTES } from '../../shared/routes/routes';
import { startRoute, handle, currentStep, confirmText, unclearText, caseSummary, type RouteState, type EngineEvent, type Input } from '../../shared/routes/engine';
import type { RouteId } from '../../shared/nlp/intent';
import type { SceneCue } from '../../shared/routes/types';
import { countFromSpeech } from '../../shared/nlp/parse';
import { detectScript } from '../../shared/nlp/normalize';
import { Barn3D } from '../components/Barn3D';
import { Confetti } from '../components/Doodles';
import { Suno } from '../components/Suno';
import { api, type CaseView } from '../lib/api';

const PHOTO_SHOTS = (focusHi: string, focusEn: string) => [
  { hi: 'पूरे पशु की फोटो, बाईं तरफ़ से', en: 'Whole animal from the left side' },
  { hi: 'मुँह और नाक की फोटो, पास से', en: 'Mouth and nose, close up' },
  { hi: `${focusHi} की फोटो, पास से`, en: `${focusEn}, close up` },
];

export default function RoutePlayer() {
  const { id } = useParams<{ id: RouteId }>();
  const [qs] = useSearchParams();
  const nav = useNavigate();
  const { data, update } = useStore();
  const { t, lang, speechLang } = useT();
  const animal = data.animals.find((a) => a.id === qs.get('animal')) ?? data.animals[0] ?? { id: 'x', name: t('पशु', 'Animal'), species: 'cow' as const, colour: '#f4efe6' };
  const routeId = (id && id in ROUTES ? id : 'triage') as RouteId;

  const [rs, setRs] = useState<RouteState>(() => startRoute(routeId).state);
  const rsRef = useRef(rs);
  const [phase, setPhase] = useState<'idle' | 'speaking' | 'listening' | 'counting' | 'paused'>('speaking');
  const phaseRef = useRef(phase);
  const [heard, setHeard] = useState('');
  const [confirm, setConfirm] = useState<number | null>(null);
  const [timer, setTimer] = useState<{ total: number; left: number } | null>(null);
  const [tapCount, setTapCount] = useState(0);
  const tapRef = useRef(0);
  const [turn, setTurn] = useState(0);
  const paused = useRef(false);
  const [voiceCount, setVoiceCount] = useState(0);
  const [keypad, setKeypad] = useState('');
  const [showPad, setShowPad] = useState(false);
  const [caseView, setCaseView] = useState<CaseView | null>(null);
  const [rerouteNote, setRerouteNote] = useState(false);
  const [celebrate, setCelebrate] = useState(false);
  const [shot, setShot] = useState(0);
  const [uploading, setUploading] = useState(false);
  const caseId = useRef<string | null>(null);
  const creating = useRef<Promise<string | null> | null>(null);
  const alive = useRef(true);
  const listenAbort = useRef<AbortController | null>(null);
  const spokenReply = useRef(false);
  const handsFree = data.profile.handsFree && recognitionSupported();

  const route = ROUTES[rs.routeId];
  const step = currentStep(rs);
  const say = (x: { hi: string; en: string }) => speak(t(x), speechLang);

  // ---------- case (vet loop) ----------
  const ensureCase = useCallback(async (s: RouteState): Promise<string | null> => {
    if (caseId.current) return caseId.current;
    if (creating.current) return creating.current;
    creating.current = (async () => {
      try {
        const c = await api.createCase({
          farmer: { name: data.profile.name, village: data.profile.village, phone: data.profile.phone },
          animal: { name: animal.name, species: animal.species },
          lang: data.profile.lang,
          routeId: s.routeId,
          level: s.vet?.level ?? 'today',
          reasons: s.vet?.reasons.map((r) => r.en) ?? [],
          summary: caseSummary(s),
          readings: s.readings,
          log: s.log,
        });
        caseId.current = c.id;
        setCaseView(c);
        const followMs = data.profile.demoFast ? 60_000 : 2 * 3600_000;
        update((d) => ({ ...d, cases: [...d.cases, { id: c.id, animalId: animal.id, routeId: s.routeId, createdAt: c.createdAt, followUpAt: new Date(Date.now() + followMs).toISOString() }] }));
        return c.id;
      } catch {
        return null; // offline: the 1962 button and first aid still work
      }
    })();
    return creating.current;
  }, [animal, data.profile, update]);

  const syncCase = useCallback((s: RouteState) => {
    if (!caseId.current) return;
    api.patchCase(caseId.current, { level: s.vet?.level, reasons: s.vet?.reasons.map((r) => r.en) ?? [], summary: caseSummary(s), readings: s.readings, log: s.log }).then(setCaseView).catch(() => undefined);
  }, []);

  // Poll the case so the farmer sees "vet has seen it" and hears the reply without delay.
  useEffect(() => {
    if (!caseView) return;
    const iv = setInterval(() => {
      if (!caseId.current) return;
      api.getCase(caseId.current).then((c) => {
        setCaseView(c);
        if (c.status === 'replied' && !spokenReply.current) {
          spokenReply.current = true;
          const vetMsg = [...c.messages].reverse().find((m) => m.from === 'vet');
          const who = c.vet ? `${t('डॉक्टर', 'Dr.')} ${c.vet.name}` : t('डॉक्टर', 'The vet');
          if (vetMsg) {
            const body = lang === 'hi' && vetMsg.translatedHi ? vetMsg.translatedHi : vetMsg.text;
            // Untranslated English from the vet is read with the English voice, not garbled by the Hindi one.
            const voice = detectScript(body) === 'latin' ? 'en' : speechLang;
            speak(`${who} ${t('का संदेश', 'says')}`, speechLang).then(() => speak(body, voice));
          }
        }
      }).catch(() => undefined);
    }, 4000);
    return () => clearInterval(iv);
  }, [caseView, lang, speechLang, t]);

  // ---------- events ----------
  const present = useCallback(async (s: RouteState) => {
    const st = currentStep(s);
    if (!st) return;
    await speak(t(st.say), speechLang);
    if (!alive.current) return;
    if (st.timer && st.expect === 'done') setTimer({ total: st.timer, left: st.timer });
  }, [speechLang, t]);

  const runEvents = useCallback(async (events: EngineEvent[], s: RouteState) => {
    let vetHit = false;
    for (const e of events) {
      if (!alive.current) return;
      if (e.type === 'say') await speak(t(e.text), speechLang);
      else if (e.type === 'vet') vetHit = true;
      else if (e.type === 'confirm') {
        setConfirm(e.value);
        await speak(t(confirmText(e.measure, e.value)), speechLang);
      } else if (e.type === 'unclear') await speak(t(unclearText(e.expect)), speechLang);
      else if (e.type === 'repeat') await present(s);
      else if (e.type === 'stop') {
        stopSpeaking();
        paused.current = true;
        return;
      } else if (e.type === 'step') {
        setConfirm(null);
        setTimer(null);
        setTapCount(0);
        tapRef.current = 0;
        setVoiceCount(0);
        setShowPad(false);
        setKeypad('');
        if (vetHit) {
          await announceVet(s);
          vetHit = false;
        }
        await present(s);
      } else if (e.type === 'end') {
        setTimer(null);
        if (vetHit) await announceVet(s);
        setCelebrate(true);
        setTimeout(() => setCelebrate(false), 2200);
      }
    }
    if (vetHit) await announceVet(s);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [present, speechLang, t]);

  const announceVet = async (s: RouteState) => {
    const first = !caseId.current;
    const id = await ensureCase(s);
    if (!first) syncCase(s);
    setRerouteNote(true);
    if (first) {
      await speak(
        s.vet?.level === 'emergency'
          ? t('रास्ता बदल रहा है। यह ख़तरे का लक्षण है। मैंने डॉक्टर को केस भेज दिया है। तब तक मैं आपके साथ हूँ।', 'Changing route. This is a danger sign. I have sent the case to a vet. I am with you until then.')
          : t('रास्ता बदल रहा है। आज डॉक्टर को दिखाना ज़रूरी है। मैंने केस भेज दिया है।', 'Changing route. A vet should see this today. I have sent the case.'),
        speechLang,
      );
      if (!id) await speak(t('इंटरनेट नहीं है। 1962 पर कॉल कीजिए।', 'No internet. Please call 1962.'), speechLang);
    }
  };

  /** Saathi speaks; only afterwards does she listen again (never both at once). */
  const speakTurn = useCallback(async (events: EngineEvent[], s: RouteState) => {
    paused.current = false;
    setPhase('speaking');
    await runEvents(events, s);
    if (!alive.current) return;
    setPhase(paused.current ? 'paused' : 'idle');
    setTurn((x) => x + 1);
  }, [runEvents]);

  const feed = useCallback(async (input: Input) => {
    listenAbort.current?.abort();
    stopSpeaking();
    const r = handle(rsRef.current, input);
    rsRef.current = r.state;
    setRs(r.state);
    setHeard(input.kind === 'speech' ? input.text : '');
    if (caseId.current) syncCase(r.state);
    await speakTurn(r.events, r.state);
  }, [speakTurn, syncCase]);

  // Start the route once.
  useEffect(() => {
    alive.current = true;
    const s0 = startRoute(routeId);
    let s = s0.state;
    if (qs.get('vet') === '1') s = { ...s, vet: { level: 'today', reasons: [{ hi: 'किसान ने डॉक्टर बुलाया', en: 'Farmer asked for a vet' }], firstAt: Date.now() } };
    rsRef.current = s;
    setRs(s);
    const evs: EngineEvent[] = qs.get('vet') === '1' ? [...s0.events.slice(0, -1), { type: 'vet', danger: { level: 'today', reason: { hi: '', en: '' } } }, s0.events[s0.events.length - 1]] : s0.events;
    speakTurn(evs, s);
    return () => {
      alive.current = false;
      listenAbort.current?.abort();
      stopSpeaking();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeId]);

  // Timer countdown.
  useEffect(() => {
    if (!timer || timer.left <= 0 || phase === 'paused') return;
    const iv = setTimeout(() => setTimer((x) => (x ? { ...x, left: x.left - 1 } : x)), 1000);
    return () => clearTimeout(iv);
  }, [timer, phase]);
  useEffect(() => {
    if (timer && timer.left === 0 && step?.expect === 'done') say({ hi: 'समय पूरा। हो जाए तो "हो गया" बोलिए।', en: 'Time is up. Say "done" when finished.' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timer?.left]);

  // Hands-free: listen automatically after Saathi finishes a step.
  // The phase is read from a ref: if it were a dependency, switching to "listening" would
  // re-run this effect, whose cleanup aborts the microphone it just opened.
  phaseRef.current = phase;
  useEffect(() => {
    if (!handsFree || phaseRef.current !== 'idle' || !step || rs.status === 'done' || step.expect === 'count') return;
    if (timer && timer.left > 0) return; // let the timed task run; tap "done" any time
    let cancelled = false;
    const ac = new AbortController();
    listenAbort.current = ac;
    (async () => {
      setPhase('listening');
      const text = await listen({ lang: speechLang, onPartial: setHeard, signal: ac.signal, ms: 9000 });
      if (cancelled || ac.signal.aborted) return;
      setPhase('idle');
      if (text) feed({ kind: 'speech', text });
      else {
        if (micBlocked()) setHeard(t({ hi: 'माइक बंद है। ब्राउज़र में 🔒 दबाकर माइक की अनुमति दीजिए, या नीचे के बटन दबाइए।', en: 'The microphone is blocked. Tap 🔒 in the address bar to allow it, or use the buttons below.' }));
        setPhase('paused');
      }
    })();
    return () => {
      cancelled = true;
      ac.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [turn, handsFree, rs.status, timer?.left === 0]);

  const startCount = async () => {
    if (!step || step.expect !== 'count') return;
    setTapCount(0);
    tapRef.current = 0;
    setVoiceCount(0);
    setTimer({ total: step.timer, left: step.timer });
    setPhase('counting');
    let best = 0;
    const text = recognitionSupported()
      ? await listen({ lang: speechLang, continuous: true, ms: step.timer * 1000, onPartial: (p) => { const n = countFromSpeech(p); if (n > best) { best = n; setVoiceCount(n); } } })
      : await new Promise<string>((res) => setTimeout(() => res(''), step.timer * 1000));
    best = Math.max(best, countFromSpeech(text));
    setTimer(null);
    feed({ kind: 'count', count: Math.max(best, tapRef.current), seconds: step.timer });
  };

  // Count steps start themselves after the instruction is spoken.
  useEffect(() => {
    if (step?.expect === 'count' && phase === 'idle') startCount();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [turn, phase === 'idle']);

  const onPhoto = async (f: File | undefined) => {
    if (!f) return;
    const id = await ensureCase(rsRef.current);
    if (!id) return;
    setUploading(true);
    try {
      const shots = PHOTO_SHOTS(t('समस्या की जगह'), 'The problem area');
      const c = await api.uploadPhoto(id, f, shots[shot % shots.length].en);
      setCaseView(c);
      const next = shot + 1;
      setShot(next);
      if (next < shots.length) say({ hi: `धन्यवाद। अब: ${shots[next].hi}`, en: `Thank you. Next: ${shots[next].en}` });
      else say({ hi: 'सारी फोटो डॉक्टर को भेज दी।', en: 'All photos sent to the vet.' });
    } finally {
      setUploading(false);
    }
  };

  const cue: SceneCue = step?.scene ?? {};
  const stepIdx = route.steps.findIndex((s) => s.id === step?.id);
  const label = step?.scene?.focus ? t('यहाँ', 'Here') : '';
  const vet = rs.vet;
  const shots = PHOTO_SHOTS(t('समस्या की जगह'), 'The problem area');
  const esc = caseView?.escalation;
  const stageText = useMemo(() => {
    if (!caseView) return t('केस भेज रहे हैं…', 'Sending case…');
    if (caseView.status === 'replied') return t('डॉक्टर का जवाब आ गया!', 'The vet has replied!');
    if (caseView.vet) return t(`डॉ. ${caseView.vet.name} ने देखा ✓, लिख रहे हैं…`, `Dr. ${caseView.vet.name} has seen it ✓, writing…`);
    if (esc?.stage === 'call1962') return t('अभी कोई डॉक्टर नहीं मिला। 1962 पर कॉल कीजिए।', 'No vet yet. Please call 1962 now.');
    if (esc?.stage === 'wider') return t('डॉक्टरों को फिर से अलार्म भेजा…', 'Ringing the vets again…');
    return t('सभी ड्यूटी वाले डॉक्टरों को भेजा…', 'Alerting all on-duty vets…');
  }, [caseView, esc, t]);

  return (
    <div className="col" style={{ gap: 14 }}>
      {celebrate && <Confetti />}
      <div className="row">
        <button className="chip-btn" onClick={() => nav('/')}>← {t('घर', 'Home')}</button>
        <h2 style={{ margin: 0 }}>{route.icon} {t(route.title)}</h2>
        <span className="spacer" />
        <span className="pill yellow">{animal.name}</span>
      </div>

      <div className="player">
        <Barn3D species={animal.species} colour={animal.colour} cue={cue} label={label} tag={t('3D गौशाला · घुमाकर देखिए', '3D cowshed · drag to look')} />

        <div className="col">
          {vet && (
            <div className={`reroute ${vet.level === 'today' ? 'today' : ''}`} role="alert">
              <h3>🚨 {t('रास्ता बदला: डॉक्टर', 'Route changed: vet')}</h3>
              <ul style={{ margin: '0 0 8px', paddingLeft: 20 }}>
                {vet.reasons.filter((r) => r.en).map((r) => <li key={r.en}>{t(r)}</li>)}
              </ul>
              <div className="status-line">
                {caseView?.status !== 'replied' && <span className="spinner" />}
                <span>{stageText}</span>
                {esc && caseView?.status !== 'replied' && <span className="pill">⏱ {fmtSec(esc.ageSec)}</span>}
              </div>
              <div className="row" style={{ marginTop: 10 }}>
                <a className="btn small" href="tel:1962" style={{ background: '#fff', color: 'var(--ink)' }}>📞 1962</a>
                {caseView && <Link className="btn small sun" to={`/case/${caseView.id}`}>{t('केस देखें', 'Open case')}</Link>}
                {caseView && shot < shots.length && (
                  <label className="btn small sky" style={{ cursor: 'pointer' }}>
                    📸 {uploading ? '…' : t(shots[shot])}
                    <input type="file" accept="image/*" capture="environment" hidden onChange={(e) => onPhoto(e.target.files?.[0])} />
                  </label>
                )}
              </div>
              {rerouteNote && route.whileWaiting.length > 0 && (
                <div className="card" style={{ marginTop: 10, color: 'var(--ink)' }}>
                  <div className="row"><b>{t('तब तक यह करते रहिए', 'Meanwhile keep doing this')}</b><span className="spacer" /><Suno lang={speechLang} text={route.whileWaiting.map((w) => t(w)).join(' ')} /></div>
                  <ul style={{ margin: '6px 0 0', paddingLeft: 20 }}>{route.whileWaiting.map((w) => <li key={w.en}>{t(w)}</li>)}</ul>
                </div>
              )}
            </div>
          )}

          {step ? (
            <div className="card step-card" key={step.id}>
              <div className="row" style={{ marginBottom: 8 }}>
                <div className="dots" aria-label={`step ${stepIdx + 1} of ${route.steps.length}`}>
                  {route.steps.map((s, i) => <span key={s.id} className={i < stepIdx ? 'done' : i === stepIdx ? 'now' : ''} />)}
                </div>
                <span className="spacer" />
                <Suno lang={speechLang} text={t(step.say)} label={t('दोबारा', 'Again')} />
              </div>
              <p className="step-say">{t(step.say)}</p>

              {timer && (
                <div className="timer">
                  <svg viewBox="0 0 80 80" aria-hidden>
                    <circle cx="40" cy="40" r="34" fill="#fff" stroke="#161210" strokeWidth="4" />
                    <circle cx="40" cy="40" r="34" fill="none" stroke="#FF8A1F" strokeWidth="8" strokeDasharray={`${(timer.left / timer.total) * 213.6} 213.6`} transform="rotate(-90 40 40)" strokeLinecap="round" />
                  </svg>
                  <span className="num">{fmtSec(timer.left)}</span>
                </div>
              )}

              {phase === 'listening' && <div className="row"><div className="bars" aria-hidden><span /><span /><span /><span /><span /></div><b>{t('सुन रही हूँ…', 'Listening…')}</b></div>}
              {heard && <p className="doodle" style={{ fontSize: 20 }}>“{heard}”</p>}

              {confirm !== null ? (
                <div className="answer-row">
                  <button className="btn yes big" onClick={() => feed({ kind: 'tap', value: 'yes' })}>✔ {t('हाँ', 'Yes')} {confirm}</button>
                  <button className="btn no big" onClick={() => feed({ kind: 'tap', value: 'no' })}>✖ {t('नहीं', 'No')}</button>
                </div>
              ) : step.expect === 'yesno' ? (
                <div className="answer-row">
                  <button className="btn yes big" onClick={() => feed({ kind: 'tap', value: 'yes' })}>👍 {t('हाँ', 'Yes')}</button>
                  <button className="btn no big" onClick={() => feed({ kind: 'tap', value: 'no' })}>👎 {t('नहीं', 'No')}</button>
                </div>
              ) : step.expect === 'done' || step.expect === 'none' ? (
                <div className="answer-row one">
                  <button className="btn primary big" onClick={() => feed({ kind: 'tap', value: 'done' })}>✅ {t('हो गया', 'Done')}</button>
                </div>
              ) : step.expect === 'count' ? (
                <div className="col">
                  <div className="center">
                    <div className="score-big">{Math.max(tapCount, voiceCount)}</div>
                    <div className="muted">{t('गिनती (बोलिए या हर साँस पर दबाइए)', 'Count (say it, or tap on each breath)')}</div>
                  </div>
                  <button className="btn sky big block" onClick={() => { tapRef.current += 1; setTapCount(tapRef.current); }} disabled={phase !== 'counting'}>💨 {t('साँस +1', 'Breath +1')}</button>
                  {phase !== 'counting' && <button className="btn small" onClick={startCount}>↻ {t('फिर से गिनें', 'Count again')}</button>}
                </div>
              ) : (
                <div className="col">
                  {!showPad ? (
                    <button className="btn sun block" onClick={() => setShowPad(true)}>🔢 {t('नंबर दबाकर डालें', 'Type the number')}</button>
                  ) : (
                    <>
                      <input className="input" inputMode="decimal" value={keypad} onChange={(e) => setKeypad(e.target.value)} placeholder="102.5" />
                      <div className="keypad">
                        {['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', '⌫'].map((k) => (
                          <button key={k} type="button" onClick={() => setKeypad((v) => (k === '⌫' ? v.slice(0, -1) : v + k))}>{k}</button>
                        ))}
                      </div>
                      <button className="btn primary block" disabled={!keypad || isNaN(Number(keypad))} onClick={() => feed({ kind: 'number', value: Number(keypad) })}>✔ {t('ठीक है', 'OK')}</button>
                    </>
                  )}
                </div>
              )}

              <div className="row" style={{ marginTop: 12 }}>
                {phase === 'paused' && handsFree && (
                  <button className="btn small sun" onClick={() => setPhase('idle')}>🎤 {t('फिर से सुनो', 'Listen again')}</button>
                )}
                {!handsFree && recognitionSupported() && (
                  <button className="btn small sun" onClick={async () => { setPhase('listening'); const x = await listen({ lang: speechLang, onPartial: setHeard }); setPhase('paused'); if (x) feed({ kind: 'speech', text: x }); }}>🎤 {t('बोलिए', 'Speak')}</button>
                )}
                <button className="btn small" onClick={() => feed({ kind: 'speech', text: 'vet bulao' })}>🩺 {t('डॉक्टर बुलाओ', 'Call vet')}</button>
              </div>
              <p className="faint" style={{ marginTop: 8 }}>{t('बोल सकते हैं: "हो गया", "हाँ/नहीं", "दोबारा बोलो", "रुको", "डॉक्टर बुलाओ"', 'You can say: "done", "yes/no", "repeat", "stop", "call vet"')}</p>
            </div>
          ) : (
            <div className="card leaf step-card center">
              <div style={{ fontSize: 60 }}>🎉</div>
              <h2>{t('शाबाश! आपने बहुत अच्छा किया।', 'Well done! You did great.')}</h2>
              <p>{t(route.outro)}</p>
              {Object.keys(rs.readings).length > 0 && (
                <p className="pill yellow" style={{ fontSize: 16 }}>
                  {rs.readings.tempF ? `🌡️ ${rs.readings.tempF}°F ` : ''}{rs.readings.breathsPerMin ? `💨 ${rs.readings.breathsPerMin}/min ` : ''}{rs.readings.weightKg ? `⚖️ ~${rs.readings.weightKg} kg` : ''}
                </p>
              )}
              <div className="row" style={{ justifyContent: 'center' }}>
                {caseView && <Link className="btn primary" to={`/case/${caseView.id}`}>{t('डॉक्टर का केस', 'Vet case')} →</Link>}
                <button className="btn" onClick={() => nav('/')}>{t('घर', 'Home')}</button>
              </div>
            </div>
          )}

          <details className="card">
            <summary><b>{t('यह जानकारी कहाँ से है?', 'Where is this from?')}</b></summary>
            <ul className="small">{route.sources.map((s) => <li key={s}>{s}</li>)}</ul>
            <p className="faint">{t('पशु-चिकित्सकों द्वारा जाँच के लिए चिह्नित। साथी कभी दवा या मात्रा नहीं बताती।', 'Marked for review by veterinarians. Saathi never names a medicine or dose.')}</p>
          </details>
        </div>
      </div>
    </div>
  );
}
