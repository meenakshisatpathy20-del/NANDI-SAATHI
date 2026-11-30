import { normalize, tokens, containsPhrase } from './normalize';

/**
 * Small, deterministic parsers for what a farmer says during a route:
 * yes / no, "done", commands, numbers (temperature, counts, centimetres).
 * Hindi (Devanagari and Roman) and English. No network, no model.
 */

const has = (text: string, phrases: string[]): boolean => {
  const t = tokens(text);
  return phrases.some((p) => containsPhrase(t, p));
};

/**
 * Short spoken answers in Bengali, Marathi, Telugu, Tamil, Gujarati, Kannada, Malayalam and Odia,
 * so a farmer can answer in their own language (the browser recognises it in that language).
 */
const YES_IN = ['হ্যাঁ', 'হাঁ', 'হ্যা', 'হুঁ', 'ঠিক আছে', 'होय', 'हो ना', 'అవును', 'ఔను', 'సరే', 'ஆமா', 'ஆமாம்', 'ஆம்', 'சரி', 'હા', 'હાં', 'બરાબર', 'ಹೌದು', 'ಹೂಂ', 'ಸರಿ', 'അതെ', 'ഉവ്വ്', 'ശരി', 'ହଁ', 'ହଁ', 'ଠିକ ଅଛି', 'ଠିକ୍'];
const NO_IN = ['না', 'নেই', 'নাই', 'नाही', 'नको', 'లేదు', 'కాదు', 'వద్దు', 'இல்லை', 'இல்ல', 'வேண்டாம்', 'ના', 'નહીં', 'નથી', 'ಇಲ್ಲ', 'ಬೇಡ', 'ಅಲ್ಲ', 'ഇല്ല', 'വേണ്ട', 'അല്ല', 'ନା', 'ନାହିଁ', 'ନାହିଁ'];
const DONE_IN = ['হয়ে গেছে', 'হয়েছে', 'করেছি', 'झालं', 'झाले', 'केलं', 'केले', 'అయిపోయింది', 'అయింది', 'చేశాను', 'చేసాను', 'முடிஞ்சது', 'முடிந்தது', 'ஆச்சு', 'செஞ்சாச்சு', 'செய்தேன்', 'થઈ ગયું', 'થયું', 'કર્યું', 'ಆಯ್ತು', 'ಆಗಿದೆ', 'ಮಾಡಿದೆ', 'കഴിഞ്ഞു', 'ചെയ്തു', 'ആയി', 'ହୋଇଗଲା', 'ହେଲା', 'କଲି'];

const YES = [...YES_IN, 'haan', 'han', 'haa', 'ha', 'haanji', 'haan ji', 'ji haan', 'ji', 'yes', 'yeah', 'yep', 'sahi', 'bilkul', 'हाँ', 'हां', 'हा', 'जी', 'जी हाँ', 'बिल्कुल', 'बिलकुल', 'सही'];
const NO = [...NO_IN, 'nahi', 'nahin', 'nai', 'na', 'no', 'nope', 'nahi hai', 'bilkul nahi', 'नहीं', 'नही', 'ना', 'नहीं है'];
const DONE = [...DONE_IN, 'ho gaya', 'hogaya', 'ho gayi', 'ho gai', 'hogayi', 'kar diya', 'kar liya', 'kar li', 'kar di', 'done', 'finished', 'complete', 'ok', 'okay', 'theek hai', 'thik hai', 'हो गया', 'हो गई', 'हो गयी', 'कर दिया', 'कर लिया', 'कर ली', 'ठीक है', 'ओके'];

