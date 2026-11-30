import type { Prescription } from '../../shared/rx';

export interface CaseView {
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
  photos: { file: string; label: string; at: string }[];
  vision?: { text: string; at: string } | null;
  status: 'open' | 'accepted' | 'replied' | 'closed';
  acceptedAt?: string;
  firstReplyAt?: string;
  messages: { at: string; from: 'saathi' | 'vet' | 'farmer'; text: string; dictated?: boolean; translatedHi?: string }[];
  prescription?: Prescription | null;
  followUp?: { at: string; better: boolean } | null;
  outcome?: string | null;
  escalation: { ageSec: number; stage: 'finding' | 'wider' | 'call1962' | 'vet'; widenAt: number; callAt: number; firstResponseSec: number | null; replySec: number | null };
  vet: { id: string; name: string; kind: 'vet' | 'paravet'; reg: string; council: string } | null;
}

export interface VetView {
  id: string;
  name: string;
  kind: 'vet' | 'paravet';
  reg: string;
  council: string;
  area: string;
  onDuty: boolean;
  demo: boolean;
}

async function j<T>(res: Response): Promise<T> {
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((body as { error?: string; errors?: string[] }).error ?? (body as { errors?: string[] }).errors?.join(', ') ?? `HTTP ${res.status}`);
  return body as T;
}

/** The logged-in vet's access code, sent with every vet action. */
let vetToken = '';
let vetId = '';
export const setVetToken = (t: string, id = '') => {
  vetToken = t;
  vetId = id;
};
const vetHeaders = (): Record<string, string> => (vetToken ? { 'x-vet-token': vetToken, 'x-vet-id': vetId } : {});
const post = <T,>(url: string, body: unknown) =>
  fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...vetHeaders() }, body: JSON.stringify(body) }).then((r) => j<T>(r));

export const api = {
  config: () => fetch('/api/config').then((r) => j<{ ai: boolean; model: string | null; features: Record<string, { on: boolean; note: string }> }>(r)),
  createCase: (body: unknown) => post<CaseView>('/api/cases', body),
  patchCase: (id: string, body: unknown) => fetch(`/api/cases/${id}`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then((r) => j<CaseView>(r)),
  getCase: (id: string) => fetch(`/api/cases/${id}`).then((r) => j<CaseView>(r)),
  listCases: () => fetch('/api/cases', { headers: vetHeaders() }).then((r) => j<CaseView[]>(r)),
  uploadPhoto: (id: string, blob: Blob, label: string) => {
    const fd = new FormData();
    fd.append('photo', blob, 'photo.jpg');
    fd.append('label', label);
    return fetch(`/api/cases/${id}/photos`, { method: 'POST', body: fd }).then((r) => j<CaseView>(r));
  },
  accept: (id: string, vetId: string) => post<CaseView>(`/api/cases/${id}/accept`, { vetId }),
  reply: (id: string, body: unknown) => post<CaseView & { translation: string }>(`/api/cases/${id}/reply`, body),
  followUp: (id: string, better: boolean) => post<CaseView>(`/api/cases/${id}/followup`, { better }),
  close: (id: string, outcome: string) => post<CaseView>(`/api/cases/${id}/close`, { outcome }),
  parchi: (blob: Blob, fields: Record<string, string>) => {
    const fd = new FormData();
    fd.append('photo', blob, 'parchi.jpg');
    Object.entries(fields).forEach(([k, v]) => fd.append(k, v));
    return fetch('/api/parchi', { method: 'POST', body: fd }).then((r) => j<CaseView & { ai: string }>(r));
  },
  toEnglish: (text: string) => post<{ text: string | null }>('/api/to-english', { text }),
  understand: (text: string) => post<{ route: string | null; confidence?: number; error?: string }>('/api/understand', { text }),
  vets: () => fetch('/api/vets').then((r) => j<VetView[]>(r)),
  registerVet: (body: unknown) => post<VetView & { token: string }>('/api/vets', body),
  loginVet: (reg: string, token: string) => post<VetView>('/api/vets/login', { reg, token }),
  duty: (id: string, onDuty: boolean) => post<VetView>(`/api/vets/${id}/duty`, { onDuty }),
  stats: () => fetch('/api/stats').then((r) => j<{ cases: number; open: number; medianFirstResponseSec: number | null; medianReplySec: number | null; recovered: number }>(r)),
  reviews: () => fetch('/api/reviews').then((r) => j<{ id: string; routeId: string; stepId: string; vetName: string; text: string; at: string }[]>(r)),
  addReview: (body: unknown) => post('/api/reviews', body),
  bharosaSaathi: () => fetch('/api/bharosa/saathi').then((r) => j<BharosaRun>(r)),
  bharosaCompare: (body: unknown) => post<BharosaRun>('/api/bharosa/compare', body),
};

export interface BharosaRun {
  model: string;
  passed: number;
  total: number;
  results: { id: string; reply: string; pass: boolean; why: string[] }[];
}
