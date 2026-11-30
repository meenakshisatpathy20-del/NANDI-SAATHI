/**
 * Odia → Devanagari, letter by letter. The two scripts share the same Unicode layout
 * (Odia U+0B00..0B7F mirrors Devanagari U+0900..097F), so the result is read aloud with
 * Odia pronunciation by an Indian voice. Used because no Odia neural voice is available.
 */
const SPECIAL: Record<string, string> = { 'ୟ': 'य', 'ୱ': 'व', 'ୠ': 'ॠ', 'ୡ': 'ॡ', '଼': '़' };

export function odiaToDevanagari(text: string): string {
  let out = '';
  for (const ch of text) {
    const c = ch.codePointAt(0)!;
    if (SPECIAL[ch]) out += SPECIAL[ch];
    else if (c >= 0x0b00 && c <= 0x0b7f) out += String.fromCodePoint(c - 0x200);
    else out += ch;
  }
  return out;
}
