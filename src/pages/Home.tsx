import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useStore } from '../state/store';
import { useT } from '../lib/i18n';
import { listen, speak, recognitionSupported, onSpeaking, micBlocked } from '../lib/speech';
import { respond } from '../../shared/safety/responder';
import { ROUTES } from '../../shared/routes/routes';
import type { RouteId } from '../../shared/nlp/intent';
import { CowFace } from '../components/Doodles';
import { heatNow, HEAT_TEXT, type HeatNow } from '../lib/weather';
import { api, type CaseView } from '../lib/api';
import { rxSpeech } from '../../shared/rx';
import { parseYesNo } from '../../shared/nlp/parse';
import { caseTitle } from '../lib/titles';
import { useDictationAware } from '../lib/dictation';

const EMERGENCY: RouteId[] = ['bloat', 'heat', 'calving', 'wound', 'poison', 'dead'];
const CHECKS: RouteId[] = ['temperature', 'breathing', 'mastitis', 'weight', 'triage'];

export default function Home() {
  const { data, update } = useStore();
  const { t, lang, speechLang } = useT();
  const nav = useNavigate();
  const [state, setState] = useState<'idle' | 'listening' | 'speaking'>('idle');
  const [heard, setHeard] = useState('');
  const [typed, setTyped] = useState('');
  const say = useDictationAware<HTMLInputElement>();
  const [animalId, setAnimalId] = useState(data.animals[0]?.id ?? '');
  const [heat, setHeat] = useState<HeatNow | null>(null);
  const [heatErr, setHeatErr] = useState('');
  const [cases, setCases] = useState<CaseView[]>([]);
  const animal = data.animals.find((a) => a.id === animalId) ?? data.animals[0];
  /** The on-device ML model suggested a route: the farmer confirms before it starts. */
  const [suggest, setSuggest] = useState<{ route: RouteId; confidence: number; via: 'ml' | 'llm' } | null>(null);

  useEffect(() => onSpeaking((on) => setState((s) => (on ? 'speaking' : s === 'speaking' ? 'idle' : s))), []);

  useEffect(() => {
    const { lat, lon } = data.profile;
    if (lat !== undefined && lon !== undefined) heatNow(lat, lon).then(setHeat).catch(() => setHeatErr(t('मौसम नहीं मिला (इंटरनेट?)', 'Weather unavailable (offline?)')));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data.profile.lat, data.profile.lon]);

  useEffect(() => {
    const ids = data.cases.slice(-5).map((c) => c.id);
    if (!ids.length) return;
    Promise.all(ids.map((id) => api.getCase(id).catch(() => null))).then((r) => setCases(r.filter((x): x is CaseView => !!x)));
  }, [data.cases]);

  const askLocation = () => {
    if (!navigator.geolocation) return setHeatErr(t('लोकेशन उपलब्ध नहीं', 'Location not available'));
    navigator.geolocation.getCurrentPosition(
      (p) => update((d) => ({ ...d, profile: { ...d.profile, lat: Math.round(p.coords.latitude * 100) / 100, lon: Math.round(p.coords.longitude * 100) / 100 } })),
      () => setHeatErr(t('लोकेशन की अनुमति नहीं मिली', 'Location permission denied')),
      { timeout: 10000 },
    );
  };

  const go = (id: RouteId, extra = '') => nav(`/route/${id}?animal=${animal?.id ?? ''}${extra}`);

  const handle = async (text: string) => {
    if (!text.trim()) return;
    setHeard(text);
    const latestRx = cases.find((c) => c.prescription)?.prescription;
    const r = respond(text, { hasPrescription: !!latestRx, prescribed: latestRx?.items.map((i) => i.medicine) ?? [] });
    if (r.action.type === 'readPrescription' && latestRx) {
      const s = rxSpeech(latestRx);
      await speak(lang === 'en' ? s.en : s.hi, speechLang);
      return;
    }
    if (r.action.type === 'route' && r.understood?.source === 'ml') {
      const id = r.action.id;
      setSuggest({ route: id, confidence: r.understood.confidence, via: 'ml' });
      await speak(id === 'triage' ? t('मैं कुछ सवाल पूछकर देखती हूँ। ठीक है? हाँ या नहीं बोलिए।', 'Let me ask a few questions. Okay? Say yes or no.') : t(`मुझे लगता है यह ${ROUTES[id].title.hi} है। सही है? हाँ या नहीं बोलिए।`, `I think this is ${ROUTES[id].title.en.toLowerCase()}. Is that right? Say yes or no.`), speechLang);
      if (recognitionSupported()) {
        const ans = parseYesNo(await listen({ lang: speechLang, ms: 7000 }));
        if (ans !== null) confirmSuggest(ans, id);
      }
      return;
    }
    // Neither rules nor the on-phone model understood: ask the AI (if a key is set) to pick one of our routes.
    if (r.action.type === 'route' && r.action.id === 'triage' && !r.understood) {
      const ai = await api.understand(text).catch(() => null);
      if (ai?.route && ai.route !== 'none' && ai.route in ROUTES && ai.route !== 'triage') {
        const id = ai.route as RouteId;
        setSuggest({ route: id, confidence: ai.confidence ?? 0, via: 'llm' });
        await speak(t(`मुझे लगता है यह ${ROUTES[id].title.hi} है। सही है?`, `I think this is ${ROUTES[id].title.en.toLowerCase()}. Is that right?`), speechLang);
        return;
      }
    }
    await speak(t(r.text), speechLang);
    if (r.action.type === 'route') go(r.action.id);
    if (r.action.type === 'vet') go('triage', '&vet=1');
  };

  const confirmSuggest = (yes: boolean, id: RouteId) => {
    setSuggest(null);
    go(yes ? id : 'triage');
  };

  const tapMic = async () => {
    if (state === 'listening') return;
    if (!recognitionSupported()) {
      document.getElementById('say-box')?.focus();
      return;
    }
    setState('listening');
    setHeard('');
    const text = await listen({ lang: speechLang, onPartial: setHeard });
    setState('idle');
    if (text) handle(text);
    else if (micBlocked()) {
      setHeard(t({ hi: 'माइक बंद है। ब्राउज़र में 🔒 दबाकर माइक की अनुमति दीजिए, या नीचे लिखिए / Wispr Flow से बोलिए।', en: 'The microphone is blocked. Tap 🔒 in the address bar to allow it, or type below / speak with Wispr Flow.' }));
      document.getElementById('say-box')?.focus();
    } else setHeard(t('कुछ सुनाई नहीं दिया। फिर से दबाइए।', "I didn't hear anything. Tap again."));
  };

  // Dictated with Wispr Flow: send it straight away (hands stay on the animal).
  useEffect(() => {
    if (!say.dictated || !typed.trim()) return;
    const id = setTimeout(() => {
      handle(typed);
      setTyped('');
      say.setDictated(false);
    }, 900);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [say.dictated, typed]);

  const due = data.cases.find((c) => !c.followUpDone && new Date(c.followUpAt).getTime() < Date.now());
  const dueAnimal = due ? data.animals.find((a) => a.id === due.animalId) : null;

  const answerFollowUp = async (better: boolean) => {
    if (!due) return;
    update((d) => ({ ...d, cases: d.cases.map((c) => (c.id === due.id ? { ...c, followUpDone: true } : c)) }));
    try {
      await api.followUp(due.id, better);
    } catch {
      /* offline: still recorded locally */
    }
    speak(better ? t('बहुत अच्छा! ध्यान रखते रहिए।', 'Wonderful! Keep looking after her.') : t('मैंने डॉक्टर को फिर से ज़रूरी केस भेज दिया है।', 'I have sent the case to the vet again as urgent.'), speechLang);
    if (!better) nav(`/case/${due.id}`);
  };

  return (
    <div className="col" style={{ gap: 18 }}>
      <section className="hero">
        <h1>
          {t('नमस्ते', 'Namaste')} {data.profile.name} <span className="wave">👋</span>
        </h1>
        {data.animals.length > 0 && (
          <div className="animals" aria-label="Animals">
            {data.animals.map((a) => (
              <button key={a.id} type="button" className="card animal-card" style={{ padding: 10, background: a.id === animal?.id ? 'var(--turmeric)' : undefined, cursor: 'pointer' }} onClick={() => setAnimalId(a.id)}>
                <div className="animal-face"><CowFace colour={a.colour} species={a.species} /></div>
                <b>{a.name}</b>
                <div className="faint">{a.species === 'cow' ? t('गाय', 'cow') : t('भैंस', 'buffalo')}</div>
              </button>
            ))}
            <Link to="/settings" className="card animal-card" style={{ padding: 10, display: 'grid', placeItems: 'center', minHeight: 150 }}>
              <span style={{ fontSize: 40 }}>➕</span>
              <b>{t('पशु जोड़ें', 'Add animal')}</b>
            </Link>
          </div>
        )}
      </section>

      {due && dueAnimal && (
        <div className="card warn step-card">
          <h2>{t(`${dueAnimal.name} अब कैसी है?`, `How is ${dueAnimal.name} now?`)}</h2>
          <div className="answer-row">
            <button className="btn yes big" onClick={() => answerFollowUp(true)}>😊 {t('बेहतर है', 'Better')}</button>
            <button className="btn no big" onClick={() => answerFollowUp(false)}>😟 {t('बेहतर नहीं', 'Not better')}</button>
          </div>
        </div>
      )}

      <div className="card sun mic-wrap">
        <button type="button" className={`mic ${state}`} onClick={tapMic} aria-label={t('बोलिए', 'Speak')}>
          <span className="ring" /><span className="ring" /><span className="ring" />
          <span aria-hidden>{state === 'listening' ? '👂' : state === 'speaking' ? '🗣️' : '🎤'}</span>
        </button>
        <div className="mic-label">
          {state === 'listening' ? t('सुन रही हूँ…', 'Listening…') : t(`क्या हुआ ${animal?.name ?? ''} को? बोलिए`, `What happened to ${animal?.name ?? 'your animal'}? Speak`)}
        </div>
        {state === 'listening' && <div className="bars" aria-hidden><span /><span /><span /><span /><span /></div>}
        <div className="heard">{heard}</div>
        <form className="row" style={{ width: '100%', maxWidth: 560, flexWrap: 'nowrap' }} onSubmit={(e) => { e.preventDefault(); handle(typed); setTyped(''); say.setDictated(false); }}>
          <input id="say-box" className="input" {...say.bind(typed, setTyped)} placeholder={t('या यहाँ लिखिए / Wispr Flow से बोलिए', 'Or type here / dictate with Wispr Flow')} />
          <button className="btn small primary" type="submit" aria-label={t('भेजें', 'Send')}>➤</button>
        </form>
        {say.listening && <span className="dictated live">🎙️ Wispr Flow {t('सुन रहा है…', 'is listening…')}</span>}
        {say.dictated && !say.listening && <span className="dictated">🎙️ Wispr Flow</span>}
      </div>

      {suggest && (
        <div className="card sky step-card" role="dialog" aria-label="confirm">
          <div className="row">
            <span style={{ fontSize: 40 }}>{ROUTES[suggest.route].icon}</span>
            <div style={{ flex: 1 }}>
              <h2 style={{ margin: 0 }}>{suggest.route === 'triage' ? t('कुछ सवाल पूछूँ?', 'Shall I ask a few questions?') : t(`क्या यह ${ROUTES[suggest.route].title.hi} है?`, `Is this ${ROUTES[suggest.route].title.en.toLowerCase()}?`)}</h2>
              <div className="faint">🧠 {suggest.via === 'ml' ? t('फ़ोन के ML मॉडल ने समझा', 'Understood by the on-phone ML model') : t('AI ने समझा', 'Understood by AI')} · {Math.round(suggest.confidence * 100)}%</div>
            </div>
          </div>
          <div className="answer-row" style={{ marginTop: 10 }}>
            <button className="btn yes big" onClick={() => confirmSuggest(true, suggest.route)}>👍 {t('हाँ', 'Yes')}</button>
            <button className="btn no big" onClick={() => confirmSuggest(false, suggest.route)}>👎 {t('नहीं', 'No')}</button>
          </div>
        </div>
      )}

      {cases.filter((c) => c.status !== 'closed').map((c) => (
        <Link key={c.id} to={`/case/${c.id}`} className={`card ${c.level === 'emergency' ? 'danger' : 'warn'}`} style={{ textDecoration: 'none' }}>
          <div className="row">
            <span style={{ fontSize: 34 }}>{c.status === 'replied' ? '💬' : c.vet ? '👩‍⚕️' : '⏳'}</span>
            <div style={{ flex: 1 }}>
              <b>{c.animal.name}: {caseTitle(c.routeId, t).title}</b>
              <div className="small">
                {c.status === 'replied' ? t('डॉक्टर का जवाब आ गया! सुनिए →', 'The vet has replied! Listen →') : c.vet ? t(`डॉ. ${c.vet.name} देख रहे हैं`, `Dr. ${c.vet.name} is on it`) : t('डॉक्टर ढूँढ रहे हैं…', 'Finding a vet…')}
              </div>
            </div>
            <span className="pill">{c.level === 'emergency' ? '🔴' : '🟠'}</span>
          </div>
        </Link>
      ))}

      <div className="section-title"><h2>{t('इमरजेंसी', 'Emergency')}</h2><span className="doodle">{t('एक दबाइए, मैं साथ चलूँगी', 'tap one, I will guide you')}</span></div>
      <div className="tiles">
        {EMERGENCY.map((id) => (
          <button key={id} type="button" className="tile em" onClick={() => go(id)}>
            <span className="emoji" aria-hidden>{ROUTES[id].icon}</span>
            <span className="t-title">{t(ROUTES[id].title)}</span>
          </button>
        ))}
      </div>

      <details className="more card" style={{ padding: 12 }}>
        <summary className="section-title" style={{ margin: 0 }}><h2 style={{ margin: 0 }}>🩺 {t('जाँच', 'Check-ups')} ▸</h2><span className="doodle">{t('बोलकर नापिए: बुखार, साँस, थन, वज़न', 'measure by voice: fever, breathing, udder, weight')}</span></summary>
        <div className="tiles" style={{ marginTop: 10 }}>
          {CHECKS.map((id) => (
            <button key={id} type="button" className="tile ck" onClick={() => go(id)}>
              <span className="emoji" aria-hidden>{ROUTES[id].icon}</span>
              <span className="t-title">{t(ROUTES[id].title)}</span>
            </button>
          ))}
        </div>
      </details>

      <div className={`card heat ${heat?.band ?? 'none'}`}>
        <span className="thermo" aria-hidden>{heat ? (heat.band === 'severe' ? '🥵' : heat.band === 'moderate' ? '☀️' : heat.band === 'mild' ? '🌤️' : '😌') : '🌡️'}</span>
        <div style={{ flex: 1 }}>
          <b>{t('आज की गर्मी (लाइव)', "Today's heat (live)")}</b>
          {heat ? (
            <>
              <div>{t(HEAT_TEXT[heat.band])}</div>
              <div className="faint">{Math.round(heat.tempC)}°C · {Math.round(heat.rh)}% · THI {heat.thi}{heat.peakHour !== null ? ` · ${t('सबसे गर्म', 'peak')} ${heat.peakHour}:00` : ''}</div>
            </>
          ) : (
            <div className="faint">{heatErr || t('अपने गाँव की गर्मी की चेतावनी पाइए', 'Get heat warnings for your village')}</div>
          )}
        </div>
        {heat ? <button className="suno" onClick={() => speak(t(HEAT_TEXT[heat.band]), speechLang)}>🔊</button> : <button className="btn small sun" onClick={askLocation}>📍 {t('चालू करें', 'Turn on')}</button>}
      </div>

      <div className="tiles" style={{ gridTemplateColumns: 'repeat(2, 1fr)' }}>
        <Link to="/parchi" className="tile" style={{ background: 'var(--sky-soft)' }}>
          <span className="emoji">📄</span>
          <span className="t-title">{t('पर्ची पढ़ो', 'Read my prescription')}</span>
          <span className="t-sub">{t('कागज़ की पर्ची की फोटो, AI पढ़े, डॉक्टर पक्का करें', 'Photo of a paper prescription, AI reads, vet confirms')}</span>
        </Link>
        <Link to="/check" className="tile" style={{ background: 'var(--leaf-soft)' }}>
          <span className="emoji">✅</span>
          <span className="t-title">{t('यह सलाह सही है?', 'Is this advice right?')}</span>
          <span className="t-sub">{t('दुकानदार/पड़ोसी/WhatsApp की सलाह जाँचिए', 'Check advice from shops, neighbours, WhatsApp')}</span>
        </Link>
        <Link to="/practice" className="tile" style={{ background: 'var(--pink-soft)' }}>
          <span className="emoji">🎮</span>
          <span className="t-title">{t('अभ्यास (3D)', 'Practice (3D)')}</span>
          <span className="t-sub">{t('इमरजेंसी से पहले सीखिए', 'Learn before an emergency')}</span>
        </Link>
      </div>
    </div>
  );
}
