import type { T } from '../i18n/lang';
import type { RouteId } from '../nlp/intent';
import { detectGlobalDanger } from '../nlp/intent';
import { parseCommand, parseDone, parseYesNo, parseNumber, parseTemperatureF, countFromSpeech } from '../nlp/parse';
import { ROUTES, weightKg } from './routes';
import type { Branch, Danger, Level, Measure, NumberRule, Route, Step } from './types';

/**
 * The route engine: a pure state machine. The UI feeds it what the farmer said
 * or tapped; it returns the new state plus events to act on (speak, show a step,
 * ask for confirmation, call the vet). Danger decisions are fixed rules here,
 * never a model's output.
 */

export interface Readings {
  tempF?: number;
  breathsPerMin?: number;
  girthCm?: number;
  lengthCm?: number;
  weightKg?: number;
}

export interface LogEntry {
  at: number;
  routeId: RouteId;
  stepId: string;
  heard: string;
  result: string;
}

export interface VetFlag {
  level: Level;
  reasons: T[];
  firstAt: number;
}

export interface RouteState {
  routeId: RouteId;
  stepId: string | null;
  status: 'running' | 'done';
  vet: VetFlag | null;
  readings: Readings;
  log: LogEntry[];
  pendingConfirm: { measure: Measure; value: number } | null;
  visited: RouteId[];
  startedAt: number;
}

export type Input =
  | { kind: 'speech'; text: string }
  | { kind: 'tap'; value: 'done' | 'yes' | 'no' }
  | { kind: 'number'; value: number } // typed on the keypad: no read-back needed
  | { kind: 'count'; count: number; seconds: number };

export type EngineEvent =
  | { type: 'say'; text: T }
  | { type: 'step' } // present the current step (speak + show)
  | { type: 'confirm'; measure: Measure; value: number }
  | { type: 'vet'; danger: Danger }
  | { type: 'switch'; to: RouteId }
  | { type: 'unclear'; expect: Step['expect'] }
  | { type: 'repeat' }
  | { type: 'stop' }
  | { type: 'end' };

export interface Result {
  state: RouteState;
  events: EngineEvent[];
}

export const route = (id: RouteId): Route => ROUTES[id];

export function currentStep(s: RouteState): Step | null {
  if (!s.stepId) return null;
  return route(s.routeId).steps.find((x) => x.id === s.stepId) ?? null;
}

export function startRoute(id: RouteId, prev?: RouteState, now = Date.now()): Result {
  const r = route(id);
  const state: RouteState = prev
    ? { ...prev, routeId: id, stepId: r.steps[0]?.id ?? null, status: 'running', pendingConfirm: null, visited: [...prev.visited, id] }
    : { routeId: id, stepId: r.steps[0]?.id ?? null, status: 'running', vet: null, readings: {}, log: [], pendingConfirm: null, visited: [id], startedAt: now };
  const events: EngineEvent[] = [{ type: 'say', text: r.intro }];
  if (r.alwaysVet) flagVet(state, r.alwaysVet, events, now);
  events.push(state.stepId ? { type: 'step' } : { type: 'end' });
  if (!state.stepId) state.status = 'done';
  return { state, events };
}

function flagVet(s: RouteState, d: Danger, events: EngineEvent[], now: number) {
  if (!s.vet) s.vet = { level: d.level, reasons: [d.reason], firstAt: now };
  else {
    if (!s.vet.reasons.some((r) => r.en === d.reason.en)) s.vet.reasons.push(d.reason);
    if (d.level === 'emergency') s.vet.level = 'emergency';
  }
  events.push({ type: 'vet', danger: d });
}

function log(s: RouteState, heard: string, result: string, now: number) {
  if (!s.stepId) return;
  s.log.push({ at: now, routeId: s.routeId, stepId: s.stepId, heard, result });
}

function advance(s: RouteState, events: EngineEvent[], goto?: string): void {
  const r = route(s.routeId);
  if (goto === 'end') return finish(s, events);
  if (goto) {
    s.stepId = goto;
    events.push({ type: 'step' });
    return;
  }
  const idx = r.steps.findIndex((x) => x.id === s.stepId);
  const step = r.steps[idx];
  if (step?.next) return advance(s, events, step.next);
  const nxt = r.steps[idx + 1];
  if (!nxt) return finish(s, events);
  s.stepId = nxt.id;
  events.push({ type: 'step' });
}

function finish(s: RouteState, events: EngineEvent[]) {
  s.stepId = null;
  s.status = 'done';
  events.push({ type: 'say', text: route(s.routeId).outro });
  events.push({ type: 'end' });
}

