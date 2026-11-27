import type { Route, NumberRule, Danger } from './types';
import type { RouteId } from '../nlp/intent';

/**
 * First-aid routes. Every instruction Saathi speaks comes from here: the AI never
 * invents medical steps. Content follows published veterinary extension guidance
 * (sources per route) and is marked for review by veterinarians in the app.
 * No route names a medicine or a dose. Medicines come only from a vet's prescription.
 */

const SRC = {
  vt: 'Virginia Tech Extension APSC-169: normal temperature 100.4-103.1°F; resting respiration 18-28/min dairy, 10-30/min beef',
  fas: 'FAS Scotland cattle health factsheet: adult cow respiration up to 26-50/min',
  ksuBloat: 'K-State Beef Tips (2026), Managing bloat in beef cattle: do not drench a bloated animal (aspiration risk)',
  merckPetro: 'Merck/MSD Veterinary Manual, Petroleum product poisoning: kerosene has a high aspiration hazard',
  ivriBloat: 'IVRI extension literature: severe bloat signs (distended abdomen, tongue protruding, head extended)',
  tamuHeat: 'Texas A&M AgriLife, Heat stress in cattle: shade, water, cooling; THI bands',
  calving: 'University extension calving guides: normal presentation is two front feet with the nose on top; seek help if no progress ~30 minutes after the water bag appears',
  wound: 'Extension first-aid guidance: firm pressure for bleeding, clean water, keep flies off, no mud or dung on wounds',
  poison: 'Reported Indian cases of cyanide (young sorghum) and nitrate (sorghum, oats, bajra) poisoning; FAO-indexed study separating nitrate poisoning from anthrax',
  anthrax: 'WOAH / animal husbandry advisories: do not open carcasses of suspected anthrax; report to the veterinary department',
  schaeffer: "Schaeffer's formula: weight (kg) ≈ heart girth² (cm) × body length (cm) / 10840",
  mastitis: 'Extension mastitis guidance: strip the first milk on a dark cup or cloth to see clots; hot, swollen, cold or discoloured quarters need a vet',
};

const tempRules: NumberRule[] = [
  { op: '>=', value: 105, danger: { level: 'emergency', reason: { hi: 'बहुत तेज़ बुखार (105°F या ज़्यादा)', en: 'Very high temperature (105°F or more)' } } },
  { op: '>=', value: 103.5, danger: { level: 'today', reason: { hi: 'बुखार (103.5°F या ज़्यादा)', en: 'Fever (103.5°F or more)' } } },
  { op: '<=', value: 99.5, danger: { level: 'emergency', reason: { hi: 'तापमान बहुत कम (99.5°F या कम)', en: 'Temperature too low (99.5°F or less)' } } },
  { op: '>=', value: 0, note: { hi: 'तापमान सामान्य दायरे में है।', en: 'Temperature is in the normal range.' } },
];

const breathRules: NumberRule[] = [
  { op: '>=', value: 60, danger: { level: 'emergency', reason: { hi: 'साँस बहुत तेज़ (60 या ज़्यादा प्रति मिनट)', en: 'Very fast breathing (60 or more per minute)' } } },
  { op: '>=', value: 40, danger: { level: 'today', reason: { hi: 'साँस तेज़ (40 या ज़्यादा प्रति मिनट)', en: 'Fast breathing (40 or more per minute)' } } },
  { op: '>=', value: 0, note: { hi: 'आराम में साँस सामान्य लग रही है।', en: 'Resting breathing looks normal.' } },
];

const emergency = (hi: string, en: string): Danger => ({ level: 'emergency', reason: { hi, en } });
const today = (hi: string, en: string): Danger => ({ level: 'today', reason: { hi, en } });

