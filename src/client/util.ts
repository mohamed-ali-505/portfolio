import { lineOf, startMouth, stopMouth } from './mouth';

export const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
/** A phone on its side is too low for a section that stands still: there the plain version shows. */
export const tall = matchMedia('(min-height: 480px)');
/** A small screen: usually a phone, with less speed and battery. */
export const small = matchMedia('(max-width: 48rem)').matches;
/** Is this idea on? The switches are in content/site.yaml. */
export const idea = (name: string) => !!document.documentElement.dataset.ideas?.split(' ').includes(name);

// Pages can change without a reload (pages.ts). Everything that belongs to one page starts through onPage() and gives { signal: here }
// to its listeners on the window and the document, so nothing of a page is left when the visitor goes on.
let leaving = new AbortController(), turn = 0, resting = false;
export let here = leaving.signal;
const parts: { start: () => void; at: number }[] = [];
const begin = (p: (typeof parts)[number]) => { if (p.at !== turn) { p.at = turn; p.start(); } };
/** Starts a part of the page now, and again on every page that comes. */
export function onPage(start: () => void) { const p = { start, at: -1 }; parts.push(p); begin(p); }
export function leavePage() { dispatchEvent(new Event('page-leave')); leaving.abort(); hovers.length = 0; resting = !!mouseAt.under; mouseAt.under = null; }
export function enterPage() { leaving = new AbortController(); here = leaving.signal; turn++; dotLines = readLines(); parts.forEach(begin); if (resting) setTimeout(() => under(document.elementFromPoint(mouseAt.x, mouseAt.y)), 200); } // the mouse may rest on something of the new page

/** Observers that end with the page. The last thing they tell is that nothing can be seen any more, so every movement stops. */
export function onSight(tell: (all: IntersectionObserverEntry[]) => void, how?: IntersectionObserverInit) {
  const o = new IntersectionObserver(tell, how);
  here.addEventListener('abort', () => { o.disconnect(); tell([{ isIntersecting: false, intersectionRatio: 0 } as IntersectionObserverEntry]); });
  return o;
}
export function onSize(tell: () => void) {
  const o = new ResizeObserver(tell);
  here.addEventListener('abort', () => o.disconnect());
  return o;
}

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
export const easeInOut = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
export const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

