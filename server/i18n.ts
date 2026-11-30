import fs from 'node:fs';
import path from 'node:path';
import { chatWithFallback, llmConfig, KEY_NOT_SET } from './llm';
import { LANGUAGES } from '../shared/i18n/lang';

/**
 * UI and route text for the languages beyond Hindi and English.
 *
 * Every string Saathi shows or speaks is written in Hindi and English. For the other
 * Indian languages we translate the English text once with the configured AI, check
 * that no number changed (a dose or temperature must never be altered), and cache it:
 *  - shared/i18n/dict/<lang>.json  ships with the app (works with no key, offline)
 *  - DATA_DIR/i18n-<lang>.json     grows on the server as new text is translated
 * Without a key and without a cached translation, the app falls back to Hindi.
 */

const EXTRA = new Set(LANGUAGES.filter((l) => !l.builtIn).map((l) => l.code));
export const isExtraLang = (l: string) => EXTRA.has(l);

const NAMES: Record<string, string> = { bn: 'Bengali', mr: 'Marathi', te: 'Telugu', ta: 'Tamil', gu: 'Gujarati', kn: 'Kannada', ml: 'Malayalam', or: 'Odia' };

const DATA_DIR = process.env.DATA_DIR || path.join(process.cwd(), 'server', 'data');
const BUNDLED = path.join(process.cwd(), 'shared', 'i18n', 'dict');

const dicts = new Map<string, Record<string, string>>();
const timers = new Map<string, NodeJS.Timeout>();

export function dict(lang: string): Record<string, string> {
  let d = dicts.get(lang);
  if (d) return d;
  d = {};
  // The server's own cache first, then the reviewed translations shipped with the app, which win.
  for (const f of [path.join(DATA_DIR, `i18n-${lang}.json`), path.join(BUNDLED, `${lang}.json`)]) {
    try {
      for (const [k, raw] of Object.entries(JSON.parse(fs.readFileSync(f, 'utf8')) as Record<string, string>)) {
        const v = cleanTranslation(k, raw);
        if (validTranslation(k, v, lang)) d[k] = v;
      }
    } catch {
      /* not there yet */
    }
  }
  dicts.set(lang, d);
  return d;
}

function persist(lang: string) {
  if (timers.has(lang)) return;
  timers.set(lang, setTimeout(() => {
    timers.delete(lang);
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(path.join(DATA_DIR, `i18n-${lang}.json`), JSON.stringify(dicts.get(lang) ?? {}));
  }, 500));
}

/** All digits (any Indian script) in order. A translation must keep exactly these numbers. */
const DIGIT_BASES = [0x0966, 0x09e6, 0x0a66, 0x0ae6, 0x0b66, 0x0be6, 0x0c66, 0x0ce6, 0x0d66];
export function digitsOf(s: string): string {
  let out = '';
  for (const ch of s) {
    const c = ch.codePointAt(0)!;
    if (c >= 0x30 && c <= 0x39) out += ch;
    else {
      const b = DIGIT_BASES.find((x) => c >= x && c <= x + 9);
      out += b !== undefined ? String(c - b) : /\s/.test(ch) ? ' ' : '|';
    }
  }
  return (out.match(/\d+/g) ?? []).join(',');
}

/** Models sometimes wrap a whole translation in brackets or quotes: remove them when the source has none. */
export function cleanTranslation(src: string, tr: string): string {
  let t = tr.trim();
  for (const [a, b] of [['(', ')'], ['"', '"'], ['“', '”']]) {
    if (t.startsWith(a) && t.endsWith(b) && !src.trim().startsWith(a)) t = t.slice(1, -1).trim();
  }
  return t;
}

/**
 * A translation is only used when every number is unchanged and the name "Saathi" is kept
 * (in Tamil, "சாதி" — a look-alike of Saathi — means "caste").
 */
export function validTranslation(src: string, tr: string, lang?: string): boolean {
  if (digitsOf(tr) !== digitsOf(src)) return false;
  if (/saathi/i.test(src) && !/saathi/i.test(tr)) return false;
  // Mostly in the language's own script (not romanised, not left in Hindi).
  const re = lang ? SCRIPT[lang] : undefined;
  if (re) {
    const rest = tr.replace(/nandi saathi|saathi|wispr flow|whatsapp|pashu sakhi|°f|ml|kg|cm|ai|3d|vr|ok/gi, '');
    const letters = [...rest].filter((c) => /\p{L}/u.test(c));
    const own = letters.filter((c) => re.test(c)).length;
    if (letters.length >= 4 && own / letters.length < 0.85 || letters.some((c) => /[ऀ-෿]/.test(c) && !re.test(c))) return false;
  }
  return true;
}

