/**
 * HELD-OUT test set for the intent model. Written separately from the training
 * phrases (different wording, many without rule keywords) and never trained on.
 */
import type { Label } from '../shared/ml/train-data';

export const HOLDOUT: [string, Label][] = [
  // bloat
  ['uska pet ekdam fool kar kuppa ho gaya', 'bloat'],
  ['baayein taraf pet phoolkar oonchaa ho gaya hai', 'bloat'],
  ['बरसीम खाने के बाद पेट तन गया', 'bloat'],
  ['the left flank is blown up like a balloon', 'bloat'],
  ['pet pe thapki do to dhol jaisi awaaz aati', 'bloat'],
  ['पेट बहुत ज़्यादा फूला हुआ है', 'bloat'],
  // heat
  ['dhoop mein khadi thi ab muh khol ke hanf rahi', 'heat'],
  ['zubaan bahar nikaal ke saans le rahi garmi mein', 'heat'],
  ['तेज़ धूप में लू लगने जैसा लग रहा', 'heat'],
  ['she is gasping in this hot sun', 'heat'],
  ['garam hawa lag gayi lagta hai', 'heat'],
  // calving
  ['bachhda bahar nahi aa raha ghante se', 'calving'],
  ['byaate waqt sirf poonch dikh rahi', 'calving'],
  ['डिलीवरी में बच्चा फंस गया', 'calving'],
  ['the calf is coming backwards', 'calving'],
  ['jaer abhi tak nahi giri kal se', 'calving'],
  // wound
  ['kaanton wale taar mein phans ke chhil gayi', 'wound'],
  ['पैर से लगातार खून टपक रहा', 'wound'],
  ['a stray dog bit her leg', 'wound'],
  ['zakhm mein se badbu aa rahi', 'wound'],
  ['ladai mein seeng lag gaya, khoon nikla', 'wound'],
  // poison
  ['khet mein dawai chhidki thi wahi ghaas kha li', 'poison'],
  ['kachi chari khaane ke baad muh se jhaag', 'poison'],
  ['खाद की बोरी फाड़ कर खा गई', 'poison'],
  ['she ate leaves from a sprayed crop and is shaking', 'poison'],
  ['yuria wala paani pee liya', 'poison'],
  // dead
  ['raat ko theek thi subah mari padi thi', 'dead'],
  ['अचानक दम तोड़ दिया', 'dead'],
  ['our buffalo passed away suddenly', 'dead'],
  // mastitis
  ['dudhne par doodh mein lal dhaariyan', 'mastitis'],
  ['ek thann pathar jaisa sakht', 'mastitis'],
  ['दूध फटा फटा सा निकल रहा', 'mastitis'],
  ['milk has flakes and one quarter is hot', 'mastitis'],
  ['dudhte samay laat marti hai, aayan garam', 'mastitis'],
  // temperature
  ['badan bahut garam lag raha', 'temperature'],
  ['jwar chadh gaya hai shayad', 'temperature'],
  ['शरीर एकदम गरम है', 'temperature'],
  ['i think she is running a temperature', 'temperature'],
  // breathing
  ['khaas rahi hai aur saans jaldi jaldi', 'breathing'],
  ['सांस लेने में घरघराहट', 'breathing'],
  ['her ribs are moving very fast', 'breathing'],
  // weight
  ['dawa ke liye uska wazan chahiye', 'weight'],
  ['भैंस कितने किलो की होगी', 'weight'],
  ['how much does she weigh', 'weight'],
  // triage
  ['subah se kuch khaya hi nahi, bas baithi hai', 'triage'],
  ['doodh aadha reh gaya achanak', 'triage'],
  ['चमड़ी पर गोल गोल गांठ उभर आई', 'triage'],
  ['she is drooling a lot and limping', 'triage'],
  ['kuch to gadbad hai par pata nahi kya', 'triage'],
  ['jugali karna band kar diya', 'triage'],
  // none
  ['aaj to sab badhiya hai', 'none'],
  ['shukriya didi', 'none'],
  ['चारा डाल दिया है', 'none'],
  ['ok got it thanks', 'none'],
  ['kal mandi jaana hai', 'none'],
];
