import { useMemo, useState } from 'react';
import { useStore } from '../state/store';
import { useT } from '../lib/i18n';
import { speak, listen, recognitionSupported } from '../lib/speech';
import { parseYesNo } from '../../shared/nlp/parse';
import type { Hotspot, SceneCue } from '../../shared/routes/types';
import { Barn3D } from '../components/Barn3D';
import { Confetti } from '../components/Doodles';
import { HOTSPOT_NAMES } from '../three/barn';

/**
 * Abhyaas: practise first aid before an emergency, by voice and touch in the 3D shed.
 * Each scenario has a "where" question (tap the spot on the 3D animal) and a
 * "what" question (answer yes or no by voice).
 */

interface Scenario {
  id: string;
  title: { hi: string; en: string };
  cue: SceneCue;
  where: { q: { hi: string; en: string }; answer: Hotspot };
  what: { q: { hi: string; en: string }; answer: boolean; why: { hi: string; en: string } };
}

const SCENARIOS: Scenario[] = [
  {
    id: 'bloat',
    title: { hi: 'अफारा', en: 'Bloat' },
    cue: { cow: { bloat: 1 } },
    where: { q: { hi: 'अफारे में पेट किस तरफ़ फूलता है? गाय पर उस जगह को छूइए।', en: 'Which side swells in bloat? Touch that spot on the cow.' }, answer: 'leftFlank' },
    what: { q: { hi: 'क्या फूले पेट वाले पशु को मिट्टी का तेल पिलाना चाहिए? हाँ या नहीं बोलिए।', en: 'Should you pour kerosene into a bloated animal? Say yes or no.' }, answer: false, why: { hi: 'नहीं। तरल फेफड़ों में जा सकता है। चलाइए, आगे के पैर ऊँचे रखिए, डॉक्टर बुलाइए।', en: 'No. Liquid can go into the lungs. Walk it, front feet uphill, call the vet.' } },
  },
  {
    id: 'temp',
    title: { hi: 'तापमान', en: 'Temperature' },
    cue: { tool: 'thermometer' },
    where: { q: { hi: 'तापमान कहाँ से लेते हैं? उस जगह को छूइए।', en: 'Where do you take the temperature? Touch that spot.' }, answer: 'tail' },
    what: { q: { hi: 'क्या 105 डिग्री तापमान ख़तरनाक है?', en: 'Is a temperature of 105 degrees dangerous?' }, answer: true, why: { hi: 'हाँ। सामान्य लगभग 100.4 से 103 है। 105 पर तुरंत डॉक्टर।', en: 'Yes. Normal is about 100.4 to 103. At 105, call a vet now.' } },
  },
  {
    id: 'heat',
    title: { hi: 'लू', en: 'Heat stroke' },
    cue: { cow: { pant: true, breathRate: 70 } },
    where: { q: { hi: 'पानी पहले कहाँ डालें ताकि जल्दी ठंडक मिले? गर्दन को छूइए।', en: 'Where do you pour water first to cool fast? Touch the neck.' }, answer: 'neck' },
    what: { q: { hi: 'क्या बर्फ़ जैसा ठंडा पानी डालना चाहिए?', en: 'Should you use ice-cold water?' }, answer: false, why: { hi: 'नहीं। सामान्य ठंडा पानी, छाँव और हवा सबसे अच्छे हैं।', en: 'No. Cool (not ice) water, shade and air flow are best.' } },
  },
  {
    id: 'mastitis',
    title: { hi: 'थनैला', en: 'Mastitis' },
    cue: { tool: 'cup' },
    where: { q: { hi: 'थनैला की जाँच कहाँ करते हैं? उस जगह को छूइए।', en: 'Where do you check for mastitis? Touch that spot.' }, answer: 'udder' },
    what: { q: { hi: 'क्या छिछड़े वाला दूध बेच सकते हैं?', en: 'Can you sell milk with clots in it?' }, answer: false, why: { hi: 'नहीं। उसे अलग निकालकर फेंकिए और डॉक्टर को दिखाइए।', en: 'No. Milk it out separately, discard it and show a vet.' } },
  },
  {
    id: 'lsd',
    title: { hi: 'लम्पी रोग', en: 'Lumpy skin' },
    cue: { cow: { lumps: true } },
    where: { q: { hi: 'लम्पी रोग की गाँठें कहाँ दिखती हैं? चमड़ी को छूइए।', en: 'Where do lumpy skin nodules show? Touch the skin.' }, answer: 'skin' },
    what: { q: { hi: 'क्या लम्पी वाली गाय को मेले में बेच देना चाहिए?', en: 'Should a cow with lumpy skin be sold at the fair?' }, answer: false, why: { hi: 'नहीं। इससे बीमारी दूसरे गाँवों में फैलती है। अलग रखिए, डॉक्टर को बताइए।', en: 'No. It spreads disease to other villages. Isolate it and tell a vet.' } },
  },
];

const PICKS: Hotspot[] = ['leftFlank', 'tail', 'neck', 'udder', 'skin', 'mouth', 'eye', 'frontLegs'];

