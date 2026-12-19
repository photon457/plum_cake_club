// The family's recorded lines. scripts/gen-voices.mjs turns voiceLines.json into public/voices/*.mp3.
import LINES from './voiceLines.json';

export type LineKey = keyof typeof LINES;
export interface VoiceLine { text: string; url: string }

const line = (key: LineKey, i: number): VoiceLine => ({ text: LINES[key].lines[i], url: `${import.meta.env.BASE_URL}voices/${key}-${i}.mp3` });

const last = new Map<LineKey, number>();

/** One of the recorded versions of a line, never the same one twice in a row. */
export function pickLine(key: LineKey): VoiceLine {
  const count = LINES[key].lines.length;
  let i = Math.floor(Math.random() * count);
  if (i === last.get(key)) i = (i + 1) % count;
  last.set(key, i);
  return line(key, i);
}

export const allLines = () => (Object.keys(LINES) as LineKey[]).flatMap((key) => LINES[key].lines.map((_, i) => line(key, i)));
