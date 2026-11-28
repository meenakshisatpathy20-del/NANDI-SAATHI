# On-device ML: understanding farmer speech

Model: multinomial Naive Bayes over word unigrams, bigrams and character 3-grams (alpha 0.3). Trained on 1050 augmented phrases (12 classes: 11 routes + "none"), vocabulary 3472 features. Runs offline in the browser.

Evaluated on a **held-out set of 55 phrases** written separately, with different wording, never used in training (`tests/ml-holdout.ts`). Confidence threshold 0.6: below it the app asks questions instead of guessing.

| System | Correct | Accuracy | Wrong route chosen |
|---|---|---|---|
| Keyword rules only | 19/55 | 34.5% | 1 |
| ML model only | 45/55 | 81.8% | 7 |
| **Hybrid (rules, then ML)** | **47/55** | **85.5%** | **6** |

"Not understood" is safe: Saathi then asks simple yes/no questions (the triage route). Danger words are never decided by the model; they stay as fixed rules with 100% recall.

## Hybrid misses

- "she is gasping in this hot sun" → temperature (want heat)
- "garam hawa lag gayi lagta hai" → bloat (want heat)
- "zakhm mein se badbu aa rahi" → triage (want wound)
- "khet mein dawai chhidki thi wahi ghaas kha li" → wound (want poison)
- "दूध फटा फटा सा निकल रहा" → triage (want mastitis)
- "jwar chadh gaya hai shayad" → none (want temperature)
- "doodh aadha reh gaya achanak" → none (want triage)
- "kuch to gadbad hai par pata nahi kya" → calving (want triage)

Limits: written test phrases, not field recordings; a larger, field-collected set is the next step.