const SCRIPT: Record<string, RegExp> = {
  bn: /[ঀ-৿]/, mr: /[ऀ-ॿ]/, te: /[ఀ-౿]/, ta: /[஀-௿]/,
  gu: /[઀-૿]/, kn: /[ಀ-೿]/, ml: /[ഀ-ൿ]/, or: /[଀-୿]/,
};

/** Cost guard: the shared key is only spent on a bounded amount of new text per day. */
let budget = { day: '', chars: 0 };
const DAILY_CHARS = Number(process.env.I18N_DAILY_CHARS || 400_000);

const inflight = new Map<string, Promise<void>>();

async function translateBatch(lang: string, texts: string[]): Promise<void> {
  const out = await chatWithFallback('text', [
    {
      role: 'system',
      content: `You translate a voice app that guides Indian farmers through first aid for cows and buffaloes. Translate each string (written in English, or sometimes Hindi) into simple spoken ${NAMES[lang]} (in ${NAMES[lang]} script) that a farmer with little schooling understands. Rules: keep every number exactly as written in Western digits (0-9); keep medicine names, units (°F, ml, kg, cm), "1962" and the names "Nandi Saathi" and "Saathi" exactly as written in Latin letters (never translate or transliterate them: in some languages a look-alike word means something else); do not add, remove or soften any instruction or warning; keep emojis. Reply with JSON only: an array of strings, same length and order as the input.`,
    },
    { role: 'user', content: JSON.stringify(texts) },
  ], 60_000, 8000);
  const arr = JSON.parse(out.slice(out.indexOf('['), out.lastIndexOf(']') + 1)) as unknown[];
  if (!Array.isArray(arr) || arr.length !== texts.length) throw new Error('translation came back with the wrong length');
  const d = dict(lang);
  texts.forEach((src, i) => {
    const tr = typeof arr[i] === 'string' ? cleanTranslation(src, arr[i] as string) : '';
    // Safety: a translation that changes, drops or adds a number is rejected (Hindi is used instead).
    if (tr && tr.length < src.length * 4 + 40 && validTranslation(src, tr, lang)) d[src] = tr;
  });
  persist(lang);
}

/**
 * Return translations for the given English strings, translating the missing ones
 * when a key is set. Strings that cannot be translated are simply left out.
 */
export async function translateUi(lang: string, texts: string[]): Promise<{ map: Record<string, string>; missing: number; error?: string }> {
  const d = dict(lang);
  const want = Array.from(new Set(texts.map((t) => String(t)).filter((t) => t && t.length <= 600))).slice(0, 400);
  let missing = want.filter((t) => !(t in d));
  let error: string | undefined;
  if (missing.length) {
    if (!llmConfig().ok) error = KEY_NOT_SET;
    else {
      const today = new Date().toISOString().slice(0, 10);
      if (budget.day !== today) budget = { day: today, chars: 0 };
      const size = missing.reduce((s, t) => s + t.length, 0);
      if (budget.chars + size > DAILY_CHARS) error = 'daily translation limit reached';
      else {
        budget.chars += size;
        // Batches of ~40 strings, at most 4 at a time; identical requests share one call.
        const batches: string[][] = [];
        for (let i = 0; i < missing.length; i += 40) batches.push(missing.slice(i, i + 40));
        for (let i = 0; i < batches.length; i += 4) {
          await Promise.all(batches.slice(i, i + 4).map((b) => {
            const key = `${lang}:${b.join('\u0001')}`;
            let p = inflight.get(key);
            if (!p) {
              p = translateBatch(lang, b).catch((e: Error) => { error = e.message; }).finally(() => inflight.delete(key));
              inflight.set(key, p);
            }
            return p;
          }));
        }
        missing = want.filter((t) => !(t in d));
      }
    }
  }
  const map: Record<string, string> = {};
  for (const t of want) if (t in d) map[t] = d[t];
  return { map, missing: missing.length, error };
}

/** Farmer speech in another language → English, so the Hindi/English rules can understand it. */
export async function toEnglish(text: string): Promise<string | null> {
  if (!llmConfig().ok || !text.trim()) return null;
  try {
    const out = await chatWithFallback('text', [
      { role: 'system', content: 'Translate what an Indian farmer said about their cow or buffalo into plain English. Keep numbers exactly. Output only the translation.' },
      { role: 'user', content: text.slice(0, 600) },
    ], 15_000, 300);
    return out || null;
  } catch {
    return null;
  }
}
