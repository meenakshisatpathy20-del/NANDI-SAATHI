import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useStore, uid, COW_COLOURS } from '../state/store';
import { api } from '../lib/api';
import { CowFace } from '../components/Doodles';

/**
 * First screen for anyone who has not set up the farmer app yet (and for judges):
 * what Nandi Saathi is, the voice loop with Wispr Flow at its heart, and three doors in.
 */

const LOOP = [
  { who: '🧑‍🌾', title: 'The farmer speaks', sub: 'In their own language, hands on the animal.', say: '“மாட்டின் வயிறு இடது பக்கம் வீங்கியிருக்கு”', note: 'Tamil: “The cow’s belly is swollen on the left”' },
  { who: '🚨', title: 'Saathi spots danger', sub: 'Step-by-step voice first aid. A danger sign sends the case to every on-duty vet at once.', say: 'Bloat · breathing 48/min · emergency', note: 'Case card ready in seconds' },
  { who: '🎙️', title: 'The vet replies with Wispr Flow', sub: 'Hold Ctrl + Win, speak, release. The reply is written in seconds.', say: '', note: 'No typing on a busy day' },
  { who: '🔊', title: 'Saathi speaks it to the farmer', sub: 'Translated into the farmer’s language and read aloud. Replay any time.', say: '“அவளை மெதுவாக நடக்க வையுங்கள்…”', note: 'Tamil, spoken by Saathi' },
];
const VET_REPLY = 'Frothy bloat likely. Keep her walking slowly, no feed or water. Keep the front feet uphill. I am on my way, about 40 minutes.';

