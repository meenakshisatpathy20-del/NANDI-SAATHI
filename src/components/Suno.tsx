import { useEffect, useState } from 'react';
import { speak, stopSpeaking } from '../lib/speech';

/** The big "🔊 Suno" (listen) button: reads anything aloud, any time, offline. */
export function Suno({ text, lang, label }: { text: string; lang: string; label?: string }) {
  const [playing, setPlaying] = useState(false);
  useEffect(() => () => stopSpeaking(), []);
  const go = async () => {
    if (playing) {
      stopSpeaking();
      setPlaying(false);
      return;
    }
    setPlaying(true);
    await speak(text, lang);
    setPlaying(false);
  };
  return (
    <button type="button" className={`suno ${playing ? 'playing' : ''}`} onClick={go} aria-label={label ?? 'Listen'}>
      <span aria-hidden>{playing ? '⏸' : '🔊'}</span> {label ?? (lang === 'en' ? 'Listen' : 'सुनो')}
    </button>
  );
}
