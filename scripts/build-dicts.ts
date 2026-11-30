/**
 * Ship translations with the app so all 10 languages also work offline / with no key
 * (`docker compose up`). Asks a running Nandi Saathi server (that has an AI key) to
 * translate every string, then saves its checked dictionaries to shared/i18n/dict/<lang>.json.
 *
 *   npx tsx scripts/build-dicts.ts https://your-deployment.example
 */
import fs from 'node:fs';
import path from 'node:path';
import { LANGUAGES } from '../shared/i18n/lang';
import { collectPairs } from '../src/lib/translate';
import { ROUTES } from '../shared/routes/routes';
import { DRUG_FACTS, FOLK_FACTS, SAFE_PHRASES } from '../shared/safety/knowledge';
import { PARCHI_TITLE } from '../shared/rx';
import UI_STRINGS from '../shared/i18n/ui-strings.json';
import { validTranslation } from '../server/i18n';

const base = (process.argv[2] ?? 'http://localhost:8787').replace(/\/$/, '');
const texts = Array.from(collectPairs([UI_STRINGS, ROUTES, DRUG_FACTS, FOLK_FACTS, SAFE_PHRASES, PARCHI_TITLE]));
const OUT = path.join(process.cwd(), 'shared', 'i18n', 'dict');
fs.mkdirSync(OUT, { recursive: true });

for (const l of LANGUAGES.filter((x) => !x.builtIn)) {
  for (let round = 0; round < 3; round++) {
    let missing = 0;
    for (let i = 0; i < texts.length; i += 150) {
      const r = await fetch(`${base}/api/i18n/${l.code}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ texts: texts.slice(i, i + 150) }) }).then((x) => x.json() as Promise<{ missing: number; error?: string }>);
      missing += r.missing;
      if (r.error) console.log(`  ${l.code}: ${r.error}`);
    }
    console.log(`${l.code} round ${round + 1}: ${texts.length - missing}/${texts.length}`);
    if (!missing) break;
  }
  const { map } = await fetch(`${base}/api/i18n/${l.code}`).then((x) => x.json() as Promise<{ map: Record<string, string> }>);
  // Existing checked entries (including hand-written ones) win; the server fills the gaps.
  const file = path.join(OUT, `${l.code}.json`);
  const old: Record<string, string> = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
  const merged: Record<string, string> = { ...map, ...old };
  const keep = Object.fromEntries(texts.filter((t) => merged[t] && validTranslation(t, merged[t], l.code)).map((t) => [t, merged[t]]));
  fs.writeFileSync(path.join(OUT, `${l.code}.json`), JSON.stringify(keep, null, 1) + '\n');
}
console.log(`${texts.length} strings per language -> ${path.relative(process.cwd(), OUT)}`);