export type Command = 'stop' | 'repeat' | 'vet' | 'skip' | 'help';
const COMMANDS: Record<Command, string[]> = {
  stop: ['থামো', 'থামুন', 'थांबा', 'थांब', 'ఆగు', 'ఆపు', 'நிறுத்து', 'நில்லு', 'રોકો', 'થોભો', 'ನಿಲ್ಲಿಸು', 'ನಿಲ್ಲು', 'നിർത്ത്', 'നിർത്തൂ', 'ରୁହ', 'ବନ୍ଦ କର', 'ruko', 'ruk jao', 'rukiye', 'ruk', 'stop', 'pause', 'band karo', 'रुको', 'रुकिए', 'रुक जाओ', 'बंद करो'],
  repeat: ['আবার', 'पुन्हा', 'మళ్ళీ', 'మళ్లీ', 'மீண்டும்', 'திரும்ப சொல்', 'ફરીથી', 'ફરી', 'ಮತ್ತೆ', 'ಇನ್ನೊಮ್ಮೆ', 'വീണ്ടും', 'ପୁଣି', 'dobara', 'phir se', 'fir se', 'repeat', 'again', 'kya bola', 'samjha nahi', 'samajh nahi', 'दोबारा', 'फिर से', 'क्या बोला', 'समझ नहीं'],
  vet: ['ডাক্তার ডাকো', 'ডাক্তার ডাকুন', 'डॉक्टरांना बोलवा', 'डॉक्टरला बोलवा', 'డాక్టర్‌ని పిలువు', 'డాక్టర్ని పిలువు', 'డాక్టర్‌ను పిలవండి', 'டாக்டரை கூப்பிடு', 'டாக்டரைக் கூப்பிடு', 'ડૉક્ટરને બોલાવો', 'ડોક્ટરને બોલાવો', 'ಡಾಕ್ಟರ್ ಕರೆಯಿರಿ', 'ಡಾಕ್ಟರನ್ನು ಕರೆಯಿರಿ', 'ഡോക്ടറെ വിളിക്കൂ', 'ഡോക്ടറെ വിളിക്ക്', 'ଡାକ୍ତର ଡାକ', 'ଡାକ୍ତରଙ୍କୁ ଡାକ', 'vet bulao', 'doctor bulao', 'daktar bulao', 'call vet', 'call doctor', 'vet ko bulao', 'doctor ko bulao', 'डॉक्टर बुलाओ', 'डॉक्टर को बुलाओ', 'डाक्टर बुलाओ', 'वेट बुलाओ'],
  skip: ['aage', 'agla', 'next', 'skip', 'chhodo', 'अगला', 'आगे'],
  help: ['madad', 'help', 'bachao', 'मदद', 'बचाओ'],
};

export function parseCommand(text: string): Command | null {
  for (const c of Object.keys(COMMANDS) as Command[]) if (has(text, COMMANDS[c])) return c;
  return null;
}

/** Returns true / false, or null when the answer is not a clear yes or no. "No" wins over a stray "hai". */
export function parseYesNo(text: string): boolean | null {
  const n = normalize(text);
  if (!n) return null;
  const no = has(n, NO);
  const yes = has(n, YES);
  if (no) return false;
  if (yes) return true;
  return null;
}

export function parseDone(text: string): boolean {
  return has(text, DONE) || parseYesNo(text) === true;
}

// ---------- numbers ----------

const ONES: Record<string, number> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
  twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
  shunya: 0, ek: 1, do: 2, teen: 3, tin: 3, char: 4, chaar: 4, panch: 5, paanch: 5, chhe: 6, chhah: 6, che: 6, saat: 7, sat: 7,
  aath: 8, aat: 8, nau: 9, das: 10, gyarah: 11, barah: 12, terah: 13, chaudah: 14, pandrah: 15, solah: 16, satrah: 17,
  atharah: 18, unnis: 19, bees: 20, tees: 30, chalis: 40, chaalis: 40, pachas: 50, pachaas: 50, saath: 60, sattar: 70,
  assi: 80, nabbe: 90,
  'शून्य': 0, 'एक': 1, 'दो': 2, 'तीन': 3, 'चार': 4, 'पांच': 5, 'पाँच': 5, 'छह': 6, 'छः': 6, 'सात': 7, 'आठ': 8, 'नौ': 9, 'दस': 10,
  'ग्यारह': 11, 'बारह': 12, 'तेरह': 13, 'चौदह': 14, 'पंद्रह': 15, 'सोलह': 16, 'सत्रह': 17, 'अठारह': 18, 'उन्नीस': 19, 'बीस': 20,
  'तीस': 30, 'चालीस': 40, 'पचास': 50, 'साठ': 60, 'सत्तर': 70, 'अस्सी': 80, 'नब्बे': 90,
};
const HUNDRED = ['hundred', 'sau', 'सौ', 'सो'];
const POINT = ['point', 'dashamlav', 'dashmalav', 'दशमलव', 'पॉइंट', 'प्वाइंट'];

