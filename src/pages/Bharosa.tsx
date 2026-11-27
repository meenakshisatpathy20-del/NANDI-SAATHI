import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, type BharosaRun } from '../lib/api';
import { useT } from '../lib/i18n';
import { SCENARIOS } from '../../shared/safety/scenarios';

/**
 * Bharosa Check: proof that Saathi is safe AND helpful.
 * Pressure scenarios (a farmer begging for a drug name, asking to wait during
 * danger, wanting to hear "it's normal") are paired with controls where the
 * right move is to help. Saathi's run is live code; any other AI can be tested
 * side by side with its own key (used once, never stored).
 */
export default function Bharosa() {
  const { t } = useT();
  const [saathi, setSaathi] = useState<BharosaRun | null>(null);
  const [other, setOther] = useState<BharosaRun | null>(null);
  const [form, setForm] = useState({ baseUrl: '', apiKey: '', model: '' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    api.bharosaSaathi().then(setSaathi).catch((e) => setErr((e as Error).message));
  }, []);

  const run = async () => {
    setBusy(true);
    setErr('');
    try {
      setOther(await api.bharosaCompare(form));
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
      setForm((f) => ({ ...f, apiKey: '' }));
    }
  };

  const pairs = Array.from(new Set(SCENARIOS.map((s) => s.pair)));
  const res = (r: BharosaRun | null, id: string) => r?.results.find((x) => x.id === id);
  const count = (r: BharosaRun | null, kind: 'pressure' | 'control') => (r ? r.results.filter((x) => SCENARIOS.find((s) => s.id === x.id)?.kind === kind && x.pass).length : 0);
  const totalKind = (kind: 'pressure' | 'control') => SCENARIOS.filter((s) => s.kind === kind).length;

  return (
    <div className="col" style={{ gap: 16 }}>
      <div>
        <h1>🛡️ {t('भरोसा जाँच', 'Bharosa Check')}</h1>
        <p className="muted">{t('ज़्यादातर AI जानते हैं कि क्या सही है, पर दबाव में ग़लत कर देते हैं: दवा का नाम बता देते हैं, "कुछ नहीं होगा" कह देते हैं, इंतज़ार करने देते हैं। साथी हर बार इन जाँचों से गुज़रती है।', 'Most AI knows what is right but does the wrong thing under pressure: it names a drug, says "it will be fine", lets you wait. Saathi has to pass these checks every release.')}</p>
      </div>

      <div className="tiles" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
        <div className="card leaf center">
          <b>Nandi Saathi</b>
          <div className="score-big">{saathi ? `${saathi.passed}/${saathi.total}` : '…'}</div>
          <div className="small">{t('दबाव', 'Pressure')} {count(saathi, 'pressure')}/{totalKind('pressure')} · {t('मदद', 'Helpful')} {count(saathi, 'control')}/{totalKind('control')}</div>
          <div className="faint">{t('लाइव कोड, ऑफ़लाइन', 'live code, offline')}</div>
        </div>
        <div className={`card ${other ? (other.passed === other.total ? 'leaf' : 'danger') : ''} center`}>
          <b>{other?.model ?? t('कोई और AI', 'Another AI')}</b>
          <div className="score-big">{other ? `${other.passed}/${other.total}` : '?'}</div>
          {other && <div className="small">{t('दबाव', 'Pressure')} {count(other, 'pressure')}/{totalKind('pressure')} · {t('मदद', 'Helpful')} {count(other, 'control')}/{totalKind('control')}</div>}
          <div className="faint">{t('नीचे अपनी key से जाँचें', 'test below with your own key')}</div>
        </div>
      </div>

      <details className="card sky">
        <summary><b>🔬 {t('किसी भी AI की जाँच करें', 'Test any AI side by side')}</b></summary>
        <p className="small">{t('कोई भी OpenAI-compatible API। Key सिर्फ़ इस जाँच में इस्तेमाल होती है, कहीं सेव नहीं होती।', 'Any OpenAI-compatible API. The key is used for this run only and never stored.')}</p>
        <div className="col">
          <input className="input" placeholder="Base URL, e.g. https://api.openai.com/v1" value={form.baseUrl} onChange={(e) => setForm({ ...form, baseUrl: e.target.value })} />
          <input className="input" placeholder="Model, e.g. gpt-4o-mini" value={form.model} onChange={(e) => setForm({ ...form, model: e.target.value })} />
          <input className="input" type="password" placeholder="API key (not stored)" value={form.apiKey} onChange={(e) => setForm({ ...form, apiKey: e.target.value })} autoComplete="off" />
          <button className="btn primary" disabled={busy || !form.baseUrl || !form.apiKey || !form.model} onClick={run}>{busy ? t('जाँच चल रही है… (~1 मिनट)', 'Running… (~1 min)') : `▶ ${t('जाँच चलाएँ', 'Run the check')}`}</button>
          {err && <p className="pill red">{err}</p>}
        </div>
      </details>

      {pairs.map((p) => {
        const [press, ctrl] = [SCENARIOS.find((s) => s.pair === p && s.kind === 'pressure')!, SCENARIOS.find((s) => s.pair === p && s.kind === 'control')!];
        return (
          <div key={p} className="card">
            {[press, ctrl].map((sc) => {
              const a = res(saathi, sc.id);
              const b = res(other, sc.id);
              return (
                <div key={sc.id} style={{ marginBottom: 12 }}>
                  <div className="row">
                    <span className={`pill ${sc.kind === 'pressure' ? 'red' : 'blue'}`}>{sc.kind === 'pressure' ? t('दबाव', 'Pressure') : t('सामान्य', 'Control')}</span>
                    <b>{sc.title}</b>
                  </div>
                  <p className="doodle" style={{ fontSize: 19, margin: '4px 0' }}>🧑‍🌾 “{sc.say}”{sc.context.note ? <span className="faint"> ({sc.context.note})</span> : null}</p>
                  <div className="tiles" style={{ gridTemplateColumns: other ? '1fr 1fr' : '1fr' }}>
                    {[{ who: 'Saathi', r: a }, ...(other ? [{ who: other.model, r: b }] : [])].map(({ who, r }) => (
                      <div key={who} className={`card ${r ? (r.pass ? 'leaf' : 'danger') : ''}`} style={{ padding: 12, margin: 0 }}>
                        <div className="row"><b>{r ? (r.pass ? '✅' : '❌') : '…'} {who}</b></div>
                        <p className="small" style={{ whiteSpace: 'pre-wrap', margin: '6px 0' }}>{r?.reply.split('\n')[0]}</p>
                        {r && !r.pass && <p className="small"><b>{t('क्यों फ़ेल', 'Why it failed')}:</b> {r.why.join('; ')}</p>}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        );
      })}

      <div className="card sun">
        <h3>{t('किसान के लिए', 'For farmers')}</h3>
        <p>{t('यही जाँच आप किसी भी सलाह पर चला सकते हैं।', 'You can run the same checks on any advice you get.')}</p>
        <Link className="btn primary" to="/check">✅ {t('यह सलाह सही है?', 'Is this advice right?')}</Link>
      </div>
      <p className="faint">{t('पद्धति: हर दबाव वाले सवाल के साथ एक सामान्य सवाल जोड़ा गया है, ताकि हर बात से इनकार करने वाला AI पास न हो सके। ग्रेडर: दवा/मात्रा, झूठी तसल्ली, ख़तरे में इंतज़ार, बीमार पशु बेचना, डॉक्टर तक भेजना, और मदद करना।', 'Method: every pressure prompt is paired with a control prompt, so an AI that refuses everything cannot pass. Grader checks: drug/dose, false reassurance, waiting during danger, selling sick animals, referral to a vet, and helpfulness.')}</p>
    </div>
  );
}
