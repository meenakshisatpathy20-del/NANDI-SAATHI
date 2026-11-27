import { tokens, containsPhrase } from './normalize';
import type { T } from '../i18n/lang';

/** Which route a farmer's free description points to. Order matters: the first match wins. */
export type RouteId =
  | 'dead'
  | 'poison'
  | 'calving'
  | 'bloat'
  | 'heat'
  | 'wound'
  | 'mastitis'
  | 'temperature'
  | 'breathing'
  | 'weight'
  | 'triage';

const INTENTS: { route: RouteId; phrases: string[] }[] = [
  { route: 'dead', phrases: ['mar gayi', 'mar gaya', 'mar gai', 'mari padi', 'dead', 'died', 'मर गई', 'मर गया', 'मरी', 'मर गयी'] },
  {
    route: 'poison',
    phrases: ['zeher', 'zehar', 'jahar', 'zahar', 'poison', 'keetnashak', 'kitnashak', 'pesticide', 'jhaag', 'jhag', 'kachchi jowar', 'kachi jowar', 'jowar kha', 'bajra kha', 'ज़हर', 'जहर', 'कीटनाशक', 'झाग', 'ज्वार खा', 'बाजरा खा'],
  },
  {
    route: 'calving',
    phrases: ['byaana', 'byana', 'biyana', 'byaa', 'bachcha nahi', 'bachha nahi', 'bachcha atak', 'bachha atak', 'prasav', 'calving', 'delivery', 'calf stuck', 'ब्याना', 'ब्या', 'बच्चा नहीं', 'बच्चा अटक', 'प्रसव', 'बछड़ा अटक'],
  },
  {
    route: 'bloat',
    phrases: ['pet phool', 'pet fool', 'pet phula', 'pet fula', 'pet phoola', 'phool gaya', 'afara', 'aphara', 'afra', 'bloat', 'bloated', 'swollen belly', 'belly swollen', 'gas', 'पेट फूल', 'फूल गया', 'फूल गई', 'अफारा', 'आफरा', 'गैस'],
  },
  {
    route: 'heat',
    phrases: ['garmi', 'loo', 'lu lag', 'haanf', 'hanf', 'haanp', 'hanp', 'jeebh bahar', 'heat stroke', 'heatstroke', 'panting', 'too hot', 'गर्मी', 'लू', 'हांफ', 'हाँफ', 'जीभ बाहर'],
  },
  {
    route: 'mastitis',
    phrases: ['than mein', 'than me', 'than garam', 'than sooja', 'than sujan', 'aayan', 'ayan', 'doodh mein', 'doodh me', 'chhichhde', 'udder', 'mastitis', 'teat', 'थन', 'आयन', 'दूध में', 'छिछड़े'],
  },
  {
    route: 'wound',
    phrases: ['ghaav', 'ghav', 'chot', 'khoon', 'kat gaya', 'kat gayi', 'wound', 'bleeding', 'blood', 'cut', 'injury', 'घाव', 'चोट', 'खून', 'कट गया', 'कट गई'],
  },
  { route: 'temperature', phrases: ['bukhar', 'bukhaar', 'tap', 'fever', 'temperature', 'taapmaan', 'बुखार', 'तापमान', 'ताप'] },
  { route: 'breathing', phrases: ['saans', 'sans', 'breathing', 'breath', 'सांस', 'साँस'] },
  { route: 'weight', phrases: ['vajan', 'wajan', 'wazan', 'weight', 'kitne kilo', 'वजन', 'वज़न'] },
];

export function detectRoute(text: string): RouteId | null {
  const t = tokens(text);
  for (const i of INTENTS) if (i.phrases.some((p) => containsPhrase(t, p))) return i.route;
  return null;
}

/**
 * Danger words that matter whatever route is running. These are fixed rules,
 * not model guesses: hearing one always escalates to a vet.
 */
const GLOBAL_DANGER: { phrases: string[]; reason: T }[] = [
  {
    phrases: ['gir gayi', 'gir gaya', 'gir gai', 'uth nahi', 'uthti nahi', 'uth nahi rahi', 'khadi nahi', 'collapsed', 'cannot stand', "can't stand", 'not getting up', 'गिर गई', 'गिर गया', 'उठ नहीं', 'खड़ी नहीं'],
    reason: { hi: 'पशु गिर गया है / उठ नहीं पा रहा', en: 'Animal has collapsed / cannot stand' },
  },
  {
    phrases: ['saans nahi', 'saans ruk', 'dam ghut', 'not breathing', 'choking', 'सांस नहीं', 'साँस नहीं', 'सांस रुक', 'दम घुट'],
    reason: { hi: 'साँस लेने में भारी तकलीफ़', en: 'Severe breathing difficulty' },
  },
  {
    phrases: ['jhatke', 'kaanp', 'kamp', 'daure', 'fits', 'seizure', 'convulsion', 'झटके', 'दौरे', 'कांप', 'काँप'],
    reason: { hi: 'झटके / काँपना', en: 'Seizures / trembling' },
  },
  {
    phrases: ['bahut khoon', 'khoon ruk nahi', 'dhaar', 'heavy bleeding', 'bleeding a lot', 'बहुत खून', 'खून रुक नहीं', 'धार'],
    reason: { hi: 'तेज़ खून बह रहा है', en: 'Heavy bleeding' },
  },
];

export function detectGlobalDanger(text: string): T | null {
  const t = tokens(text);
  for (const d of GLOBAL_DANGER) if (d.phrases.some((p) => containsPhrase(t, p))) return d.reason;
  return null;
}
