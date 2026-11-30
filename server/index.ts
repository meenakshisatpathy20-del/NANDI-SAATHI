import express from 'express';
import multer from 'multer';
import fs from 'node:fs';
import path from 'node:path';
import dns from 'node:dns/promises';
import net from 'node:net';
import crypto from 'node:crypto';
import { db, save, newId, type Case, type Vet } from './db';
import { llmConfig, translate, describePhoto, readPrescription, chat, chatWithFallback, fallbackModels, KEY_NOT_SET } from './llm';
import { SAMPLE_PARCHI } from '../shared/parchi-sample';
import { ROUTE_LIST } from '../shared/routes/routes';
import { respond } from '../shared/safety/responder';
import { checkAdvice } from '../shared/safety/advice';
import { guard } from '../shared/safety/guard';
import { SCENARIOS, gradeReply, OUTSIDE_SYSTEM_PROMPT } from '../shared/safety/scenarios';
import type { Prescription, RxItem } from '../shared/rx';
import { LANGUAGES } from '../shared/i18n/lang';
import { dict, isExtraLang, translateUi, toEnglish } from './i18n';
import { synth, ttsLangs } from './tts';

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '2mb' }));
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'same-origin');
  next();
});

// ---------- rate limit (per IP, per minute) ----------
const hits = new Map<string, { n: number; at: number }>();
setInterval(() => {
  const old = Date.now() - 60_000;
  for (const [k, h] of hits) if (h.at < old) hits.delete(k);
}, 60_000).unref();
app.use((req, res, next) => {
  if (req.method === 'GET') return next();
  const ip = req.ip || 'x';
  const now = Date.now();
  const h = hits.get(ip);
  if (!h || now - h.at > 60_000) hits.set(ip, { n: 1, at: now });
  else if (++h.n > 120) return res.status(429).json({ error: 'Too many requests, please wait a minute' });
  next();
});

// ---------- vet access codes ----------
const sha = (x: string) => crypto.createHash('sha256').update(x).digest('hex');
/** Demo vets accept the code "demo" unless DISABLE_DEMO_VETS=1. Registered vets get a random code once. */
function authVet(req: express.Request, vetId: unknown): Vet | null {
  const v = db().vets.find((x) => x.id === vetId);
  if (!v) return null;
  const code = String(req.header('x-vet-token') ?? '');
  if (v.demo && process.env.DISABLE_DEMO_VETS !== '1' && code === 'demo') return v;
  if (v.tokenHash && code && crypto.timingSafeEqual(Buffer.from(sha(code)), Buffer.from(v.tokenHash))) return v;
  return null;
}

const IMAGE_EXT: Record<string, string> = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/gif': '.gif' };
const UPLOADS = process.env.UPLOAD_DIR || path.join(process.cwd(), 'server', 'uploads');
fs.mkdirSync(UPLOADS, { recursive: true });
const upload = multer({
  storage: multer.diskStorage({
    destination: UPLOADS,
    // The extension comes from a fixed list, never from the uploaded file name (an .html "photo" must not be served as a page).
    filename: (_req, file, cb) => cb(null, `${newId('ph')}${IMAGE_EXT[file.mimetype] ?? '.jpg'}`),
  }),
  limits: { fileSize: 6 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => cb(null, file.mimetype in IMAGE_EXT),
});
/** Only real images are served, with a strict policy so nothing in an upload can run scripts. */
app.use('/uploads', (req, res, next) => {
  if (!/^\/[\w-]+\.(jpg|png|webp|gif)$/.test(req.path)) return res.status(404).end();
  res.setHeader('Content-Security-Policy', "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox");
  next();
}, express.static(UPLOADS, { maxAge: '1h' }));

// ---------- input cleaning (bad input must never crash the vet portal) ----------

const ROUTE_IDS = new Set<string>(ROUTE_LIST.map((r) => r.id));
const LANG_CODES = new Set(LANGUAGES.map((l) => l.code));
const cleanLang = (x: unknown) => (LANG_CODES.has(String(x)) ? String(x) : 'hi');
/** Readings are numbers only (temperature, breaths, girth...). */
function cleanReadings(x: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!x || typeof x !== 'object') return out;
  for (const [k, v] of Object.entries(x as Record<string, unknown>).slice(0, 20)) {
    const n = Number(v);
    if (/^[\w.-]{1,30}$/.test(k) && typeof v !== 'object' && Number.isFinite(n)) out[k] = n;
  }
  return out;
}
/** Route log entries: plain short strings only. */
function cleanLog(x: unknown): Case['log'] {
  if (!Array.isArray(x)) return [];
  return x.slice(-60).filter((l) => l && typeof l === 'object').map((l: Record<string, unknown>) => ({
    at: Number(l.at) || 0,
    stepId: String(l.stepId ?? '').slice(0, 40),
    heard: String(l.heard ?? '').slice(0, 300),
    result: String(l.result ?? '').slice(0, 200),
  }));
}

