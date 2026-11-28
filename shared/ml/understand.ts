import { detectRoute, type RouteId } from '../nlp/intent';
import { predict, type NBModel } from './nb';
import modelJson from './intent-model.json';

/**
 * Understanding what the farmer said: rules first (precise, keyword based),
 * then the trained on-device ML model for sentences without keywords.
 * Danger words are NOT decided here: they stay as fixed rules in the engine.
 */

const model = modelJson as unknown as NBModel;
export const ML_THRESHOLD = 0.6;

export interface Understanding {
  route: RouteId | null;
  source: 'rules' | 'ml' | 'none';
  confidence: number;
}

export function understand(text: string): Understanding {
  const r = detectRoute(text);
  if (r) return { route: r, source: 'rules', confidence: 1 };
  const p = predict(model, text);
  if (p.label !== 'none' && p.prob >= ML_THRESHOLD) return { route: p.label, source: 'ml', confidence: p.prob };
  return { route: null, source: 'none', confidence: p.prob };
}

export const modelInfo = () => ({ vocab: model.vocabSize, labels: model.labels.length, docs: model.docCounts.reduce((a, b) => a + b, 0) });
