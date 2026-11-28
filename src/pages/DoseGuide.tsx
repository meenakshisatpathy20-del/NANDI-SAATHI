import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useStore } from '../state/store';
import { useT } from '../lib/i18n';
import { api, type CaseView } from '../lib/api';
import { speak, listen, recognitionSupported, stopSpeaking } from '../lib/speech';
import { parseDone, parseCommand } from '../../shared/nlp/parse';
import { doseGuide, dosesGiven, totalDoses } from '../../shared/rx';
import { Barn3D } from '../components/Barn3D';
import { Confetti } from '../components/Doodles';

/** The vet's prescription, shown step by step in the 3D shed. Only for items the vet allowed the farmer to give. */
export default function DoseGuide() {
  const { caseId, item } = useParams();
  const { data, update } = useStore();
  const { t, speechLang } = useT();
  const [c, setC] = useState<CaseView | null>(null);
  const [missing, setMissing] = useState(false);
  const [i, setI] = useState(0);
  const [party, setParty] = useState(false);
  const idx = Number(item ?? 0);
  const animal = data.animals.find((a) => a.name === c?.animal.name) ?? data.animals[0];

  useEffect(() => {
    if (caseId) api.getCase(caseId).then(setC).catch(() => setMissing(true));
    return () => stopSpeaking();
  }, [caseId]);

  const rx = c?.prescription;
  const steps = rx ? doseGuide(rx, idx) : null;

  useEffect(() => {
    if (!steps?.[i]) return;
    let stop = false;
    (async () => {
      await speak(t(steps[i].say), speechLang);
      if (stop || !data.profile.handsFree || !recognitionSupported()) return;
      const heard = await listen({ lang: speechLang, ms: 9000 });
      if (stop || !heard) return;
      const cmd = parseCommand(heard);
      if (cmd === 'repeat') setI((x) => x);
      else if (parseDone(heard) || cmd === 'skip') setI((x) => Math.min(x + 1, steps.length));
    })();
    return () => {
      stop = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [i, steps?.length]);

  if (missing)
    return (
      <div className="card warn">
        <h2>{t('पर्ची नहीं मिली', 'Prescription not found')}</h2>
        <p>{t('इंटरनेट जाँचिए या डॉक्टर से फिर पूछिए।', 'Check your internet or ask the vet again.')}</p>
        <Link className="btn" to="/cases">← {t('केस', 'Cases')}</Link>
      </div>
    );
  if (!c) return <p className="doodle center">…</p>;
  if (!rx || !steps)
    return (
      <div className="card warn">
        <h2>{t('यह खुराक डॉक्टर या पैरावेट देंगे', 'The vet or paravet gives this dose')}</h2>
        <p>{t('साथी सिर्फ़ वही दिखाती है जिसकी डॉक्टर ने अनुमति दी हो।', 'Saathi only shows what the vet has allowed you to give.')}</p>
        <Link className="btn" to={`/case/${caseId}`}>← {t('वापस', 'Back')}</Link>
      </div>
    );

  const finished = i >= steps.length;
  const given = dosesGiven(rx, idx, data.doses);
  const markGiven = () => {
    update((d) => ({ ...d, doses: [...d.doses, { rxId: rx.id, item: idx, at: new Date().toISOString() }] }));
    setParty(true);
    setTimeout(() => setParty(false), 1800);
    speak(t('दर्ज कर लिया। शाबाश!', 'Recorded. Well done!'), speechLang);
  };

  return (
    <div className="col" style={{ gap: 14 }}>
      {party && <Confetti />}
      <div className="row">
        <Link className="chip-btn" to={`/case/${caseId}`}>← {t('पर्ची', 'Prescription')}</Link>
        <h2 style={{ margin: 0 }}>💊 {rx.items[idx].medicine} · {rx.items[idx].dose}</h2>
      </div>
      <p className="pill green" style={{ alignSelf: 'flex-start' }}>✓ {t('डॉ.', 'Dr.')} {rx.vetName} ({rx.vetReg}) {t('ने लिखा और अनुमति दी', 'prescribed and allowed this')}</p>
      <div className="player">
        <Barn3D species={animal?.species ?? 'cow'} colour={animal?.colour ?? '#f4efe6'} cue={finished ? {} : { focus: steps[i].focus, tool: steps[i].tool }} label={t('यहाँ', 'Here')} />
        <div className="card step-card" key={i}>
          {!finished ? (
            <>
              <div className="dots" style={{ marginBottom: 8 }}>{steps.map((_, k) => <span key={k} className={k < i ? 'done' : k === i ? 'now' : ''} />)}</div>
              <p className="step-say">{t(steps[i].say)}</p>
              <div className="answer-row">
                <button className="btn" onClick={() => speak(t(steps[i].say), speechLang)}>🔊 {t('दोबारा', 'Again')}</button>
                <button className="btn primary" onClick={() => setI(i + 1)}>✅ {t('हो गया', 'Done')}</button>
              </div>
              <a className="btn small" href="tel:1962" style={{ marginTop: 12 }}>📞 {t('शक हो तो डॉक्टर/1962', 'Unsure? Vet / 1962')}</a>
            </>
          ) : (
            <div className="center">
              <div style={{ fontSize: 56 }}>💉✅</div>
              <h2>{t('खुराक दे दी?', 'Dose given?')}</h2>
              <p className="faint">{given}/{totalDoses(rx.items[idx])}</p>
              <button className="btn yes big" onClick={markGiven}>✅ {t('हाँ, दे दी', 'Yes, given')}</button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