/** Calls step with 0..1 on every frame. Stops early when step returns false. */
export const animate = (ms: number, step: (t: number) => void | false) =>
  new Promise<void>((done) => {
    const start = performance.now();
    const frame = (now: number) => {
      const t = clamp((now - start) / ms);
      if (step(t) === false || t === 1) done();
      else requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  });

/** Sends the name of a sound. Nothing happens while the sound is off: see sound-switch.ts. */
export const sfx = (name: string, more: object = {}) => dispatchEvent(new CustomEvent('sfx', { detail: { name, ...more } }));
/** The pieces of a project come apart and fall into place again, 0 to 1 and back, for a moment t in seconds. */
export const BURST = 1.2;
export const burstAt = (t: number) => (t <= 0 || t >= BURST ? 0 : t < 0.26 ? 1 - (1 - t / 0.26) ** 2 : 1 - easeInOut((t - 0.26) / (BURST - 0.26)));
let lastBurst = -Infinity;
/** The pointer has come to a project: starts its movement and the sounds of it. A pointer that rushes through starts nothing new. */
export function burst(project: string | undefined, move: () => void) {
  if (still || !project || !idea('comeApart')) return true;
  if (performance.now() - lastBurst < 1600) return false; // too soon after the last one: ask again
  lastBurst = performance.now();
  move();
  dispatchEvent(new CustomEvent('burst', { detail: { project } }));
  if (!idea('effects')) return true;
  sfx('apart');
  [0.56, 0.68, 0.79, 0.88, 0.96, 1.03, 1.16].forEach((at, i) => setTimeout(() => sfx(`fall-${project}`, { tune: i, soft: 0.45 + i * 0.09 }), at * 1000));
  return true;
}
// Where the mouse is, also when the page moves under a mouse that rests: browsers say nothing then, or say it late.
export const mouseAt = { x: 0, y: 0, under: null as Element | null };
const hovers: (() => void)[] = [];
const under = (e: Element | null) => { mouseAt.under = e; hovers.forEach((h) => h()); };
let settled = 0;
addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') { mouseAt.x = e.clientX; mouseAt.y = e.clientY; under(e.target as Element); } }, { passive: true });
document.documentElement.addEventListener('pointerleave', () => under(null));
addEventListener('scroll', () => { clearTimeout(settled); if (mouseAt.under) settled = window.setTimeout(() => { if (mouseAt.under) under(document.elementFromPoint(mouseAt.x, mouseAt.y) ?? document.body); }, 100); }, { passive: true });
/** Tells when the mouse comes to a thing and when it leaves it. */
export function hover(thing: Element, tell: (on: boolean) => void) {
  let on = false;
  const look = () => { const now = !!mouseAt.under && thing.contains(mouseAt.under); if (now !== on) tell((on = now)); };
  hovers.push(look); look();
}
/** The audio of a sentence, while the sound is on. play() starts it and gives its clock: the seconds that have been heard. See speech.ts. */
export const voice: { line?: (id: string) => Promise<{ play(): () => number } | null>; on?: boolean; starting?: Promise<unknown>; allowed?: Promise<unknown>; missed?: string } = {};
// on: what the visitor has chosen. starting: the sound loads. allowed: the browser lets it play, or he has waited long enough for a first touch. missed: this sentence stands there, but was not heard. It is said again when the sound is there: see guide.ts.
async function aloud(id: string) {
  if (!voice.on || !voice.starting) return null;
  await voice.allowed;
  await Promise.race([voice.starting, wait(1200)]);
  return (await voice.line?.(id)) ?? null;
}
const heard = (id: string, audio: unknown) => { voice.missed = audio ? undefined : id; };
const clockNow = () => { const start = performance.now(); return () => (performance.now() - start) / 1000; };

const readLines = (): Record<string, string> => JSON.parse(document.getElementById('dot-lines')!.textContent!);
export let dotLines = readLines();
/** Sentences that look a little different on the screen than he speaks them: see company.ts. */
export const screen: Record<string, string> = {};
const textOf = (id: string) => screen[id] ?? dotLines[id]!;

const turns = new WeakMap<Element, number>();
const take = (place: Element) => { const turn = (turns.get(place) ?? 0) + 1; turns.set(place, turn); stopMouth(); sfx('hush'); return () => turns.get(place) === turn; };
const TRAVEL = 440; // from his mouth to the place of the word
const box = (word: HTMLElement) => { const r = word.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; };

/** Every line has the same words in the same boxes, spoken or not, so nothing moves by a pixel. */
function write(place: HTMLElement, id: string) {
  const words = textOf(id).split(' ').map((word) => Object.assign(document.createElement('span'), { textContent: word }));
  place.replaceChildren(...words.flatMap((w, i) => (i ? [' ', w] : [w])));
  return words;
}

/** Shows a line at once with a plain fade. For reduced motion, and when he is no longer there to say it. */
export async function fade(place: HTMLElement, id: string, silent = false) { // silent: he has said it before, so it only stands there again
  const mine = take(place), loading = Promise.all([lineOf(id), silent ? null : aloud(id)]);
  if (place.classList.contains('said')) await place.animate([{ opacity: 1 }, { opacity: 0 }], 180).finished;
  const [line, audio] = await loading;
  if (!mine()) return false;
  write(place, id);
  place.classList.add('said');
  if (!silent) heard(id, audio);
  dispatchEvent(new CustomEvent('dot-line', { detail: { id, aloud: !!audio } }));
  if (audio) { const clock = audio.play(); if (line) startMouth(line, clock); }
  await place.animate([{ opacity: 0 }, { opacity: 1 }], 260).finished;
  return mine();
}

// From the place of a word back to his mouth, small and light.
const inMouth = (word: HTMLElement) => {
  const w = box(word), f = word.closest('.dot-seat, .birth')!.querySelector('.dot-place')!.getBoundingClientRect();
  return { transform: `translate(${f.left + f.width / 2 - w.x}px, ${f.top + f.height * 0.68 - w.y}px) scale(0.25)`, opacity: 0 };
};
/** The old line goes back into his mouth. */
async function swallow(place: HTMLElement) {
  if (!place.classList.contains('said') || !place.textContent) return;
  const old = [...place.children] as HTMLElement[];
  if (!old.length) await place.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, fill: 'forwards' }).finished;
  old.map((w) => [w, inMouth(w)] as const).forEach(([w, to]) => {
    const now = getComputedStyle(w).opacity; // a word that is still on its way starts to return from there
    w.getAnimations().forEach((a) => a.cancel());
    w.animate([{ transform: 'none', opacity: now }, { opacity: 0, offset: 0.6 }, to], { duration: 240, easing: 'ease-in', fill: 'forwards' });
  });
  await wait(250);
}
/** He has nothing more to say here: the line goes back and the place stays empty. */
export async function quiet(place: HTMLElement) {
  const mine = take(place);
  if (still) await place.animate([{ opacity: 1 }, { opacity: 0 }], 180).finished; else await swallow(place);
  if (mine()) place.replaceChildren();
}

