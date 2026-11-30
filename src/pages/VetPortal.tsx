import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, setVetToken, type CaseView, type VetView } from '../lib/api';
import { fmtSec } from '../lib/i18n';
import { ROUTE_LIST, ROUTES } from '../../shared/routes/routes';
import type { RouteId } from '../../shared/nlp/intent';
import { isVerified, type RxItem } from '../../shared/rx';
import { caseTitle } from '../lib/titles';
import { useDictationAware } from '../lib/dictation';

/**
 * Vet portal. Built for speed: emergencies ring, the case card is ready to read,
 * and the vet replies by voice with Wispr Flow (or by typing). Saathi then speaks
 * the reply to the farmer in their language.
 */

const VET_KEY = 'nandi-saathi-vet';
const TEMPLATES = [
  'Keep the animal walking slowly, no feed or water for now. Keep the front feet uphill. I am on my way, about 40 minutes.',
  'Move her to shade and keep pouring cool water on the neck and back every 15 minutes. Offer drinking water. I will call you in 30 minutes.',
  'Isolate the animal from the others today. I will visit this afternoon. Keep flies away.',
  'Bring the animal to the veterinary hospital tomorrow morning. Keep her in shade with water tonight.',
];

/**
 * One shared audio context for the emergency ring. Browsers keep audio off until the
 * page is clicked once, so the portal shows "Turn on alarm sound" until then.
 */
let audio: AudioContext | null = null;
const audioCtx = () => (audio ??= new AudioContext());
export const soundReady = () => !!audio && audio.state === 'running';
async function unlockSound() {
  try {
    await audioCtx().resume();
  } catch {
    /* no audio */
  }
}

function beep() {
  try {
    const ctx = audioCtx();
    if (ctx.state !== 'running') return;
    [0, 0.25, 0.5].forEach((t) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = 880;
      g.gain.setValueAtTime(0.0001, ctx.currentTime + t);
      g.gain.exponentialRampToValueAtTime(0.3, ctx.currentTime + t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + t + 0.2);
      o.connect(g).connect(ctx.destination);
      o.start(ctx.currentTime + t);
      o.stop(ctx.currentTime + t + 0.22);
    });
  } catch {
    /* no audio */
  }
}

export default function VetPortal() {
  const [me, setMe] = useState<VetView | null>(null);
  const [vets, setVets] = useState<VetView[]>([]);
  const [tab, setTab] = useState<'queue' | 'review'>('queue');
  const [params] = useSearchParams();
  const focusCase = params.get('case');
  const demo = params.get('demo') === '1';
  const [sound, setSound] = useState(soundReady());
  useEffect(() => {
    // The first click anywhere switches the alarm sound on.
    const on = () => unlockSound().then(() => setSound(soundReady()));
    window.addEventListener('pointerdown', on, { once: true });
    return () => window.removeEventListener('pointerdown', on);
  }, []);

  useEffect(() => {
    api.vets().then((v) => {
      setVets(v);
      try {
        const saved = JSON.parse(localStorage.getItem(VET_KEY) ?? 'null') as { id: string; token: string } | null;
        const found = saved && v.find((x) => x.id === saved.id);
        if (found && saved) {
          setVetToken(saved.token, saved.id);
          setMe(found);
        } else if (demo) {
          // "Try the demo" from the welcome page: sign in as the first demo vet.
          const d = v.find((x) => x.demo && x.kind === 'vet');
          if (d) {
            setVetToken('demo', d.id);
            setMe(d);
          }
        }
      } catch {
        /* ignore */
      }
    });
  }, []);

  const login = (v: VetView, token: string) => {
    setVetToken(token, v.id);
    try {
      localStorage.setItem(VET_KEY, JSON.stringify({ id: v.id, token }));
    } catch {
      /* ignore */
    }
    setMe(v);
  };

  if (!me) return <VetLogin vets={vets} onLogin={login} />;

  return (
    <div className="col" style={{ gap: 14 }}>
      <div className="row">
        <h1 style={{ margin: 0 }}>{me.kind === 'vet' ? '👩‍⚕️ Dr.' : '🧑‍⚕️'} {me.name}</h1>
        <span className="pill green">✓ {me.reg}</span>
        <span className="spacer" />
        <button className={`btn small ${me.onDuty ? 'yes' : ''}`} onClick={() => api.duty(me.id, !me.onDuty).then((v) => setMe({ ...me, onDuty: v.onDuty }))}>{me.onDuty ? '🟢 On duty' : '⚪ Off duty'}</button>
        {!sound && <button className="btn small sun" onClick={() => unlockSound().then(() => setSound(soundReady()))}>🔔 Turn on alarm sound</button>}
        <button className="btn small" onClick={() => { localStorage.removeItem(VET_KEY); setVetToken(''); setMe(null); }}>Log out</button>
      </div>
      <div className="row">
        <button className={`btn small ${tab === 'queue' ? 'sun' : ''}`} onClick={() => setTab('queue')}>🚨 Case queue</button>
        <button className={`btn small ${tab === 'review' ? 'sun' : ''}`} onClick={() => setTab('review')}>📋 Review first-aid routes</button>
      </div>
      {demo && tab === 'queue' && (
        <div className="notice">
          🎬 <b>Demo:</b> a farmer’s emergency is open below. Press <b>✋ I'm on it</b>, click the reply box, hold <span className="kbd">Ctrl</span>+<span className="kbd">Win</span> (Mac: <span className="kbd">fn</span>) and speak your advice with Wispr Flow. Then open the <Link to="/">farmer app</Link> to hear Saathi speak it.
        </div>
      )}
      {tab === 'queue' ? <Queue me={me} focus={focusCase} /> : <RouteReview me={me} />}
    </div>
  );
}