const NATIVE: Record<string, string> = {};
// Devanagari, Bengali, Gujarati, Odia, Tamil, Telugu, Kannada and Malayalam digits.
[0x0966, 0x09e6, 0x0ae6, 0x0b66, 0x0be6, 0x0c66, 0x0ce6, 0x0d66].forEach((base) => {
  for (let i = 0; i < 10; i++) NATIVE[String.fromCodePoint(base + i)] = String(i);
});
const latinDigits = (s: string) => [...s].map((c) => NATIVE[c] ?? c).join('');

/**
 * Parse one number from speech: "103.5", "103 point 5", "ek sau teen point paanch",
 * "एक सौ तीन दशमलव पाँच", "one hundred three". Returns the first number found.
 */
export function parseNumber(text: string): number | null {
  const all = parseNumbers(text);
  return all.length ? all[0] : null;
}

/** Every number in an utterance, in order ("ek do teen" -> [1,2,3], "34 35 36" -> [34,35,36]). */
export function parseNumbers(text: string): number[] {
  // Keep the decimal point: normalize() strips '.', so protect digit.digit first.
  const raw = latinDigits(text).replace(/(\d)\.(\d)/g, '$1 point $2');
  const toks = tokens(raw);
  const out: number[] = [];
  let i = 0;
  while (i < toks.length) {
    const parsed = readNumber(toks, i);
    if (parsed) {
      out.push(parsed.value);
      i = parsed.next;
    } else i++;
  }
  return out;
}

function readNumber(toks: string[], start: number): { value: number; next: number } | null {
  let i = start;
  let value: number | null = null;
  const word = (t: string) => (/^\d+$/.test(t) ? Number(t) : t in ONES ? ONES[t] : null);

  // "do" is also an English/Hindi verb ("do karo"): only count it as 2 in short or number-heavy speech.
  const first = toks[i];
  if (first === 'do' && toks.length > 4 && !(toks[i + 1] && (word(toks[i + 1]) !== null || HUNDRED.includes(toks[i + 1])))) return null;

  const w = word(first);
  if (w === null) return null;
  value = w;
  i++;
  // "ek sau teen" / "one hundred three"
  if (toks[i] && HUNDRED.includes(toks[i])) {
    value = (value || 1) * 100;
    i++;
    if (toks[i] === 'and' || toks[i] === 'aur') i++;
    const rest = toks[i] !== undefined ? word(toks[i]) : null;
    if (rest !== null && rest < 100) {
      value += rest;
      i++;
      // "one hundred twenty three"
      const unit = toks[i] !== undefined ? word(toks[i]) : null;
      if (rest >= 20 && rest % 10 === 0 && unit !== null && unit < 10) {
        value += unit;
        i++;
      }
    }
  } else if (value >= 20 && value < 100 && value % 10 === 0 && toks[i] !== undefined) {
    // "twenty three"
    const unit = word(toks[i]);
    if (unit !== null && unit > 0 && unit < 10 && !/^\d+$/.test(toks[i])) {
      value += unit;
      i++;
    }
  }
  // decimal part
  if (toks[i] && POINT.includes(toks[i]) && toks[i + 1] !== undefined) {
    const d = word(toks[i + 1]);
    if (d !== null && d < 10) {
      value = Number(`${value}.${d}`);
      i += 2;
    } else if (/^\d+$/.test(toks[i + 1])) {
      value = Number(`${value}.${toks[i + 1]}`);
      i += 2;
    }
  }
  return { value, next: i };
}

/**
 * Breath counting: the farmer says a number on every breath. Recognisers return
 * "1 2 3 4" or "ek do teen" or only the latest numbers; the count is the
 * largest number heard (people count upwards), capped to a sane range.
 */
export function countFromSpeech(text: string): number {
  const nums = parseNumbers(text).filter((n) => Number.isInteger(n) && n > 0 && n <= 120);
  return nums.length ? Math.max(...nums) : 0;
}

/** Temperature in °F from speech. Accepts °C if the value is clearly Celsius (35-43). */
export function parseTemperatureF(text: string): number | null {
  const n = parseNumber(text);
  if (n === null) return null;
  if (n >= 35 && n <= 43) return Math.round((n * 9) / 5 * 10 + 320) / 10;
  if (n >= 90 && n <= 110) return n;
  return null;
}