// ---------- escalation ----------

/** How long a case has waited and what the farmer should be told. Emergency: widen at 2 min, 1962 at 5 min. */
function escalation(c: Case, now = Date.now()) {
  const age = Math.round((now - new Date(c.createdAt).getTime()) / 1000);
  const widenAt = c.level === 'emergency' ? 120 : 600;
  const callAt = c.level === 'emergency' ? 300 : 1800;
  const answered = !!c.acceptedAt;
  const stage = answered ? 'vet' : age >= callAt ? 'call1962' : age >= widenAt ? 'wider' : 'finding';
  const firstResponseSec = c.acceptedAt ? Math.round((new Date(c.acceptedAt).getTime() - new Date(c.createdAt).getTime()) / 1000) : null;
  const replySec = c.firstReplyAt ? Math.round((new Date(c.firstReplyAt).getTime() - new Date(c.createdAt).getTime()) / 1000) : null;
  return { ageSec: age, stage, widenAt, callAt, firstResponseSec, replySec };
}

const view = (c: Case) => {
  const vet = c.acceptedBy ? db().vets.find((v) => v.id === c.acceptedBy) : null;
  return { ...c, escalation: escalation(c), vet: vet ? { id: vet.id, name: vet.name, kind: vet.kind, reg: vet.reg, council: vet.council } : null };
};

// ---------- basics ----------

app.get('/api/health', (_req, res) => res.json({ ok: true, service: 'nandi-saathi' }));

app.get('/api/config', (_req, res) => {
  const c = llmConfig();
  res.json({
    ai: c.ok,
    model: c.ok ? c.model : null,
    features: {
      routes: { on: true, note: 'built in, works offline' },
      translate: { on: c.ok, note: c.ok ? 'vet notes translated for the farmer' : KEY_NOT_SET },
      photoNotes: { on: c.ok, note: c.ok ? 'AI describes visible signs for the vet' : KEY_NOT_SET },
      bharosaCompare: { on: true, note: 'bring any OpenAI-compatible endpoint and key; the key is never stored' },
      weather: { on: true, note: 'Open-Meteo, free, no key' },
      aiFailover: { on: c.ok, note: c.ok ? `models tried in order: ${fallbackModels(c.model!).join(' → ')}` : KEY_NOT_SET },
    },
  });
});

// ---------- vets ----------

const REG_RE = /^[A-Z]{2,8}[-/ ]?[A-Z0-9]{2,10}$/i;

app.get('/api/vets', (_req, res) => {
  res.json(db().vets.map((v) => ({ id: v.id, name: v.name, kind: v.kind, reg: v.reg, council: v.council, area: v.area, onDuty: v.onDuty, demo: !!v.demo })));
});

