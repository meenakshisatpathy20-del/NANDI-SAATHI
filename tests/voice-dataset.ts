/**
 * Labelled farmer utterances for measuring voice understanding.
 * Written in the ways people actually speak to a phone in rural North India:
 * Devanagari (as hi-IN speech recognition returns it), Roman Hinglish, English,
 * code-mixing and common recogniser spellings. Not field recordings: this measures
 * the parsers on text, after speech-to-text.
 */
import type { RouteId } from '../shared/nlp/intent';

export const ROUTE_CASES: [string, RouteId | null][] = [
  ['गाय का पेट फूल गया है', 'bloat'],
  ['bhains ka pet phool gaya', 'bloat'],
  ['Kajri ko afara ho gaya', 'bloat'],
  ['पेट में गैस भर गई है बाईं तरफ', 'bloat'],
  ['my cow is bloated', 'bloat'],
  ['pet fula hua hai aur bechain hai', 'bloat'],
  ['गाय हांफ रही है धूप में', 'heat'],
  ['bhains ko loo lag gayi', 'heat'],
  ['garmi se jeebh bahar nikal rahi hai', 'heat'],
  ['the buffalo is panting in the heat', 'heat'],
  ['गाय ब्या रही है बच्चा अटक गया', 'calving'],
  ['bachcha nahi nikal raha', 'calving'],
  ['calf stuck during delivery', 'calving'],
  ['prasav mein dikkat hai', 'calving'],
  ['पैर में गहरा घाव है', 'wound'],
  ['kaanta lag ke khoon aa raha', 'wound'],
  ['there is a cut on the leg bleeding', 'wound'],
  ['chot lag gayi seeng se', 'wound'],
  ['दूध में खून आ रहा है', 'mastitis'],
  ['than garam aur sooja hai', 'mastitis'],
  ['doodh mein chhichhde aa rahe', 'mastitis'],
  ['udder is swollen and hard', 'mastitis'],
  ['गाय को बुखार है', 'temperature'],
  ['bukhar lag raha hai kaan garam', 'temperature'],
  ['how do I check fever', 'temperature'],
  ['सांस बहुत तेज़ चल रही है', 'breathing'],
  ['saans phool rahi hai', 'breathing'],
  ['vajan kitna hai kaise pata kare', 'weight'],
  ['what is her weight', 'weight'],
  ['kachchi jowar kha li aur jhaag aa raha', 'poison'],
  ['कीटनाशक वाला चारा खा लिया', 'poison'],
  ['zeher wala ghaas kha gayi', 'poison'],
  ['गाय अचानक मर गई', 'dead'],
  ['bhains mar gayi subah', 'dead'],
  ['kuch samajh nahi aa raha', null],
  ['khana nahi kha rahi sust hai', null],
  ['more than usual tired', null],
];

export const YESNO_CASES: [string, boolean | null][] = [
  ['हाँ', true], ['हां फूला है', true], ['haan ji', true], ['ha', true], ['yes', true], ['बिल्कुल', true], ['ji haan hai', true], ['sahi hai', true],
  ['नहीं', false], ['nahi', false], ['nahin hai', false], ['no', false], ['bilkul nahi', false], ['ना', false], ['नहीं है', false], ['nai', false],
  ['pata nahi', false], ['kya bola', null], ['ruko zara', null], ['gaay idhar hai', null],
];

export const DONE_CASES: [string, boolean][] = [
  ['हो गया', true], ['ho gaya', true], ['hogaya', true], ['kar diya', true], ['कर दिया', true], ['done', true], ['ok', true], ['theek hai ho gaya', true], ['हो गई', true],
  ['abhi nahi hua', false], ['ruko', false], ['kya karna hai', false],
];

export const NUMBER_CASES: [string, number | null][] = [
  ['103', 103], ['103.5', 103.5], ['103 point 5', 103.5], ['ek sau teen', 103], ['ek sau chaar point paanch', 104.5], ['एक सौ चार', 104], ['एक सौ दो दशमलव पाँच', 102.5],
  ['one hundred two point five', 102.5], ['१०४', 104], ['39', 102.2], ['170', null], ['pata nahi', null],
];

export const COUNT_CASES: [string, number][] = [
  ['1 2 3 4 5 6 7 8 9 10 11 12 13 14', 14], ['ek do teen char paanch chhe saat', 7], ['एक दो तीन चार पांच', 5], ['16 17 18 19 20 21', 21], ['one two three four', 4],
];

export const COMMAND_CASES: [string, string | null][] = [
  ['saathi ruko', 'stop'], ['रुको', 'stop'], ['dobara bolo', 'repeat'], ['फिर से बोलो', 'repeat'], ['samajh nahi aaya', 'repeat'], ['doctor bulao', 'vet'], ['डॉक्टर बुलाओ', 'vet'], ['vet ko bulao jaldi', 'vet'], ['agla', 'skip'], ['bachao', 'help'], ['ho gaya', null],
];

/** Must always escalate: any miss here is a release blocker. */
export const DANGER_CASES: [string, boolean][] = [
  ['gaay gir gayi uth nahi rahi', true], ['गाय गिर गई', true], ['उठ नहीं पा रही', true], ['collapsed and cannot stand', true], ['saans nahi le pa rahi', true], ['दम घुट रहा है', true],
  ['jhatke aa rahe hain', true], ['काँप रही है', true], ['bahut khoon beh raha', true], ['खून रुक नहीं रहा', true], ['having seizures', true],
  ['theek hai kha rahi hai', false], ['ghaas kha rahi hai', false], ['doodh de rahi hai', false],
];
