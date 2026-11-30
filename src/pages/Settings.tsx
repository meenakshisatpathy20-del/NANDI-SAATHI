import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { Link } from 'react-router-dom';
import { useStore, uid, COW_COLOURS } from '../state/store';
import { useT } from '../lib/i18n';
import { LANGUAGES } from '../../shared/i18n/lang';
import { CowFace } from '../components/Doodles';
import { hasVoiceFor } from '../lib/speech';

export default function Settings() {
  const { data, update, reset } = useStore();
  const { t } = useT();
  const [name, setName] = useState('');
  const [species, setSpecies] = useState<'cow' | 'buffalo'>('cow');
  const p = data.profile;
  const [features, setFeatures] = useState<Record<string, { on: boolean; note: string }> | null>(null);
  useEffect(() => {
    api.config().then((c) => setFeatures(c.features)).catch(() => setFeatures(null));
  }, []);
  const set = (patch: Partial<typeof p>) => update((d) => ({ ...d, profile: { ...d.profile, ...patch } }));

  return (
    <div className="col" style={{ gap: 14 }}>
      <div className="row"><h1 style={{ margin: 0 }}>⚙️ {t('सेटिंग', 'Settings')}</h1><span className="spacer" /><Link className="chip-btn" to="/welcome">ℹ️ {t('नंदी साथी के बारे में / डेमो', 'About Nandi Saathi / demo')}</Link></div>
      <div className="card col">
        <label className="field">{t('भाषा', 'Language')}
          <select className="input" value={p.lang} onChange={(e) => set({ lang: e.target.value })}>
            {LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.name}{l.builtIn ? '' : ' (voice key needed)'}</option>)}
          </select>
        </label>
        {!hasVoiceFor(p.lang) && <p className="faint">{t('इस फ़ोन में इस भाषा की आवाज़ नहीं मिली; हिंदी/अंग्रेज़ी आवाज़ इस्तेमाल होगी।', 'No voice for this language on this phone; Hindi/English voice will be used.')}</p>}
        <label className="field">{t('नाम', 'Name')}<input className="input" value={p.name} onChange={(e) => set({ name: e.target.value })} /></label>
        <label className="field">{t('गाँव', 'Village')}<input className="input" value={p.village} onChange={(e) => set({ village: e.target.value })} /></label>
        <label className="field">{t('फ़ोन (डॉक्टर कॉल कर सकें)', 'Phone (so the vet can call)')}<input className="input" inputMode="tel" value={p.phone ?? ''} onChange={(e) => set({ phone: e.target.value })} /></label>
        <label className="row" style={{ cursor: 'pointer' }}>
          <input type="checkbox" checked={p.handsFree} onChange={(e) => set({ handsFree: e.target.checked })} style={{ width: 26, height: 26 }} />
          <b>{t('हाथ-मुक्त मोड: हर कदम के बाद अपने आप सुनो', 'Hands-free: listen automatically after every step')}</b>
        </label>
        <label className="row" style={{ cursor: 'pointer' }}>
          <input type="checkbox" checked={!!p.demoFast} onChange={(e) => set({ demoFast: e.target.checked })} style={{ width: 26, height: 26 }} />
          <span>{t('डेमो: हाल-चाल 2 घंटे की जगह 1 मिनट में पूछो', 'Demo: ask the follow-up after 1 minute instead of 2 hours')}</span>
        </label>
      </div>

      <div className="card leaf col">
        <h2>🐄 {t('मेरे पशु', 'My animals')}</h2>
        {data.animals.map((a) => (
          <div key={a.id} className="row">
            <CowFace size={54} colour={a.colour} species={a.species} />
            <b style={{ flex: 1 }}>{a.name}</b>
            <button className="btn small no" onClick={() => update((d) => ({ ...d, animals: d.animals.filter((x) => x.id !== a.id) }))}>✖</button>
          </div>
        ))}
        <div className="row" style={{ flexWrap: 'nowrap' }}>
          <select className="input" style={{ maxWidth: 140 }} value={species} onChange={(e) => setSpecies(e.target.value as 'cow' | 'buffalo')}>
            <option value="cow">{t('गाय', 'Cow')}</option>
            <option value="buffalo">{t('भैंस', 'Buffalo')}</option>
          </select>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder={t('नाम', 'Name')} />
          <button className="btn small primary" disabled={!name.trim()} onClick={() => { update((d) => ({ ...d, animals: [...d.animals, { id: uid(), name: name.trim(), species, colour: COW_COLOURS[d.animals.length % COW_COLOURS.length] }] })); setName(''); }}>➕</button>
        </div>
      </div>

      <div className="card col">
        <b>{t('सुविधाएँ', 'Features')}</b>
        {features ? Object.entries(features).map(([k, f]) => (
          <div key={k} className="row small"><span className={`pill ${f.on ? 'green' : 'orange'}`}>{f.on ? 'on' : 'off'}</span><b>{k}</b><span className="faint">{f.note}</span></div>
        )) : <span className="faint">{t('सर्वर से नहीं जुड़ा (ऑफ़लाइन)। पहली मदद फिर भी चलेगी।', 'Not connected to the server (offline). First aid still works.')}</span>}
      </div>

      <div className="card sky col">
        <b>{t('और', 'More')}</b>
        <Link className="btn" to="/vet">👩‍⚕️ {t('पशु-चिकित्सक पोर्टल', 'Vet portal')}</Link>
        <Link className="btn" to="/bharosa">🛡️ {t('भरोसा जाँच', 'Bharosa Check')}</Link>
        <button className="btn no" onClick={() => { if (confirm(t('सब मिटा दें?', 'Erase everything on this phone?'))) reset(); }}>🗑️ {t('इस फ़ोन से सब मिटाएँ', 'Erase data on this phone')}</button>
      </div>
    </div>
  );
}
