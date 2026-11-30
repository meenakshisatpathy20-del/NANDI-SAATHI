import { useRef, useState } from 'react';

/**
 * Notices voice dictation (e.g. Wispr Flow) in a text box.
 *
 * Wispr Flow is used by holding its key (Ctrl+Win on Windows, fn on Mac), speaking,
 * and releasing; the text then arrives in one go, usually as a paste. So:
 *  - holding Ctrl+Win (or fn) in the box shows "Wispr Flow is listening";
 *  - text that arrives within 10 s of releasing that key (once), by paste or as one burst, is marked dictated;
 *  - a burst of 12+ characters without any typing key also counts (other dictation tools);
 *  - modifier keys alone never count as typing, and an ordinary Ctrl+V paste is not dictation.
 * It is a heuristic on the page, not an integration with Wispr Flow's software, and the
 * vet can always switch the mark off.
 */
export function useDictationAware<E extends HTMLInputElement | HTMLTextAreaElement = HTMLTextAreaElement>() {
  const lastTypingKey = useRef(0);
  const hotkeyAt = useRef(0);
  /** When the Wispr key went down: the time until the text lands is the speaking time. */
  const pressAt = useRef(0);
  const [spoken, setSpoken] = useState<{ words: number; secs: number } | null>(null);
  const pasted = useRef(false);
  const [dictated, setDictated] = useState(false);
  const [listening, setListening] = useState(false);

  const recentHotkey = () => Date.now() - hotkeyAt.current < 10_000;

  const bind = (value: string, set: (v: string) => void) => ({
    value,
    onKeyDown: (e: React.KeyboardEvent<E>) => {
      const k = e.key;
      const wispr = (e.ctrlKey && e.metaKey) || k === 'Fn' || k === 'FnLock';
      if (wispr) {
        if (!listening) pressAt.current = Date.now();
        hotkeyAt.current = Date.now();
        setListening(true);
        return;
      }
      if (['Control', 'Meta', 'Alt', 'Shift', 'OS', 'CapsLock'].includes(k)) return;
      if ((e.ctrlKey || e.metaKey) && k.toLowerCase() === 'v') return; // paste shortcut, judged in onPaste
      lastTypingKey.current = Date.now();
    },
    onKeyUp: (e: React.KeyboardEvent<E>) => {
      if (listening && (!e.ctrlKey || !e.metaKey)) {
        setListening(false);
        hotkeyAt.current = Date.now(); // the text arrives shortly after the key is released
      }
    },
    onBlur: () => setListening(false),
    onPaste: () => {
      pasted.current = true;
      if (recentHotkey()) {
        setDictated(true);
        // keep hotkeyAt until onChange measures the words, then it is cleared there
      }
    },
    onChange: (e: React.ChangeEvent<E>) => {
      const v = e.target.value;
      const inserted = v.length - value.length;
      const burst = inserted >= 12 && Date.now() - lastTypingKey.current > 400;
      const viaWispr = recentHotkey();
      if (burst && (!pasted.current || viaWispr)) {
        setDictated(true);
        hotkeyAt.current = 0;
        if (viaWispr && pressAt.current) {
          const added = v.slice(value.length).trim();
          setSpoken({ words: added.split(/\s+/).filter(Boolean).length, secs: Math.max(1, Math.round((Date.now() - pressAt.current) / 1000)) });
          pressAt.current = 0;
        }
      }
      if (inserted > 0) setListening(false);
      pasted.current = false;
      set(v);
    },
  });
  return { bind, dictated, setDictated: (d: boolean) => { setDictated(d); if (!d) setSpoken(null); }, listening, spoken };
}