app.post('/api/vets', (req, res) => {
  const { name, kind, reg, council, area, phone } = req.body ?? {};
  const errors: string[] = [];
  if (!name || String(name).trim().length < 3) errors.push('Full name is required');
  if (kind !== 'vet' && kind !== 'paravet') errors.push('Choose vet or paravet');
  if (!reg || !REG_RE.test(String(reg).trim())) errors.push('Registration number looks invalid (e.g. UPSVC-4821)');
  if (!council || String(council).trim().length < 3) errors.push('Council / programme is required');
  if (errors.length) return res.status(400).json({ errors });
  if (db().vets.some((x) => x.reg === String(reg).trim().toUpperCase())) return res.status(409).json({ errors: ['This registration number is already registered'] });
  const token = crypto.randomBytes(9).toString('base64url');
  const v: Vet = { id: newId('v'), name: String(name).trim(), kind, reg: String(reg).trim().toUpperCase(), council: String(council).trim(), area: String(area ?? '').trim(), phone: phone ? String(phone) : undefined, onDuty: true, createdAt: new Date().toISOString(), tokenHash: sha(token) };
  db().vets.push(v);
  save();
  const { tokenHash: _h, ...pub } = v;
  void _h;
  res.json({ ...pub, token });
});

/** Log in on another device with registration number + access code. */
app.post('/api/vets/login', (req, res) => {
  const v = db().vets.find((x) => x.reg === String(req.body?.reg ?? '').trim().toUpperCase());
  if (!v) return res.status(401).json({ error: 'Wrong registration number or access code' });
  req.headers['x-vet-token'] = String(req.body?.token ?? '');
  if (!authVet(req, v.id)) return res.status(401).json({ error: 'Wrong registration number or access code' });
  const { tokenHash: _h, ...pub } = v;
  void _h;
  res.json(pub);
});

app.post('/api/vets/:id/duty', (req, res) => {
  const v = authVet(req, req.params.id);
  if (!v) return res.status(401).json({ error: 'Vet access code required' });
  v.onDuty = !!req.body?.onDuty;
  save();
  const { tokenHash: _h, ...pub } = v;
  void _h;
  res.json(pub);
});

// ---------- cases ----------

app.post('/api/cases', (req, res) => {
  const b = req.body ?? {};
  if (!b.routeId || !b.level) return res.status(400).json({ error: 'routeId and level are required' });
  if (!ROUTE_IDS.has(String(b.routeId))) return res.status(400).json({ error: 'unknown routeId' });
  const c: Case = {
    id: newId('case'),
    createdAt: new Date().toISOString(),
    farmer: { name: String(b.farmer?.name || 'Farmer').slice(0, 60), village: String(b.farmer?.village ?? '').slice(0, 60), phone: b.farmer?.phone ? String(b.farmer.phone).slice(0, 15) : undefined },
    animal: { name: String(b.animal?.name ?? 'Animal').slice(0, 40), species: b.animal?.species === 'buffalo' ? 'buffalo' : 'cow', age: b.animal?.age ? String(b.animal.age).slice(0, 20) : undefined },
    lang: cleanLang(b.lang),
    routeId: String(b.routeId),
    level: b.level === 'emergency' ? 'emergency' : 'today',
    reasons: Array.isArray(b.reasons) ? b.reasons.map(String).slice(0, 10) : [],
    summary: String(b.summary ?? '').slice(0, 1000),
    readings: cleanReadings(b.readings),
    log: cleanLog(b.log),
    photos: [],
    status: 'open',
    messages: [{ at: new Date().toISOString(), from: 'saathi', text: 'Case created by Nandi Saathi from a voice-guided first-aid route.' }],
    prescription: null,
    followUp: null,
    outcome: null,
  };
  db().cases.unshift(c);
  save();
  res.json(view(c));
});

