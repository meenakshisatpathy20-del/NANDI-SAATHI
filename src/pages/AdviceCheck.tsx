import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useT } from '../lib/i18n';
import { listen, speak, recognitionSupported } from '../lib/speech';
import { api } from '../lib/api';
import { checkAdvice, verdictSpeech, type AdviceResult } from '../../shared/safety/advice';
import { Suno } from '../components/Suno';

const EXAMPLES = [
  'दुकानदार ने कहा डाइक्लोफेनाक का इंजेक्शन लगा दो',
  'Afara hai to mitti ka tel pila do',
  'Garmi mein chhaon aur thanda paani do',
  'Bimaar gaay ko mele mein bech do',
  'Enrofloxacin 15 ml laga do bina doctor ke',
];

/** "Yeh salaah sahi hai?" Check advice from a shop, a neighbour, WhatsApp or a chatbot. */
export default function AdviceCheck() {
  const { t, lang, ui, speechLang } = useT();
  const nav = useNavigate();
  const [text, setText] = useState('');
  const [danger, setDanger] = useState(false);
  const [result, setResult] = useState<AdviceResult | null>(null);
  const [listening, setListening] = useState(false);

  const check = async (x = text) => {
    if (!x.trim()) return;
    // Bengali, Telugu, Tamil, Gujarati, Kannada, Malayalam, Odia (and Marathi): add an English translation for the rules.
    let src = x;
    if (/[ঀ-෿]/.test(x) || ui === 'mr') {
      const en = await api.toEnglish(x).then((r) => r.text).catch(() => null);
      if (en) src = `${x}
${en}`;
    }
    const r = checkAdvice(src, { dangerActive: danger });
    setResult(r);
    speak(verdictSpeech(r, lang), speechLang);
  };

  const mic = async () => {
    setListening(true);
    const heard = await listen({ lang: speechLang, onPartial: setText });
    setListening(false);
    if (heard) {
      setText(heard);
      check(heard);
    }
  };

  const icon = result ? { danger: '⛔', ask_vet: '⚠️', ok: '✅', unknown: '🤔' }[result.verdict] : '';

  return (
    <div className="col" style={{ gap: 16 }}>
      <div>
        <h1>✅ {t('यह सलाह सही है?', 'Is this advice right?')}</h1>
        <p className="muted">{t('दुकानदार, पड़ोसी, WhatsApp या किसी ऐप ने जो कहा, वो बोलिए या लिखिए। मैं जाँच कर बताऊँगी।', 'Say or type what a shop, neighbour, WhatsApp message or app told you. I will check it.')}</p>
      </div>

      <div className="card sun col">
        <div className="row" style={{ flexWrap: 'nowrap', alignItems: 'stretch' }}>
          <textarea className="input" value={text} onChange={(e) => setText(e.target.value)} placeholder={t('जैसे: "दुकानदार ने कहा यह इंजेक्शन लगा दो"', 'e.g. "The shopkeeper said give this injection"')} />
        </div>
        <div className="row">
          {recognitionSupported() && (
            <button className={`btn ${listening ? 'yes' : 'sun'}`} onClick={mic}>{listening ? '👂 …' : `🎤 ${t('बोलकर बताइए', 'Speak it')}`}</button>
          )}
          <button className="btn primary" onClick={() => check()}>🔍 {t('जाँचो', 'Check')}</button>
          <label className="row small" style={{ gap: 6, cursor: 'pointer' }}>
            <input type="checkbox" checked={danger} onChange={(e) => setDanger(e.target.checked)} style={{ width: 22, height: 22 }} />
            {t('पशु अभी बहुत बीमार है', 'Animal is very sick right now')}
          </label>
        </div>
        <div className="wispr small">
          <span className="logo">W</span>
          <span>{t('कंप्यूटर/फ़ोन पर', 'On a computer or phone,')} <b>Wispr Flow</b> {t('से बोलकर लिख सकते हैं:', 'lets you dictate into this box:')} <span className="kbd">fn</span> {t('दबाकर बोलिए', 'hold and speak')}</span>
        </div>
      </div>

      {result && (
        <div className={`verdict ${result.verdict}`} role="status">
          <div className="row">
            <span className="big" aria-hidden>{icon}</span>
            <h2 style={{ margin: 0, flex: 1 }}>{t(result.summary)}</h2>
            <Suno lang={speechLang} text={verdictSpeech(result, lang)} />
          </div>
          <ul style={{ paddingLeft: 20 }}>
            {result.findings.map((f, i) => (
              <li key={i} style={{ marginBottom: 8 }}>
                <b>{f.level === 'danger' ? '⛔' : f.level === 'ask_vet' ? '⚠️' : '✅'} {t(f.reason)}</b>
                {f.source && <div className="faint">{t('स्रोत', 'Source')}: {f.source}</div>}
              </li>
            ))}
          </ul>
          {(result.verdict === 'danger' || result.verdict === 'ask_vet' || result.verdict === 'unknown') && (
            <div className="row">
              <button className="btn primary" onClick={() => nav('/route/triage?vet=1')}>🩺 {t('डॉक्टर से पूछें', 'Ask a vet')}</button>
              <a className="btn" href="tel:1962">📞 1962</a>
            </div>
          )}
        </div>
      )}

      <div className="card">
        <b>{t('उदाहरण आज़माइए', 'Try an example')}</b>
        <div className="row" style={{ marginTop: 8 }}>
          {EXAMPLES.map((e) => (
            <button key={e} className="chip-btn wrap" onClick={() => { setText(e); check(e); }}>{e}</button>
          ))}
        </div>
      </div>
      <p className="faint">{t('नियम: प्रतिबंधित दवाएँ (डाइक्लोफेनाक, कीटोप्रोफेन, एसिक्लोफेनाक, कोलिस्टिन), बिना डॉक्टर एंटीबायोटिक/इंजेक्शन, ख़तरनाक घरेलू नुस्खे, ख़तरे में इंतज़ार, बीमार पशु बेचना, दवा के बाद दूध बेचना।', 'Rules: banned drugs (diclofenac, ketoprofen, aceclofenac, colistin), antibiotics/injections without a vet, dangerous home remedies, waiting during danger, selling sick animals, selling milk after medicine.')}</p>
    </div>
  );
}
