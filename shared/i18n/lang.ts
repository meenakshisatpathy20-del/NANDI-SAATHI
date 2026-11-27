/**
 * Languages. Hindi and English are built in (every route, prompt and parser).
 * The other Indian languages are offered through a translation/voice provider
 * when a key is set; without one the app speaks Hindi and says so.
 */
export type Lang = 'hi' | 'en';

export interface LangInfo {
  code: string; // app code
  name: string; // native name
  speech: string; // BCP-47 for speech APIs
  builtIn: boolean;
}

export const LANGUAGES: LangInfo[] = [
  { code: 'hi', name: 'हिन्दी', speech: 'hi-IN', builtIn: true },
  { code: 'en', name: 'English', speech: 'en-IN', builtIn: true },
  { code: 'bn', name: 'বাংলা', speech: 'bn-IN', builtIn: false },
  { code: 'mr', name: 'मराठी', speech: 'mr-IN', builtIn: false },
  { code: 'te', name: 'తెలుగు', speech: 'te-IN', builtIn: false },
  { code: 'ta', name: 'தமிழ்', speech: 'ta-IN', builtIn: false },
  { code: 'gu', name: 'ગુજરાતી', speech: 'gu-IN', builtIn: false },
  { code: 'kn', name: 'ಕನ್ನಡ', speech: 'kn-IN', builtIn: false },
  { code: 'ml', name: 'മലയാളം', speech: 'ml-IN', builtIn: false },
  { code: 'or', name: 'ଓଡ଼ିଆ', speech: 'or-IN', builtIn: false },
];

/** Bilingual text. Hindi is written in Devanagari so hi-IN voices pronounce it correctly. */
export interface T {
  hi: string;
  en: string;
}

export const tr = (t: T, lang: string): string => (lang === 'en' ? t.en : t.hi);

export const speechCode = (lang: string): string => LANGUAGES.find((l) => l.code === lang)?.speech ?? 'hi-IN';