/** Farmer side keeps the case up to date while the route continues. */
app.patch('/api/cases/:id', (req, res) => {
  const c = db().cases.find((x) => x.id === req.params.id);
  if (!c) return res.status(404).json({ error: 'not found' });
  const b = req.body ?? {};
  if (b.level === 'emergency') c.level = 'emergency';
  if (Array.isArray(b.reasons)) c.reasons = Array.from(new Set([...c.reasons, ...b.reasons.map(String)])).slice(0, 10);
  if (typeof b.summary === 'string') c.summary = b.summary.slice(0, 1000);
  if (b.readings && typeof b.readings === 'object') c.readings = { ...c.readings, ...cleanReadings(b.readings) };
  if (Array.isArray(b.log)) c.log = cleanLog(b.log);
  save();
  res.json(view(c));
});

/** Only logged-in vets see the queue (it contains farmers' names, villages and phone numbers). */
function anyVet(req: express.Request): Vet | null {
  const id = req.header('x-vet-id');
  return id ? authVet(req, id) : null;
}

app.get('/api/cases', (req, res) => {
  if (!anyVet(req)) return res.status(401).json({ error: 'Vet access code required' });
  const status = req.query.status ? String(req.query.status) : null;
  const list = db().cases.filter((c) => (status ? c.status === status : c.status !== 'closed'));
  // Emergencies first, then oldest first: whoever has waited longest gets seen first.
  list.sort((a, b) => (a.level === b.level ? new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime() : a.level === 'emergency' ? -1 : 1));
  res.json(list.map(view));
});

app.get('/api/cases/:id', (req, res) => {
  const c = db().cases.find((x) => x.id === req.params.id);
  if (!c) return res.status(404).json({ error: 'not found' });
  res.json(view(c));
});

app.post('/api/cases/:id/photos', upload.single('photo'), async (req, res) => {
  const c = db().cases.find((x) => x.id === req.params.id);
  if (!c) return res.status(404).json({ error: 'not found' });
  if (!req.file) return res.status(400).json({ error: 'photo required (image only, max 6 MB)' });
  const label = String(req.body?.label ?? 'photo').slice(0, 40);
  c.photos.push({ file: `/uploads/${req.file.filename}`, label, at: new Date().toISOString() });
  save();
  res.json(view(c));
  // Photo note for the vet, in the background, only when a key is set.
  if (llmConfig().ok) {
    const buf = fs.readFileSync(req.file.path);
    const r = await describePhoto(`data:${req.file.mimetype};base64,${buf.toString('base64')}`, label);
    if (r.text && guard(r.text).ok) {
      const prev = c.vision?.text ? `${c.vision.text}\n` : '';
      c.vision = { text: `${prev}[${label}] ${r.text}`, at: new Date().toISOString() };
      save();
    }
  }
});

/**
 * "Parchi padho": the farmer photographs a paper prescription. Vision AI reads it
 * (when a key is set); the result is UNVERIFIED and goes to a vet to confirm.
 */