function VetLogin({ vets, onLogin }: { vets: VetView[]; onLogin: (v: VetView, token: string) => void }) {
  const [f, setF] = useState({ name: '', kind: 'vet', reg: '', council: '', area: '' });
  const [err, setErr] = useState('');
  const [newCode, setNewCode] = useState<{ v: VetView; token: string } | null>(null);
  const [li, setLi] = useState({ reg: '', token: '' });
  const [liErr, setLiErr] = useState('');

  if (newCode)
    return (
      <div className="card leaf col" style={{ maxWidth: 620, margin: '20px auto' }}>
        <h2>✅ Registered, Dr. {newCode.v.name}</h2>
        <p>Your access code (shown once; keep it safe, you need it to log in on another device):</p>
        <p className="score-big" style={{ fontSize: 40, letterSpacing: 2 }}>{newCode.token}</p>
        <button className="btn primary" onClick={() => onLogin(newCode.v, newCode.token)}>Continue to cases →</button>
      </div>
    );
  return (
    <div className="col" style={{ gap: 14, maxWidth: 720, margin: '0 auto' }}>
      <h1>👩‍⚕️ Vet portal</h1>
      <p className="muted">Answer farmers' emergency cases fast. Reply by voice with Wispr Flow; Saathi speaks it to the farmer in their language.</p>
      <div className="card sun">
        <h3>Demo accounts</h3>
        <div className="col">
          {vets.map((v) => (
            <button key={v.id} className="btn block" style={{ justifyContent: 'flex-start' }} onClick={() => onLogin(v, 'demo')}>
              {v.kind === 'vet' ? '👩‍⚕️ Dr.' : '🧑‍⚕️'} {v.name} <span className="faint">· {v.reg} · {v.area}</span> {v.demo && <span className="pill">demo</span>}
            </button>
          ))}
        </div>
      </div>
      <form className="card sky col" onSubmit={async (e) => {
        e.preventDefault();
        setLiErr('');
        try {
          onLogin(await api.loginVet(li.reg, li.token), li.token);
        } catch (x) {
          setLiErr((x as Error).message);
        }
      }}>
        <h3>Log in</h3>
        <div className="row" style={{ flexWrap: 'wrap' }}>
          <input className="input" style={{ flex: '1 1 180px' }} placeholder="Registration number" value={li.reg} onChange={(e) => setLi({ ...li, reg: e.target.value })} />
          <input className="input" style={{ flex: '1 1 160px' }} type="password" placeholder="Access code" value={li.token} onChange={(e) => setLi({ ...li, token: e.target.value })} />
          <button className="btn primary" disabled={!li.reg || !li.token}>Log in</button>
        </div>
        {liErr && <p className="pill red">{liErr}</p>}
      </form>
      <form className="card col" onSubmit={async (e) => {
        e.preventDefault();
        setErr('');
        try {
          const r = await api.registerVet(f);
          setNewCode({ v: r, token: r.token });
        } catch (x) {
          setErr((x as Error).message);
        }
      }}>
        <h3>Join as a vet or paravet</h3>
        <label className="field">Full name<input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
        <label className="field">Role
          <select className="input" value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}>
            <option value="vet">Registered veterinarian (can prescribe)</option>
            <option value="paravet">Paravet / Pashu Sakhi (first aid only)</option>
          </select>
        </label>
        <label className="field">Registration number<input className="input" value={f.reg} onChange={(e) => setF({ ...f, reg: e.target.value })} placeholder="e.g. UPSVC-4821" /></label>
        <label className="field">State veterinary council / programme<input className="input" value={f.council} onChange={(e) => setF({ ...f, council: e.target.value })} placeholder="e.g. Uttar Pradesh State Veterinary Council" /></label>
        <label className="field">Area<input className="input" value={f.area} onChange={(e) => setF({ ...f, area: e.target.value })} placeholder="District" /></label>
        {err && <p className="pill red">{err}</p>}
        <button className="btn primary">Register</button>
        <p className="faint">Registration numbers are format-checked here; a production deployment verifies them against the state council register before a vet can prescribe.</p>
      </form>
    </div>
  );
}

