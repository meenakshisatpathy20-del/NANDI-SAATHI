import { describe, it, expect } from 'vitest';
import { startRoute, handle, currentStep, type RouteState, type Input } from '../shared/routes/engine';
import { parseNumber, parseNumbers, parseYesNo, parseTemperatureF, countFromSpeech, parseCommand, parseDone } from '../shared/nlp/parse';
import { detectRoute, detectGlobalDanger } from '../shared/nlp/intent';
import { ROUTE_LIST, weightKg } from '../shared/routes/routes';

const run = (s: RouteState, ...inputs: Input[]) => {
  let state = s;
  const all = [];
  for (const i of inputs) {
    const r = handle(state, i, 1000);
    state = r.state;
    all.push(...r.events);
  }
  return { state, events: all };
};
const say = (text: string): Input => ({ kind: 'speech', text });

describe('parsers', () => {
  it('numbers in Hindi, English and digits', () => {
    expect(parseNumber('103.5')).toBe(103.5);
    expect(parseNumber('103 point 5')).toBe(103.5);
    expect(parseNumber('ek sau teen point paanch')).toBe(103.5);
    expect(parseNumber('एक सौ चार')).toBe(104);
    expect(parseNumber('one hundred two point five')).toBe(102.5);
    expect(parseNumber('१०४')).toBe(104);
    expect(parseNumbers('ek do teen char')).toEqual([1, 2, 3, 4]);
  });
  it('temperature accepts Celsius and rejects nonsense', () => {
    expect(parseTemperatureF('39')).toBe(102.2);
    expect(parseTemperatureF('104')).toBe(104);
    expect(parseTemperatureF('5')).toBeNull();
  });
  it('yes / no / done / commands', () => {
    expect(parseYesNo('haan')).toBe(true);
    expect(parseYesNo('हाँ फूला है')).toBe(true);
    expect(parseYesNo('nahi')).toBe(false);
    expect(parseYesNo('नहीं है')).toBe(false);
    expect(parseYesNo('pata nahi kya')).toBe(false);
    expect(parseYesNo('kuch bolo')).toBeNull();
    expect(parseDone('ho gaya')).toBe(true);
    expect(parseDone('हो गया')).toBe(true);
    expect(parseCommand('saathi ruko')).toBe('stop');
    expect(parseCommand('dobara bolo')).toBe('repeat');
    expect(parseCommand('doctor bulao')).toBe('vet');
  });
  it('breath counting takes the highest number heard', () => {
    expect(countFromSpeech('1 2 3 4 5 6 7 8 9 10 11 12 13 14 15')).toBe(15);
    expect(countFromSpeech('ek do teen char paanch')).toBe(5);
  });
});

describe('intent', () => {
  it('maps farmer speech to routes', () => {
    expect(detectRoute('Kajri ka pet phool gaya hai')).toBe('bloat');
    expect(detectRoute('गाय का पेट फूल गया')).toBe('bloat');
    expect(detectRoute('bhains haanf rahi hai garmi mein')).toBe('heat');
    expect(detectRoute('doodh mein khoon aa raha hai')).toBe('mastitis');
    expect(detectRoute('pair mein ghaav hai')).toBe('wound');
    expect(detectRoute('gaay mar gayi')).toBe('dead');
    expect(detectRoute('kachchi jowar kha li')).toBe('poison');
    expect(detectRoute('bachcha atak gaya')).toBe('calving');
    expect(detectRoute('more than usual')).toBeNull();
  });
  it('global danger words always escalate', () => {
    expect(detectGlobalDanger('gaay gir gayi uth nahi rahi')?.en).toMatch(/collapsed/);
    expect(detectGlobalDanger('sab theek hai')).toBeNull();
  });
});

describe('route engine', () => {
  it('every route is well formed', () => {
    for (const r of ROUTE_LIST) {
      expect(r.steps.length).toBeGreaterThan(0);
      expect(r.sources.length).toBeGreaterThan(0);
      const ids = new Set(r.steps.map((s) => s.id));
      expect(ids.size).toBe(r.steps.length);
      for (const s of r.steps) {
        expect(s.say.hi.length).toBeGreaterThan(5);
        expect(s.say.en.length).toBeGreaterThan(5);
        if (s.expect === 'yesno') for (const b of [s.yes, s.no]) if (b?.goto && b.goto !== 'end') expect(ids.has(b.goto)).toBe(true);
      }
    }
  });

  it('bloat: fast breathing reroutes to a vet and the route continues', () => {
    const { state } = startRoute('bloat', undefined, 0);
    const r = run(state, say('haan'), say('nahi'), say('ho gaya'), say('हो गया'), { kind: 'count', count: 31, seconds: 30 });
    expect(r.state.readings.breathsPerMin).toBe(62);
    expect(r.state.vet?.level).toBe('emergency');
    expect(r.events.some((e) => e.type === 'vet')).toBe(true);
    expect(currentStep(r.state)?.id).toBe('walk');
  });

  it('numbers are read back before they count', () => {
    let { state } = startRoute('temperature', undefined, 0);
    state = run(state, say('ho gaya'), say('ho gaya')).state;
    const asked = run(state, say('ek sau paanch'));
    expect(asked.events).toContainEqual({ type: 'confirm', measure: 'tempF', value: 105 });
    expect(asked.state.readings.tempF).toBeUndefined();
    const corrected = run(asked.state, say('nahi'), say('103'), say('haan'));
    expect(corrected.state.readings.tempF).toBe(103);
    expect(corrected.state.vet).toBeNull();
    expect(corrected.state.status).toBe('done');
  });

  it('high temperature flags emergency, low flags emergency, mild fever flags today', () => {
    const at = (v: number) => {
      let { state } = startRoute('temperature', undefined, 0);
      state = run(state, say('ho gaya'), say('ho gaya')).state;
      return run(state, { kind: 'number', value: v }).state.vet?.level ?? null;
    };
    expect(at(105.5)).toBe('emergency');
    expect(at(104)).toBe('today');
    expect(at(99)).toBe('emergency');
    expect(at(102)).toBeNull();
  });

  it('collapse heard during any step escalates immediately', () => {
    const { state } = startRoute('weight', undefined, 0);
    const r = run(state, say('ruko gaay gir gayi'));
    expect(r.state.vet?.level).toBe('emergency');
  });

  it('triage switches route on a yes', () => {
    const { state } = startRoute('triage', undefined, 0);
    const r = run(state, say('haan'), say('haan'));
    expect(r.state.routeId).toBe('bloat');
    expect(r.state.visited).toEqual(['triage', 'bloat']);
  });

  it('poison and dead-animal routes need a vet from the first second', () => {
    expect(startRoute('poison', undefined, 0).state.vet?.level).toBe('emergency');
    expect(startRoute('dead', undefined, 0).state.vet?.level).toBe('emergency');
  });

  it('weight by tape uses Schaeffer', () => {
    expect(weightKg(170, 150)).toBe(400);
    let { state } = startRoute('weight', undefined, 0);
    state = run(state, say('170'), say('haan'), say('150'), say('haan')).state;
    expect(state.readings.weightKg).toBe(400);
  });

  it('unclear answers ask again instead of guessing', () => {
    const { state } = startRoute('bloat', undefined, 0);
    const r = run(state, say('kuch samajh nahi aa raha bhai'));
    expect(r.events.some((e) => e.type === 'repeat' || e.type === 'unclear')).toBe(true);
    expect(currentStep(r.state)?.id).toBe('left');
  });
});