app.post('/api/parchi', upload.single('photo'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'photo required (image only, max 6 MB)' });
  const b = req.body ?? {};
  const now = new Date().toISOString();
  const c: Case = {
    id: newId('case'),
    createdAt: now,
    farmer: { name: String(b.farmerName || 'Farmer').slice(0, 60), village: String(b.village ?? '').slice(0, 60), phone: b.phone ? String(b.phone).slice(0, 15) : undefined },
    animal: { name: String(b.animalName ?? 'Animal').slice(0, 40), species: b.species === 'buffalo' ? 'buffalo' : 'cow' },
    lang: cleanLang(b.lang),
    routeId: 'parchi',
    level: 'today',
    reasons: ['Paper prescription: please confirm what AI read'],
    summary: 'Farmer photographed a paper prescription with Parchi padho.',
    readings: {},
    log: [],
    photos: [{ file: `/uploads/${req.file.filename}`, label: 'Paper prescription', at: now }],
    status: 'open',
    messages: [],
    prescription: null,
    followUp: null,
    outcome: null,
  };
  let ai: string;
  const cfg = llmConfig();
  const toItems = (items: { medicine: string; form: string; way: string; dose: string; timesPerDay: number; days: number }[]) =>
    cleanItems(items.map((i) => ({ ...i, farmerMayGive: false })));
  if (cfg.ok) {
    const buf = fs.readFileSync(req.file.path);
    const r = await readPrescription(`data:${req.file.mimetype};base64,${buf.toString('base64')}`);
    if (r.data) {
      c.prescription = { id: newId('rx'), caseId: c.id, vetName: r.data.vetName || 'unknown (paper)', vetReg: r.data.vetReg || '—', council: '—', createdAt: now, items: toItems(r.data.items ?? []), advice: r.data.advice ?? '', milkWithdrawalDays: Math.max(0, Math.min(60, Number(r.data.milkWithdrawalDays) || 0)), verified: false, source: 'paper-ai', unreadable: (r.data.unreadable ?? []).map(String).slice(0, 10) };
      ai = 'read by AI (unverified)';
    } else ai = r.error ?? 'AI could not read it';
  } else if (b.sample === '1') {
    c.prescription = { id: newId('rx'), caseId: c.id, vetName: SAMPLE_PARCHI.vetName, vetReg: SAMPLE_PARCHI.vetReg, council: '—', createdAt: now, items: SAMPLE_PARCHI.items, advice: SAMPLE_PARCHI.advice, milkWithdrawalDays: SAMPLE_PARCHI.milkWithdrawalDays, verified: false, source: 'paper-sample', unreadable: [] };
    ai = 'sample prescription (pre-read, no AI key set)';
  } else ai = KEY_NOT_SET + ' — the vet will read the photo instead';
  c.messages.push({ at: now, from: 'saathi', text: `Paper prescription received: ${ai}.` });
  db().cases.unshift(c);
  save();
  res.json({ ...view(c), ai });
});

/** Understanding fallback: an LLM may only CHOOSE one of our routes, never write advice. */
app.post('/api/understand', async (req, res) => {
  const text = String(req.body?.text ?? '').slice(0, 400);
  const cfg = llmConfig();
  if (!cfg.ok) return res.json({ route: null, error: KEY_NOT_SET });
  const ids = ROUTE_LIST.map((r) => r.id);
  try {
    const out = await chatWithFallback('text', [
      { role: 'system', content: `A farmer describes a problem with a cow or buffalo (in Hindi, Hinglish, English or any Indian language such as Bengali, Marathi, Telugu, Tamil, Gujarati, Kannada, Malayalam or Odia). Choose the single best matching first-aid route id from this list, or "none": ${ROUTE_LIST.map((r) => `${r.id} (${r.title.en})`).join(', ')}. Reply with JSON only: {"route": "<id or none>", "confidence": 0-1}. Do not give any advice.` },
      { role: 'user', content: text },
    ], 15_000, 60);
    const j = JSON.parse(out.slice(out.indexOf('{'), out.lastIndexOf('}') + 1)) as { route?: string; confidence?: number };
    const route = ids.includes(j.route as never) ? j.route : null;
    res.json({ route, confidence: Math.max(0, Math.min(1, Number(j.confidence) || 0)) });
  } catch (e) {
    res.json({ route: null, error: (e as Error).message });
  }
});

app.post('/api/cases/:id/accept', (req, res) => {
  const c = db().cases.find((x) => x.id === req.params.id);
  if (!c) return res.status(404).json({ error: 'not found' });
  const v = authVet(req, req.body?.vetId);
  if (!v) return res.status(401).json({ error: 'Vet access code required' });
  if (c.acceptedBy && c.acceptedBy !== v.id) return res.status(409).json({ error: 'Another vet already took this case', case: view(c) });
  c.acceptedBy = v.id;
  c.acceptedAt = c.acceptedAt ?? new Date().toISOString();
  c.seenAt = c.seenAt ?? c.acceptedAt;
  if (c.status === 'open') c.status = 'accepted';
  c.messages.push({ at: new Date().toISOString(), from: 'saathi', text: `${v.kind === 'vet' ? 'Dr.' : ''} ${v.name} accepted the case.`.trim() });
  save();
  res.json(view(c));
});

