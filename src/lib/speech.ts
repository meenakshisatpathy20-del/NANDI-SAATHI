/**
 * Browser speech: recognition (Web Speech API) and synthesis.
 * If recognition is missing (some browsers), every screen has big buttons and a
 * text box, which also works with Wispr Flow dictation on desktop.
 */
import { speechCode } from '../../shared/i18n/lang';
import { isExtra, forSpeech } from './translate';
import { odiaToDevanagari } from '../../shared/i18n/odia';

/* eslint-disable @typescript-eslint/no-explicit-any */
const SR: any = typeof window !== 'undefined' ? (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition : null;

export const recognitionSupported = (): boolean => !!SR;
export const synthesisSupported = (): boolean => typeof window !== 'undefined' && 'speechSynthesis' in window;

/** Why the last listen() ended early: 'not-allowed' means the microphone is blocked. */
let lastError = '';
export const micBlocked = () => lastError === 'not-allowed' || lastError === 'service-not-allowed' || lastError === 'audio-capture';

export interface ListenOptions {
  lang: string;
  continuous?: boolean;
  onPartial?: (text: string) => void;
}

/**
 * Listen once (or continuously for `ms`) and resolve with everything heard.
 * Resolves with '' on silence, error or no support. Never throws.
 */
export function listen(opts: ListenOptions & { ms?: number; signal?: AbortSignal }): Promise<string> {
  return new Promise((resolve) => {
    if (!SR) return resolve('');
    lastError = '';
    const rec = new SR();
    rec.lang = speechCode(opts.lang);
    rec.interimResults = true;
    rec.continuous = !!opts.continuous;
    rec.maxAlternatives = 1;
    let finals = '';
    let interim = '';
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      try {
        rec.abort();
      } catch {
        /* ignore */
      }
      resolve(`${finals} ${interim}`.trim());
    };
    rec.onresult = (e: any) => {
      interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) finals += ` ${r[0].transcript}`;
        else interim += ` ${r[0].transcript}`;
      }
      opts.onPartial?.(`${finals} ${interim}`.trim());
      if (!opts.continuous && finals.trim()) finish();
    };
    rec.onerror = (e: any) => {
      lastError = String(e?.error ?? '');
      finish();
    };
    rec.onend = () => {
      // Chrome stops after silence; keep going while a timed window is open.
      if (!done && opts.continuous && opts.ms) {
        try {
          rec.start();
          return;
        } catch {
          /* fall through */
        }
      }
      finish();
    };
    opts.signal?.addEventListener('abort', finish);
    if (opts.ms) setTimeout(finish, opts.ms);
    try {
      rec.start();
    } catch {
      finish();
    }
  });
}

// ---------- synthesis ----------

let voices: SpeechSynthesisVoice[] = [];
if (synthesisSupported()) {
  const load = () => (voices = window.speechSynthesis.getVoices());
  load();
  window.speechSynthesis.onvoiceschanged = load;
}

export function hasVoiceFor(lang: string): boolean {
  if (!synthesisSupported()) return false;
  const prefix = speechCode(lang).slice(0, 2).toLowerCase();
  if (prefix === 'en') return true;
  return voices.some((v) => v.lang.toLowerCase().replace('_', '-').startsWith(prefix));
}

let muted = false;
export const setMuted = (m: boolean) => {
  muted = m;
  if (m) stopSpeaking();
};
export const isMuted = () => muted;

let speakingListeners: ((on: boolean) => void)[] = [];
export const onSpeaking = (fn: (on: boolean) => void) => {
  speakingListeners.push(fn);
  return () => {
    speakingListeners = speakingListeners.filter((f) => f !== fn);
  };
};
const emit = (on: boolean) => speakingListeners.forEach((f) => f(on));

/**
 * Speak and resolve when finished. Slightly slow by default: clearer for elders and noisy sheds.
 * For Bengali, Marathi, Telugu, Tamil, Gujarati, Kannada, Malayalam and Odia the text is
 * translated first; if that language has no voice on this phone, Hindi is spoken instead.
 */
let speakSeq = 0;
export async function speak(text: string, lang: string, rate = 0.92): Promise<void> {
  if (muted || !text) return;
  const seq = ++speakSeq;
  const hindi = text;
  if (isExtra(lang)) {
    // Always get the sentence in the farmer's language; how to voice it is decided below.
    const r = await forSpeech(lang, text, true);
    if (seq !== speakSeq) return; // something newer was spoken meanwhile
    text = r.text;
    lang = r.voice;
  }
  // The phone has a voice for this language: speak it on the phone (works offline).
  if (synthesisSupported() && (hasVoiceFor(lang) || lang === 'en')) return speakNow(text, lang, rate);
  // No voice on this phone (common for Marathi, Tamil... and even Hindi on desktops): Saathi's server voice.
  if (await playServer(text, lang, seq)) return;
  if (seq !== speakSeq) return;
  // Offline and no voice: say it with whatever voice exists (Hindi for Devanagari text).
  if (lang === 'or') return speakNow(odiaToDevanagari(text), 'hi', rate); // Odia read by the Hindi voice
  return speakNow(/[ऀ-ॿ]/.test(text) ? text : hindi, 'hi', rate);
}

let audioEl: HTMLAudioElement | null = null;
/** Play Saathi's server voice for this sentence. Resolves true when it played to the end. */
async function playServer(text: string, lang: string, seq: number): Promise<boolean> {
  try {
    const res = await fetch('/api/tts', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text, lang: lang.slice(0, 2) }) });
    if (!res.ok || seq !== speakSeq) return false;
    const url = URL.createObjectURL(await res.blob());
    if (seq !== speakSeq) return false;
    audioEl?.pause();
    const a = new Audio(url);
    audioEl = a;
    emit(true);
    return await new Promise<boolean>((resolve) => {
      const done = (ok: boolean) => {
        URL.revokeObjectURL(url);
        if (audioEl === a) audioEl = null;
        emit(false);
        resolve(ok);
      };
      a.onended = () => done(true);
      a.onerror = () => done(false);
      a.onpause = () => done(true);
      a.play().catch(() => done(false));
    });
  } catch {
    return false;
  }
}

function speakNow(text: string, lang: string, rate: number): Promise<void> {
  return new Promise((resolve) => {
    if (muted || !synthesisSupported() || !text) return resolve();
    const synth = window.speechSynthesis;
    synth.cancel();
    const u = new SpeechSynthesisUtterance(text);
    const code = speechCode(lang);
    u.lang = code;
    const v = voices.find((x) => x.lang.replace('_', '-') === code) ?? voices.find((x) => x.lang.startsWith(code.slice(0, 2)));
    if (v) u.voice = v;
    u.rate = rate;
    let settled = false;
    const end = () => {
      if (settled) return;
      settled = true;
      emit(false);
      resolve();
    };
    u.onend = end;
    u.onerror = end;
    emit(true);
    synth.speak(u);
    setTimeout(end, Math.min(30000, 1800 + text.length * 85));
  });
}

export function stopSpeaking(): void {
  speakSeq++;
  audioEl?.pause();
  if (synthesisSupported()) window.speechSynthesis.cancel();
  emit(false);
}
