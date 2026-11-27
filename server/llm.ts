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
    const out = await chat(c.base!, c.key!, c.model!, [
      {
        role: 'system',
        content: `Translate the veterinarian's note into ${LANG_NAME[to] ?? 'Hindi'} for a farmer with little schooling. Keep every medicine name, number, dose and unit exactly as written. Do not add, remove or soften anything. Output only the translation.`,
      },
      { role: 'user', content: text },
    ]);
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
    const out = await chat(c.base!, c.key!, c.vision!, [
      {
        role: 'system',
        content:
          'You help a veterinarian triage a photo of a cow or buffalo sent by a farmer. In at most two short sentences, describe only visible signs (e.g. distended left flank, skin nodules, nasal discharge, wound size, posture). Do not diagnose, do not name any medicine or dose. If the photo is unclear, say what view would help.',
      },
      { role: 'user', content: [{ type: 'text', text: `Photo label: ${label}` }, { type: 'image_url', image_url: { url: dataUrl } }] },
    ]);
    return { text: out };
  } catch (e) {
    return { error: (e as Error).message };
  }
}
