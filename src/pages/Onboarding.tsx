import { useState, useSyncExternalStore } from 'react';
import { useNavigate } from 'react-router-dom';
import { useStore, uid, COW_COLOURS, type Animal } from '../state/store';
import { LANGUAGES } from '../../shared/i18n/lang';
import { ROUTES } from '../../shared/routes/routes';
import { isExtra, localize, subscribe, getVersion, loadLanguage, request, langStatus, collectPairs } from '../lib/translate';
import { speak, listen, recognitionSupported } from '../lib/speech';
import { CowFace } from '../components/Doodles';

/** Main screen phrases, prepared together with the routes when a language is picked. */
const ONBOARDING_TEXT = [
  { hi: 'इमरजेंसी', en: 'Emergency' },
  { hi: 'जाँच', en: 'Check-ups' },
  { hi: 'डॉक्टर', en: 'Vet' },
  { hi: 'सलाह जाँच', en: 'Check' },
  { hi: 'अभ्यास', en: 'Practice' },
  { hi: 'भरोसा', en: 'Trust' },
  { hi: 'घर', en: 'Home' },
];

/** Three quick screens: language, who you are, your animal. Everything can be spoken. */
export default function Onboarding() {
  const { data, update } = useStore();
  const nav = useNavigate();
  const [step, setStep] = useState(0);
  const [lang, setLang] = useState(data.profile.lang || 'hi');
  const [name, setName] = useState(data.profile.name);
  const [village, setVillage] = useState(data.profile.village);
  const [animal, setAnimal] = useState<Animal>({ id: uid(), name: '', species: 'cow', colour: COW_COLOURS[0] });
  useSyncExternalStore(subscribe, getVersion);
  const tt = (hi: string, en: string) => (lang === 'en' ? en : isExtra(lang) ? localize(lang, { hi, en }) : hi);
  const [prep, setPrep] = useState('');

  const pickLang = async (code: string, builtIn: boolean) => {
    setLang(code);
    if (builtIn) {
      setPrep('');
      speak(code === 'en' ? 'Welcome to Nandi Saathi.' : 'नंदी साथी में आपका स्वागत है।', code);
      return;
    }
    // Get every first-aid step in this language now, so Saathi is ready before an emergency.
    setPrep('loading');
    await loadLanguage(code);
    if (langStatus(code).state !== 'fallback') await request(code, Array.from(collectPairs([ROUTES, ONBOARDING_TEXT])));
    setPrep(langStatus(code).state === 'fallback' ? 'fallback' : 'ready');
    speak('नंदी साथी में आपका स्वागत है।', code);
  };

  const dictate = async (set: (v: string) => void) => {
    const heard = await listen({ lang });
    if (heard) set(heard.replace(/^(mera naam|my name is|मेरा नाम)\s*/i, '').replace(/\s*(hai|है)$/i, ''));
  };

  const finish = () => {
    update((d) => ({
      ...d,
      onboarded: true,
      profile: { ...d.profile, lang, name: name.trim() || (tt('किसान', 'Farmer')), village: village.trim() },
      animals: animal.name.trim() ? [...d.animals, { ...animal, name: animal.name.trim() }] : d.animals.length ? d.animals : [{ ...animal, name: animal.species === 'buffalo' ? 'Kajri' : 'Gauri' }],
    }));
    speak(tt('सब तैयार है। जब भी कुछ हो, मुझे बताइए।', 'All set. Tell me any time what happened.'), lang);
    nav('/');
  };

  return (
    <div className="col" style={{ maxWidth: 640, margin: '10px auto' }}>
      <div className="center">
        <CowFace size={110} />
        <h1>{tt('नमस्ते!', 'Namaste!')} <span className="doodle" style={{ color: 'var(--terracotta)' }}>🙏</span></h1>
        <p className="muted">{tt('जब पशु बीमार हो, नंदी साथी आवाज़ से एक-एक कदम बताएगी।', 'Nandi Saathi guides you by voice when your animal is unwell.')}</p>
      </div>

      {step === 0 && (
        <div className="card sun step-card">
          <h2>{tt('अपनी भाषा चुनिए', 'Choose your language')}</h2>
          <div className="tiles" style={{ gridTemplateColumns: 'repeat(2, 1fr)' }}>
            {LANGUAGES.map((l) => (
              <button key={l.code} type="button" className="tile" style={{ minHeight: 70, background: lang === l.code ? 'var(--turmeric)' : undefined }} onClick={() => pickLang(l.code, l.builtIn)}>
                <span className="t-title">{l.name}</span>
                {!l.builtIn && <span className="t-sub">AI translated · checked numbers</span>}
              </button>
            ))}
          </div>
          {prep && (
            <p className={`pill ${prep === 'fallback' ? 'orange' : prep === 'ready' ? 'green' : 'blue'}`} style={{ marginTop: 12 }}>
              {prep === 'loading' ? '⏳ Preparing your language… / भाषा तैयार हो रही है…' : prep === 'ready' ? `✓ ${LANGUAGES.find((l) => l.code === lang)?.name}` : 'Translation not available right now: Saathi will speak Hindi. / अभी अनुवाद नहीं मिला: साथी हिंदी में बोलेगी।'}
            </p>
          )}
          <button className="btn primary big block" style={{ marginTop: 16 }} disabled={prep === 'loading'} onClick={() => setStep(1)}>{tt('आगे →', 'Next →')}</button>
        </div>
      )}

      {step === 1 && (
        <div className="card sky step-card col">
          <h2>{tt('आपके बारे में', 'About you')}</h2>
          <label className="field">
            {tt('आपका नाम', 'Your name')}
            <div className="row" style={{ flexWrap: 'nowrap' }}>
              <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder={tt('जैसे सुनीता', 'e.g. Sunita')} />
              {recognitionSupported() && <button type="button" className="btn small sun" onClick={() => dictate(setName)} aria-label="Speak">🎤</button>}
            </div>
          </label>
          <label className="field">
            {tt('गाँव', 'Village')}
            <div className="row" style={{ flexWrap: 'nowrap' }}>
              <input className="input" value={village} onChange={(e) => setVillage(e.target.value)} placeholder={tt('जैसे रामपुर', 'e.g. Rampur')} />
              {recognitionSupported() && <button type="button" className="btn small sun" onClick={() => dictate(setVillage)} aria-label="Speak">🎤</button>}
            </div>
          </label>
          <button className="btn primary big block" onClick={() => setStep(2)}>{tt('आगे →', 'Next →')}</button>
        </div>
      )}

      {step === 2 && (
        <div className="card leaf step-card col">
          <h2>{tt('आपका पशु', 'Your animal')}</h2>
          <div className="row" style={{ justifyContent: 'center' }}>
            {(['cow', 'buffalo'] as const).map((s) => (
              <button key={s} type="button" className="tile" style={{ minWidth: 140, background: animal.species === s ? 'var(--turmeric)' : undefined }} onClick={() => setAnimal({ ...animal, species: s })}>
                <CowFace species={s} colour={animal.colour} size={70} />
                <span className="t-title">{s === 'cow' ? (tt('गाय', 'Cow')) : tt('भैंस', 'Buffalo')}</span>
              </button>
            ))}
          </div>
          {animal.species === 'cow' && (
            <div className="row" style={{ justifyContent: 'center' }}>
              {COW_COLOURS.map((c) => (
                <button key={c} type="button" aria-label={`colour ${c}`} onClick={() => setAnimal({ ...animal, colour: c })} style={{ width: 44, height: 44, borderRadius: '50%', border: animal.colour === c ? '4px solid var(--ink)' : '2px solid var(--ink)', background: c, cursor: 'pointer' }} />
              ))}
            </div>
          )}
          <label className="field">
            {tt('नाम', 'Name')}
            <div className="row" style={{ flexWrap: 'nowrap' }}>
              <input className="input" value={animal.name} onChange={(e) => setAnimal({ ...animal, name: e.target.value })} placeholder={animal.species === 'buffalo' ? 'Kajri' : 'Gauri'} />
              {recognitionSupported() && <button type="button" className="btn small sun" onClick={() => dictate((v) => setAnimal((a) => ({ ...a, name: v })))} aria-label="Speak">🎤</button>}
            </div>
          </label>
          <button className="btn primary big block" onClick={finish}>{tt('शुरू करें 🐄', "Let's start 🐄")}</button>
        </div>
      )}
    </div>
  );
}