/** The words come out of his mouth one by one, at speaking speed, and settle. A newer line in the same place wins.
 *  All words get their final place before the first one moves, so a settled word never moves again. */
export async function speak(place: HTMLElement, id: string, onTalk?: (on: boolean) => void) {
  if (still) return fade(place, id);
  const mine = take(place), loading = Promise.all([lineOf(id), aloud(id)]);
  onTalk?.(false);
  await swallow(place);
  const [line, audio] = await loading;
  if (!mine()) return false;
  place.getAnimations().forEach((a) => a.cancel());
  const words = write(place, id);
  place.classList.add('said');
  let delay = 0;
  const spoken: { text: string; at: number }[] = [];
  words.map((w) => [w, inMouth(w)] as const).forEach(([w, from], i) => {
    if (line) delay = line.at[i]! * 1000; // each word leaves his mouth when it is spoken
    w.animate([{ ...from, easing: 'cubic-bezier(.2,.75,.3,1)' }, { opacity: 0.85, offset: 0.45 }, { transform: 'none', opacity: 1 }], { duration: TRAVEL, delay, fill: 'backwards' });
    spoken.push({ text: w.textContent!, at: delay / 1000 });
    delay += 90 + w.textContent!.length * 24 + (/[.,:]$/.test(w.textContent!) ? 170 : 0);
  });
  onTalk?.(true);
  heard(id, audio);
  dispatchEvent(new CustomEvent('dot-line', { detail: { id, aloud: !!audio } }));
  if (line) { startMouth(line, audio ? audio.play() : clockNow()); delay = line.length * 1000; } else sfx('say', { id, words: spoken });
  await wait(delay);
  if (!mine()) return false;
  onTalk?.(false);
  await wait(TRAVEL);
  if (!mine()) return false;
  dispatchEvent(new Event('dot-said'));
  return true;
}

/** Dot comes to this seat and says a line there: for the end of a game. The seat waits with data-away until then. */
export function dotSays(seat: HTMLElement, id: string) {
  const p = seat.querySelector('p')!;
  seat.dataset.dot = id; delete seat.dataset.away;
  if (document.documentElement.classList.contains('dot-live')) dispatchEvent(new CustomEvent('dot-says', { detail: { seat, id } })); // see guide.ts
  else { p.textContent = dotLines[id]!; p.classList.add('said'); }
}

/** He leaves in the middle of a line: the words he has not said yet appear in their places. */
export function hush(place: HTMLElement) {
  take(place);
  for (const word of place.children) for (const a of word.getAnimations()) { a.cancel(); word.animate([{ opacity: 0 }, { opacity: 1 }], 300); }
}