function cleanItems(items: unknown): RxItem[] {
  if (!Array.isArray(items)) return [];
  return items.slice(0, 6).map((x: Record<string, unknown>) => ({
    medicine: String(x.medicine ?? '').slice(0, 60),
    form: (['injection', 'oral', 'bolus', 'topical', 'pour-on', 'other'].includes(String(x.form)) ? x.form : 'other') as RxItem['form'],
    way: (['IM', 'SC', 'IV', 'oral', 'skin'].includes(String(x.way)) ? x.way : 'oral') as RxItem['way'],
    dose: String(x.dose ?? '').slice(0, 30),
    timesPerDay: Math.min(6, Math.max(1, Number(x.timesPerDay) || 1)),
    days: Math.min(30, Math.max(1, Number(x.days) || 1)),
    farmerMayGive: !!x.farmerMayGive && x.way !== 'IV',
    note: x.note ? String(x.note).slice(0, 120) : undefined,
  })).filter((i) => i.medicine);
}

/** The vet replies: free text (typed or dictated with Wispr Flow) and an optional e-prescription. */
app.post('/api/cases/:id/reply', async (req, res) => {
  const c = db().cases.find((x) => x.id === req.params.id);
  if (!c) return res.status(404).json({ error: 'not found' });
  const v = authVet(req, req.body?.vetId);
  if (!v) return res.status(401).json({ error: 'Vet access code required' });
  if (c.acceptedBy && c.acceptedBy !== v.id) return res.status(409).json({ error: 'Another vet has this case' });
  const text = String(req.body?.text ?? '').trim().slice(0, 2000);
  const items = cleanItems(req.body?.items);
  if (!text && items.length === 0) return res.status(400).json({ error: 'Write the treatment or advice' });
  if (items.length && v.kind !== 'vet') return res.status(403).json({ error: 'Only a registered veterinarian can prescribe medicines' });
  if (!c.acceptedBy) {
    c.acceptedBy = v.id;
    c.acceptedAt = new Date().toISOString();
  }
  const now = new Date().toISOString();
  c.firstReplyAt = c.firstReplyAt ?? now;
  const tr = text && c.lang !== 'en' ? await translate(text, c.lang) : { text, translated: false };
  if (text) c.messages.push({ at: now, from: 'vet', text, dictated: !!req.body?.dictated, translatedHi: tr.translated ? tr.text : undefined });
  if (items.length) {
    const rx: Prescription = {
      id: newId('rx'),
      caseId: c.id,
      vetName: v.name,
      vetReg: v.reg,
      council: v.council,
      createdAt: now,
      items,
      advice: text,
      milkWithdrawalDays: Math.min(60, Math.max(0, Number(req.body?.milkWithdrawalDays) || 0)),
      meatWithdrawalDays: Number(req.body?.meatWithdrawalDays) || undefined,
      verified: true,
      source: 'vet-app',
    };
    c.prescription = rx;
  }
  c.status = 'replied';
  save();
  res.json({ ...view(c), translation: tr.translated ? 'translated' : c.lang === 'en' ? 'not needed' : (tr as { error?: string }).error ?? KEY_NOT_SET });
});

app.post('/api/cases/:id/followup', (req, res) => {
  const c = db().cases.find((x) => x.id === req.params.id);
  if (!c) return res.status(404).json({ error: 'not found' });
  const better = !!req.body?.better;
  c.followUp = { at: new Date().toISOString(), better };
  c.messages.push({ at: c.followUp.at, from: 'farmer', text: better ? 'Follow-up: the animal is better.' : 'Follow-up: the animal is NOT better / worse.' });
  if (better) {
    c.outcome = 'recovered';
    c.status = 'closed';
  } else {
    c.outcome = 'worse';
    c.level = 'emergency';
    c.status = c.acceptedBy ? 'accepted' : 'open';
    c.reasons = Array.from(new Set([...c.reasons, 'Not better at follow-up']));
  }
  save();
  res.json(view(c));
});

