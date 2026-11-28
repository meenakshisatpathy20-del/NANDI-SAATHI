import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useStore } from '../state/store';
import { useT, fmtSec } from '../lib/i18n';
import { api, type CaseView } from '../lib/api';
import { speak } from '../lib/speech';
import { Suno } from '../components/Suno';
import { detectScript } from '../../shared/nlp/normalize';
import { rxSpeech, milkDaysLeft, milkSafeFrom, totalDoses, dosesGiven, courseDone, isVerified } from '../../shared/rx';
import { caseTitle } from '../lib/titles';
import { useSearchParams } from 'react-router-dom';

export default function CasePage() {
  const { id } = useParams<{ id: string }>();
  const { data, update } = useStore();
  const { t, lang, speechLang } = useT();
  const [c, setC] = useState<CaseView | null>(null);
  const [err, setErr] = useState('');
  const announced = useRef(false);
  const readOnce = useRef(false);
  const [qs] = useSearchParams();

  useEffect(() => {
    if (!id) return;
    let alive = true;
    const load = () =>
      api.getCase(id).then((x) => {
        if (!alive) return;
        setC(x);
        // Just photographed a paper prescription: read it aloud straight away (with the "unconfirmed" warning).
        if (qs.get('read') === '1' && !readOnce.current) {
          readOnce.current = true;
          if (x.prescription) {
            const sp = rxSpeech(x.prescription);
            speak(lang === 'en' ? sp.en : sp.hi, speechLang);
          } else speak(t('AI से पढ़ना अभी चालू नहीं है। फोटो डॉक्टर को भेज दी है, वे पढ़कर बताएँगे।', 'AI reading is not switched on. The photo has gone to a vet, who will read it for you.'), speechLang);
        }
        if (x.status === 'replied' && !announced.current) {
          announced.current = true;
          speak(t('डॉक्टर का जवाब आ गया है। सुनने के लिए नीले बटन को दबाइए।', "The vet has replied. Tap the blue button to listen."), speechLang);
        }
      }).catch((e) => setErr((e as Error).message));
    load();
    const iv = setInterval(load, 4000);
    return () => {
      alive = false;
      clearInterval(iv);
    };
  }, [id, speechLang, t]);

  if (err && !c) return <div className="card danger"><h2>{t('केस नहीं मिला', 'Case not found')}</h2><p>{t('इंटरनेट जाँचिए। इमरजेंसी हो तो अभी 1962 पर कॉल कीजिए।', 'Check your internet. In an emergency, call 1962 now.')}</p><a className="btn danger" href="tel:1962">📞 1962</a></div>;
  if (!c) return <p className="doodle center" style={{ fontSize: 22 }}>…</p>;

  const ct = caseTitle(c.routeId, lang);
  const vetMsgs = c.messages.filter((m) => m.from === 'vet');
  const rx = c.prescription;
  const esc = c.escalation;
  const steps = [
    { done: true, now: false, icon: '📤', text: t('केस डॉक्टरों को भेजा', 'Case sent to vets'), sub: new Date(c.createdAt).toLocaleTimeString() },
    { done: !!c.vet, now: !c.vet, icon: '👀', text: c.vet ? t(`डॉ. ${c.vet.name} ने देखा`, `Dr. ${c.vet.name} has seen it`) : esc.stage === 'call1962' ? t('कोई डॉक्टर नहीं मिला: 1962 पर कॉल करें', 'No vet yet: call 1962') : esc.stage === 'wider' ? t('डॉक्टरों को फिर से अलार्म भेजा…', 'Ringing the vets again…') : t('डॉक्टर ढूँढ रहे हैं…', 'Finding a vet…'), sub: esc.firstResponseSec !== null ? `${t('जवाब में', 'in')} ${fmtSec(esc.firstResponseSec)}` : `⏱ ${fmtSec(esc.ageSec)}` },
    { done: c.status === 'replied' || c.status === 'closed', now: !!c.vet && c.status !== 'replied', icon: '💬', text: t('डॉक्टर का जवाब', "Vet's reply"), sub: esc.replySec !== null ? `${t('कुल', 'total')} ${fmtSec(esc.replySec)}` : '' },
    { done: !!c.followUp, now: c.status === 'replied' && !c.followUp, icon: '❤️', text: t('2 घंटे बाद हाल-चाल', 'Check-in after 2 hours'), sub: c.followUp ? (c.followUp.better ? t('बेहतर ✓', 'Better ✓') : t('बेहतर नहीं: फिर से डॉक्टर', 'Not better: back to vet')) : '' },
  ];

  const logDose = (item: number) => {
    if (!rx) return;
    update((d) => ({ ...d, doses: [...d.doses, { rxId: rx.id, item, at: new Date().toISOString() }] }));
    const it = rx.items[item];
    const given = dosesGiven(rx, item, data.doses) + 1;
    const left = totalDoses(it) - given;
    speak(left > 0 ? t(`दर्ज कर लिया। अभी ${left} खुराक बाकी हैं। पूरा कोर्स ज़रूरी है।`, `Recorded. ${left} doses left. Finish the full course.`) : t('शाबाश! कोर्स पूरा हुआ।', 'Well done! Course complete.'), speechLang);
  };

  const milkLeft = rx ? milkDaysLeft(rx) : 0;

  return (
    <div className="col" style={{ gap: 16 }}>
      <div className="row">
        <Link className="chip-btn" to="/cases">← {t('केस', 'Cases')}</Link>
        <h2 style={{ margin: 0 }}>{ct.icon} {c.animal.name}: {ct.title}</h2>
        <span className={`pill ${c.level === 'emergency' ? 'red' : 'orange'}`}>{c.level === 'emergency' ? t('इमरजेंसी', 'Emergency') : t('आज', 'Today')}</span>
      </div>

      <div className="card">
        <div className="timeline">
          {steps.map((s, i) => (
            <div key={i} className={`tl ${s.done ? 'done' : s.now ? 'now' : ''}`}>
              <span className="dot">{s.icon}</span>
              <div><b>{s.text}</b><div className="faint">{s.sub}</div></div>
            </div>
          ))}
        </div>
        {!c.vet && esc.stage !== 'vet' && (
          <div className="row" style={{ marginTop: 12 }}>
            <a className="btn danger" href="tel:1962">📞 {t('1962 पशु एम्बुलेंस', '1962 animal ambulance')}</a>
            <Link className="btn" to={`/route/${c.routeId}`}>{t('पहली मदद जारी रखें', 'Continue first aid')}</Link>
          </div>
        )}
      </div>

      {vetMsgs.map((m, i) => {
        const text = lang === 'hi' && m.translatedHi ? m.translatedHi : m.text;
        return (
          <div key={i} className="card sky step-card">
            <div className="row">
              <span style={{ fontSize: 34 }}>👩‍⚕️</span>
              <div style={{ flex: 1 }}>
                <b>{c.vet ? `${t('डॉ.', 'Dr.')} ${c.vet.name}` : t('डॉक्टर', 'Vet')}</b>
                <div className="faint">{c.vet?.reg} · {new Date(m.at).toLocaleTimeString()}</div>
              </div>
              {m.dictated && <span className="dictated">🎙️ Wispr Flow</span>}
            </div>
            <p style={{ fontSize: 20, marginTop: 8 }}>{text}</p>
            {m.translatedHi && lang === 'hi' && <p className="faint">({m.text})</p>}
            <Suno lang={detectScript(text) === 'latin' ? 'en' : speechLang} text={`${c.vet ? `Doctor ${c.vet.name}: ` : ''}${text}`} label={t('डॉक्टर की बात सुनो', "Hear the vet's message")} />
          </div>
        );
      })}

      {rx && (
        <div className="card rx">
          {isVerified(rx) ? (
            <span className="stamp">✓ {t('सत्यापित डॉक्टर', 'Verified vet')}</span>
          ) : (
            <div className="card danger" style={{ marginBottom: 12 }}>
              <b>⚠️ {rx.source === 'paper-sample' ? t('नमूना पर्ची (पहले से पढ़ी, AI key नहीं)', 'Sample prescription (pre-read, no AI key)') : t('AI ने पढ़ी: डॉक्टर ने अभी पक्की नहीं की', 'Read by AI: not yet confirmed by a vet')}</b>
              <div className="small">{t('डॉक्टर को पक्का करने भेज दी है। तब तक न खुराक गिनती, न 3D गाइड। दवा देने से पहले डॉक्टर से पूछिए।', 'Sent to a vet to confirm. Until then there is no dose tracking or 3D guide. Ask the vet before giving any medicine.')}</div>
              {rx.unreadable && rx.unreadable.length > 0 && <div className="small" style={{ marginTop: 6 }}>{t('साफ़ नहीं पढ़ा गया', 'Not clearly readable')}: {rx.unreadable.join('; ')}</div>}
            </div>
          )}
          <h2>📝 {t('डॉक्टर की पर्ची', 'Prescription')}</h2>
          <p className="faint">{t('डॉ.', 'Dr.')} {rx.vetName} · {rx.vetReg} · {rx.council}</p>
          <Suno lang={speechLang} text={t(rxSpeech(rx))} label={t('पर्ची सुनो', 'Hear prescription')} />
          <div className="col" style={{ marginTop: 12 }}>
            {rx.items.map((it, i) => {
              const given = dosesGiven(rx, i, data.doses);
              const total = totalDoses(it);
              return (
                <div key={i} className="card" style={{ padding: 12 }}>
                  <div className="row">
                    <b style={{ fontSize: 20 }}>💊 {it.medicine}</b>
                    <span className="pill">{it.dose}</span>
                    <span className="pill blue">{it.way}</span>
                    <span className="pill">{it.timesPerDay}×/{t('दिन', 'day')} · {it.days} {it.days === 1 ? t('दिन', 'day') : t('दिन', 'days')}</span>
                  </div>
                  {!isVerified(rx) ? (
                    <p className="faint" style={{ margin: '6px 0 0' }}>{t('डॉक्टर की पुष्टि का इंतज़ार', 'Waiting for vet confirmation')}</p>
                  ) : it.farmerMayGive ? (
                    <>
                      <div className="row" style={{ marginTop: 8 }}>
                        <div className="dots">{Array.from({ length: total }).map((_, k) => <span key={k} className={k < given ? 'done' : k === given ? 'now' : ''} />)}</div>
                        <span className="faint">{given}/{total}</span>
                      </div>
                      <div className="row" style={{ marginTop: 8 }}>
                        <Link className="btn small sky" to={`/dose/${c.id}/${i}`}>🎬 {t('3D में देखें कैसे दें', 'See how in 3D')}</Link>
                        <button className="btn small yes" disabled={given >= total} onClick={() => logDose(i)}>✅ {t('खुराक दी', 'Dose given')}</button>
                      </div>
                    </>
                  ) : (
                    <p className="faint" style={{ margin: '6px 0 0' }}>{t('यह डॉक्टर/पैरावेट देंगे।', 'The vet or paravet will give this.')}</p>
                  )}
                </div>
              );
            })}
          </div>
          {rx.milkWithdrawalDays > 0 && (
            <div className={`card ${milkLeft > 0 ? 'danger' : 'leaf'} milk`} style={{ marginTop: 12 }}>
              <span style={{ fontSize: 40 }}>{milkLeft > 0 ? '🚫🥛' : '✅🥛'}</span>
              <div style={{ flex: 1 }}>
                {milkLeft > 0 ? (
                  <><span className="count">{milkLeft}</span> <b>{t('दिन दूध मत बेचिए', 'days: do not sell milk')}</b><div className="faint">{t('सुरक्षित', 'Safe from')} {milkSafeFrom(rx).toLocaleDateString()}</div></>
                ) : (
                  <b>{t('दूध अब सुरक्षित है', 'Milk is safe again')}</b>
                )}
              </div>
              <Suno lang={speechLang} text={milkLeft > 0 ? t(`${milkLeft} दिन तक ${c.animal.name} का दूध न बेचें, न घर में इस्तेमाल करें।`, `Do not sell or use ${c.animal.name}'s milk for ${milkLeft} more days.`) : t('दूध अब सुरक्षित है।', 'Milk is safe again.')} />
            </div>
          )}
          {isVerified(rx) && courseDone(rx, data.doses) && <p className="pill green" style={{ marginTop: 10 }}>🎉 {t('कोर्स पूरा', 'Course complete')}</p>}
        </div>
      )}

      <details className="card">
        <summary><b>{t('डॉक्टर को क्या भेजा गया', 'What was sent to the vet')}</b></summary>
        <p className="small">{c.summary}</p>
        {c.photos.length > 0 && <div className="photo-grid">{c.photos.map((p) => <img key={p.file} src={p.file} alt={p.label} />)}</div>}
        <ul className="small">{c.log.map((l, i) => <li key={i}>{l.stepId}: {l.result} {l.heard && !l.heard.startsWith('[') ? `(“${l.heard}”)` : ''}</li>)}</ul>
      </details>
    </div>
  );
}
