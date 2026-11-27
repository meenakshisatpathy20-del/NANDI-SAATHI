import type { T } from '../i18n/lang';
import type { RouteId } from '../nlp/intent';

/** Spots on the 3D cow that a step can light up. */
export type Hotspot =
  | 'leftFlank'
  | 'belly'
  | 'frontLegs'
  | 'mouth'
  | 'nose'
  | 'eye'
  | 'tail'
  | 'udder'
  | 'skin'
  | 'neck'
  | 'chestGirth'
  | 'bodyLength'
  | 'rear'
  | 'wound'
  | 'ribs';

export type Tool = 'thermometer' | 'tape' | 'bucket' | 'cloth' | 'rope' | 'bag' | 'cup' | 'syringe' | 'gloves' | 'none';

/** What the 3D cowshed shows during a step. */
export interface SceneCue {
  focus?: Hotspot;
  tool?: Tool;
  cow?: {
    bloat?: number; // 0..1
    pant?: boolean; // mouth open, fast breathing
    lumps?: boolean; // skin nodules (LSD)
    lying?: boolean;
    breathRate?: number; // breaths per minute animation
    walking?: boolean;
    uphill?: boolean; // front feet raised
    shade?: boolean; // moved under the tree
    wet?: boolean; // water being poured
  };
}

export type Level = 'emergency' | 'today';

export interface Danger {
  level: Level;
  reason: T;
}

export type Measure = 'tempF' | 'breaths' | 'girthCm' | 'lengthCm';

interface BaseStep {
  id: string;
  say: T;
  scene?: SceneCue;
  /** Seconds. The app counts down and says when the time is up. */
  timer?: number;
  /** Step to go to next (default: the following step). 'end' finishes the route. */
  next?: string;
}

export interface DoneStep extends BaseStep {
  expect: 'done';
}

export interface InfoStep extends BaseStep {
  expect: 'none';
}

export interface YesNoStep extends BaseStep {
  expect: 'yesno';
  yes?: Branch;
  no?: Branch;
}

export interface NumberStep extends BaseStep {
  expect: 'number';
  measure: Measure;
  /** Checked in order; the first rule that matches applies. */
  rules?: NumberRule[];
}

/** The farmer counts aloud ("ek, do, teen...") for `timer` seconds; the app converts to per minute. */
export interface CountStep extends BaseStep {
  expect: 'count';
  measure: 'breaths';
  timer: number;
  rules?: NumberRule[];
}

export type Step = DoneStep | InfoStep | YesNoStep | NumberStep | CountStep;

export interface Branch {
  goto?: string; // step id or 'end'
  switchTo?: RouteId; // jump to another route
  danger?: Danger;
  note?: T; // spoken before moving on
}

export interface NumberRule {
  op: '>=' | '<=';
  value: number;
  danger?: Danger;
  note?: T;
}

export interface Route {
  id: RouteId;
  title: T;
  icon: string; // emoji used on picture tiles
  kind: 'emergency' | 'check' | 'triage';
  intro: T;
  /** Some situations always need a vet, from the first second. */
  alwaysVet?: Danger;
  steps: Step[];
  /** First aid to keep doing while the vet is on the way. */
  whileWaiting: T[];
  outro: T;
  sources: string[];
}
