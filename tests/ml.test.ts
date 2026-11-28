import { describe, it, expect } from 'vitest';
import { understand } from '../shared/ml/understand';
import { predict, train } from '../shared/ml/nb';
import { trainingSet, LABELS } from '../shared/ml/train-data';
import { HOLDOUT } from './ml-holdout';
import { detectGlobalDanger } from '../shared/nlp/intent';

describe('on-device ML intent model', () => {
  it('training data and held-out set do not overlap', () => {
    const train = new Set(trainingSet().map(([t]) => t.toLowerCase()));
    for (const [t] of HOLDOUT) expect(train.has(t.toLowerCase())).toBe(false);
  });
  it('rules first, then ML: at least 80% on the held-out set', () => {
    const ok = HOLDOUT.filter(([t, want]) => (understand(t).route ?? 'none') === want).length;
    expect(ok / HOLDOUT.length).toBeGreaterThanOrEqual(0.8);
  });
  it('understands keyword-free sentences', () => {
    expect(understand('pet tight ho gaya hai dhol jaisa').route).toBe('bloat');
    expect(understand('she is gasping and her tongue is out in the sun').route).toBe('heat');
  });
  it('is not confident on chit-chat', () => {
    expect(understand('aaj mausam achha hai').route).toBeNull();
  });
  it('is deterministic: retraining gives the same predictions', () => {
    const m = train(trainingSet(), LABELS);
    expect(predict(m, 'doodh mein lal dhaariyan').label).toBe('mastitis');
  });
  it('danger words stay rule-based and are not affected by the model', () => {
    expect(detectGlobalDanger('gaay gir gayi uth nahi rahi')).not.toBeNull();
  });
});
