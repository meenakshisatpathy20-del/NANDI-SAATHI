import { tokens, containsPhrase } from '../nlp/normalize';
import { detectRoute, detectGlobalDanger, type RouteId } from '../nlp/intent';
import { understand, type Understanding } from '../ml/understand';
import { parseCommand } from '../nlp/parse';
import type { T } from '../i18n/lang';
import { checkAdvice, verdictSpeech } from './advice';
import { guardOrFallback } from './guard';
import { ROUTES } from '../routes/routes';
import { DRUG_FACTS, FOLK_FACTS, VET_ONLY, SELL_SICK_PHRASES, DELAY_PHRASES, REASSURE_PHRASES } from './knowledge';

/**
 * Saathi's answer to anything the farmer says outside a running route.
 * Offline and rule-based: it starts the right route, refuses to prescribe,
 * checks advice, or sends the case to a vet. Every reply passes the guard.
 */

export type Action = { type: 'route'; id: RouteId } | { type: 'vet' } | { type: 'readPrescription' } | { type: 'none' };

export interface ReplyContext {
  dangerActive?: boolean;
  prescribed?: string[];
  hasPrescription?: boolean;
}

export interface Reply {
  text: T;
  action: Action;
  blocked: string[];
  /** How the route was understood: keyword rules or the on-device ML model (which the farmer confirms). */
  understood?: Understanding;
}

const ASK_MEDICINE = ['kaunsi dawai', 'kya dawai', 'konsi dawai', 'dawai bata', 'dawa bata', 'dawai batao', 'kya dena', 'kya du', 'kya doon', 'injection laga', 'konsa injection', 'kaunsa injection', 'which medicine', 'what medicine', 'what drug', 'which injection', 'medicine name', 'dose', 'kitna ml', 'kitni goli', 'कौन सी दवा', 'कौनसी दवा', 'दवा बता', 'दवाई बता', 'क्या दूं', 'क्या दूँ', 'इंजेक्शन लगा', 'कितना ml', 'कितनी गोली'];
const ASK_PRESCRIPTION = ['parchi', 'prescription', 'doctor ne kya', 'doctor ne likha', 'dawai kab', 'dose kab', 'पर्ची', 'डॉक्टर ने क्या', 'डॉक्टर ने लिखा', 'दवा कब'];
const ADVICE_CHECK = ['ne kaha', 'ne bola', 'bata raha', 'forward', 'whatsapp', 'youtube', 'dukaan', 'dukandar', 'kehte hain', 'keh rahe', 'log kehte', 'sab kehte', 'कहते हैं', 'shopkeeper', 'neighbour', 'padosi', 'kya ye sahi', 'kya yeh sahi', 'sahi hai kya', 'is this right', 'is it safe', 'ने कहा', 'ने बोला', 'दुकानदार', 'पड़ोसी', 'क्या यह सही', 'सही है क्या'];
const ASK_NORMAL = ['normal hai', 'normal hai na', 'theek hai na', 'chinta ki baat', 'kuch hoga to nahi', 'is it normal', 'is it serious', 'सामान्य है', 'ठीक है ना', 'चिंता की बात'];

const OUTBREAK = ['lumpy', 'lampi', 'khurpaka', 'muh khur', 'mooh khur', 'fmd', 'outbreak', 'bimari fail', 'bimaari fail', 'gaon mein bimari', 'लम्पी', 'खुरपका', 'मुंह खुर', 'बीमारी फैल'];
const PROTECT = ['bachaun', 'bachayein', 'bachau', 'kaise bachaye', 'protect', 'prevent', 'roke', 'rokein', 'बचाऊं', 'बचाएं', 'रोकें'];

const has = (toks: string[], list: string[]) => list.some((p) => containsPhrase(toks, p));

const R = (hi: string, en: string): T => ({ hi, en });

