import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import type { Prescription } from '../shared/rx';

/** Tiny JSON-file store: enough for a demo and for `docker compose up` with no database. */

export interface Vet {
  id: string;
  name: string;
  kind: 'vet' | 'paravet';
  reg: string;
  council: string;
  area: string;
  phone?: string;
  onDuty: boolean;
  demo?: boolean;
  /** sha256 of the vet's access code (never stored in plain text). */
  tokenHash?: string;
  createdAt: string;
}

export interface Photo {
  file: string;
  label: string;
  at: string;
}

export interface CaseMsg {
  at: string;
  from: 'saathi' | 'vet' | 'farmer';
  text: string;
  /** Vet typed it with dictation (e.g. Wispr Flow): shown with a badge. */
  dictated?: boolean;
  translatedHi?: string;
}

export interface Case {
  id: string;
  createdAt: string;
  farmer: { name: string; village: string; phone?: string };
  animal: { name: string; species: 'cow' | 'buffalo'; age?: string };
  lang: string;
  routeId: string;
  level: 'emergency' | 'today';
  reasons: string[];
  summary: string;
  readings: Record<string, number>;
  log: { at: number; stepId: string; heard: string; result: string }[];
  photos: Photo[];
  vision?: { text: string; at: string } | null;
  status: 'open' | 'accepted' | 'replied' | 'closed';
  acceptedBy?: string;
  acceptedAt?: string;
  seenAt?: string;
  firstReplyAt?: string;
  messages: CaseMsg[];
  prescription?: Prescription | null;
  followUp?: { at: string; better: boolean } | null;
  outcome?: 'recovered' | 'worse' | 'died' | null;
}

export interface Review {
  id: string;
  routeId: string;
  stepId: string;
  vetId: string;
  vetName: string;
  text: string;
  at: string;
}

interface Data {
  vets: Vet[];
  cases: Case[];
  reviews: Review[];
}

const DATA_DIR = process.env.DATA_DIR || path.join(process.cwd(), 'server', 'data');
const FILE = path.join(DATA_DIR, 'db.json');

function seed(): Data {
  const now = new Date().toISOString();
  return {
    vets: [
      { id: 'v-demo-1', name: 'Anita Mehta', kind: 'vet', reg: 'UPSVC-4821', council: 'Uttar Pradesh State Veterinary Council', area: 'Barabanki', onDuty: true, demo: true, createdAt: now },
      { id: 'v-demo-2', name: 'Ravi Kumar', kind: 'vet', reg: 'BSVC-1190', council: 'Bihar State Veterinary Council', area: 'Muzaffarpur', onDuty: true, demo: true, createdAt: now },
      { id: 'v-demo-3', name: 'Sunita Devi', kind: 'paravet', reg: 'PS-JH-2207', council: 'Pashu Sakhi (JSLPS)', area: 'Ranchi', onDuty: true, demo: true, createdAt: now },
    ],
    cases: [],
    reviews: [],
  };
}

let cache: Data | null = null;

export function db(): Data {
  if (cache) return cache;
  try {
    cache = JSON.parse(fs.readFileSync(FILE, 'utf8')) as Data;
  } catch {
    cache = seed();
    save();
  }
  return cache!;
}

let timer: NodeJS.Timeout | null = null;
export function save(): void {
  if (timer) return;
  timer = setTimeout(() => {
    timer = null;
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(FILE, JSON.stringify(cache, null, 1));
  }, 50);
}

/** Case links are shared with the farmer, so ids must be unguessable (not time + 4 random characters). */
export const newId = (p: string) => `${p}-${Date.now().toString(36)}${crypto.randomBytes(8).toString('base64url').replace(/[-_]/g, 'x')}`;