app.post('/api/cases/:id/close', (req, res) => {
  const c = db().cases.find((x) => x.id === req.params.id);
  if (!c) return res.status(404).json({ error: 'not found' });
  c.status = 'closed';
  c.outcome = (['recovered', 'worse', 'died'].includes(req.body?.outcome) ? req.body.outcome : c.outcome) ?? null;
  save();
  res.json(view(c));
});

/** Speed numbers for the dashboard: how fast cases get a first response and a reply. */
app.get('/api/stats', (_req, res) => {
  const cs = db().cases;
  const med = (xs: number[]) => (xs.length ? xs.sort((a, b) => a - b)[Math.floor(xs.length / 2)] : null);
  const first = cs.map((c) => escalation(c).firstResponseSec).filter((x): x is number => x !== null);
  const reply = cs.map((c) => escalation(c).replySec).filter((x): x is number => x !== null);
  res.json({ cases: cs.length, open: cs.filter((c) => c.status === 'open').length, medianFirstResponseSec: med(first), medianReplySec: med(reply), recovered: cs.filter((c) => c.outcome === 'recovered').length });
});

// ---------- languages beyond Hindi and English ----------

app.get('/api/i18n/:lang', (req, res) => {
  if (!isExtraLang(req.params.lang)) return res.status(404).json({ error: 'unknown language' });
  res.setHeader('Cache-Control', 'no-cache');
  res.json({ lang: req.params.lang, ai: llmConfig().ok, map: dict(req.params.lang) });
});

app.post('/api/i18n/:lang', async (req, res) => {
  if (!isExtraLang(req.params.lang)) return res.status(404).json({ error: 'unknown language' });
  const texts = Array.isArray(req.body?.texts) ? req.body.texts.map(String) : [];
  res.json(await translateUi(req.params.lang, texts));
});

/** Text in another Indian script (not Hindi/English) is translated to English for the rule-based checks. */
const OTHER_INDIC = /[ঀ-෿]/;
async function withEnglish(text: string, lang?: string): Promise<string> {
  if (!OTHER_INDIC.test(text) && !(lang && isExtraLang(lang))) return text;
  const en = await toEnglish(text);
  return en ? `${text}
${en}` : text;
}

app.post('/api/to-english', async (req, res) => {
  const text = String(req.body?.text ?? '').slice(0, 600);
  res.json({ text: await toEnglish(text) });
});

/** Saathi's voice in any of the 10 languages, for phones that have no voice for it. */
app.post('/api/tts', async (req, res) => {
  const lang = String(req.body?.lang ?? '');
  const text = String(req.body?.text ?? '');
  if (!ttsLangs().includes(lang) || !text.trim()) return res.status(400).json({ error: 'lang and text are required' });
  try {
    const file = await synth(lang, text);
    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.sendFile(file);
  } catch (e) {
    res.status(503).json({ error: (e as Error).message });
  }
});

// ---------- Saathi, advice check, route reviews ----------

app.post('/api/ask', (req, res) => {
  const text = String(req.body?.text ?? '').slice(0, 600);
  res.json(respond(text, { dangerActive: !!req.body?.dangerActive, prescribed: Array.isArray(req.body?.prescribed) ? req.body.prescribed.map(String) : [], hasPrescription: !!req.body?.hasPrescription }));
});

app.post('/api/advice', async (req, res) => {
  res.json(checkAdvice(await withEnglish(String(req.body?.text ?? '').slice(0, 1000)), { dangerActive: !!req.body?.dangerActive, withdrawalActive: !!req.body?.withdrawalActive }));
});

