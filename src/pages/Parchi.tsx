import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useStore } from '../state/store';
import { useT } from '../lib/i18n';
import { api } from '../lib/api';
import { speak } from '../lib/speech';

/**
 * "Parchi padho": photograph a paper prescription. Vision AI reads it, Saathi
 * reads it aloud as UNVERIFIED, and a vet confirms it in the portal. Until then
 * there is no dose tracking and no 3D dose guide.
 */
export default function Parchi() {
  const { data, update } = useStore();
  const { t, speechLang } = useT();
  const nav = useNavigate();
  const [animalId, setAnimalId] = useState(data.animals[0]?.id ?? '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const animal = data.animals.find((a) => a.id === animalId) ?? data.animals[0];

  const send = async (blob: Blob, sample = false) => {
    setBusy(true);
    setErr('');
    speak(t('पर्ची पढ़ रही हूँ, एक पल रुकिए।', 'Reading the prescription, one moment.'), speechLang);
    try {
      const c = await api.parchi(blob, {
        farmerName: data.profile.name,
        village: data.profile.village,
        phone: data.profile.phone ?? '',
        animalName: animal?.name ?? '',
        species: animal?.species ?? 'cow',
        lang: data.profile.lang,
        sample: sample ? '1' : '0',
      });
      update((d) => ({ ...d, cases: [...d.cases, { id: c.id, animalId: animal?.id ?? '', routeId: 'parchi', createdAt: c.createdAt, followUpAt: new Date(Date.now() + 24 * 3600_000).toISOString(), followUpDone: true }] }));
      nav(`/case/${c.id}?read=1`);
    } catch (e) {
      setErr((e as Error).message);
      speak(t('पर्ची नहीं भेज पाई। इंटरनेट जाँचिए।', 'Could not send the prescription. Check your internet.'), speechLang);
    } finally {
      setBusy(false);
    }
  };

  const sample = async () => {
    const blob = await fetch('/sample-parchi.jpg').then((r) => r.blob());
    send(blob, true);
  };

  return (
    <div className="col" style={{ gap: 16 }}>
      <div>
        <h1>📄 {t('पर्ची पढ़ो', 'Read my prescription')}</h1>
        <p className="muted">{t('डॉक्टर की कागज़ वाली पर्ची की फोटो लीजिए। AI उसे पढ़ेगा, साथी आपको सुनाएगी, और डॉक्टर उसे पक्का करेंगे।', "Take a photo of the vet's paper prescription. AI reads it, Saathi reads it to you, and a vet confirms it.")}</p>
      </div>

      {data.animals.length > 1 && (
        <div className="row">
          {data.animals.map((a) => (
            <button key={a.id} className={`chip-btn`} style={{ background: a.id === animal?.id ? 'var(--turmeric)' : undefined }} onClick={() => setAnimalId(a.id)}>{a.name}</button>
          ))}
        </div>
      )}

      <div className="card sun col center">
        <span style={{ fontSize: 64 }}>📸</span>
        <label className="btn primary big block" style={{ cursor: busy ? 'wait' : 'pointer' }}>
          {busy ? t('पढ़ रही हूँ…', 'Reading…') : t('पर्ची की फोटो लो', 'Photograph the prescription')}
          <input type="file" accept="image/*" capture="environment" hidden disabled={busy} onChange={(e) => e.target.files?.[0] && send(e.target.files[0])} />
        </label>
        <button className="btn block" disabled={busy} onClick={sample}>🧾 {t('नमूना पर्ची से आज़माइए', 'Try with a sample prescription')}</button>
        {err && <p className="pill red">{err}</p>}
      </div>

      <div className="card warn">
        <b>⚠️ {t('सुरक्षा', 'Safety')}</b>
        <ul style={{ margin: '6px 0 0', paddingLeft: 20 }}>
          <li>{t('हाथ की लिखावट AI से ग़लत भी पढ़ी जा सकती है, इसलिए डॉक्टर के पक्का करने तक यह "बिना पुष्टि" रहेगी।', 'AI can misread handwriting, so it stays "unconfirmed" until a vet confirms it.')}</li>
          <li>{t('पुष्टि से पहले न खुराक गिनती, न 3D इंजेक्शन गाइड।', 'No dose tracking and no 3D injection guide before confirmation.')}</li>
          <li>{t('साफ़ रोशनी में, पूरी पर्ची एक फोटो में लीजिए।', 'Use good light and fit the whole prescription in one photo.')}</li>
        </ul>
      </div>
    </div>
  );
}