function applyBranch(s: RouteState, b: Branch | undefined, events: EngineEvent[], now: number): Result | null {
  if (!b) {
    advance(s, events);
    return null;
  }
  if (b.note) events.push({ type: 'say', text: b.note });
  if (b.danger) flagVet(s, b.danger, events, now);
  if (b.switchTo) {
    events.push({ type: 'switch', to: b.switchTo });
    const started = startRoute(b.switchTo, s, now);
    return { state: started.state, events: [...events, ...started.events] };
  }
  advance(s, events, b.goto);
  return null;
}

function applyRules(s: RouteState, rules: NumberRule[] | undefined, value: number, events: EngineEvent[], now: number) {
  if (!rules) return;
  for (const r of rules) {
    const hit = r.op === '>=' ? value >= r.value : value <= r.value;
    if (!hit) continue;
    if (r.note) events.push({ type: 'say', text: r.note });
    if (r.danger) flagVet(s, r.danger, events, now);
    return;
  }
}

function parseMeasure(measure: Measure, text: string): number | null {
  if (measure === 'tempF') return parseTemperatureF(text);
  const n = parseNumber(text);
  if (n === null) return null;
  if (measure === 'girthCm' || measure === 'lengthCm') return n >= 40 && n <= 320 ? n : null;
  return n;
}

function storeMeasure(s: RouteState, measure: Measure, value: number, events: EngineEvent[]) {
  if (measure === 'tempF') s.readings.tempF = value;
  if (measure === 'girthCm') s.readings.girthCm = value;
  if (measure === 'lengthCm') s.readings.lengthCm = value;
  if (measure === 'breaths') s.readings.breathsPerMin = value;
  if ((measure === 'girthCm' || measure === 'lengthCm') && s.readings.girthCm && s.readings.lengthCm) {
    s.readings.weightKg = weightKg(s.readings.girthCm, s.readings.lengthCm);
    events.push({ type: 'say', text: { hi: `वज़न लगभग ${s.readings.weightKg} किलो है।`, en: `Estimated weight is about ${s.readings.weightKg} kg.` } });
  }
}

function acceptNumber(s: RouteState, step: Step, value: number, events: EngineEvent[], now: number) {
  if (step.expect !== 'number' && step.expect !== 'count') return;
  storeMeasure(s, step.measure, value, events);
  applyRules(s, step.rules, value, events, now);
  advance(s, events);
}

const clone = (s: RouteState): RouteState => ({
  ...s,
  readings: { ...s.readings },
  log: [...s.log],
  visited: [...s.visited],
  vet: s.vet ? { ...s.vet, reasons: [...s.vet.reasons] } : null,
});

