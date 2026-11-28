/**
 * Training data for the on-device intent model.
 * Core phrases per route are written in the ways farmers describe problems
 * (Roman Hinglish, Devanagari, English), many WITHOUT the keywords the rule
 * parser uses. They are combined with natural prefixes and suffixes to make
 * the training set. The held-out test set (tests/ml-holdout.ts) is written
 * separately and never used for training.
 */
import type { RouteId } from '../nlp/intent';

export type Label = RouteId | 'none';

const CORE: Record<Label, string[]> = {
  bloat: [
    'pet phool gaya', 'pet tight ho gaya', 'pet dhol jaisa ho gaya', 'baayi taraf pet ubhra hua', 'pet bahut bada lag raha', 'pet tan gaya hai',
    'pet mein hawa bhar gayi', 'afara', 'gas ban gayi', 'pet bajta hai dhol ki tarah', 'jugali band aur pet phula', 'hara chara khaya aur pet phool gaya',
    'पेट फूल गया', 'पेट टाइट हो गया', 'पेट ढोल जैसा', 'बाईं तरफ़ पेट उभरा', 'अफारा हो गया', 'पेट में हवा भर गई',
    'belly is swollen', 'stomach looks tight like a drum', 'left side of the belly is puffed up', 'bloated after eating green fodder',
  ],
  heat: [
    'bahut haanf rahi', 'muh khol ke saans le rahi', 'jeebh bahar latak rahi', 'dhoop mein lu lag gayi', 'garmi se behaal', 'pasina aur haanfna',
    'dopahar mein gir padi garmi se', 'saans tez aur muh khula', 'chhaon nahi mili garmi lagi',
    'बहुत हांफ रही है', 'मुंह खोलकर सांस', 'जीभ बाहर लटक रही', 'लू लग गई', 'गर्मी से बेहाल',
    'panting with open mouth', 'tongue hanging out in the heat', 'heat stroke in the afternoon', 'too hot and breathing hard',
  ],
  calving: [
    'bachcha atak gaya', 'byaane mein dikkat', 'paani ki thaili dikh gayi par bachcha nahi', 'sirf ek pair dikh raha', 'bachcha ulta hai', 'zor laga rahi par kuch nahi nikla',
    'prasav ho raha', 'byaa rahi hai ghante bhar se', 'jer nahi giri',
    'बच्चा अटक गया', 'ब्याने में दिक्कत', 'पानी की थैली दिखी', 'सिर्फ़ एक पैर दिख रहा', 'प्रसव में परेशानी',
    'calf is stuck', 'cow in labour for an hour', 'only one leg of the calf is out', 'difficult delivery', 'water bag out but no calf',
  ],
  wound: [
    'pair kat gaya', 'khoon beh raha', 'seeng se chot lagi', 'kaanta ghus gaya', 'taar se chhil gaya', 'gehra zakhm', 'ghaav mein keede',
    'kutte ne kaat liya', 'jagah jagah se chamdi chhil gayi',
    'पैर कट गया', 'खून बह रहा', 'चोट लगी', 'गहरा ज़ख्म', 'घाव में कीड़े', 'कुत्ते ने काट लिया',
    'there is a deep cut', 'leg is bleeding', 'injured by barbed wire', 'dog bite on the leg', 'wound has maggots',
  ],
  poison: [
    'kachchi jowar kha li', 'spray wala chara kha gayi', 'muh se jhaag', 'kuch zehreela kha liya', 'achanak kaampne lagi chara khane ke baad',
    'keetnashak wale khet mein chari', 'sookhe mein ugi jowar khayi', 'yuriya kha gayi', 'boriya khol ke khaad kha li',
    'कच्ची ज्वार खा ली', 'मुंह से झाग', 'ज़हरीला कुछ खा लिया', 'कीटनाशक वाला चारा', 'यूरिया खा गई',
    'ate young sorghum', 'foaming at the mouth after grazing', 'ate fertiliser from the sack', 'grazed in a sprayed field',
  ],
  dead: [
    'mar gayi', 'subah mari mili', 'achanak khatam ho gayi', 'saans band ho gayi aur mar gayi', 'naak se kaala khoon aur mar gayi',
    'मर गई', 'सुबह मरी मिली', 'अचानक ख़त्म हो गई', 'नाक से काला खून',
    'the cow died suddenly', 'found dead in the morning', 'buffalo is dead',
  ],
  mastitis: [
    'doodh mein khoon', 'doodh mein chhichhde', 'than garam aur sujan', 'ek than sakht ho gaya', 'doodh patla pani jaisa', 'doodh phata hua aa raha',
    'aayan sooj gaya', 'dudhte waqt dard se laat maarti', 'ek than se doodh kam',
    'दूध में खून', 'दूध में छिछड़े', 'थन गरम और सूजा', 'आयन सूज गया', 'दूध पानी जैसा',
    'blood in the milk', 'clots in the milk', 'udder is hot and swollen', 'one teat is hard', 'milk looks watery',
  ],
  temperature: [
    'bukhar hai', 'kaan garam hain', 'sharir tap raha', 'thandi pad gayi', 'tapmaan kaise naapein', 'thermometer kaise lagayein', 'kaanp rahi aur garam',
    'बुखार है', 'कान गरम हैं', 'शरीर तप रहा', 'तापमान कैसे नापें',
    'she has a fever', 'body feels hot', 'how to check temperature', 'ears are cold and she is weak',
  ],
  breathing: [
    'saans tez hai', 'saans gin ni hai', 'pasliyan tezi se chal rahi', 'saans mein ghar ghar', 'khaansi aur tez saans', 'naak se paani aur saans phoolna',
    'सांस तेज़ है', 'पसलियां तेज़ चल रही', 'खांसी और सांस',
    'breathing fast', 'count her breaths', 'coughing and breathing heavily', 'ribs moving fast',
  ],
  weight: [
    'vajan kitna hai', 'kitne kilo ki hai', 'vajan naapna hai', 'doctor ne vajan poocha', 'feete se vajan',
    'वज़न कितना है', 'कितने किलो की', 'वज़न नापना है',
    'how heavy is she', 'need her weight for medicine', 'measure weight with tape',
  ],
  triage: [
    'kuch samajh nahi aa raha', 'sust hai', 'khana nahi kha rahi', 'chup chap baithi hai', 'jugali nahi kar rahi', 'doodh achanak kam ho gaya', 'theek nahi lag rahi',
    'chamdi pe gaanthen', 'muh mein chhale aur laar', 'langda ke chal rahi', 'aankh se paani',
    'समझ नहीं आ रहा', 'सुस्त है', 'खाना नहीं खा रही', 'जुगाली नहीं कर रही', 'दूध कम हो गया', 'चमड़ी पर गांठें', 'मुंह में छाले',
    'she is dull and not eating', 'milk suddenly dropped', 'lumps on the skin', 'limping and drooling', 'something is wrong but I do not know what',
  ],
  none: [
    'haan', 'nahi', 'theek hai', 'aaj doodh achha diya', 'chara daal diya', 'gaay theek hai', 'kal milte hain', 'namaste', 'dhanyavaad', 'kitne baje hain',
    'हाँ', 'नहीं', 'धन्यवाद', 'गाय ठीक है', 'चारा डाल दिया',
    'thank you', 'all good today', 'hello', 'what time is it', 'she gave good milk',
  ],
};

const PREFIX = ['', 'meri gaay ka ', 'meri bhains ka ', 'Kajri ka ', 'Gauri ka ', 'मेरी गाय का ', 'मेरी भैंस का ', 'my cow ', 'my buffalo ', 'didi ', 'bhaiya ', 'jaldi batao '];
const SUFFIX = ['', ' hai', ' ho gaya hai', ' kya karun', ' subah se', ' do din se', ' है', ' क्या करूं', ' since morning', ' please help', ' abhi abhi', ' bahut pareshan hoon'];

/** Deterministic augmentation (no randomness, so training is reproducible). */
export function trainingSet(): [string, Label][] {
  const out: [string, Label][] = [];
  for (const [label, phrases] of Object.entries(CORE) as [Label, string[]][]) {
    phrases.forEach((p, i) => {
      out.push([p, label]);
      for (let k = 0; k < 4; k++) {
        const pre = PREFIX[(i * 3 + k * 5) % PREFIX.length];
        const suf = SUFFIX[(i * 7 + k * 3) % SUFFIX.length];
        out.push([`${label === 'none' ? '' : pre}${p}${suf}`.trim(), label]);
      }
    });
  }
  return out;
}

export const LABELS = Object.keys(CORE) as Label[];
