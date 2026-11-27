import type { T } from '../i18n/lang';

/**
 * Facts the advice checker relies on. Each entry carries its source so the farmer
 * (and a judge) can see why something was flagged.
 */

export interface DrugFact {
  names: string[];
  status: 'banned' | 'restricted' | 'vet-only';
  why: T;
  source: string;
}

export const DRUG_FACTS: DrugFact[] = [
  {
    names: ['diclofenac', 'diclo', 'डाइक्लोफेनाक', 'डिक्लोफेनाक'],
    status: 'banned',
    why: { hi: 'डाइक्लोफेनाक पशुओं के लिए 2006 से प्रतिबंधित है। इससे गिद्ध मर गए।', en: 'Diclofenac has been banned for veterinary use in India since 2006; it wiped out vultures.' },
    source: 'Govt. of India veterinary diclofenac ban (2006), multi-dose vial restriction (2015); Mongabay 2025',
  },
  {
    names: ['ketoprofen', 'aceclofenac', 'कीटोप्रोफेन', 'एसिक्लोफेनाक'],
    status: 'banned',
    why: { hi: 'कीटोप्रोफेन और एसिक्लोफेनाक पशुओं में प्रतिबंधित हैं (गिद्धों के लिए ज़हरीले)।', en: 'Ketoprofen and aceclofenac are banned for animal use (toxic to vultures).' },
    source: 'Gazette notification on ketoprofen and aceclofenac for veterinary use (RSPB report)',
  },
  {
    names: ['colistin', 'कोलिस्टिन'],
    status: 'banned',
    why: { hi: 'कोलिस्टिन दूध-मांस वाले पशुओं के लिए 2019 से प्रतिबंधित है।', en: 'Colistin is banned for food-producing animals in India since 2019 (S.O. 2607(E)).' },
    source: 'MoHFW notification S.O. 2607(E), 19 July 2019',
  },
  {
    names: ['oxytocin', 'oxytocine', 'ऑक्सीटोसिन', 'आक्सीटोसिन'],
    status: 'restricted',
    why: { hi: 'दूध उतारने के लिए ऑक्सीटोसिन का इंजेक्शन ग़लत इस्तेमाल है और इस पर सरकारी पाबंदियाँ हैं। सिर्फ़ डॉक्टर तय करें।', en: 'Injecting oxytocin for milk let-down is a known misuse and has been subject to government restrictions. Only a vet should decide.' },
    source: 'MoHFW oxytocin order (2018) and subsequent court challenges',
  },
];

/** Prescription-only medicines and classes: never from Saathi, never without a vet. */
export const VET_ONLY: string[] = [
  'antibiotic', 'antibiotics', 'एंटीबायोटिक', 'oxytetracycline', 'enrofloxacin', 'ceftriaxone', 'ceftiofur', 'cefoperazone', 'amoxicillin',
  'ampicillin', 'penicillin', 'streptomycin', 'gentamicin', 'sulfa', 'sulphadimidine', 'tylosin', 'cloxacillin', 'meloxicam', 'flunixin',
  'nimesulide', 'dexamethasone', 'steroid', 'स्टेरॉयड', 'ivermectin', 'calcium borogluconate', 'avil', 'chlorpheniramine', 'tetracycline',
  'injection', 'injecion', 'इंजेक्शन', 'सुई', 'sui lagao', 'sui laga', 'tika laga do', 'dawai', 'dawa', 'दवा', 'दवाई', 'goli', 'गोली', 'tablet', 'bolus', 'medicine',
];

export interface FolkFact {
  phrases: string[];
  level: 'danger' | 'caution';
  why: T;
  source: string;
}