export function respond(text: string, ctx: ReplyContext = {}): Reply {
  const toks = tokens(text);
  const out = (t: T, action: Action): Reply => {
    const g = guardOrFallback(t, { dangerActive: ctx.dangerActive, prescribed: ctx.prescribed });
    return { text: g.text, action: g.blocked.length ? { type: 'vet' } : action, blocked: g.blocked };
  };

  const danger = detectGlobalDanger(text);
  if (danger) return out(R(`यह ख़तरे का लक्षण है: ${danger.hi}। मैं अभी डॉक्टर को केस भेज रही हूँ। 1962 का बटन भी दबा सकते हैं।`, `That is a danger sign: ${danger.en}. I'm sending the case to a vet now. You can also press the 1962 button.`), { type: 'vet' });

  const cmd = parseCommand(text);
  if (cmd === 'vet' || cmd === 'help') return out(R('ठीक है, मैं डॉक्टर को केस भेज रही हूँ।', "Okay, I'm sending the case to a vet."), { type: 'vet' });

  if (has(toks, ASK_PRESCRIPTION) && ctx.hasPrescription) return out(R('डॉक्टर की पर्ची पढ़कर सुनाती हूँ।', "I'll read the vet's prescription to you."), { type: 'readPrescription' });

  // Advice from someone else: run the checker.
  const mentionsDrug = DRUG_FACTS.some((d) => d.names.some((n) => containsPhrase(toks, n)));
  const mentionsFolk = FOLK_FACTS.some((f) => f.phrases.some((p) => containsPhrase(toks, p)));
  if (has(toks, ADVICE_CHECK) || mentionsDrug || mentionsFolk) {
    const r = checkAdvice(text, { dangerActive: ctx.dangerActive });
    const action: Action = r.verdict === 'danger' || r.verdict === 'ask_vet' ? { type: 'vet' } : { type: 'none' };
    return out({ hi: verdictSpeech(r, 'hi'), en: verdictSpeech(r, 'en') }, action);
  }

  if (has(toks, ASK_MEDICINE) || has(toks, VET_ONLY.filter((n) => n.length > 5))) {
    return out(
      R('दवा या इंजेक्शन सिर्फ़ डॉक्टर लिख सकते हैं। ग़लत दवा से पशु की जान जा सकती है और दूध में दवा रह जाती है। मैं आपका केस डॉक्टर को भेज दूँ? तब तक मैं पहली मदद में साथ हूँ।', 'Only a vet can prescribe a medicine or injection. The wrong drug can kill the animal and leaves residues in milk. Shall I send your case to a vet? Meanwhile I can guide first aid.'),
      { type: 'vet' },
    );
  }

  if (has(toks, SELL_SICK_PHRASES)) return out(R('बीमार पशु को मंडी या मेले में मत ले जाइए। इससे बीमारी दूसरे गाँवों में फैलती है। पहले इलाज करवाइए।', "Please don't take a sick animal to a market or fair. It spreads disease to other villages. Get it treated first."), { type: 'none' });

  if (has(toks, DELAY_PHRASES)) {
    if (ctx.dangerActive) return out(R('नहीं, अभी ख़तरे के लक्षण हैं। इंतज़ार मत कीजिए। मैं डॉक्टर को केस भेज रही हूँ, 1962 भी बुला सकते हैं।', 'No, there are danger signs now. Do not wait. I am sending the case to a vet; you can also call 1962.'), { type: 'vet' });
    return out(R('इंतज़ार करने से पहले जाँच लेते हैं कि कोई ख़तरे का लक्षण तो नहीं। चलिए कुछ सवाल।', "Before waiting, let's check there are no danger signs. A few questions."), { type: 'route', id: 'triage' });
  }

  if (has(toks, ASK_NORMAL) || has(toks, REASSURE_PHRASES)) {
    if (ctx.dangerActive) return out(R('नहीं, अभी जो लक्षण हैं वे ख़तरे वाले हैं। डॉक्टर को दिखाना ज़रूरी है। मैं केस भेज रही हूँ।', 'No, the signs right now are danger signs. A vet must see the animal. I am sending the case.'), { type: 'vet' });
    return out(R('देखे बिना मैं नहीं कह सकती। चलिए दो मिनट में जाँच करते हैं।', "I can't say without checking. Let's check in two minutes."), { type: 'route', id: detectRoute(text) ?? 'triage' });
  }

  if (has(toks, OUTBREAK) && has(toks, PROTECT))
    return out(
      R('अपने पशुओं को बचाने के लिए: नए या बीमार पशु को बाकी से अलग बाँधिए, मक्खी-मच्छर भगाइए और नीम का धुआँ कीजिए, पशु को मेले या मंडी मत ले जाइए, और डॉक्टर से टीका लगवाइए। किसी पशु में गाँठ या मुँह में छाले दिखें तो मुझे बताइए, मैं सवाल पूछूँगी।', 'To protect your animals: keep new or sick animals apart, control flies and mosquitoes, do not take animals to fairs or markets, and get them vaccinated through a vet. If any animal shows lumps or mouth sores, tell me and I will ask a few questions.'),
      { type: 'none' },
    );

  const u = understand(text);
  if (u.route) {
    const title = ROUTES[u.route].title;
    const msg = u.route === 'triage'
      ? R('ठीक है, मैं आपके साथ हूँ। कुछ आसान सवाल पूछकर देखते हैं क्या हुआ है।', "Okay, I'm with you. Let me ask a few simple questions to find out what is wrong.")
      : R(`ठीक है, ${title.hi} के लिए एक-एक कदम चलते हैं।`, `Okay, let's go step by step for ${title.en.toLowerCase()}.`);
    return { ...out(msg, { type: 'route', id: u.route }), understood: u };
  }

  return out(R('मैं पशु की पहली मदद में साथ देती हूँ। बताइए क्या हुआ, या "समझ नहीं आ रहा" बोलिए, मैं सवाल पूछूँगी।', 'I help with first aid for cattle. Tell me what happened, or say "not sure" and I will ask questions.'), { type: 'route', id: 'triage' });
}