export const ROUTES: Record<RouteId, Route> = {
  bloat: {
    id: 'bloat',
    title: { hi: 'पेट फूलना (अफारा)', en: 'Bloat' },
    icon: '🎈',
    kind: 'emergency',
    intro: { hi: 'घबराइए मत, मैं आपके साथ हूँ। अफारे में एक-एक कदम चलते हैं।', en: "Don't panic, I'm with you. Let's handle the bloat one step at a time." },
    steps: [
      { id: 'left', expect: 'yesno', say: { hi: 'क्या पेट का बायाँ हिस्सा ऊपर तक फूला हुआ है? हाँ या नहीं बोलिए।', en: 'Is the left side of the belly swollen up high? Say yes or no.' }, scene: { focus: 'leftFlank', cow: { bloat: 1 } }, no: { switchTo: 'triage', note: { hi: 'शायद अफारा नहीं है। कुछ और सवाल पूछती हूँ।', en: 'It may not be bloat. Let me ask a few more questions.' } } },
      { id: 'distress', expect: 'yesno', say: { hi: 'क्या पशु गिर गया है, जीभ बाहर है, या साँस लेने में बहुत तकलीफ़ है?', en: 'Has the animal fallen down, is the tongue out, or is breathing very hard?' }, scene: { focus: 'mouth', cow: { bloat: 1, pant: true } }, yes: { danger: emergency('अफारा के साथ गिरना / साँस की तकलीफ़', 'Bloat with collapse or breathing distress') } },
      { id: 'stopfeed', expect: 'done', say: { hi: 'चारा और पानी अभी हटा दीजिए। हो जाए तो "हो गया" बोलिए।', en: 'Remove feed and water now. Say "done" when finished.' }, scene: { focus: 'mouth', tool: 'bucket', cow: { bloat: 1 } } },
      { id: 'uphill', expect: 'done', say: { hi: 'पशु को ऐसे खड़ा कीजिए कि आगे के पैर ऊँची जगह पर हों। इससे गैस निकलने में मदद होती है।', en: 'Stand the animal with its front feet higher than the back. This helps gas escape.' }, scene: { focus: 'frontLegs', cow: { bloat: 1, uphill: true } } },
      { id: 'breaths', expect: 'count', measure: 'breaths', timer: 30, say: { hi: 'अब पेट को देखिए। हर बार पेट उठे, एक गिनती बोलिए: एक, दो, तीन। मैं तीस सेकंड गिनूँगी। शुरू कीजिए।', en: 'Now watch the belly. Each time it rises, say a number: one, two, three. I will time 30 seconds. Start now.' }, scene: { focus: 'ribs', cow: { bloat: 1, breathRate: 50 } }, rules: breathRules },
      { id: 'walk', expect: 'done', timer: 300, say: { hi: 'पशु को धीरे-धीरे चलाइए। मैं पाँच मिनट गिनूँगी।', en: 'Walk the animal slowly. I will time five minutes.' }, scene: { focus: 'frontLegs', tool: 'rope', cow: { bloat: 0.8, walking: true } } },
      { id: 'better', expect: 'yesno', say: { hi: 'क्या पेट अब कुछ कम हुआ है?', en: 'Has the belly gone down a little?' }, scene: { focus: 'leftFlank', cow: { bloat: 0.6 } }, no: { danger: emergency('अफारा कम नहीं हो रहा', 'Bloat is not going down') }, yes: { goto: 'end', note: { hi: 'बहुत अच्छा। आज हरा, गीला चारा कम दीजिए।', en: 'Very good. Give less wet green fodder today.' } } },
    ],
    whileWaiting: [
      { hi: 'पशु को धीरे-धीरे चलाते रहिए, आगे के पैर ऊँचाई पर।', en: 'Keep walking the animal slowly, front feet uphill when standing.' },
      { hi: 'मुँह से कुछ भी मत पिलाइए: न तेल, न मिट्टी का तेल। वह साँस की नली में जा सकता है।', en: 'Do not pour anything into the mouth: no oil, no kerosene. It can go into the lungs.' },
      { hi: 'चारा-पानी बंद रखिए जब तक डॉक्टर न कहें।', en: 'Keep feed and water away until the vet says.' },
    ],
    outro: { hi: 'दो घंटे बाद मैं फिर पूछूँगी कि पशु कैसा है।', en: "I'll check on the animal again in two hours." },
    sources: [SRC.ksuBloat, SRC.merckPetro, SRC.ivriBloat, SRC.vt],
  },

  heat: {
    id: 'heat',
    title: { hi: 'लू / गर्मी लगना', en: 'Heat stroke' },
    icon: '☀️',
    kind: 'emergency',
    intro: { hi: 'गर्मी से बचाते हैं। जल्दी करना ज़रूरी है।', en: "Let's cool the animal down. Speed matters." },
    steps: [
      { id: 'pant', expect: 'yesno', say: { hi: 'क्या पशु मुँह खोलकर हाँफ रहा है या जीभ बाहर है?', en: 'Is the animal panting with an open mouth or tongue out?' }, scene: { focus: 'mouth', cow: { pant: true, breathRate: 70 } }, yes: { danger: today('मुँह खोलकर हाँफना (गर्मी का तनाव)', 'Open-mouth panting (heat stress)') } },
      { id: 'shade', expect: 'done', say: { hi: 'पशु को तुरंत छाँव में ले जाइए: पेड़ के नीचे या छप्पर में, जहाँ हवा आए।', en: 'Move the animal into shade right now: under a tree or a shed with air flow.' }, scene: { tool: 'rope', cow: { pant: true, walking: true, shade: true } } },
      { id: 'water', expect: 'done', timer: 300, say: { hi: 'गर्दन, पीठ और पैरों पर सामान्य ठंडा पानी डालते रहिए। बर्फ़ नहीं। मैं पाँच मिनट गिनूँगी।', en: 'Keep pouring cool (not ice) water on the neck, back and legs. I will time five minutes.' }, scene: { focus: 'neck', tool: 'bucket', cow: { pant: true, wet: true, shade: true } } },
      { id: 'drink', expect: 'done', say: { hi: 'पीने का ताज़ा पानी सामने रखिए। ज़बरदस्ती मत पिलाइए।', en: 'Put fresh drinking water in front of it. Do not force it to drink.' }, scene: { focus: 'mouth', tool: 'bucket', cow: { shade: true } } },
      { id: 'temp', expect: 'number', measure: 'tempF', say: { hi: 'अब थर्मामीटर से तापमान लीजिए और बोलिए, जैसे "एक सौ चार"।', en: 'Now take the temperature with a thermometer and say it, like "one hundred four".' }, scene: { focus: 'tail', tool: 'thermometer', cow: { shade: true } }, rules: tempRules },
      { id: 'wobbly', expect: 'yesno', say: { hi: 'क्या पशु लड़खड़ा रहा है, गिर गया है या काँप रहा है?', en: 'Is the animal staggering, lying down or trembling?' }, scene: { cow: { shade: true } }, yes: { danger: emergency('गर्मी में लड़खड़ाना / गिरना', 'Staggering or collapse in heat') } },
    ],
    whileWaiting: [
      { hi: 'छाँव में रखिए और पानी डालते रहिए।', en: 'Keep it in shade and keep pouring water.' },
      { hi: 'दोपहर 12 से 4 बजे तक धूप में मत बाँधिए।', en: "Don't tie it in the sun between 12 and 4." },
    ],
    outro: { hi: 'आज शाम तक छाँव और पानी। मैं दो घंटे बाद फिर पूछूँगी।', en: "Shade and water until evening. I'll check again in two hours." },
    sources: [SRC.tamuHeat, SRC.vt],
  },

  calving: {
    id: 'calving',
    title: { hi: 'ब्याने में दिक्कत', en: 'Difficult calving' },
    icon: '🐮',
    kind: 'emergency',
    intro: { hi: 'ब्याने में मदद करते हैं। ज़ोर से खींचना नहीं है।', en: "Let's help with the calving. No hard pulling." },
    steps: [
      { id: 'time', expect: 'yesno', say: { hi: 'क्या पानी की थैली दिखे आधे घंटे से ज़्यादा हो गया और बच्चा बाहर नहीं आया?', en: 'Has it been more than half an hour since the water bag appeared, with no calf out?' }, scene: { focus: 'rear' }, yes: { danger: emergency('आधे घंटे से प्रगति नहीं', 'No progress for over 30 minutes') } },
      { id: 'position', expect: 'yesno', say: { hi: 'क्या दो आगे के पैर और उनके ऊपर बच्चे की नाक दिख रही है?', en: 'Can you see two front feet with the nose resting on top?' }, scene: { focus: 'rear' }, no: { danger: emergency('बच्चा गलत स्थिति में (एक पैर, पूँछ या उल्टा)', 'Calf in a wrong position (one leg, tail or backwards)') }, yes: { note: { hi: 'यह सही स्थिति है।', en: 'That is the normal position.' } } },
      { id: 'hands', expect: 'done', say: { hi: 'हाथ साबुन से अच्छे से धोइए। नाखून छोटे हों।', en: 'Wash your hands well with soap. Nails should be short.' }, scene: { tool: 'bucket' } },
      { id: 'place', expect: 'done', say: { hi: 'पशु को साफ़, सूखी, नरम जगह पर रखिए और भीड़ हटाइए।', en: 'Keep the animal on a clean, dry, soft place and move people away.' }, scene: { cow: { lying: true } } },
      { id: 'wait', expect: 'done', timer: 600, say: { hi: 'पशु को खुद ज़ोर लगाने दीजिए। मैं दस मिनट गिनूँगी। ज़ोर से मत खींचिए।', en: 'Let the animal push on its own. I will time ten minutes. Do not pull hard.' }, scene: { focus: 'rear', cow: { lying: true } } },
      { id: 'out', expect: 'yesno', say: { hi: 'क्या बच्चा बाहर आ गया?', en: 'Has the calf come out?' }, scene: { focus: 'rear' }, no: { danger: emergency('बच्चा बाहर नहीं आया', 'Calf has not come out') } },
      { id: 'calf', expect: 'done', say: { hi: 'बच्चे की नाक और मुँह साफ़ कीजिए। माँ को उसे चाटने दीजिए।', en: "Clear the calf's nose and mouth. Let the mother lick it." }, scene: { tool: 'cloth' } },
      { id: 'placenta', expect: 'none', say: { hi: 'अगर जेर (नाल) बारह घंटे में न गिरे, तो डॉक्टर को बताइए। उसे खींचिए मत।', en: "If the afterbirth doesn't drop within 12 hours, tell the vet. Don't pull it." } },
    ],
    whileWaiting: [
      { hi: 'पशु को शांत, साफ़ जगह पर रखिए। ज़ोर से मत खींचिए।', en: 'Keep the animal calm in a clean place. Do not pull.' },
      { hi: 'साफ़ पानी और साबुन तैयार रखिए।', en: 'Keep clean water and soap ready.' },
    ],
    outro: { hi: 'माँ और बच्चे का ध्यान रखिए। मैं दो घंटे बाद पूछूँगी।', en: "Look after mother and calf. I'll check again in two hours." },
    sources: [SRC.calving],
  },

  wound: {
    id: 'wound',
    title: { hi: 'घाव / खून', en: 'Wound / bleeding' },
    icon: '🩹',
    kind: 'emergency',
    intro: { hi: 'घाव की देखभाल करते हैं।', en: "Let's take care of the wound." },
    steps: [
      { id: 'spurt', expect: 'yesno', say: { hi: 'क्या खून तेज़ धार में बह रहा है?', en: 'Is blood spurting or flowing fast?' }, scene: { focus: 'wound' }, yes: { danger: emergency('तेज़ खून बहना', 'Heavy bleeding') } },
      { id: 'press', expect: 'done', timer: 300, say: { hi: 'साफ़ कपड़े से घाव को ज़ोर से दबाकर रखिए। मैं पाँच मिनट गिनूँगी।', en: 'Press firmly on the wound with a clean cloth. I will time five minutes.' }, scene: { focus: 'wound', tool: 'cloth' } },
      { id: 'wash', expect: 'done', say: { hi: 'साफ़ पानी से घाव धोइए। मिट्टी, गोबर या जला तेल मत लगाइए।', en: 'Wash the wound with clean water. Do not put mud, dung or burnt oil on it.' }, scene: { focus: 'wound', tool: 'bucket' } },
      { id: 'flies', expect: 'done', say: { hi: 'मक्खियाँ दूर रखिए, घाव को साफ़ कपड़े से ढकिए।', en: 'Keep flies away and cover the wound with a clean cloth.' }, scene: { focus: 'wound', tool: 'cloth' } },
      { id: 'deep', expect: 'yesno', say: { hi: 'क्या घाव गहरा है, हड्डी दिख रही है, या पेट या जोड़ पर है?', en: 'Is the wound deep, is bone visible, or is it on the belly or a joint?' }, scene: { focus: 'wound' }, yes: { danger: today('गहरा घाव / जोड़ या पेट पर', 'Deep wound, or on a joint or the belly') } },
    ],
    whileWaiting: [
      { hi: 'घाव पर दबाव बनाए रखिए।', en: 'Keep pressure on the wound.' },
      { hi: 'पशु को शांत और बाँधकर रखिए।', en: 'Keep the animal calm and tied.' },
    ],
    outro: { hi: 'रोज़ घाव देखिए। बदबू या कीड़े दिखें तो डॉक्टर को बताइए।', en: 'Check the wound daily. If it smells or has maggots, tell the vet.' },
    sources: [SRC.wound],
  },

  poison: {
    id: 'poison',
    title: { hi: 'ज़हर / खराब चारा', en: 'Suspected poisoning' },
    icon: '⚠️',
    kind: 'emergency',
    intro: { hi: 'ज़हर का शक है तो डॉक्टर ज़रूरी है। मैं केस अभी भेज रही हूँ, तब तक ये कीजिए।', en: "Suspected poisoning always needs a vet. I'm sending the case now. Meanwhile, do this." },
    alwaysVet: emergency('ज़हर / ज़हरीले चारे का शक', 'Suspected poisoning'),
    steps: [
      { id: 'remove', expect: 'done', say: { hi: 'वह चारा तुरंत हटा दीजिए। बाकी पशुओं को भी मत दीजिए।', en: 'Remove that fodder now. Do not give it to other animals either.' }, scene: { focus: 'mouth', tool: 'bucket' } },
      { id: 'sample', expect: 'done', say: { hi: 'उस चारे का थोड़ा हिस्सा थैली में रख लीजिए। डॉक्टर को दिखाना है।', en: 'Keep a little of that fodder in a bag. The vet needs to see it.' }, scene: { tool: 'bag' } },
      { id: 'which', expect: 'yesno', say: { hi: 'क्या पशु ने कच्ची या सूखे में उगी ज्वार, बाजरा, या कीटनाशक वाला चारा खाया था?', en: 'Did it eat young or drought-stressed sorghum, bajra, or fodder sprayed with pesticide?' }, yes: { note: { hi: 'ठीक है, यह जानकारी डॉक्टर को भेज रही हूँ।', en: "Okay, I'm sending this to the vet." } } },
      { id: 'nodrench', expect: 'done', say: { hi: 'घरेलू नुस्खा या कुछ भी पिलाने की कोशिश मत कीजिए। बस डॉक्टर का इंतज़ार।', en: "Don't try any home remedy or pour anything in. Just wait for the vet." } },
    ],
    whileWaiting: [
      { hi: 'बाकी पशुओं को वह चारा मत दीजिए।', en: "Don't give that fodder to other animals." },
      { hi: 'पशु को शांत, छाँव में रखिए।', en: 'Keep the animal calm and in shade.' },
    ],
    outro: { hi: 'डॉक्टर को चारे का नमूना ज़रूर दिखाइए।', en: 'Be sure to show the vet the fodder sample.' },
    sources: [SRC.poison],
  },

  dead: {
    id: 'dead',
    title: { hi: 'पशु की मौत: सुरक्षा', en: 'Dead animal: safety' },
    icon: '🕊️',
    kind: 'emergency',
    intro: { hi: 'मुझे बहुत दुख है। अब आपकी और बाकी पशुओं की सुरक्षा ज़रूरी है।', en: "I'm very sorry. Now your safety and the other animals' safety come first." },
    alwaysVet: emergency('पशु की अचानक मौत (रिपोर्ट ज़रूरी)', 'Sudden death (must be reported)'),
    steps: [
      { id: 'blood', expect: 'yesno', say: { hi: 'क्या नाक, मुँह या पीछे से काला खून निकला है, या पशु अचानक मर गया?', en: 'Is there dark blood from the nose, mouth or rear, or did it die suddenly?' }, scene: { focus: 'nose', cow: { lying: true } }, yes: { danger: emergency('एंथ्रेक्स का शक: शव मत खोलिए', 'Possible anthrax: do not open the carcass') } },
      { id: 'noopen', expect: 'done', say: { hi: 'शव को बिल्कुल मत खोलिए, मत काटिए, खाल मत उतारिए।', en: 'Do not open, cut or skin the carcass at all.' }, scene: { cow: { lying: true } } },
      { id: 'away', expect: 'done', say: { hi: 'दूसरे पशुओं, बच्चों और कुत्तों को दूर रखिए।', en: 'Keep other animals, children and dogs away.' }, scene: { cow: { lying: true } } },
      { id: 'gloves', expect: 'done', say: { hi: 'छूना पड़े तो दस्ताने या थैली पहनिए, बाद में साबुन से हाथ धोइए।', en: 'If you must touch it, wear gloves or plastic bags, then wash with soap.' }, scene: { tool: 'gloves' } },
    ],
    whileWaiting: [{ hi: 'शव को मत हिलाइए। पशु विभाग बताएगा कैसे दफ़नाना है।', en: "Don't move the carcass. The veterinary department will tell you how to bury it." }],
    outro: { hi: '1962 पर भी बताइए। आपने सही किया।', en: 'Please also inform 1962. You did the right thing.' },
    sources: [SRC.anthrax],
  },

  mastitis: {
    id: 'mastitis',
    title: { hi: 'थन / दूध की जाँच', en: 'Udder (mastitis) check' },
    icon: '🥛',
    kind: 'check',
    intro: { hi: 'थन की जाँच करते हैं।', en: "Let's check the udder." },
    steps: [
      { id: 'hot', expect: 'yesno', say: { hi: 'क्या कोई थन गरम, सूजा या छूने पर दर्द वाला है?', en: 'Is any quarter hot, swollen or painful to touch?' }, scene: { focus: 'udder' } },
      { id: 'strip', expect: 'done', say: { hi: 'हर थन से पहली दो-तीन धार गहरे रंग की कटोरी या कपड़े पर निकालिए।', en: 'Strip the first two or three squirts from each teat onto a dark cup or cloth.' }, scene: { focus: 'udder', tool: 'cup' } },
      { id: 'clots', expect: 'yesno', say: { hi: 'क्या दूध में छिछड़े, खून, पानी जैसा दूध या रंग बदला दिखा?', en: 'Do you see clots, blood, watery milk or a changed colour?' }, scene: { focus: 'udder', tool: 'cup' }, yes: { danger: today('दूध में बदलाव (थनैला का शक)', 'Abnormal milk (possible mastitis)') } },
      { id: 'sick', expect: 'yesno', say: { hi: 'क्या पशु को बुखार है, खाना छोड़ा है, या थन ठंडा, नीला या काला है?', en: 'Does the animal have fever, has it stopped eating, or is the quarter cold, blue or black?' }, scene: { focus: 'udder' }, yes: { danger: emergency('थनैला के साथ बीमारी / थन ठंडा-काला', 'Mastitis with illness, or a cold/black quarter') } },
      { id: 'separate', expect: 'done', say: { hi: 'उस थन का दूध अलग निकालकर फेंक दीजिए। न बेचिए, न बछड़े को दीजिए।', en: "Milk that quarter separately and throw it away. Don't sell it or feed it to the calf." }, scene: { focus: 'udder', tool: 'bucket' } },
    ],
    whileWaiting: [{ hi: 'उस थन को आख़िर में दुहिए और हाथ धोइए।', en: 'Milk that quarter last and wash your hands.' }],
    outro: { hi: 'दुहने से पहले और बाद में हाथ और थन साफ़ रखिए।', en: 'Keep hands and teats clean before and after milking.' },
    sources: [SRC.mastitis],
  },

  temperature: {
    id: 'temperature',
    title: { hi: 'तापमान लेना', en: 'Take temperature' },
    icon: '🌡️',
    kind: 'check',
    intro: { hi: 'तापमान लेना सीखते हैं। आसान है।', en: "Let's take the temperature. It's easy." },
    steps: [
      { id: 'ready', expect: 'done', say: { hi: 'डिजिटल थर्मामीटर चालू कीजिए, या पारे वाले को झटक कर नीचे कीजिए।', en: 'Switch on the digital thermometer, or shake the mercury one down.' }, scene: { tool: 'thermometer' } },
      { id: 'insert', expect: 'done', timer: 60, say: { hi: 'पूँछ हल्के से उठाइए, थर्मामीटर गुदा में दो-तीन सेंटीमीटर, दीवार से सटाकर रखिए। मैं एक मिनट गिनूँगी।', en: 'Lift the tail gently and place the thermometer 2-3 cm into the rectum, against the wall. I will time one minute.' }, scene: { focus: 'tail', tool: 'thermometer' } },
      { id: 'read', expect: 'number', measure: 'tempF', say: { hi: 'कितना आया? बोलिए, जैसे "एक सौ दो दशमलव पाँच"।', en: 'What does it read? Say it, like "one hundred two point five".' }, scene: { focus: 'tail', tool: 'thermometer' }, rules: tempRules },
    ],
    whileWaiting: [{ hi: 'पशु को छाँव में आराम करने दीजिए।', en: 'Let the animal rest in shade.' }],
    outro: { hi: 'थर्मामीटर साफ़ करके रखिए।', en: 'Clean the thermometer and put it away.' },
    sources: [SRC.vt],
  },

  breathing: {
    id: 'breathing',
    title: { hi: 'साँस गिनना', en: 'Count breathing' },
    icon: '💨',
    kind: 'check',
    intro: { hi: 'साँस गिनते हैं। बस बोलकर गिनना है।', en: "Let's count breaths. You just count out loud." },
    steps: [
      { id: 'rest', expect: 'done', say: { hi: 'पशु को कुछ मिनट छाँव में आराम करने दीजिए। तैयार हों तो "हो गया" बोलिए।', en: 'Let the animal rest in shade for a few minutes. Say "done" when ready.' }, scene: { cow: { shade: true } } },
      { id: 'count', expect: 'count', measure: 'breaths', timer: 30, say: { hi: 'पसलियों को देखिए। हर बार पेट उठे, एक गिनती बोलिए। तीस सेकंड, शुरू।', en: 'Watch the ribs. Each time the belly rises, say the next number. Thirty seconds, start.' }, scene: { focus: 'ribs', cow: { breathRate: 30 } }, rules: breathRules },
    ],
    whileWaiting: [{ hi: 'पशु को छाँव और पानी दीजिए।', en: 'Give shade and water.' }],
    outro: { hi: 'बहुत अच्छा।', en: 'Well done.' },
    sources: [SRC.vt, SRC.fas],
  },

  weight: {
    id: 'weight',
    title: { hi: 'वज़न (फीते से)', en: 'Weight by tape' },
    icon: '📏',
    kind: 'check',
    intro: { hi: 'फीते से वज़न का अंदाज़ा लगाते हैं। डॉक्टर को दवा की मात्रा के लिए चाहिए।', en: "Let's estimate weight with a tape. The vet needs it for dosing." },
    steps: [
      { id: 'girth', expect: 'number', measure: 'girthCm', say: { hi: 'फीता छाती के चारों ओर, आगे के पैरों के ठीक पीछे लपेटिए। कितने सेंटीमीटर?', en: 'Wrap the tape around the chest just behind the front legs. How many centimetres?' }, scene: { focus: 'chestGirth', tool: 'tape' } },
      { id: 'length', expect: 'number', measure: 'lengthCm', say: { hi: 'अब कंधे के आगे के उभार से पूँछ की जड़ तक नापिए। कितने सेंटीमीटर?', en: 'Now measure from the point of the shoulder to the pin bone near the tail. How many centimetres?' }, scene: { focus: 'bodyLength', tool: 'tape' } },
    ],
    whileWaiting: [],
    outro: { hi: 'यह अंदाज़ा है, काँटे जितना सही नहीं।', en: 'This is an estimate, not as exact as a scale.' },
    sources: [SRC.schaeffer],
  },

  triage: {
    id: 'triage',
    title: { hi: 'समझ नहीं आ रहा', en: 'Not sure what is wrong' },
    icon: '❓',
    kind: 'triage',
    intro: { hi: 'कोई बात नहीं। मैं कुछ आसान सवाल पूछती हूँ।', en: "That's okay. Let me ask a few simple questions." },
    steps: [
      { id: 'standing', expect: 'yesno', say: { hi: 'क्या पशु खड़ा है और चल पा रहा है?', en: 'Is the animal standing and able to walk?' }, no: { danger: emergency('पशु खड़ा नहीं हो पा रहा', 'Animal cannot stand') } },
      { id: 'belly', expect: 'yesno', say: { hi: 'क्या पेट बाईं तरफ़ फूला है?', en: 'Is the belly swollen on the left?' }, scene: { focus: 'leftFlank' }, yes: { switchTo: 'bloat' } },
      { id: 'panting', expect: 'yesno', say: { hi: 'क्या मुँह खोलकर हाँफ रहा है?', en: 'Is it panting with an open mouth?' }, scene: { focus: 'mouth' }, yes: { switchTo: 'heat' } },
      { id: 'lumps', expect: 'yesno', say: { hi: 'क्या चमड़ी पर गोल-गोल गाँठें हैं?', en: 'Are there round lumps on the skin?' }, scene: { focus: 'skin', cow: { lumps: true } }, yes: { danger: today('चमड़ी पर गाँठें: लम्पी रोग का शक, पशु को अलग रखिए', 'Skin lumps: possible lumpy skin disease, isolate the animal') } },
      { id: 'mouthsores', expect: 'yesno', say: { hi: 'क्या मुँह में छाले, बहुत लार, या पैरों में लंगड़ापन है?', en: 'Are there mouth sores, heavy drooling, or limping?' }, scene: { focus: 'mouth' }, yes: { danger: today('मुँह-खुर रोग का शक: पशु को अलग रखिए', 'Possible foot-and-mouth disease: isolate the animal') } },
      { id: 'eating', expect: 'yesno', say: { hi: 'क्या पशु खा-पी रहा है?', en: 'Is the animal eating and drinking?' }, no: { switchTo: 'temperature', note: { hi: 'चलिए पहले तापमान लेते हैं।', en: "Let's take the temperature first." } } },
    ],
    whileWaiting: [{ hi: 'बीमार पशु को बाकी पशुओं से अलग बाँधिए।', en: 'Tie the sick animal away from the others.' }],
    outro: { hi: 'अभी बड़ा खतरा नहीं दिखा। आज शाम फिर देखिए; कुछ बदले तो मुझे बताइए।', en: 'No major danger signs right now. Check again this evening and tell me if anything changes.' },
    sources: [SRC.vt],
  },
};

export const ROUTE_LIST = Object.values(ROUTES);

/** Schaeffer's formula, metric. */
export function weightKg(girthCm: number, lengthCm: number): number {
  return Math.round((girthCm * girthCm * lengthCm) / 10840);
}