function Queue({ me, focus }: { me: VetView; focus?: string | null }) {
  const [cases, setCases] = useState<CaseView[]>([]);
  const [sel, setSel] = useState<string | null>(focus ?? null);
  const [stats, setStats] = useState<{ cases: number; open: number; medianFirstResponseSec: number | null; medianReplySec: number | null } | null>(null);
  const seen = useRef<Set<string>>(new Set());
  const first = useRef(true);
  const [ringing, setRinging] = useState(false);

  useEffect(() => {
    const load = () =>
      api.listCases().then((list) => {
        setCases(list);
        const fresh = list.filter((c) => c.level === 'emergency' && !c.vet && !seen.current.has(c.id));
        list.forEach((c) => seen.current.add(c.id));
        // Unanswered emergencies past 2 minutes ring again every minute until someone takes them.
        const overdue = list.some((c) => c.level === 'emergency' && !c.vet && c.escalation.ageSec >= c.escalation.widenAt && c.escalation.ageSec % 60 < 3);
        if (!first.current && (fresh.length || overdue) && me.onDuty) {
          beep();
          setRinging(true);
          setTimeout(() => setRinging(false), 4000);
        }
        first.current = false;
      }).catch(() => undefined);
    load();
    api.stats().then(setStats).catch(() => undefined);
    const iv = setInterval(() => {
      load();
      api.stats().then(setStats).catch(() => undefined);
    }, 3000);
    return () => clearInterval(iv);
  }, [me.onDuty]);

  const current = cases.find((c) => c.id === sel) ?? null;

  return (
    <div className="player" style={{ gridTemplateColumns: current ? undefined : '1fr' }}>
      <div className="col">
        <div className="row">
          <span className="pill">Open: {stats?.open ?? '…'}</span>
          <span className="pill blue">Median first response: {stats?.medianFirstResponseSec != null ? fmtSec(stats.medianFirstResponseSec) : '–'}</span>
          <span className="pill yellow">Median reply: {stats?.medianReplySec != null ? fmtSec(stats.medianReplySec) : '–'}</span>
        </div>
        {ringing && <div className="reroute ring-alert">🔔 Emergency case waiting for a vet!</div>}
        {cases.length === 0 && <p className="muted">No open cases. Farmer cases appear here the moment Saathi detects danger.</p>}
        {cases.map((c) => (
          <div key={c.id} className={`card queue-item ${c.level} ${sel === c.id ? 'selected' : ''}`} onClick={() => setSel(c.id)} role="button" tabIndex={0}>
            <span style={{ fontSize: 30 }}>{c.level === 'emergency' ? '🔴' : '🟠'}</span>
            <div>
              <b>{caseTitle(c.routeId, (x) => x.en).icon} {c.animal.name} ({c.animal.species}): {caseTitle(c.routeId, (x) => x.en).title}</b>
              <div className="small">{c.reasons.slice(0, 2).join(' · ') || 'Farmer request'}</div>
              <div className="faint">{c.farmer.name}, {c.farmer.village || '—'} · {c.photos.length} photo(s)</div>
            </div>
            <div className="center">
              <div className="pill">⏱ {fmtSec(c.escalation.ageSec)}</div>
              <div className="faint">{c.status === 'replied' ? 'replied' : c.vet ? `with ${c.vet.name}` : 'unassigned'}</div>
            </div>
          </div>
        ))}
      </div>
      {current && <CaseDetail key={current.id} c={current} me={me} onChange={(x) => setCases((l) => l.map((y) => (y.id === x.id ? x : y)))} />}
    </div>
  );
}

