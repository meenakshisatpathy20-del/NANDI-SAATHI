import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useStore, uid, COW_COLOURS, type Animal } from '../state/store';
import { LANGUAGES } from '../../shared/i18n/lang';
import { speak, listen, recognitionSupported } from '../lib/speech';
import { CowFace } from '../components/Doodles';

/** Three quick screens: language, who you are, your animal. Everything can be spoken. */
export default function Onboarding() {
  const { data, update } = useStore();
  const nav = useNavigate();
  const [step, setStep] = useState(0);
  const [lang, setLang] = useState(data.profile.lang || 'hi');
  const [name, setName] = useState(data.profile.name);
  const [village, setVillage] = useState(data.profile.village);
  const [animal, setAnimal] = useState<Animal>({ id: uid(), name: '', species: 'cow', colour: COW_COLOURS[0] });
  const en = lang === 'en';

  const pickLang = (code: string, builtIn: boolean) => {
    setLang(code);
    speak(code === 'en' ? 'Welcome to Nandi Saathi.' : 'नंदी साथी में आपका स्वागत है।', code === 'en' ? 'en' : builtIn ? code : 'hi');
  };

  const dictate = async (set: (v: string) => void) => {
    const heard = await listen({ lang });
    if (heard) set(heard.replace(/^(mera naam|my name is|मेरा नाम)\s*/i, '').replace(/\s*(hai|है)$/i, ''));
  };

  const finish = () => {
    update((d) => ({
      ...d,
      onboarded: true,
      profile: { ...d.profile, lang, name: name.trim() || (en ? 'Farmer' : 'किसान'), village: village.trim() },
      animals: animal.name.trim() ? [...d.animals, { ...animal, name: animal.name.trim() }] : d.animals.length ? d.animals : [{ ...animal, name: animal.species === 'buffalo' ? 'Kajri' : 'Gauri' }],
    }));
    speak(en ? 'All set. Tell me any time what happened.' : 'सब तैयार है। जब भी कुछ हो, मुझे बताइए।', lang);
    nav('/');
  };

  return (
    <div className="col" style={{ maxWidth: 640, margin: '10px auto' }}>
      <div className="center">
        <CowFace size={110} />
        <h1>{en ? 'Namaste!' : 'नमस्ते!'} <span className="doodle" style={{ color: 'var(--terracotta)' }}>🙏</span></h1>
        <p className="muted">{en ? 'Nandi Saathi guides you by voice when your animal is unwell.' : 'जब पशु बीमार हो, नंदी साथी आवाज़ से एक-एक कदम बताएगी।'}</p>
      </div>

      {step === 0 && (
        <div className="card sun step-card">
          <h2>{en ? 'Choose your language' : 'अपनी भाषा चुनिए'}</h2>
          <div className="tiles" style={{ gridTemplateColumns: 'repeat(2, 1fr)' }}>
            {LANGUAGES.map((l) => (
              <button key={l.code} type="button" className="tile" style={{ minHeight: 70, background: lang === l.code ? 'var(--turmeric)' : undefined }} onClick={() => pickLang(l.code, l.builtIn)}>
                <span className="t-title">{l.name}</span>
                {!l.builtIn && <span className="t-sub">voice key · बिना key: हिंदी</span>}
              </button>
            ))}
          </div>
          <button className="btn primary big block" style={{ marginTop: 16 }} onClick={() => setStep(1)}>{en ? 'Next →' : 'आगे →'}</button>
        </div>
      )}

      {step === 1 && (
        <div className="card sky step-card col">
          <h2>{en ? 'About you' : 'आपके बारे में'}</h2>
          <label className="field">
            {en ? 'Your name' : 'आपका नाम'}
            <div className="row" style={{ flexWrap: 'nowrap' }}>
              <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder={en ? 'e.g. Sunita' : 'जैसे सुनीता'} />
              {recognitionSupported() && <button type="button" className="btn small sun" onClick={() => dictate(setName)} aria-label="Speak">🎤</button>}
            </div>
          </label>
          <label className="field">
            {en ? 'Village' : 'गाँव'}
            <div className="row" style={{ flexWrap: 'nowrap' }}>
              <input className="input" value={village} onChange={(e) => setVillage(e.target.value)} placeholder={en ? 'e.g. Rampur' : 'जैसे रामपुर'} />
              {recognitionSupported() && <button type="button" className="btn small sun" onClick={() => dictate(setVillage)} aria-label="Speak">🎤</button>}
            </div>
          </label>
          <button className="btn primary big block" onClick={() => setStep(2)}>{en ? 'Next →' : 'आगे →'}</button>
        </div>
      )}

      {step === 2 && (
        <div className="card leaf step-card col">
          <h2>{en ? 'Your animal' : 'आपका पशु'}</h2>
          <div className="row" style={{ justifyContent: 'center' }}>
            {(['cow', 'buffalo'] as const).map((s) => (
              <button key={s} type="button" className="tile" style={{ minWidth: 140, background: animal.species === s ? 'var(--turmeric)' : undefined }} onClick={() => setAnimal({ ...animal, species: s })}>
                <CowFace species={s} colour={animal.colour} size={70} />
                <span className="t-title">{s === 'cow' ? (en ? 'Cow' : 'गाय') : en ? 'Buffalo' : 'भैंस'}</span>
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
            {en ? 'Name' : 'नाम'}
            <div className="row" style={{ flexWrap: 'nowrap' }}>
              <input className="input" value={animal.name} onChange={(e) => setAnimal({ ...animal, name: e.target.value })} placeholder={animal.species === 'buffalo' ? 'Kajri' : 'Gauri'} />
              {recognitionSupported() && <button type="button" className="btn small sun" onClick={() => dictate((v) => setAnimal((a) => ({ ...a, name: v })))} aria-label="Speak">🎤</button>}
            </div>
          </label>
          <button className="btn primary big block" onClick={finish}>{en ? "Let's start 🐄" : 'शुरू करें 🐄'}</button>
        </div>
      )}
    </div>
  );
}