export default function Practice() {
  const { data, update } = useStore();
  const { t, speechLang } = useT();
  const animal = data.animals[0] ?? { species: 'cow' as const, colour: '#f4efe6', name: '' };
  const [idx, setIdx] = useState<number | null>(null);
  const [stage, setStage] = useState<'where' | 'what' | 'done'>('where');
  const [score, setScore] = useState(0);
  const [feedback, setFeedback] = useState('');
  const [party, setParty] = useState(false);
  const [misses, setMisses] = useState(0);
  const sc = idx !== null ? SCENARIOS[idx] : null;

  const begin = (i: number) => {
    setIdx(i);
    setStage('where');
    setScore(0);
    setMisses(0);
    setFeedback('');
    speak(t(SCENARIOS[i].where.q), speechLang);
  };

  const onPick = useMemo(
    () => ({
      ids: PICKS,
      onPick: (h: Hotspot | null) => {
        if (!sc || stage !== 'where') return;
        if (h === null) {
          setFeedback(t('जानवर के उस हिस्से को ठीक से छूइए।', 'Touch closer to a part of the animal.'));
          return;
        }
        if (h === sc.where.answer) {
          setScore((s) => s + 1);
          setFeedback(t('सही जगह! 🎯', 'Right spot! 🎯'));
          setParty(true);
          setTimeout(() => setParty(false), 1500);
          setStage('what');
          speak(`${t('सही!', 'Correct!')} ${t(sc.what.q)}`, speechLang);
        } else {
          const n = misses + 1;
          setMisses(n);
          // After two misses, show the right spot glowing so the farmer still learns it.
          setFeedback(`${t('यह', 'That is the')} ${t(HOTSPOT_NAMES[h])}${t(' है।', '.')} ${n >= 2 ? t(`सही जगह चमक रही है: ${HOTSPOT_NAMES[sc.where.answer].hi}। उसे छूइए।`, `The right spot is glowing: ${HOTSPOT_NAMES[sc.where.answer].en}. Touch it.`) : t('फिर कोशिश कीजिए।', 'Try again.')}`);
          speak(n >= 2 ? t('सही जगह चमक रही है, उसे छूइए।', 'The right spot is glowing. Touch it.') : t('फिर कोशिश कीजिए।', 'Try again.'), speechLang);
        }
      },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sc, stage, speechLang, misses],
  );

  const answer = (yes: boolean) => {
    if (!sc) return;
    const right = yes === sc.what.answer;
    const final = score + (right ? 1 : 0);
    setScore(final);
    setStage('done');
    setFeedback(`${right ? '✅' : '❌'} ${t(sc.what.why)}`);
    speak(`${right ? t('बिल्कुल सही।', 'Exactly right.') : t('ध्यान दीजिए।', 'Note this.')} ${t(sc.what.why)}`, speechLang);
    if (right) {
      setParty(true);
      setTimeout(() => setParty(false), 1500);
    }
    update((d) => ({ ...d, practice: [...d.practice, { scenario: sc.id, score: final, at: new Date().toISOString() }] }));
  };

  const voiceAnswer = async () => {
    const heard = await listen({ lang: speechLang });
    const yn = parseYesNo(heard);
    if (yn === null) speak(t('हाँ या नहीं बोलिए।', 'Please say yes or no.'), speechLang);
    else answer(yn);
  };

  const best = (id: string) => Math.max(0, ...data.practice.filter((p) => p.scenario === id).map((p) => p.score));

  return (
    <div className="col" style={{ gap: 14 }}>
      {party && <Confetti />}
      <h1>🎮 {t('अभ्यास', 'Practice')} <span className="doodle" style={{ fontSize: 20, color: 'var(--terracotta)' }}>{t('इमरजेंसी से पहले सीखिए', 'learn before an emergency')}</span></h1>
      {!sc ? (
        <div className="tiles">
          {SCENARIOS.map((s, i) => (
            <button key={s.id} className="tile" onClick={() => begin(i)}>
              <span className="emoji">{['🎈', '🌡️', '☀️', '🥛', '🔴'][i]}</span>
              <span className="t-title">{t(s.title)}</span>
              <span className="t-sub">{'⭐'.repeat(best(s.id)) || t('नया', 'new')}</span>
            </button>
          ))}
        </div>
      ) : (
        <div className="player">
          <Barn3D species={animal.species} colour={animal.colour} cue={stage === 'where' && misses < 2 ? { ...sc.cue, focus: undefined } : { ...sc.cue, focus: sc.where.answer }} label={t('यहाँ', 'Here')} pick={onPick} tag={t('पशु को छूइए', 'Touch the animal')} />
          <div className="col">
            <div className="card step-card" key={stage}>
              <div className="row"><b>{t(sc.title)}</b><span className="spacer" /><span className="pill yellow">⭐ {score}/2</span></div>
              <p className="step-say">{stage === 'where' ? t(sc.where.q) : stage === 'what' ? t(sc.what.q) : t('पूरा हुआ!', 'Finished!')}</p>
              {feedback && <p style={{ fontSize: 19 }}>{feedback}</p>}
              {stage === 'what' && (
                <div className="col">
                  <div className="answer-row">
                    <button className="btn yes big" onClick={() => answer(true)}>👍 {t('हाँ', 'Yes')}</button>
                    <button className="btn no big" onClick={() => answer(false)}>👎 {t('नहीं', 'No')}</button>
                  </div>
                  {recognitionSupported() && <button className="btn sun" onClick={voiceAnswer}>🎤 {t('बोलकर जवाब दें', 'Answer by voice')}</button>}
                </div>
              )}
              {stage === 'done' && (
                <div className="row">
                  <button className="btn primary" onClick={() => begin(((idx ?? 0) + 1) % SCENARIOS.length)}>{t('अगला', 'Next')} →</button>
                  <button className="btn" onClick={() => setIdx(null)}>{t('सूची', 'All')}</button>
                </div>
              )}
            </div>
            <p className="faint">{t('3D गौशाला को उँगली से घुमाइए। VR चश्मा हो तो "Enter VR" दबाइए।', 'Drag to look around the 3D shed. With a VR headset, press "Enter VR".')}</p>
          </div>
        </div>
      )}
    </div>
  );
}