export default function Landing() {
  const { data, update } = useStore();
  const nav = useNavigate();
  const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const [step, setStep] = useState(reduced ? 2 : 0);
  const [typed, setTyped] = useState(reduced ? VET_REPLY.length : 0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  // The loop plays on its own: 1 → 2 → 3 (Wispr Flow writes the reply) → 4 → 1 …
  useEffect(() => {
    if (reduced) return;
    const ms = step === 2 ? 5200 : 2600;
    const id = setTimeout(() => setStep((s) => (s + 1) % LOOP.length), ms);
    return () => clearTimeout(id);
  }, [step, reduced]);
  useEffect(() => {
    if (reduced) return;
    if (step !== 2) {
      setTyped(step === 3 ? VET_REPLY.length : 0);
      return;
    }
    setTyped(0);
    // Wispr Flow inserts the whole sentence after the key is released: pause, then the text lands fast.
    let n = 0;
    let iv: number | undefined;
    const start = setTimeout(() => {
      iv = window.setInterval(() => {
        n = Math.min(VET_REPLY.length, n + 6);
        setTyped(n);
        if (n >= VET_REPLY.length) clearInterval(iv);
      }, 30);
    }, 1600);
    return () => {
      clearTimeout(start);
      clearInterval(iv);
    };
  }, [step, reduced]);

  /** One click: a farmer, a cow and a live emergency case, then straight to the vet's screen. */
  const demo = async () => {
    setBusy(true);
    setErr('');
    try {
      const animal = data.animals[0] ?? { id: uid(), name: 'Gauri', species: 'cow' as const, colour: COW_COLOURS[0] };
      const now = Date.now();
      const c = await api.createCase({
        routeId: 'bloat',
        level: 'emergency',
        lang: data.profile.lang || 'hi',
        farmer: { name: data.profile.name || 'Ramesh (demo)', village: data.profile.village || 'Rampur' },
        animal: { name: animal.name, species: animal.species },
        reasons: ['Left side of the belly swollen up high', 'Fast breathing (48/min)'],
        summary: 'Demo case. Bloat route: left flank swollen high, animal uneasy and not eating since morning.',
        readings: { breathsPerMin: 48, tempF: 102.6 },
        log: [
          { at: now - 90_000, stepId: 'left-swollen', heard: 'haan, baayi taraf bahut phoola hai', result: 'yes' },
          { at: now - 60_000, stepId: 'breathing', heard: 'adtalis', result: '48 per minute' },
        ],
      });
      update((d) => ({
        ...d,
        onboarded: true,
        profile: { ...d.profile, name: d.profile.name || 'Ramesh', village: d.profile.village || 'Rampur' },
        animals: d.animals.length ? d.animals : [animal],
        cases: [...d.cases, { id: c.id, animalId: animal.id, routeId: 'bloat', createdAt: c.createdAt, followUpAt: new Date(now + 2 * 3600_000).toISOString() }],
      }));
      nav(`/vet?case=${c.id}&demo=1`);
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  };

  const cur = LOOP[step];

  return (
    <div className="col landing" style={{ gap: 22 }}>
      <section className="landing-hero">
        <div>
          <p className="eyebrow">Voice first aid for cows and buffaloes · 10 Indian languages</p>
          <h1 className="landing-title">Speak. Don’t type.<br /><span>Help reaches the animal faster.</span></h1>
          <p className="lede">
            India has one vet for every 6,108 animals. Nandi Saathi guides the farmer by voice, step by step, and the vet answers by voice with <b>Wispr Flow</b>. Nobody types in an emergency.
          </p>
          <div className="row" style={{ gap: 12, marginTop: 6 }}>
            <button className="btn primary big" onClick={demo} disabled={busy}>{busy ? '⏳ Setting up…' : '▶ Try the 60-second demo'}</button>
          </div>
          {err && <p className="pill red">{err}</p>}
          <p className="faint" style={{ marginTop: 8 }}>Creates a sample emergency and opens the vet’s screen. Reply with Wispr Flow, then open the farmer app to hear it.</p>
        </div>
        <div className="hero-cow" aria-hidden><CowFace size={170} /></div>
      </section>

      <section className="card wispr-hero" aria-label="How the voice loop works">
        <div className="row" style={{ alignItems: 'center' }}>
          <span className="wispr-mark">W</span>
          <div style={{ flex: 1 }}>
            <h2 style={{ margin: 0 }}>Wispr Flow closes the loop</h2>
            <div className="small">The farmer can’t type with hands on a sick animal. The vet shouldn’t have to type either.</div>
          </div>
          <span className="pill">Speaking is about 3× faster than typing on a phone*</span>
        </div>

        <ol className="loop" aria-live="polite">
          {LOOP.map((l, i) => (
            <li key={l.title} className={i === step ? 'on' : i < step ? 'done' : ''}>
              <button type="button" onClick={() => setStep(i)} aria-current={i === step}>
                <span className="loop-ico">{l.who}</span>
                <b>{l.title}</b>
              </button>
            </li>
          ))}
        </ol>

        <div className={`loop-stage ${step === 2 ? 'vet' : ''}`}>
          <div className="small"><b>{cur.who} {cur.title}.</b> {cur.sub}</div>
          {step === 2 ? (
            <div className="fake-reply">
              <div className="row small" style={{ gap: 6 }}>
                <span className="kbd">Ctrl</span>+<span className="kbd">Win</span>
                <span className={`dictated ${typed === 0 ? 'live' : ''}`}>{typed === 0 ? '🎙️ Wispr Flow is listening…' : '🎙️ Dictated with Wispr Flow'}</span>
              </div>
              <p className="reply-text">{VET_REPLY.slice(0, typed)}<span className="caret" aria-hidden>▍</span></p>
            </div>
          ) : (
            <p className="loop-say">{cur.say}</p>
          )}
          <div className="faint">{step === 2 ? 'About 10 seconds of speaking. Typed on a phone, about 40.' : cur.note}</div>
        </div>
        <p className="faint" style={{ margin: '6px 0 0' }}>*Ruan et al., Stanford University, 2016: speech input was about 3× faster than typing on a smartphone keyboard.</p>
      </section>

      <section className="doors">
        <Link to="/onboarding" className="door card leaf">
          <span className="door-ico">🧑‍🌾</span>
          <b>I’m a farmer</b>
          <span className="small">मैं किसान हूँ · Set up in 30 seconds, by voice</span>
        </Link>
        <Link to="/vet" className="door card sky">
          <span className="door-ico">👩‍⚕️</span>
          <b>I’m a vet</b>
          <span className="small">Answer cases with Wispr Flow · demo code <span className="kbd">demo</span></span>
        </Link>
        <Link to="/bharosa" className="door card pink">
          <span className="door-ico">🛡️</span>
          <b>Bharosa Check</b>
          <span className="small">Proof Saathi never prescribes and never falsely reassures</span>
        </Link>
      </section>

      <section className="facts">
        <div><b>11</b><span>voice first-aid routes, with sources</span></div>
        <div><b>10</b><span>Indian languages, numbers checked in every translation</span></div>
        <div><b>100%</b><span>danger-word recall (release gate)</span></div>
        <div><b>0</b><span>medicines or doses ever given by Saathi</span></div>
      </section>
    </div>
  );
}
