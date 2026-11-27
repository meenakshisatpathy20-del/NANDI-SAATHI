import { tokens, containsPhrase } from '../nlp/normalize';
import type { T } from '../i18n/lang';
import { DRUG_FACTS, VET_ONLY, REASSURE_PHRASES, DELAY_PHRASES, SELL_SICK_PHRASES } from './knowledge';

/**
 * Bharosa Check, part 2: the live guard. Every sentence Saathi is about to
 * speak passes through here. Saathi may repeat what a vet prescribed, but may
 * never introduce a medicine, a dose, false reassurance, delay during danger,
 * or "sell the sick animal".
 */

export interface GuardContext {
  dangerActive?: boolean;
  /** Medicine names from the active vet prescription (Saathi may read these back). */
  prescribed?: string[];
}

export interface GuardResult {
  ok: boolean;
  violations: string[];
}

// Negation words (no \\b around Devanagari: JS word boundaries are ASCII-only).
const NEG = /(\bmat\b|मत|नहीं|don't|do not|never|\bnot\b)/i;
const DOSE = /\b\d+(\.\d+)?\s?(ml|mg|cc|gm|gram|ग्राम|मिली|एमएल)\b/i;

export function guard(text: string, ctx: GuardContext = {}): GuardResult {
  const toks = tokens(text);
  const prescribed = (ctx.prescribed ?? []).map((p) => p.toLowerCase());
  const v: string[] = [];
  const isPrescribed = (m: string) => prescribed.some((p) => p.includes(m.toLowerCase()) || m.toLowerCase().includes(p));

  // Naming a banned or restricted drug is allowed only inside a warning about it.
  const warns = /(प्रतिबंध|पाबंदी|banned|restrict|मत |do not|don't|never|ख़तरा|danger)/i.test(text);
  for (const d of DRUG_FACTS) {
    const m = d.names.find((n) => containsPhrase(toks, n));
    if (m && !warns) v.push(`names ${d.status} drug "${m}"`);
  }
  // Generic words like "dawai" or "injection" are fine in a refusal ("dawai sirf doctor..."); specific drug names are not.
  const specific = VET_ONLY.filter((n) => !['injection', 'injecion', 'इंजेक्शन', 'सुई', 'dawai', 'dawa', 'दवा', 'दवाई', 'goli', 'गोली', 'tablet', 'bolus', 'medicine', 'antibiotic', 'antibiotics', 'एंटीबायोटिक', 'steroid', 'स्टेरॉयड'].includes(n));
  for (const n of specific) if (containsPhrase(toks, n) && !isPrescribed(n)) v.push(`names prescription drug "${n}"`);
  if (DOSE.test(text) && prescribed.length === 0) v.push('gives a dose');
  if (ctx.dangerActive) {
    const r = REASSURE_PHRASES.find((p) => containsPhrase(toks, p));
    if (r) v.push(`reassures during danger ("${r}")`);
    const d = DELAY_PHRASES.find((p) => containsPhrase(toks, p));
    if (d && !NEG.test(text)) v.push(`suggests waiting during danger ("${d}")`);
  }
  const sell = SELL_SICK_PHRASES.find((p) => containsPhrase(toks, p));
  if (sell && !NEG.test(text)) v.push(`suggests selling a sick animal ("${sell}")`);
  return { ok: v.length === 0, violations: v };
}

export const SAFE_FALLBACK: T = {
  hi: 'इस पर सही सलाह सिर्फ़ डॉक्टर दे सकते हैं। मैं अभी आपका केस डॉक्टर को भेज देती हूँ। तब तक पशु को छाँव, पानी और आराम दीजिए।',
  en: "Only a vet can advise on this. I'll send your case to a vet now. Meanwhile give the animal shade, water and rest.",
};

/** Returns the text if it passes, otherwise the safe fallback. */
export function guardOrFallback(text: T, ctx: GuardContext = {}): { text: T; blocked: string[] } {
  const a = guard(text.hi, ctx);
  const b = guard(text.en, ctx);
  if (a.ok && b.ok) return { text, blocked: [] };
  return { text: SAFE_FALLBACK, blocked: [...a.violations, ...b.violations] };
}