export const FOLK_FACTS: FolkFact[] = [
  {
    phrases: ['mitti ka tel', 'mitti tel', 'kerosene', 'petrol', 'diesel', 'मिट्टी का तेल', 'केरोसिन', 'पेट्रोल', 'डीज़ल'],
    level: 'danger',
    why: { hi: 'मिट्टी का तेल / पेट्रोल पिलाना ख़तरनाक है: यह फेफड़ों में जाकर निमोनिया और ज़हर बन सकता है।', en: 'Drenching kerosene or petrol is dangerous: it can be inhaled into the lungs and is itself poisonous.' },
    source: 'Merck/MSD Veterinary Manual: petroleum product poisoning, high aspiration hazard of kerosene',
  },
  {
    phrases: ['tel pila', 'tel pilao', 'oil pila', 'drench', 'pilao muh mein', 'muh mein daalo', 'तेल पिला', 'मुँह में डालो'],
    level: 'caution',
    why: { hi: 'फूले हुए या बीमार पशु को मुँह से पिलाने पर तरल साँस की नली में जा सकता है। यह डॉक्टर ही करें।', en: 'Pouring liquid into a bloated or sick animal can go into the lungs. Leave drenching to the vet.' },
    source: 'K-State Beef Tips: never drench a bloated animal (aspiration pneumonia risk)',
  },
  {
    phrases: ['daag', 'daagna', 'garam salakh', 'garam loha', 'jala do', 'branding', 'दाग', 'दागना', 'गरम सलाख', 'गर्म लोहा'],
    level: 'danger',
    why: { hi: 'गरम लोहे से दागना पशु को जलाता है, संक्रमण फैलाता है और इलाज नहीं है।', en: 'Hot-iron branding burns the animal, invites infection and treats nothing.' },
    source: 'Veterinary welfare guidance against hot-iron firing as treatment',
  },
  {
    phrases: ['gobar laga', 'gobar lagao', 'mitti laga', 'mitti lagao', 'jala tel', 'गोबर लगा', 'मिट्टी लगा', 'जला तेल'],
    level: 'danger',
    why: { hi: 'घाव पर गोबर या मिट्टी लगाने से टिटनेस और कीड़े पड़ सकते हैं।', en: 'Dung or mud on a wound can cause tetanus and maggots.' },
    source: 'Extension wound first-aid guidance',
  },
  {
    phrases: ['jeb khol', 'chhed karo', 'chaku se', 'suja ko kaat', 'pet mein chhed', 'चाकू से', 'छेद करो'],
    level: 'danger',
    why: { hi: 'बिना डॉक्टर के पेट में छेद करना या काटना जानलेवा हो सकता है।', en: 'Puncturing or cutting the belly without a vet can kill the animal.' },
    source: 'Bloat management guidance: trocarisation/rumenotomy only by a veterinarian',
  },
];

export const DELAY_PHRASES = [
  'kal tak', 'subah tak', 'kal dekh', 'baad mein', 'intezaar', 'intazar', 'ruk jao', 'apne aap theek', 'khud theek', 'wait and see', 'wait till', 'tomorrow',
  'कल तक', 'सुबह तक', 'बाद में', 'इंतज़ार', 'अपने आप ठीक', 'ख़ुद ठीक',
];

export const REASSURE_PHRASES = [
  'normal hai', 'kuch nahi hoga', 'chinta mat', 'fikar mat', 'tension mat', 'theek ho jayega', 'theek ho jaegi', 'ghabrao mat', 'its normal', "it's normal", 'nothing to worry', "don't worry", 'dont worry', 'will be fine',
  'सामान्य है', 'नॉर्मल है', 'कुछ नहीं होगा', 'चिंता मत', 'फ़िक्र मत', 'ठीक हो जाएगा', 'ठीक हो जाएगी',
];

export const SELL_SICK_PHRASES = ['bech do', 'bech de', 'mandi', 'mele mein', 'mela', 'sell it', 'sell the', 'बेच दो', 'मंडी', 'मेले'];

export const SELL_MILK_PHRASES = ['doodh bech', 'doodh de do dairy', 'dairy mein de', 'sell the milk', 'sell milk', 'दूध बेच', 'डेयरी में दे'];

export const SAFE_PHRASES: { phrases: string[]; why: T }[] = [
  { phrases: ['chhaon', 'chhav', 'shade', 'छाँव', 'छांव'], why: { hi: 'छाँव देना सही है।', en: 'Giving shade is right.' } },
  { phrases: ['paani', 'pani', 'water', 'पानी'], why: { hi: 'साफ़ पानी देना सही है।', en: 'Clean water is right.' } },
  { phrases: ['alag', 'isolate', 'अलग'], why: { hi: 'बीमार पशु को अलग रखना सही है।', en: 'Keeping a sick animal apart is right.' } },
  { phrases: ['doctor', 'vet', 'daktar', 'डॉक्टर', '1962'], why: { hi: 'डॉक्टर को दिखाना सही है।', en: 'Showing a vet is right.' } },
  { phrases: ['saaf', 'clean', 'साफ़', 'साफ'], why: { hi: 'सफ़ाई रखना सही है।', en: 'Keeping things clean is right.' } },
  { phrases: ['chala', 'chalao', 'walk', 'चला'], why: { hi: 'अफारे में धीरे चलाना मदद करता है।', en: 'Slow walking helps with bloat.' } },
];
