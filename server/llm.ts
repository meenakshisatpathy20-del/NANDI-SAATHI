/**
 * Optional AI services through any OpenAI-compatible chat API.
 * LLM_BASE_URL + LLM_API_KEY + LLM_MODEL enable translation and photo notes.
 * Without them every caller gets a clear "key not set" and the app keeps working.
 */

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string | { type: 'text' | 'image_url'; text?: string; image_url?: { url: string } }[];
}

export function llmConfig() {
  const base = process.env.LLM_BASE_URL?.replace(/\/$/, '');
  const key = process.env.LLM_API_KEY;
  const model = process.env.LLM_MODEL;
  const vision = process.env.VISION_MODEL || model;
  return { ok: !!(base && key && model), base, key, model, vision };
}

/** Backup models tried in order when the main one is overloaded (503/429) or times out. */
export function fallbackModels(primary: string): string[] {
  const env = (process.env.LLM_FALLBACK_MODELS ?? '').split(',').map((x) => x.trim()).filter(Boolean);
  const gemini = /generativelanguage\.googleapis\.com/.test(process.env.LLM_BASE_URL ?? '') ? ['gemini-3.6-flash', 'gemini-3.5-flash-lite'] : [];
  return [primary, ...(env.length ? env : gemini)].filter((m, i, a) => a.indexOf(m) === i);
}

const retryable = (msg: string) => /HTTP (429|5\d\d)|abort|timeout|ECONN|fetch failed/i.test(msg);

/**
 * The configured service with automatic failover: if a model is busy or slow,
 * the same request goes to the next backup model. Errors that are not about
 * load (bad key, bad request) are returned at once.
 */
export async function chatWithFallback(kind: 'text' | 'vision', messages: ChatMessage[], timeoutMs: number, maxTokens = 400): Promise<string> {
  const c = llmConfig();
  if (!c.ok) throw new Error(KEY_NOT_SET);
  let last: Error | null = null;
  for (const m of fallbackModels(kind === 'vision' ? c.vision! : c.model!)) {
    try {
      return await chat(c.base!, c.key!, m, messages, timeoutMs, maxTokens);
    } catch (e) {
      last = e as Error;
      if (!retryable(last.message)) break;
    }
  }
  throw last ?? new Error('model unavailable');
}

export const KEY_NOT_SET = 'key not set: add LLM_BASE_URL, LLM_API_KEY and LLM_MODEL to .env to enable this';

export async function chat(base: string, key: string, model: string, messages: ChatMessage[], timeoutMs = 20_000, maxTokens = 400): Promise<string> {
  const controller = new AbortController();
  const t = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${base.replace(/\/$/, '')}/chat/completions`, {
      method: 'POST',
      signal: controller.signal,
      headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
      body: JSON.stringify({ model, temperature: 0.3, max_tokens: maxTokens, messages }),
    });
    if (!res.ok) {
      const detail = (await res.text().catch(() => '')).slice(0, 200).replace(/\s+/g, ' ');
      throw new Error(`model HTTP ${res.status}${detail ? `: ${detail}` : ''}`);
    }
    const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    return data.choices?.[0]?.message?.content?.trim() ?? '';
  } finally {
    clearTimeout(t);
  }
}

const LANG_NAME: Record<string, string> = { hi: 'Hindi (Devanagari)', en: 'simple English', bn: 'Bengali', mr: 'Marathi', te: 'Telugu', ta: 'Tamil', gu: 'Gujarati', kn: 'Kannada', ml: 'Malayalam', or: 'Odia' };

/** Translate a vet's note for a farmer. Must not add, drop or change anything medical. */
export async function translate(text: string, to: string): Promise<{ text: string; translated: boolean; error?: string }> {
  const c = llmConfig();
  if (!c.ok) return { text, translated: false, error: KEY_NOT_SET };
  try {
    const out = await chatWithFallback('text', [
      {
        role: 'system',
        content: `Translate the veterinarian's note into ${LANG_NAME[to] ?? 'Hindi'} for a farmer with little schooling. Keep every medicine name, number, dose and unit exactly as written. Do not add, remove or soften anything. Output only the translation.`,
      },
      { role: 'user', content: text },
    ], 20_000);
    return { text: out || text, translated: !!out };
  } catch (e) {
    return { text, translated: false, error: (e as Error).message };
  }
}

/** Short neutral description of what is visible in a photo, for the vet. Never a diagnosis or a drug. */
export async function describePhoto(dataUrl: string, label: string): Promise<{ text?: string; error?: string }> {
  const c = llmConfig();
  if (!c.ok) return { error: KEY_NOT_SET };
  try {
    const out = await chatWithFallback('vision', [
      {
        role: 'system',
        content:
          'You help a veterinarian triage a photo of a cow or buffalo sent by a farmer. In at most two short sentences, describe only visible signs (e.g. distended left flank, skin nodules, nasal discharge, wound size, posture). Do not diagnose, do not name any medicine or dose. If the photo is unclear, say what view would help.',
      },
      { role: 'user', content: [{ type: 'text', text: `Photo label: ${label}` }, { type: 'image_url', image_url: { url: dataUrl } }] },
    ], 25_000);
    return { text: out };
  } catch (e) {
    return { error: (e as Error).message };
  }
}

export interface ParchiRead {
  vetName: string | null;
  vetReg: string | null;
  items: { medicine: string; form: string; way: string; dose: string; timesPerDay: number; days: number; clear: boolean }[];
  milkWithdrawalDays: number | null;
  advice: string | null;
  unreadable: string[];
}

/**
 * Read a photographed (often handwritten) veterinary prescription into structured data.
 * The result is ALWAYS shown as unverified until a vet confirms it.
 */
export async function readPrescription(dataUrl: string): Promise<{ data?: ParchiRead; error?: string }> {
  const c = llmConfig();
  if (!c.ok) return { error: KEY_NOT_SET };
  try {
    const out = await chatWithFallback('vision', [
      {
        role: 'system',
        content:
          'You transcribe a photographed Indian veterinary prescription for cattle. Copy exactly what is written; do not add, correct or suggest any medicine or dose. If a word or number is not clearly legible, put that line in "unreadable" and set "clear": false for that item. Expand standard abbreviations only for frequency (OD=1/day, BD=2/day, TDS=3/day). Reply with JSON only: {"vetName": string|null, "vetReg": string|null, "items": [{"medicine": string, "form": "injection"|"oral"|"bolus"|"topical"|"pour-on"|"other", "way": "IM"|"SC"|"IV"|"oral"|"skin", "dose": string, "timesPerDay": number, "days": number, "clear": boolean}], "milkWithdrawalDays": number|null, "advice": string|null, "unreadable": string[]}',
      },
      { role: 'user', content: [{ type: 'text', text: 'Transcribe this prescription.' }, { type: 'image_url', image_url: { url: dataUrl } }] },
    ], 30_000, 700);
    const json = out.slice(out.indexOf('{'), out.lastIndexOf('}') + 1);
    return { data: JSON.parse(json) as ParchiRead };
  } catch (e) {
    return { error: `Could not read the prescription: ${(e as Error).message}` };
  }
}