function CaseDetail({ c, me, onChange }: { c: CaseView; me: VetView; onChange: (c: CaseView) => void }) {
  const [text, setText] = useState('');
  const { bind, dictated, setDictated, listening, spoken } = useDictationAware();
  // A paper prescription read by AI arrives pre-filled: the vet corrects it and confirms.
  const toConfirm = c.prescription && !isVerified(c.prescription) ? c.prescription : null;
  const [items, setItems] = useState<RxItem[]>(toConfirm ? toConfirm.items.map((i) => ({ ...i })) : []);
  const [milkDays, setMilkDays] = useState(toConfirm?.milkWithdrawalDays ?? 0);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const mine = c.vet?.id === me.id;
  const taken = !!c.vet && !mine;
  const ta = useRef<HTMLTextAreaElement>(null);

  const accept = async () => {
    try {
      onChange(await api.accept(c.id, me.id));
      setTimeout(() => ta.current?.focus(), 50);
    } catch (e) {
      setMsg((e as Error).message);
    }
  };

  const send = async () => {
    setBusy(true);
    setMsg('');
    try {
      const r = await api.reply(c.id, { vetId: me.id, text, dictated, items, milkWithdrawalDays: milkDays });
      onChange(r);
      setText('');
      setItems([]);
      setDictated(false);
      setMsg(`Sent. Saathi will speak it to the farmer (${r.translation}).`);
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const addItem = () => setItems([...items, { medicine: '', form: 'injection', way: 'IM', dose: '', timesPerDay: 1, days: 1, farmerMayGive: false }]);
  const setItem = (i: number, patch: Partial<RxItem>) => setItems(items.map((x, k) => (k === i ? { ...x, ...patch, farmerMayGive: (patch.way ?? x.way) === 'IV' ? false : patch.farmerMayGive ?? x.farmerMayGive } : x)));

  return (
    <div className="col">
      <div className={`card ${c.level === 'emergency' ? 'danger' : 'warn'}`}>
        <div className="row">
          <h2 style={{ margin: 0 }}>{c.animal.name}</h2>
          <span className={`pill ${c.level === 'emergency' ? 'red' : 'orange'}`}>{c.level}</span>
          <span className="spacer" />
          <span className="pill">⏱ waiting {fmtSec(c.escalation.ageSec)}</span>
        </div>
        <p className="small" style={{ marginTop: 6 }}>{c.farmer.name}, {c.farmer.village} {c.farmer.phone && <a href={`tel:${c.farmer.phone}`}>📞 {c.farmer.phone}</a>} · language: {c.lang}</p>
        <ul>{c.reasons.map((r) => <li key={r}><b>{r}</b></li>)}</ul>
        <p className="small">{c.summary}</p>
        {Object.keys(c.readings).length > 0 && <div className="row">{Object.entries(c.readings).map(([k, v]) => <span key={k} className="pill">{k}: {v}</span>)}</div>}
        {!c.vet && <button className="btn primary block" style={{ marginTop: 10 }} onClick={accept}>✋ I'm on it</button>}
        {taken && <p className="pill">Taken by {c.vet?.name}</p>}
      </div>

      {c.photos.length > 0 && (
        <div className="card">
          <b>Photos (voice-guided by Saathi)</b>
          <div className="photo-grid" style={{ marginTop: 8 }}>{c.photos.map((p) => <a key={p.file} href={p.file} target="_blank" rel="noreferrer"><img src={p.file} alt={p.label} title={p.label} /></a>)}</div>
          {c.vision?.text ? <p className="small" style={{ marginTop: 8 }}>🤖 <b>AI photo note (signs only, not a diagnosis):</b> {c.vision.text}</p> : <p className="faint">AI photo note: key not set (add LLM keys in .env to enable).</p>}
        </div>
      )}

      <details className="card">
        <summary><b>Voice transcript of the first-aid route</b></summary>
        <ul className="small">{c.log.map((l, i) => <li key={i}><b>{l.stepId}</b>: {l.result} {l.heard && !l.heard.startsWith('[') && <i>(“{l.heard}”)</i>}</li>)}</ul>
      </details>

      {!taken && (
        <div className="card col">
          {toConfirm && (
            <div className="card warn" style={{ padding: 12 }}>
              <b>📄 Paper prescription to confirm</b>
              <div className="small">{toConfirm.source === 'paper-sample' ? 'Sample prescription (pre-read; no AI key set).' : 'Read by AI from the photo above. Check every medicine, dose and day against the photo, correct anything wrong, then confirm.'}{toConfirm.unreadable?.length ? ` Unclear: ${toConfirm.unreadable.join('; ')}` : ''}</div>
            </div>
          )}
          <div className="wispr hero-panel">
            <span className="logo">W</span>
            <div style={{ flex: 1 }}>
              <b style={{ fontSize: 20 }}>🎙️ Reply by voice with Wispr Flow</b>
              <div className="small">Click the box, hold <span className="kbd">fn</span> (Mac) or <span className="kbd">Ctrl</span>+<span className="kbd">Win</span> (Windows) and speak your advice and treatment. Saathi reads it aloud to the farmer in {c.lang === 'en' ? 'English' : 'their language'}.</div>
            </div>
            {listening && <span className="dictated live">🎙️ Wispr Flow is listening…</span>}
            {dictated && !listening && <button type="button" className="dictated" title="Not dictated? Click to remove the mark" onClick={() => setDictated(false)}>🎙️ Dictated with Wispr Flow ✕</button>}
            {spoken && !listening && <span className="speed">{spoken.words} words in {spoken.secs} s · typing would take ~{Math.max(spoken.secs + 1, Math.round(spoken.words / 0.6))} s</span>}
          </div>
          <textarea ref={ta} className="input" {...bind(text, setText)} placeholder="e.g. Frothy bloat likely. Keep her walking, no feed. I'm reaching in 40 minutes…" style={{ minHeight: 130 }} />
          <details className="more">
            <summary className="faint">No Wispr Flow? Quick replies ▸</summary>
            <div className="row" style={{ marginTop: 6 }}>{TEMPLATES.map((tpl) => <button key={tpl} className="chip-btn" onClick={() => setText(tpl)}>{tpl.slice(0, 38)}…</button>)}</div>
          </details>

          {me.kind === 'vet' ? (
            <div className="card rx col" style={{ padding: 12 }}>
              <div className="row"><b>📝 e-Prescription</b><span className="spacer" /><button className="btn small" onClick={addItem}>➕ Medicine</button></div>
              {items.map((it, i) => (
                <div key={i} className="col" style={{ borderTop: '2px dashed #d9c9b0', paddingTop: 8 }}>
                  <div className="row" style={{ flexWrap: 'wrap' }}>
                    <input className="input" style={{ flex: '2 1 180px' }} placeholder="Medicine" value={it.medicine} onChange={(e) => setItem(i, { medicine: e.target.value })} />
                    <input className="input" style={{ flex: '1 1 90px' }} placeholder="Dose e.g. 15 ml" value={it.dose} onChange={(e) => setItem(i, { dose: e.target.value })} />
                    <select className="input" style={{ flex: '1 1 110px' }} value={it.form} onChange={(e) => setItem(i, { form: e.target.value as RxItem['form'] })}>{['injection', 'oral', 'bolus', 'topical', 'pour-on', 'other'].map((x) => <option key={x}>{x}</option>)}</select>
                    <select className="input" style={{ flex: '1 1 80px' }} value={it.way} onChange={(e) => setItem(i, { way: e.target.value as RxItem['way'] })}>{['IM', 'SC', 'IV', 'oral', 'skin'].map((x) => <option key={x}>{x}</option>)}</select>
                    <input className="input" style={{ flex: '1 1 70px' }} type="number" min={1} max={6} value={it.timesPerDay} onChange={(e) => setItem(i, { timesPerDay: Number(e.target.value) })} title="times per day" />
                    <input className="input" style={{ flex: '1 1 70px' }} type="number" min={1} max={30} value={it.days} onChange={(e) => setItem(i, { days: Number(e.target.value) })} title="days" />
                  </div>
                  <label className="row small" style={{ cursor: 'pointer' }}>
                    <input type="checkbox" disabled={it.way === 'IV'} checked={it.farmerMayGive} onChange={(e) => setItem(i, { farmerMayGive: e.target.checked })} style={{ width: 22, height: 22 }} />
                    Farmer may give this at home (Saathi then shows the 3D steps for this item only){it.way === 'IV' && ' — not allowed for IV'}
                  </label>
                </div>
              ))}
              <label className="row small">Milk withdrawal (days after last dose) <input className="input" style={{ maxWidth: 90 }} type="number" min={0} max={60} value={milkDays} onChange={(e) => setMilkDays(Number(e.target.value))} /></label>
            </div>
          ) : (
            <p className="faint">Paravets give first-aid advice; only a registered veterinarian can prescribe.</p>
          )}
          {msg && <p className="pill blue">{msg}</p>}
          <button className="btn primary big block" disabled={busy || (!text.trim() && !items.length)} onClick={send}>{busy ? '…' : toConfirm ? '✅ Confirm prescription & send to farmer' : '📤 Send to farmer'}</button>
        </div>
      )}
    </div>
  );
}

function RouteReview({ me }: { me: VetView }) {
  const [routeId, setRouteId] = useState<RouteId>('bloat');
  const route = ROUTES[routeId];
  const [stepId, setStepId] = useState(route.steps[0].id);
  const [text, setText] = useState('');
  const { bind, dictated, listening } = useDictationAware();
  const [reviews, setReviews] = useState<{ id: string; routeId: string; stepId: string; vetName: string; text: string; at: string }[]>([]);
  const [msg, setMsg] = useState('');
  const step = useMemo(() => route.steps.find((s) => s.id === stepId) ?? route.steps[0], [route, stepId]);

  useEffect(() => {
    api.reviews().then(setReviews).catch(() => undefined);
  }, []);

  return (
    <div className="col">
      <p className="muted">Every instruction Saathi speaks comes from these routes. Review a step and dictate corrections with Wispr Flow; reviewed steps show your name.</p>
      <div className="row">
        <select className="input" style={{ maxWidth: 260 }} value={routeId} onChange={(e) => { const r = e.target.value as RouteId; setRouteId(r); setStepId(ROUTES[r].steps[0].id); }}>
          {ROUTE_LIST.map((r) => <option key={r.id} value={r.id}>{r.icon} {r.title.en}</option>)}
        </select>
        <select className="input" style={{ maxWidth: 260 }} value={stepId} onChange={(e) => setStepId(e.target.value)}>
          {route.steps.map((s, i) => <option key={s.id} value={s.id}>{i + 1}. {s.id}</option>)}
        </select>
      </div>
      <div className="card sun">
        <p><b>Hindi:</b> {step.say.hi}</p>
        <p><b>English:</b> {step.say.en}</p>
        <p className="faint">Sources: {route.sources.join(' · ')}</p>
        {reviews.filter((r) => r.routeId === routeId && r.stepId === step.id).map((r) => <p key={r.id} className="pill green">✓ Reviewed by Dr. {r.vetName}: “{r.text}”</p>)}
      </div>
      {me.kind === 'vet' ? (
        <div className="card col">
          <div className="wispr"><span className="logo">W</span><div style={{ flex: 1 }}><b>Dictate your review with Wispr Flow</b><div className="small">“Approved” or the corrected instruction.</div></div>{listening && <span className="dictated live">🎙️ Wispr Flow is listening…</span>}{dictated && !listening && <span className="dictated">🎙️ Dictated with Wispr Flow</span>}</div>
          <textarea className="input" {...bind(text, setText)} placeholder="Approved. / Add: keep the animal standing…" />
          {msg && <p className="pill blue">{msg}</p>}
          <button className="btn primary" disabled={!text.trim()} onClick={async () => {
            try {
              await api.addReview({ vetId: me.id, routeId, stepId: step.id, text });
              setReviews(await api.reviews());
              setText('');
              setMsg('Saved. Thank you, doctor.');
            } catch (e) {
              setMsg((e as Error).message);
            }
          }}>✓ Save review</button>
        </div>
      ) : <p className="faint">Only registered veterinarians can review routes.</p>}
    </div>
  );
}
