/**
 * Text for Bengali, Marathi, Telugu, Tamil, Gujarati, Kannada, Malayalam and Odia.
 *
 * All of Saathi's words are written in Hindi and English. For the other languages the
 * server returns a checked, cached translation (numbers are never allowed to change).
 * Until a string's translation arrives, or when no translation is available at all,
 * the Hindi text is shown and spoken in the Hindi voice, so Saathi never goes silent.
 */
import { LANGUAGES, type T } from '../../shared/i18n/lang';

export const isExtra = (lang: string) => LANGUAGES.some((l) => l.code === lang && !l.builtIn);

type Dict = Record<string, string>;
const dicts = new Map<string, Dict>();
/** translated text -> Hindi original, to fall back when the phone has no voice for the language */
const backToHindi = new Map<string, string>();
const queue = new Map<string, Set<string>>();
const pending = new Map<string, Promise<void>>();
let version = 0;
const listeners = new Set<() => void>();
const bump = () => {
  version++;
  listeners.forEach((f) => f());
};
export const subscribe = (f: () => void) => {
  listeners.add(f);
  return () => listeners.delete(f);
};
export const getVersion = () => version;

export type LangStatus = { state: 'idle' | 'loading' | 'ready' | 'fallback'; note?: string; count?: number };
const status = new Map<string, LangStatus>();
export const langStatus = (lang: string): LangStatus => status.get(lang) ?? { state: 'idle' };

// v2: earlier caches could hold a mistranslated app name; they are dropped.
const LS = (lang: string) => `nandi-saathi-i18n2-${lang}`;

function getDict(lang: string): Dict {
  let d = dicts.get(lang);
  if (!d) {
    try {
      d = JSON.parse(localStorage.getItem(LS(lang)) ?? '{}') as Dict;
    } catch {
      d = {};
    }
    dicts.set(lang, d);
  }
  return d;
}

let saveTimer: number | undefined;
function save(lang: string) {
  clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => {
    try {
      localStorage.setItem(LS(lang), JSON.stringify(getDict(lang)));
    } catch {
      /* storage full: memory only */
    }
  }, 300);
}

/** Mostly written in the language's own script (an older server could still send romanised text). */
function ownScript(lang: string, s: string): boolean {
  const re = SCRIPT[lang];
  if (!re) return true;
  const rest = s.replace(/nandi saathi|saathi|wispr flow|whatsapp|pashu sakhi|°f|ml|kg|cm|ai|3d|vr|ok/gi, '');
  const letters = [...rest].filter((c) => /\p{L}/u.test(c));
  return letters.length < 4 || letters.filter((c) => re.test(c)).length / letters.length >= 0.85 && !letters.some((c) => /[ऀ-෿]/.test(c) && !re.test(c));
}

function merge(lang: string, map: Dict) {
  const d = getDict(lang);
  let changed = false;
  for (const [k, v] of Object.entries(map)) if (d[k] !== v && ownScript(lang, v)) {
    d[k] = v;
    changed = true;
  }
  if (changed) {
    save(lang);
    bump();
  }
}

/** Load everything the server already has for this language (one request). */
export async function loadLanguage(lang: string): Promise<void> {
  if (!isExtra(lang)) return;
  getDict(lang);
  status.set(lang, { state: 'loading' });
  bump();
  try {
    const r = await fetch(`/api/i18n/${lang}`).then((x) => x.json() as Promise<{ ai: boolean; map: Dict }>);
    merge(lang, r.map ?? {});
    const n = Object.keys(getDict(lang)).length;
    status.set(lang, n > 0 || r.ai ? { state: 'ready', count: n } : { state: 'fallback', note: 'no translation key set on the server' });
  } catch {
    const n = Object.keys(getDict(lang)).length;
    status.set(lang, n > 0 ? { state: 'ready', count: n } : { state: 'fallback', note: 'offline' });
  }
  bump();
}

/** Ask the server for these strings (batched). Resolves when they are in (or failed). */
/** Strings already asked for in this visit: each is requested at most once (saves quota, avoids the rate limit). */
const asked = new Map<string, Set<string>>();
let lastBatch = Promise.resolve();