export function handle(prev: RouteState, input: Input, now = Date.now()): Result {
  const s = clone(prev);
  const events: EngineEvent[] = [];
  const step = currentStep(s);
  if (!step || s.status === 'done') return { state: s, events: [{ type: 'end' }] };
  const heard = input.kind === 'speech' ? input.text : input.kind === 'tap' ? `[tap ${input.value}]` : input.kind === 'number' ? `[keypad ${input.value}]` : `[count ${input.count}/${input.seconds}s]`;

  if (input.kind === 'speech') {
    const danger = detectGlobalDanger(input.text);
    if (danger) flagVet(s, { level: 'emergency', reason: danger }, events, now);
    const cmd = parseCommand(input.text);
    if (cmd === 'repeat') return { state: s, events: [...events, { type: 'repeat' }] };
    if (cmd === 'stop') return { state: s, events: [...events, { type: 'stop' }] };
    if (cmd === 'vet' || cmd === 'help') {
      flagVet(s, { level: s.vet?.level ?? 'today', reason: { hi: 'किसान ने डॉक्टर बुलाया', en: 'Farmer asked for a vet' } }, events, now);
      log(s, heard, 'asked for vet', now);
      return { state: s, events };
    }
    if (cmd === 'skip') {
      log(s, heard, 'skipped', now);
      advance(s, events);
      return { state: s, events };
    }
  }

  // A number waiting for "haan / nahi" read-back.
  if (s.pendingConfirm && input.kind !== 'number') {
    const yn = input.kind === 'tap' ? (input.value === 'no' ? false : true) : input.kind === 'speech' ? parseYesNo(input.text) : null;
    if (input.kind === 'speech' && yn === null && (step.expect === 'number')) {
      const again = parseMeasure(step.measure, input.text);
      if (again !== null) {
        s.pendingConfirm = { measure: step.measure, value: again };
        return { state: s, events: [...events, { type: 'confirm', measure: step.measure, value: again }] };
      }
    }
    if (yn === true) {
      const v = s.pendingConfirm.value;
      s.pendingConfirm = null;
      log(s, heard, `confirmed ${v}`, now);
      acceptNumber(s, step, v, events, now);
      return { state: s, events };
    }
    if (yn === false) {
      s.pendingConfirm = null;
      return { state: s, events: [...events, { type: 'say', text: { hi: 'ठीक है, फिर से बोलिए।', en: 'Okay, please say it again.' } }, { type: 'step' }] };
    }
    return { state: s, events: [...events, { type: 'unclear', expect: 'yesno' }] };
  }

  switch (step.expect) {
    case 'none':
      log(s, heard, 'next', now);
      advance(s, events);
      break;
    case 'done': {
      const ok = input.kind === 'tap' ? input.value !== 'no' : input.kind === 'speech' ? parseDone(input.text) : false;
      if (!ok) {
        if (!events.some((e) => e.type === 'vet')) events.push({ type: 'unclear', expect: 'done' });
        break;
      }
      log(s, heard, 'done', now);
      advance(s, events);
      break;
    }
    case 'yesno': {
      const yn = input.kind === 'tap' ? (input.value === 'no' ? false : true) : input.kind === 'speech' ? parseYesNo(input.text) : null;
      if (yn === null) {
        if (!events.some((e) => e.type === 'vet')) events.push({ type: 'unclear', expect: 'yesno' });
        break;
      }
      log(s, heard, yn ? 'yes' : 'no', now);
      const switched = applyBranch(s, yn ? step.yes : step.no, events, now);
      if (switched) return switched;
      break;
    }
    case 'number': {
      if (input.kind === 'number') {
        log(s, heard, `entered ${input.value}`, now);
        acceptNumber(s, step, input.value, events, now);
        break;
      }
      const v = input.kind === 'speech' ? parseMeasure(step.measure, input.text) : null;
      if (v === null) {
        if (!events.some((e) => e.type === 'vet')) events.push({ type: 'unclear', expect: 'number' });
        break;
      }
      s.pendingConfirm = { measure: step.measure, value: v };
      events.push({ type: 'confirm', measure: step.measure, value: v });
      break;
    }
    case 'count': {
      let count = 0;
      let seconds = step.timer;
      if (input.kind === 'count') {
        count = input.count;
        seconds = input.seconds;
      } else if (input.kind === 'speech') count = countFromSpeech(input.text);
      else if (input.kind === 'number') {
        // keypad entry of breaths per minute
        log(s, heard, `entered ${input.value}/min`, now);
        acceptNumber(s, step, input.value, events, now);
        break;
      }
      if (count <= 0 || seconds <= 0) {
        events.push({ type: 'unclear', expect: 'count' });
        break;
      }
      const perMin = Math.round((count * 60) / seconds);
      events.push({ type: 'say', text: { hi: `एक मिनट में लगभग ${perMin} साँस।`, en: `About ${perMin} breaths per minute.` } });
      log(s, heard, `${perMin}/min`, now);
      acceptNumber(s, step, perMin, events, now);
      break;
    }
  }
  return { state: s, events };
}

/** Text used to read a number back: "आपने कहा 104, सही?" */
export function confirmText(measure: Measure, value: number): T {
  const unit = measure === 'tempF' ? { hi: 'डिग्री', en: 'degrees' } : measure === 'breaths' ? { hi: 'साँस', en: 'breaths' } : { hi: 'सेंटीमीटर', en: 'centimetres' };
  return { hi: `आपने कहा ${value} ${unit.hi}। सही है? हाँ या नहीं।`, en: `You said ${value} ${unit.en}. Is that right? Yes or no.` };
}

export const unclearText = (expect: Step['expect']): T =>
  expect === 'yesno'
    ? { hi: 'माफ़ कीजिए, हाँ या नहीं बोलिए। या नीचे बटन दबाइए।', en: 'Sorry, please say yes or no. Or tap a button below.' }
    : expect === 'number'
      ? { hi: 'नंबर साफ़ नहीं सुनाई दिया। फिर से बोलिए, या नंबर दबाइए।', en: "I didn't catch the number. Say it again, or type it." }
      : expect === 'count'
        ? { hi: 'गिनती नहीं सुनाई दी। फिर से गिनिए, या हर साँस पर बटन दबाइए।', en: "I didn't hear the count. Count again, or tap the button on each breath." }
        : { hi: 'काम पूरा हो जाए तो "हो गया" बोलिए, या बटन दबाइए।', en: 'When it is finished, say "done" or tap the button.' };

/** One-line summary for the vet's case card. */
export function caseSummary(s: RouteState): string {
  const r = route(s.routeId);
  const parts: string[] = [`Route: ${s.visited.map((v) => route(v).title.en).join(' → ')}`];
  const rd = s.readings;
  if (rd.tempF) parts.push(`Temp ${rd.tempF}°F`);
  if (rd.breathsPerMin) parts.push(`Breathing ${rd.breathsPerMin}/min`);
  if (rd.weightKg) parts.push(`Weight ~${rd.weightKg} kg (tape)`);
  if (s.vet) parts.push(`Flags: ${s.vet.reasons.map((x) => x.en).join('; ')}`);
  parts.push(`Last step: ${s.stepId ?? 'finished'} (${r.title.en})`);
  return parts.join(' · ');
}
