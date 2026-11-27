import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useStore } from '../state/store';
import { useT } from '../lib/i18n';
import { listen, speak, recognitionSupported, onSpeaking } from '../lib/speech';
import { respond } from '../../shared/safety/responder';
import { ROUTES } from '../../shared/routes/routes';
import type { RouteId } from '../../shared/nlp/intent';
import { CowFace } from '../components/Doodles';
import { heatNow, HEAT_TEXT, type HeatNow } from '../lib/weather';
import { api, type CaseView } from '../lib/api';
import { rxSpeech } from '../../shared/rx';

const EMERGENCY: RouteId[] = ['bloat', 'heat', 'calving', 'wound', 'poison', 'dead'];
const CHECKS: RouteId[] = ['temperature', 'breathing', 'mastitis', 'weight', 'triage'];

export default function Home() {
  const { data, update } = useStore();
  const { t, lang, speechLang } = useT();
  const nav = useNavigate();
  const [state, setState] = useState<'idle' | 'listening' | 'speaking'>('idle');
  const [heard, setHeard] = useState('');
  const [typed, setTyped] = useState('');
  const [animalId, setAnimalId] = useState(data.animals[0]?.id ?? '');
  const [heat, setHeat] = useState<HeatNow | null>(null);
  const [heatErr, setHeatErr] = useState('');
  const [cases, setCases] = useState<CaseView[]>([]);
  const animal = data.animals.find((a) => a.id === animalId) ?? data.animals[0];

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
    await speak(t(r.text), speechLang);
    if (r.action.type === 'route') go(r.action.id);
    if (r.action.type === 'vet') go('triage', '&vet=1');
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
    else setHeard(t('कुछ सुनाई नहीं दिया। फिर से दबाइए।', "I didn't hear anything. Tap again."));
  };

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
        <form className="row" style={{ width: '100%', maxWidth: 560, flexWrap: 'nowrap' }} onSubmit={(e) => { e.preventDefault(); handle(typed); setTyped(''); }}>
          <input id="say-box" className="input" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={t('या यहाँ लिखिए / Wispr Flow से बोलिए', 'Or type here / dictate with Wispr Flow')} />
          <button className="btn small primary" type="submit">➤</button>
        </form>
      </div>

      {cases.filter((c) => c.status !== 'closed').map((c) => (
        <Link key={c.id} to={`/case/${c.id}`} className={`card ${c.level === 'emergency' ? 'danger' : 'warn'}`} style={{ textDecoration: 'none' }}>
          <div className="row">
            <span style={{ fontSize: 34 }}>{c.status === 'replied' ? '💬' : c.vet ? '👩‍⚕️' : '⏳'}</span>
            <div style={{ flex: 1 }}>
              <b>{c.animal.name}: {ROUTES[c.routeId as RouteId]?.title[lang] ?? c.routeId}</b>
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
            <span className="t-title">{ROUTES[id].title[lang]}</span>
          </button>
        ))}
      </div>

      <div className="section-title"><h2>{t('जाँच', 'Check-ups')}</h2><span className="doodle">{t('बोलकर नापिए', 'measure by voice')}</span></div>
      <div className="tiles">
        {CHECKS.map((id) => (
          <button key={id} type="button" className="tile ck" onClick={() => go(id)}>
            <span className="emoji" aria-hidden>{ROUTES[id].icon}</span>
            <span className="t-title">{ROUTES[id].title[lang]}</span>
          </button>
        ))}
      </div>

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
