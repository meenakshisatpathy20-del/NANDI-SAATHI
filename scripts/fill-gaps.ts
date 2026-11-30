/**
 * Fill missing translations slowly (small batches, pauses) so a rate-limited AI key can keep up,
 * then merge them into the shipped dictionaries with every safety check applied.
 *   npx tsx scripts/fill-gaps.ts https://your-deployment.example
 */
import fs from 'node:fs';
import path from 'node:path';
import { LANGUAGES } from '../shared/i18n/lang';
import { validTranslation, cleanTranslation } from '../server/i18n';
import UI from '../shared/i18n/ui-strings.json';

const base = (process.argv[2] ?? 'http://localhost:8787').replace(/\/$/, '');
const DIR = path.join(process.cwd(), 'shared', 'i18n', 'dict');
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const wanted = (UI as { en: string }[]).map((p) => p.en);

for (const l of LANGUAGES.filter((x) => !x.builtIn)) {
  const file = path.join(DIR, `${l.code}.json`);
  const d: Record<string, string> = JSON.parse(fs.readFileSync(file, 'utf8'));
  // tidy what is already there (wrapping brackets)
  for (const k of Object.keys(d)) d[k] = cleanTranslation(k, d[k]);
  let missing = wanted.filter((t) => !d[t] || !validTranslation(t, d[t], l.code));
  for (let round = 0; round < 4 && missing.length; round++) {
    for (let i = 0; i < missing.length; i += 12) {
      const batch = missing.slice(i, i + 12);
      const r = await fetch(`${base}/api/i18n/${l.code}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ texts: batch }) }).then((x) => x.json() as Promise<{ map: Record<string, string> }>).catch(() => ({ map: {} as Record<string, string> }));
      for (const [k, v] of Object.entries(r.map ?? {})) {
        const c = cleanTranslation(k, v);
        if (validTranslation(k, c, l.code)) d[k] = c;
      }
      await sleep(4000);
    }
    missing = wanted.filter((t) => !d[t]);
    if (missing.length) await sleep(15000);
  }
  fs.writeFileSync(file, JSON.stringify(d, null, 1) + '\n');
  console.log(l.code, `${wanted.length - missing.length}/${wanted.length} screen strings`);
}
