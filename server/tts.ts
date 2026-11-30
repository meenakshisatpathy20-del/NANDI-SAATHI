import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';
import { odiaToDevanagari } from '../shared/i18n/odia';

/**
 * Speech for languages the phone has no voice for (many phones and desktop browsers
 * ship only Hindi/English). Neural voices for all 10 languages, no key needed.
 * Audio is cached on disk, so a sentence is synthesised once.
 */
const VOICES: Record<string, string> = {
  hi: 'hi-IN-SwaraNeural', en: 'en-IN-NeerjaNeural', bn: 'bn-IN-TanishaaNeural', mr: 'mr-IN-AarohiNeural',
  te: 'te-IN-ShrutiNeural', ta: 'ta-IN-PallaviNeural', gu: 'gu-IN-DhwaniNeural', kn: 'kn-IN-SapnaNeural',
  ml: 'ml-IN-SobhanaNeural',
  // No Odia neural voice exists: Odia is converted letter by letter to Devanagari and read by the Hindi voice.
  or: 'hi-IN-SwaraNeural',
};
const DIR = path.join(process.env.DATA_DIR || path.join(process.cwd(), 'server', 'data'), 'tts');

export const ttsLangs = () => Object.keys(VOICES);

export async function synth(lang: string, text: string): Promise<string> {
  const voice = VOICES[lang];
  if (!voice) throw new Error('unknown language');
  const clean = (lang === 'or' ? odiaToDevanagari(text) : text).replace(/[<>&]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 500);
  if (!clean) throw new Error('empty text');
  const file = path.join(DIR, `${crypto.createHash('sha1').update(`${voice}|${clean}`).digest('hex')}.mp3`);
  if (fs.existsSync(file)) return file;
  fs.mkdirSync(DIR, { recursive: true });
  const tts = new MsEdgeTTS();
  await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
  const { audioStream } = tts.toStream(clean, { rate: '-6%' });
  const chunks: Buffer[] = [];
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('speech timed out')), 20_000);
    audioStream.on('data', (c: Buffer) => chunks.push(c));
    audioStream.on('end', () => { clearTimeout(timer); resolve(); });
    audioStream.on('close', () => { clearTimeout(timer); resolve(); });
    audioStream.on('error', (e: Error) => { clearTimeout(timer); reject(e); });
  });
  tts.close();
  const buf = Buffer.concat(chunks);
  if (buf.length < 500) throw new Error('no audio');
  fs.writeFileSync(file, buf);
  return file;
}
