// The mouth. Its shapes come from the audio of each sentence, found once by Rhubarb Lip Sync (`npm run voice`) and kept beside the times of the words.
// They are used with and without sound, so the mouth, the words and the voice always say the same thing.
import { sound } from './sound-settings';
import { clamp, dotLines, idea } from './util';

/** w: half the width, h: how far it is open, teeth: 1 = the upper teeth stand on the lower lip. round: 1 = an O, 0 = a grin. See drawMouth in dot.js. */
export type Mouth = { w: number; h: number; teeth: number; round: number };
// The letters are Rhubarb's own.
const shapes: Record<string, Mouth> = {
  X: { w: 0.13, h: 0, teeth: 0, round: 0 }, // silence: his smile
  A: { w: 0.115, h: 0, teeth: 0, round: 0 }, // M B P
  B: { w: 0.155, h: 0.055, teeth: 0, round: 0 }, // small: most consonants
  C: { w: 0.185, h: 0.115, teeth: 0, round: 0 }, // wide: E
  D: { w: 0.165, h: 0.205, teeth: 0, round: 0 }, // open: A
  E: { w: 0.115, h: 0.15, teeth: 0, round: 1 }, // round: O
  F: { w: 0.075, h: 0.095, teeth: 0, round: 1 }, // small and round: U W
  G: { w: 0.14, h: 0.06, teeth: 1, round: 0 }, // F V
  H: { w: 0.15, h: 0.13, teeth: 0, round: 0 }, // L
};
export type Line = { text: string; at: number[]; length: number; mouth: string }; // at: when each word starts, in seconds. mouth: "X0 F4 B25": a shape and when it starts, in hundredths

const books = import.meta.glob<Record<string, Line>>('../assets/voice/*/lines.json', { import: 'default' });
let book: Promise<Record<string, Line>> | undefined;
/** The times of a sentence. Nothing when it was changed after the last `npm run voice`. */
export async function lineOf(id: string): Promise<Line | null> {
  if (!idea('speech')) return null;
  const line = (await (book ??= books[`../assets/voice/${sound.speech}/lines.json`]!().catch((): Record<string, Line> => ({}))))[id];
  return line && line.text === dotLines[id] ? line : null;
}

const SOFT = 0.035; // seconds: each moment is the middle of what happens this long before and after it, so the shapes flow and are never late
let now: { cues: [Mouth, number][]; length: number; clock: () => number } | null = null;
export const stopMouth = () => { now = null; };
/** clock: seconds since the sentence began, as it is heard. */
export function startMouth(line: Line, clock: () => number) {
  now = { cues: line.mouth.split(' ').map((c) => [shapes[c[0]!] ?? shapes.X!, Number(c.slice(1)) / 100]), length: line.length, clock };
}
/** His mouth at this moment, or null when he is silent. */
export function mouth(): Mouth | null {
  if (!now) return null;
  const { cues, length, clock } = now, t = clock();
  if (t > length + 0.1) { now = null; return null; }
  const sum = { w: 0, h: 0, teeth: 0, round: 0 };
  let rest = 1;
  const add = (m: Mouth, part: number) => { sum.w += m.w * part; sum.h += m.h * part; sum.teeth += m.teeth * part; sum.round += m.round * part; rest -= part; };
  cues.forEach(([m, from], i) => {
    const to = cues[i + 1]?.[1] ?? length, part = clamp(Math.min(t + SOFT, to) - Math.max(t - SOFT, from), 0, 1) / (2 * SOFT);
    if (part > 0) add(m, part);
  });
  if (rest > 0) add(shapes.X!, rest);
  return sum;
}
