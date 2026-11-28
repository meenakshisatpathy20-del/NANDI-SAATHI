import { normalize } from '../nlp/normalize';
import type { Label } from './train-data';

/**
 * Multinomial Naive Bayes over word unigrams, word bigrams and character
 * 3-grams. Small, explainable, trains in milliseconds and runs offline in the
 * browser. Character n-grams absorb spelling variation ("phool / phula / fool").
 */

export interface NBModel {
  labels: Label[];
  alpha: number;
  docCounts: number[];
  totals: number[];
  vocabSize: number;
  counts: Record<string, number[]>;
}

export function features(text: string): string[] {
  const words = normalize(text).split(' ').filter(Boolean);
  const f: string[] = [];
  words.forEach((w, i) => {
    f.push(`w:${w}`);
    if (i > 0) f.push(`b:${words[i - 1]}_${w}`);
    const padded = `^${w}$`;
    const chars = [...padded];
    for (let k = 0; k + 3 <= chars.length; k++) f.push(`c:${chars.slice(k, k + 3).join('')}`);
  });
  return f;
}

export function train(data: [string, Label][], labels: Label[], alpha = 0.3, minCount = 1): NBModel {
  const idx = new Map(labels.map((l, i) => [l, i]));
  const counts: Record<string, number[]> = {};
  const docCounts = labels.map(() => 0);
  for (const [text, label] of data) {
    const li = idx.get(label)!;
    docCounts[li]++;
    for (const f of features(text)) (counts[f] ??= labels.map(() => 0))[li]++;
  }
  for (const k of Object.keys(counts)) if (counts[k].reduce((a, b) => a + b, 0) < minCount) delete counts[k];
  const totals = labels.map((_, li) => Object.values(counts).reduce((a, c) => a + c[li], 0));
  return { labels, alpha, docCounts, totals, vocabSize: Object.keys(counts).length, counts };
}

export interface Prediction {
  label: Label;
  prob: number;
  ranked: { label: Label; prob: number }[];
}

export function predict(m: NBModel, text: string): Prediction {
  const feats = features(text).filter((f) => m.counts[f]);
  const nDocs = m.docCounts.reduce((a, b) => a + b, 0);
  const scores = m.labels.map((_, li) => {
    let s = Math.log(m.docCounts[li] / nDocs);
    const denom = m.totals[li] + m.alpha * m.vocabSize;
    for (const f of feats) s += Math.log((m.counts[f][li] + m.alpha) / denom);
    return s;
  });
  const max = Math.max(...scores);
  const exp = scores.map((s) => Math.exp(s - max));
  const sum = exp.reduce((a, b) => a + b, 0);
  const ranked = m.labels.map((label, i) => ({ label, prob: exp[i] / sum })).sort((a, b) => b.prob - a.prob);
  // No known features at all: the model has no evidence, so it must not be confident.
  if (feats.length === 0) return { label: 'none', prob: 0, ranked };
  return { label: ranked[0].label, prob: ranked[0].prob, ranked };
}
