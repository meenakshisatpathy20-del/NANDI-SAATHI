import type { T } from '../../shared/i18n/lang';
import { useStore } from '../state/store';

/** UI text: Hindi or English. Other languages fall back to Hindi (built-in voice). */
export function useT() {
  const { data } = useStore();
  const lang: 'hi' | 'en' = data.profile.lang === 'en' ? 'en' : 'hi';
  const t = (x: T | string, en?: string): string => (typeof x === 'string' ? (lang === 'en' ? en ?? x : x) : lang === 'en' ? x.en : x.hi);
  // All built-in text is Hindi or English, so speech uses that voice; other languages need the translation/voice key.
  return { t, lang, speechLang: lang as string };
}

export const fmtSec = (s: number) => `${Math.floor(s / 60)}:${String(Math.max(0, s % 60)).padStart(2, '0')}`;
