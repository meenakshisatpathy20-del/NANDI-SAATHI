/**
 * Collect every t('हिंदी', 'English') pair from the app screens into shared/i18n/ui-strings.json,
 * so a language beyond Hindi/English can be prepared in one request (no Hindi flash on first view).
 * Run with: npm run i18n:strings  (also runs before every build)
 */
import fs from 'node:fs';
import path from 'node:path';

const SRC = path.join(process.cwd(), 'src');
const OUT = path.join(process.cwd(), 'shared', 'i18n', 'ui-strings.json');
const STR = String.raw`('(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*")`;
const RE = new RegExp(String.raw`\bt{1,2}\(\s*` + STR + String.raw`\s*,\s*` + STR + String.raw`\s*\)`, 'g');
const OBJ = new RegExp(String.raw`\{\s*hi:\s*` + STR + String.raw`\s*,\s*en:\s*` + STR + String.raw`\s*\}`, 'g');

const lit = (s: string): string => {
  const body = s.slice(1, -1);
  return body.replace(/\\(.)/g, (_m, c: string) => (c === 'n' ? '\n' : c));
};

function walk(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? walk(path.join(dir, d.name)) : /\.tsx?$/.test(d.name) ? [path.join(dir, d.name)] : []));
}

const seen = new Map<string, { hi: string; en: string }>();
for (const f of walk(SRC)) {
  const code = fs.readFileSync(f, 'utf8');
  for (const re of [RE, OBJ]) for (const m of code.matchAll(re)) {
    const hi = lit(m[1]);
    const en = lit(m[2]);
    if (en.trim() && hi.trim() && !seen.has(en)) seen.set(en, { hi, en });
  }
}
const list = [...seen.values()].sort((a, b) => a.en.localeCompare(b.en));
fs.writeFileSync(OUT, JSON.stringify(list, null, 0).replace(/\},\{/g, '},\n{') + '\n');
console.log(`ui-strings: ${list.length} strings -> ${path.relative(process.cwd(), OUT)}`);
