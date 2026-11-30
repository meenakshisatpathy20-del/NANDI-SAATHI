import { useSyncExternalStore } from 'react';
import type { T } from '../../shared/i18n/lang';
import { useStore } from '../state/store';
import { isExtra, localize, subscribe, getVersion } from './translate';

/**
 * UI text. Hindi and English are built in. Bengali, Marathi, Telugu, Tamil, Gujarati,
 * Kannada, Malayalam and Odia use checked translations from the server (see translate.ts),
 * showing Hindi until a translation arrives.
 */
export function useT() {
  const { data } = useStore();
  useSyncExternalStore(subscribe, getVersion);
  const ui = data.profile.lang || 'hi';
  const extra = isExtra(ui);
  /** Which built-in text a screen starts from: English only for English, Hindi otherwise. */
  const lang: 'hi' | 'en' = ui === 'en' ? 'en' : 'hi';
  const t = (x: T | string, en?: string): string => {
    const pair: T = typeof x === 'string' ? { hi: x, en: en ?? x } : x;
    if (ui === 'en') return pair.en;
    return extra ? localize(ui, pair) : pair.hi;
  };
  // Speech (voice and recognition) uses the farmer's real language; speak() falls back to Hindi if needed.
  return { t, lang, ui, speechLang: ui };
}

export const fmtSec = (s: number) => `${Math.floor(s / 60)}:${String(Math.max(0, s % 60)).padStart(2, '0')}`;
