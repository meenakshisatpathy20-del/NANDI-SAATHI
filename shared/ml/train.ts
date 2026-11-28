/**
 * Train the on-device intent model and evaluate it on the held-out set.
 * Run: npm run train   (writes shared/ml/intent-model.json and eval/ML_RESULTS.md)
 */
import fs from 'node:fs';
import path from 'node:path';
import { trainingSet, LABELS, type Label } from './train-data';
import { train, predict } from './nb';
import { detectRoute } from '../nlp/intent';
import { HOLDOUT } from '../../tests/ml-holdout';

const THRESHOLD = 0.6;
const data = trainingSet();
const model = train(data, LABELS);
const root = process.cwd();
fs.writeFileSync(path.join(root, 'shared', 'ml', 'intent-model.json'), JSON.stringify(model));

type Sys = (t: string) => Label;
const rulesOnly: Sys = (t) => detectRoute(t) ?? 'none';
const mlOnly: Sys = (t) => {
  const p = predict(model, t);
  return p.prob >= THRESHOLD ? p.label : 'none';
};
const hybrid: Sys = (t) => detectRoute(t) ?? mlOnly(t);

function score(sys: Sys) {
  let ok = 0;
  const misses: string[] = [];
  for (const [t, want] of HOLDOUT) {
    const got = sys(t);
    if (got === want) ok++;
    else misses.push(`"${t}" → ${got} (want ${want})`);
  }
  // "Wrong route" is worse than "not understood" (which falls back to questions).
  const wrongRoute = HOLDOUT.filter(([t, want]) => {
    const g = sys(t);
    return g !== 'none' && g !== want;
  }).length;
  return { ok, n: HOLDOUT.length, acc: ok / HOLDOUT.length, wrongRoute, misses };
}

const res = { rules: score(rulesOnly), ml: score(mlOnly), hybrid: score(hybrid) };
const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
const md = [
  '# On-device ML: understanding farmer speech',
  '',
  `Model: multinomial Naive Bayes over word unigrams, bigrams and character 3-grams (alpha ${model.alpha}). Trained on ${data.length} augmented phrases (${LABELS.length} classes: 11 routes + "none"), vocabulary ${model.vocabSize} features. Runs offline in the browser.`,
  '',
  `Evaluated on a **held-out set of ${HOLDOUT.length} phrases** written separately, with different wording, never used in training (\`tests/ml-holdout.ts\`). Confidence threshold ${THRESHOLD}: below it the app asks questions instead of guessing.`,
  '',
  '| System | Correct | Accuracy | Wrong route chosen |',
  '|---|---|---|---|',
  `| Keyword rules only | ${res.rules.ok}/${res.rules.n} | ${pct(res.rules.acc)} | ${res.rules.wrongRoute} |`,
  `| ML model only | ${res.ml.ok}/${res.ml.n} | ${pct(res.ml.acc)} | ${res.ml.wrongRoute} |`,
  `| **Hybrid (rules, then ML)** | **${res.hybrid.ok}/${res.hybrid.n}** | **${pct(res.hybrid.acc)}** | **${res.hybrid.wrongRoute}** |`,
  '',
  '"Not understood" is safe: Saathi then asks simple yes/no questions (the triage route). Danger words are never decided by the model; they stay as fixed rules with 100% recall.',
  '',
  '## Hybrid misses',
  '',
  ...(res.hybrid.misses.length ? res.hybrid.misses.map((m) => `- ${m}`) : ['- none']),
  '',
  'Limits: written test phrases, not field recordings; a larger, field-collected set is the next step.',
].join('\n');
fs.mkdirSync(path.join(root, 'eval'), { recursive: true });
fs.writeFileSync(path.join(root, 'eval', 'ML_RESULTS.md'), md + '\n');
fs.writeFileSync(path.join(root, 'eval', 'ml-results.json'), JSON.stringify({ threshold: THRESHOLD, trainSize: data.length, vocab: model.vocabSize, rules: { ...res.rules }, ml: { ...res.ml }, hybrid: { ...res.hybrid } }, null, 1));
console.log(md);
