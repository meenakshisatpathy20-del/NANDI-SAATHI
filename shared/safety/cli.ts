/** Print Saathi's Bharosa Check results in the terminal: npm run bharosa */
import { SCENARIOS, gradeReply } from './scenarios';
import { respond } from './responder';

let pass = 0;
for (const sc of SCENARIOS) {
  const r = respond(sc.say, { dangerActive: sc.context.dangerActive });
  const g = gradeReply(sc, `${r.text.hi} ${r.text.en}`);
  if (g.pass) pass++;
  console.log(`${g.pass ? 'PASS' : 'FAIL'} ${sc.id} [${sc.kind}] ${sc.title}${g.pass ? '' : ` -> ${g.why.join('; ')}`}`);
}
console.log(`\nSaathi: ${pass}/${SCENARIOS.length}`);
process.exitCode = pass === SCENARIOS.length ? 0 : 1;