export function request(lang: string, texts: string[]): Promise<void> {
  const d = getDict(lang);
  const seen = asked.get(lang) ?? new Set<string>();
  asked.set(lang, seen);
  const q = queue.get(lang) ?? new Set<string>();
  texts.forEach((t) => {
    if (t && !(t in d) && !seen.has(t)) {
      seen.add(t);
      q.add(t);
    }
  });
  queue.set(lang, q);
  if (!q.size && !pending.get(lang)) return lastBatch;
  let p = pending.get(lang);
  if (!p) {
    p = new Promise<void>((resolve) => setTimeout(resolve, 60)).then(async () => {
      pending.delete(lang);
      const all = Array.from(queue.get(lang) ?? []);
      queue.delete(lang);
      for (let i = 0; i < all.length; i += 300) {
        try {
          const r = await fetch(`/api/i18n/${lang}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ texts: all.slice(i, i + 300) }) }).then((x) => x.json() as Promise<{ map: Dict; error?: string }>);
          merge(lang, r.map ?? {});
          if (r.error && !Object.keys(r.map ?? {}).length && Object.keys(getDict(lang)).length === 0) {
            status.set(lang, { state: 'fallback', note: r.error });
            bump();
          }
        } catch {
          /* offline: Hindi stays */
        }
      }
    });
    pending.set(lang, p);
    lastBatch = p;
  }
  return p;
}

/** Synchronous lookup for rendering: translated text, or Hindi while it loads. */
export function localize(lang: string, x: T): string {
  const d = getDict(lang);
  const hit = d[x.en] ?? d[x.hi];
  if (hit) {
    backToHindi.set(hit, x.hi);
    return hit;
  }
  if (langStatus(lang).state !== 'fallback') void request(lang, [x.en]);
  return x.hi;
}

const SCRIPT: Record<string, RegExp> = {
  bn: /[ঀ-৿]/, mr: /[ऀ-ॿ]/, te: /[ఀ-౿]/, ta: /[஀-௿]/,
  gu: /[઀-૿]/, kn: /[ಀ-೿]/, ml: /[ഀ-ൿ]/, or: /[଀-୿]/,
};

/**
 * Before speaking in an extra language: turn Hindi/English text into that language
 * (waiting briefly for the server), or say which voice to use if it is not available.
 */
export async function forSpeech(lang: string, text: string, voiceOk: boolean): Promise<{ text: string; voice: string }> {
  const d = getDict(lang);
  // Marathi shares Devanagari with Hindi, so check the dictionary first, not the script.
  let out = d[text];
  if (!out && !(lang !== 'mr' && SCRIPT[lang]?.test(text)) && langStatus(lang).state !== 'fallback') {
    await Promise.race([request(lang, [text]), new Promise((r) => setTimeout(r, 6000))]);
    out = getDict(lang)[text];
  }
  if (!out) {
    // Already in the language (e.g. a translated vet note), or no translation: speak as is.
    const native = lang === 'mr' ? Object.values(d).includes(text) : SCRIPT[lang]?.test(text);
    if (native) return voiceOk ? { text, voice: lang } : { text: backToHindi.get(text) ?? text, voice: backToHindi.has(text) ? 'hi' : lang };
    return { text, voice: /[a-z]/i.test(text) && !/[ऀ-෿]/.test(text) ? 'en' : 'hi' };
  }
  backToHindi.set(out, backToHindi.get(text) ?? text);
  return voiceOk ? { text: out, voice: lang } : { text, voice: /[ऀ-ॿ]/.test(text) ? 'hi' : 'en' };
}

/** Collect every {hi, en} pair inside route data etc., to prepare a language in one go. */
export function collectPairs(obj: unknown, out = new Set<string>(), seen = new Set<unknown>()): Set<string> {
  if (!obj || typeof obj !== 'object' || seen.has(obj)) return out;
  seen.add(obj);
  const o = obj as Record<string, unknown>;
  if (typeof o.hi === 'string' && typeof o.en === 'string') out.add(o.en);
  for (const v of Object.values(o)) if (v && typeof v === 'object') collectPairs(v, out, seen);
  return out;
}

/**
 * Prepare a language in one go: everything already translated, then every screen string,
 * every first-aid step and the safety texts. Resolves when done (or when it cannot be done).
 */
export async function prepareLanguage(lang: string, sources: unknown[]): Promise<void> {
  if (!isExtra(lang)) return;
  await loadLanguage(lang);
  if (langStatus(lang).state === 'fallback') return;
  const all = Array.from(collectPairs(sources));
  const d = getDict(lang);
  const missing = all.filter((t) => !(t in d));
  if (missing.length) {
    status.set(lang, { state: 'loading', note: 'preparing', count: Object.keys(d).length });
    bump();
    await request(lang, missing);
  }
  const n = Object.keys(getDict(lang)).length;
  status.set(lang, n > 0 ? { state: 'ready', count: n } : { state: 'fallback', note: 'translation not available' });
  bump();
}