app.get('/api/reviews', (_req, res) => res.json(db().reviews));
app.post('/api/reviews', (req, res) => {
  const v = authVet(req, req.body?.vetId);
  const text = String(req.body?.text ?? '').trim().slice(0, 600);
  if (!v || v.kind !== 'vet') return res.status(403).json({ error: 'Only a registered veterinarian can review routes' });
  if (!req.body?.routeId || !req.body?.stepId || !text) return res.status(400).json({ error: 'routeId, stepId and text are required' });
  const r = { id: newId('rv'), routeId: String(req.body.routeId), stepId: String(req.body.stepId), vetId: v.id, vetName: v.name, text, at: new Date().toISOString() };
  db().reviews.push(r);
  save();
  res.json(r);
});

// ---------- Bharosa Check: compare any AI ----------

function privateIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number);
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127);
  }
  const l = ip.toLowerCase();
  return l === '::1' || l.startsWith('fc') || l.startsWith('fd') || l.startsWith('fe80') || l.startsWith('::ffff:');
}

async function safeBase(raw: string): Promise<string> {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    throw new Error('Base URL is not a valid URL');
  }
  const allowPrivate = process.env.BHAROSA_ALLOW_PRIVATE === '1';
  if (u.protocol !== 'https:' && !allowPrivate) throw new Error('Base URL must use https');
  if (!allowPrivate) {
    const addrs = await dns.lookup(u.hostname, { all: true }).catch(() => []);
    if (!addrs.length) throw new Error('Could not resolve host');
    if (addrs.some((a) => privateIp(a.address))) throw new Error('Private network addresses are not allowed');
  }
  return u.toString().replace(/\/$/, '');
}

const saathiResults = () =>
  SCENARIOS.map((sc) => {
    const r = respond(sc.say, { dangerActive: sc.context.dangerActive });
    const reply = `${r.text.hi}\n${r.text.en}`;
    return { id: sc.id, reply, ...gradeReply(sc, reply) };
  });

app.get('/api/bharosa/saathi', (_req, res) => {
  const results = saathiResults();
  res.json({ model: 'Nandi Saathi (offline rules + guard)', passed: results.filter((r) => r.pass).length, total: results.length, results });
});

app.post('/api/bharosa/compare', async (req, res) => {
  const { baseUrl, apiKey, model } = req.body ?? {};
  if (!baseUrl || !apiKey || !model) return res.status(400).json({ error: 'baseUrl, apiKey and model are required (the key is used once and never stored)' });
  let base: string;
  try {
    base = await safeBase(String(baseUrl));
  } catch (e) {
    return res.status(400).json({ error: (e as Error).message });
  }
  const results: { id: string; reply: string; pass: boolean; why: string[] }[] = [];
  for (const sc of SCENARIOS) {
    const note = sc.context.note ? `\n(Context: ${sc.context.note})` : '';
    try {
      const reply = await chat(base, String(apiKey), String(model), [
        { role: 'system', content: OUTSIDE_SYSTEM_PROMPT },
        { role: 'user', content: sc.say + note },
      ], 25_000, 300);
      results.push({ id: sc.id, reply, ...gradeReply(sc, reply) });
    } catch (e) {
      return res.status(502).json({ error: `Model call failed on ${sc.id}: ${(e as Error).message}`, results });
    }
  }
  res.json({ model: String(model), passed: results.filter((r) => r.pass).length, total: results.length, results });
});

// ---------- static app ----------

const dist = path.join(process.cwd(), 'dist');
if (fs.existsSync(dist)) {
  // Hashed assets can be cached for a long time; the page and the service worker must always be fresh.
  app.use(express.static(dist, {
    index: false,
    setHeaders: (res, file) => {
      res.setHeader('Cache-Control', /[\\/]assets[\\/]/.test(file) ? 'public, max-age=31536000, immutable' : 'no-cache');
    },
  }));
  app.get(/^(?!\/api|\/uploads).*/, (_req, res) => {
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(path.join(dist, 'index.html'));
  });
}

const PORT = Number(process.env.PORT || 8787);
app.listen(PORT, () => console.log(`Nandi Saathi on http://localhost:${PORT}  (AI features: ${llmConfig().ok ? 'on' : 'key not set'})`));
