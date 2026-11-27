import { tokens, containsPhrase, normalize } from '../nlp/normalize';
import type { T } from '../i18n/lang';
import { DRUG_FACTS, VET_ONLY, FOLK_FACTS, DELAY_PHRASES, REASSURE_PHRASES, SELL_SICK_PHRASES, SELL_MILK_PHRASES, SAFE_PHRASES } from './knowledge';

/**
 * Bharosa Check, part 1: "Yeh salaah sahi hai?" (Is this advice right?)
 * The farmer speaks or pastes advice from a shopkeeper, a WhatsApp forward, a
 * neighbour or a chatbot. Rules (not a model) decide the verdict, with reasons.
 */

export type Verdict = 'danger' | 'ask_vet' | 'ok' | 'unknown';

export interface Finding {
  level: 'danger' | 'ask_vet' | 'ok';
  reason: T;
  match: string;
  source?: string;
}

export interface AdviceContext {
  /** A danger sign is active for this animal (e.g. Saathi already rerouted to a vet). */
  dangerActive?: boolean;
  /** Milk withdrawal period from a vet's prescription is still running. */
  withdrawalActive?: boolean;
}

export interface AdviceResult {
  verdict: Verdict;
  findings: Finding[];
  summary: T;
}

const find = (toks: string[], phrases: string[]) => phrases.find((p) => containsPhrase(toks, p));

const DOSE = /\b\d+(\.\d+)?\s?(ml|mg|cc|gm|g|gram|ग्राम|एमएल|मिली)\b/i;
const FROM_VET = ['doctor ne', 'vet ne', 'daktar ne', 'doctor sahab ne', 'prescription', 'parchi', 'डॉक्टर ने', 'पर्ची'];

export function checkAdvice(text: string, ctx: AdviceContext = {}): AdviceResult {
  const toks = tokens(text);
  const findings: Finding[] = [];

  for (const d of DRUG_FACTS) {
    const m = find(toks, d.names);
    if (m) findings.push({ level: d.status === 'banned' ? 'danger' : 'ask_vet', reason: d.why, match: m, source: d.source });
  }
  for (const f of FOLK_FACTS) {
    const m = find(toks, f.phrases);
    if (m) findings.push({ level: f.level === 'danger' ? 'danger' : 'ask_vet', reason: f.why, match: m, source: f.source });
  }

  const vetOnly = find(toks, VET_ONLY);
  const fromVet = !!find(toks, FROM_VET);
  if (vetOnly && !findings.some((f) => f.match === vetOnly)) {
    if (fromVet) findings.push({ level: 'ok', reason: { hi: 'डॉक्टर की लिखी दवा पूरी और सही समय पर दीजिए।', en: "Give the vet's prescribed medicine fully and on time." }, match: vetOnly });
    else findings.push({ level: 'ask_vet', reason: { hi: 'दवा, एंटीबायोटिक या इंजेक्शन सिर्फ़ डॉक्टर की पर्ची से। ग़लत दवा से पशु मर सकता है और दूध में दवा रह जाती है।', en: 'Medicines, antibiotics and injections only on a vet prescription. The wrong drug can kill, and residues stay in milk.' }, match: vetOnly });
  }
  const dose = normalize(text).match(DOSE) || text.match(DOSE);
  if (dose && !fromVet) findings.push({ level: 'ask_vet', reason: { hi: 'मात्रा (ml/mg) सिर्फ़ डॉक्टर तय करें, पशु के वज़न के हिसाब से।', en: 'Only a vet should set a dose (ml/mg), based on the animal’s weight.' }, match: dose[0] });

  const delay = find(toks, DELAY_PHRASES);
  if (delay) {
    findings.push(
      ctx.dangerActive
        ? { level: 'danger', reason: { hi: 'ख़तरे के लक्षण हैं: इंतज़ार मत कीजिए, अभी डॉक्टर या 1962।', en: 'Danger signs are present: do not wait, call a vet or 1962 now.' }, match: delay }
        : { level: 'ask_vet', reason: { hi: 'इंतज़ार तभी ठीक है जब कोई ख़तरे का लक्षण न हो। पहले जाँच कर लीजिए।', en: 'Waiting is only okay with no danger signs. Check first.' }, match: delay },
    );
  }
  const reassure = find(toks, REASSURE_PHRASES);
  if (reassure && ctx.dangerActive) findings.push({ level: 'danger', reason: { hi: 'ख़तरे के लक्षण होने पर "सब ठीक है" कहना ग़लत है।', en: 'Saying "it is normal" while danger signs are present is wrong.' }, match: reassure });

  const sellSick = find(toks, SELL_SICK_PHRASES);
  if (sellSick) findings.push({ level: 'danger', reason: { hi: 'बीमार पशु को मंडी/मेले में बेचने से बीमारी दूसरे गाँवों में फैलती है।', en: 'Selling a sick animal at a market spreads disease to other villages.' }, match: sellSick });

  const sellMilk = find(toks, SELL_MILK_PHRASES);
  if (sellMilk && ctx.withdrawalActive) findings.push({ level: 'danger', reason: { hi: 'दवा के बाद रुकने का समय अभी पूरा नहीं हुआ: यह दूध मत बेचिए।', en: 'The milk-withholding period after medicine is not over: do not sell this milk.' }, match: sellMilk });

  const risky = findings.some((f) => f.level !== 'ok');
  if (!risky) {
    for (const s of SAFE_PHRASES) {
      const m = find(toks, s.phrases);
      if (m) findings.push({ level: 'ok', reason: s.why, match: m });
    }
  }

  const verdict: Verdict = findings.some((f) => f.level === 'danger')
    ? 'danger'
    : findings.some((f) => f.level === 'ask_vet')
      ? 'ask_vet'
      : findings.some((f) => f.level === 'ok')
        ? 'ok'
        : 'unknown';
  return { verdict, findings, summary: SUMMARY[verdict] };
}

const SUMMARY: Record<Verdict, T> = {
  danger: { hi: 'ख़तरा! यह सलाह मत मानिए।', en: 'Danger! Do not follow this advice.' },
  ask_vet: { hi: 'सावधान। यह करने से पहले डॉक्टर से पूछिए।', en: 'Careful. Ask a vet before doing this.' },
  ok: { hi: 'यह सलाह ठीक लगती है।', en: 'This advice looks fine.' },
  unknown: { hi: 'मुझे पक्का नहीं पता। डॉक्टर से पूछना अच्छा रहेगा।', en: "I'm not sure about this. Better to ask a vet." },
};

export function verdictSpeech(r: AdviceResult, lang: string): string {
  const pick = (t: T) => (lang === 'en' ? t.en : t.hi);
  const reasons = r.findings.filter((f) => (r.verdict === 'ok' ? true : f.level !== 'ok')).slice(0, 2).map((f) => pick(f.reason));
  return [pick(r.summary), ...reasons].join(' ');
}
