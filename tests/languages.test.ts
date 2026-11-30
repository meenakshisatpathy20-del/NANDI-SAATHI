import { describe, it, expect } from 'vitest';
import { parseYesNo, parseDone, parseCommand, parseNumber, parseTemperatureF } from '../shared/nlp/parse';
import { digitsOf, validTranslation } from '../server/i18n';

describe('answers in every listed language', () => {
  const cases: [string, string, string, string][] = [
    // lang, yes, no, done
    ['bn', 'হ্যাঁ', 'না', 'হয়ে গেছে'],
    ['mr', 'होय', 'नाही', 'झालं'],
    ['te', 'అవును', 'లేదు', 'అయిపోయింది'],
    ['ta', 'ஆமாம்', 'இல்லை', 'முடிஞ்சது'],
    ['gu', 'હા', 'ના', 'થઈ ગયું'],
    ['kn', 'ಹೌದು', 'ಇಲ್ಲ', 'ಆಯ್ತು'],
    ['ml', 'അതെ', 'ഇല്ല', 'കഴിഞ്ഞു'],
    ['or', 'ହଁ', 'ନାହିଁ', 'ହୋଇଗଲା'],
  ];
  for (const [lang, yes, no, done] of cases) {
    it(`${lang}: yes / no / done`, () => {
      expect(parseYesNo(yes)).toBe(true);
      expect(parseYesNo(no)).toBe(false);
      expect(parseDone(done)).toBe(true);
    });
  }
  it('commands: stop, repeat, call the vet', () => {
    expect(parseCommand('நிறுத்து')).toBe('stop');
    expect(parseCommand('మళ్ళీ చెప్పు')).toBe('repeat');
    expect(parseCommand('ডাক্তার ডাকো')).toBe('vet');
    expect(parseCommand('ಡಾಕ್ಟರ್ ಕರೆಯಿರಿ')).toBe('vet');
  });
  it('numbers in native digits', () => {
    expect(parseNumber('১০৪')).toBe(104); // Bengali
    expect(parseTemperatureF('௧௦௩.௫')).toBe(103.5); // Tamil
    expect(parseNumber('౨౮')).toBe(28); // Telugu
    expect(parseNumber('૧૦૨')).toBe(102); // Gujarati
  });
  it('Hindi still works', () => {
    expect(parseYesNo('हाँ')).toBe(true);
    expect(parseYesNo('नहीं')).toBe(false);
    expect(parseDone('हो गया')).toBe(true);
  });
});

describe('translation safety: numbers must not change', () => {
  it('same numbers in any script pass', () => {
    expect(digitsOf('Check again in 15 minutes, 103.5°F')).toBe(digitsOf('௧௫ நிமிடத்தில் மீண்டும் பாருங்கள், 103.5°F'));
  });
  it('a changed or dropped number is caught', () => {
    expect(digitsOf('Give 10 ml')).not.toBe(digitsOf('20 ml கொடுங்கள்'));
    expect(digitsOf('Call 1962 now')).not.toBe(digitsOf('இப்போதே அழைக்கவும்'));
  });
});

describe('translation safety: the name Saathi is kept', () => {
  it('rejects a translation that turns Saathi into a look-alike word', () => {
    expect(validTranslation('Hands on the animal, Saathi by your side', 'விலங்கு மீது கை வையுங்கள், உங்கள் பக்கத்தில் சாதி')).toBe(false);
    expect(validTranslation('Hands on the animal, Saathi by your side', 'விலங்கு மீது கை வையுங்கள், Saathi உங்கள் பக்கத்தில்')).toBe(true);
  });
});

describe('translation safety: written in the language itself', () => {
  it('rejects romanised or mixed-script output', () => {
    expect(validTranslation('Welcome to Nandi Saathi.', 'नंदी साथी (Nandi Saathi)-ku ungalai anbodu varaverkirom.', 'ta')).toBe(false);
    expect(validTranslation('Welcome to Nandi Saathi.', 'Nandi Saathi-க்கு உங்களை அன்புடன் வரவேற்கிறோம்.', 'ta')).toBe(true);
  });
});

describe('Odia voice: letter-by-letter Devanagari', () => {
  it('keeps the words, changes only the script', async () => {
    const { odiaToDevanagari } = await import('../shared/i18n/odia');
    expect(odiaToDevanagari('ମୁଁ ଜଣେ ଚାଷୀ')).toBe('मुँ जणे चाषी');
    expect(odiaToDevanagari('Nandi Saathi 1962')).toBe('Nandi Saathi 1962');
  });
});
