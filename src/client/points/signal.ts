// Point 4: while Dot sits in the Learning section his sunglasses blink a word in Morse code, only with light. The letters are pressed in the table.
import type { Guide } from '../guide';
import { found, find } from '../missing';
import { dotSays, here, wait } from '../util';

const WORD = 'SIGNAL', CODE = ['...', '..', '--.', '-.', '.-', '.-..'], UNIT = 340; // slow enough to read, and far below what flickers

let blinking = false;
/** His glasses blink the word once, while go() is true. True when it was the whole word. */
export async function word(guide: Guide, go: () => boolean) {
  if (blinking) return false;
  blinking = true;
  const light = async (units: number) => { // it comes and goes softly
    const start = performance.now(), ms = units * UNIT;
    await new Promise<void>((done) => { const f = () => { const t = performance.now() - start; guide.dot.lamp(Math.min(1, t / 90, Math.max(0, (ms - t) / 120))); if (t < ms) requestAnimationFrame(f); else done(); }; f(); setTimeout(done, ms + 400); });
    guide.dot.lamp(0);
  };
  try {
    for (const letter of CODE) {
      for (const sign of letter) { if (!go()) return false; await light(sign === '-' ? 3 : 1); await wait(UNIT); }
      await wait(UNIT * 2);
    }
    return true;
  } finally { blinking = false; }
}

/** While he sits in the Learning section the word comes again and again. */
export async function blink(guide: Guide) {
  const sits = () => !document.hidden && !guide.flying && !guide.dot.changed && !guide.dot.away && !!guide.seat?.closest('#learning');
  while (true) {
    if (sits()) await word(guide, sits);
    await wait(sits() ? UNIT * 8 : 500);
  }
}

export function start(guide: Guide) {
  const table = document.querySelector<HTMLDetailsElement>('.morse')!, read = table.querySelector('.read')!, seat = table.parentElement!.querySelector<HTMLElement>('.dot-seat');
  if (table.dataset.ready !== undefined) return;
  table.dataset.ready = '';
  let word = '';
  const press = (letter: string, from: Element) => {
    if (word === WORD) word = '';
    word = (word + letter).slice(-WORD.length);
    if (!WORD.startsWith(word)) { const end = [...word].findIndex((_, i) => WORD.startsWith(word.slice(i))); word = end < 0 ? letter : word.slice(end); }
    read.textContent = word;
    if (word !== WORD) return;
    const r = from.getBoundingClientRect();
    find('signal', { x: r.left + r.width / 2, y: r.top + r.height / 2 });
  };
  addEventListener('points-again', () => { word = ''; read.textContent = ''; }, { signal: here });
  table.addEventListener('click', (e) => { const key = (e.target as Element).closest<HTMLElement>('[data-letter]'); if (key) press(key.dataset.letter!, key); });
  table.addEventListener('keydown', (e) => { if (/^[a-z]$/i.test(e.key) && !e.metaKey && !e.ctrlKey && !e.altKey) { e.preventDefault(); e.stopPropagation(); press(e.key.toUpperCase(), read); } });
  table.addEventListener('toggle', () => { // he comes to the table, so his glasses and the letters are seen together
    if (!seat) return;
    if (table.open) dotSays(seat, 'hint-signal-1'); else { seat.dataset.away = ''; dispatchEvent(new Event('dot-seats')); }
  });
}
