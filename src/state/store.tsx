import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { DoseLog } from '../../shared/rx';

/** Farmer-side data lives on the phone (works offline, nothing to sign up for). */

export interface Animal {
  id: string;
  name: string;
  species: 'cow' | 'buffalo';
  colour: string; // body colour for the 3D cow and avatar
  age?: string;
}

export interface Profile {
  lang: string;
  name: string;
  village: string;
  phone?: string;
  lat?: number;
  lon?: number;
  handsFree: boolean;
  /** Demo: ask the follow-up after 1 minute instead of 2 hours. */
  demoFast?: boolean;
}

export interface CaseRef {
  id: string;
  animalId: string;
  routeId: string;
  createdAt: string;
  followUpAt: string; // when Saathi asks "how is she now?"
  followUpDone?: boolean;
}

export interface PracticeScore {
  scenario: string;
  score: number;
  at: string;
}

export interface Data {
  onboarded: boolean;
  profile: Profile;
  animals: Animal[];
  cases: CaseRef[];
  doses: DoseLog[];
  practice: PracticeScore[];
}

const KEY = 'nandi-saathi-v1';

const empty: Data = {
  onboarded: false,
  profile: { lang: 'hi', name: '', village: '', handsFree: true },
  animals: [],
  cases: [],
  doses: [],
  practice: [],
};

function load(): Data {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...empty, ...JSON.parse(raw) };
  } catch {
    /* private mode or blocked storage: start fresh */
  }
  return empty;
}

interface Ctx {
  data: Data;
  update: (fn: (d: Data) => Data) => void;
  reset: () => void;
}

const StoreCtx = createContext<Ctx | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<Data>(load);
  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(data));
    } catch {
      /* ignore */
    }
  }, [data]);
  const update = useCallback((fn: (d: Data) => Data) => setData((d) => fn(d)), []);
  const reset = useCallback(() => setData(empty), []);
  return <StoreCtx.Provider value={{ data, update, reset }}>{children}</StoreCtx.Provider>;
}

export function useStore(): Ctx {
  const c = useContext(StoreCtx);
  if (!c) throw new Error('StoreProvider missing');
  return c;
}

export const uid = () => Math.random().toString(36).slice(2, 10);

export const COW_COLOURS = ['#f4efe6', '#c98b4f', '#7a4a2a', '#3b3330', '#e8d5b0'];
