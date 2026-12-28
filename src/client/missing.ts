// The hidden game: Dot misses five points. This file knows what is found, lets a point fly into its gap, and gives the hints.
// The points themselves are in ./points, one file for each. Only the found points are remembered, in the visitor's own browser.
import type { Guide } from './guide';
import { animate, clamp, dotLines, easeInOut, here, lerp, onPage, still, wait } from './util';

export const NAMES = ['bug', 'late', 'outlier', 'signal', 'terminal'] as const;
export type Name = (typeof NAMES)[number];
type Spot = { x: number; y: number };

const KEY = 'points';
const saved = (() => { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}') as { found?: unknown; told?: unknown; filled?: unknown }; } catch { return {}; } })();
export const found: Name[] = Array.isArray(saved?.found) ? NAMES.filter((n) => (saved.found as unknown[]).includes(n)) : [];
let told = !!saved?.told; // he has said that he misses something
let filled = !!saved?.filled; // the button in the menu did it: then there is no portrait
const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ found, told, filled })); } catch { /* private mode: only for this page */ } };

let whole = false; // the points have not run away yet in this visit
try { whole = !still && !sessionStorage.getItem('fled'); } catch { /* private mode: he comes with his gaps */ }

let guide: Guide | null = null, busy = false, since = 0, hints = 0;
const show = () => guide?.dot.gaps(NAMES.map((_, i) => (whole || i < found.length ? 1 : 0)), found.length % NAMES.length || null); // the balls count, and go when he is complete
const changed = () => dispatchEvent(new Event('points'));

// Where they go: over the edges of the screen, most of them down, where the page goes on. In parts of the screen, seen from its middle.
const WAYS = [[-0.5, -0.16], [0.5, -0.24], [-0.34, 0.5], [0.5, 0.3], [0.12, 0.5]] as const;
/** He comes complete. As soon as he sits, the points that are missing hop out of him and run away, each one its own way. */
async function flee(g: Guide) {
  while (whole && (!g.seat || g.flying || g.dot.changed || document.hidden || document.documentElement.classList.contains('intro'))) await wait(100);
  await wait(450);
  if (!whole) return;
  whole = false;
  try { sessionStorage.setItem('fled', '1'); } catch { /* private mode: only for this page */ }
  if (!g.seat || g.flying || g.dot.changed) return show();
  const gone = NAMES.map((_, i) => (i < found.length ? 1 : 0)), left: number[] = NAMES.map(() => 1);
  await Promise.all(WAYS.map(async ([x, y], i) => {
    if (gone[i]) return;
    await wait(i * 130);
    const from = g.dot.gapAt(i), point = Object.assign(document.createElement('i'), { className: 'point' });
    const edge = { x: innerWidth * (0.5 + x), y: innerHeight * (0.5 + y) }, out = { x: Math.abs(x) === 0.5 ? Math.sign(x) * 24 : 0, y: y === 0.5 ? 24 : 0 };
    document.body.append(point);
    await animate(2100, (t) => { // to the edge in three hops, half hidden there for a moment, then away
      left[i] = Math.max(found.length > i ? 1 : 0, 1 - clamp(t / 0.12));
      if (t < 0.16) g.dot.gaps(left);
      const e = easeInOut(clamp(t / 0.68)), away = clamp((t - 0.86) / 0.14), hop = Math.abs(Math.sin(e * Math.PI * 3)) * 46 * (1 - e * 0.7);
      point.style.transform = `translate(${lerp(from.x, edge.x, e) + out.x * away}px, ${lerp(from.y, edge.y, e) - hop + out.y * away}px) scale(${0.7 + 0.3 * clamp(t * 4)})`;
    });
    point.remove();
  }));
  show();
}

/** A point is found at this place of the screen: it flies to him and closes a gap. */
export async function find(name: Name, from: Spot) {
  if (found.includes(name)) return;
  whole = false; found.push(name); told = true; since = 0; save(); changed();
  const n = found.length, gap = n - 1, status = document.getElementById('points-status')!;
  status.textContent = status.dataset.count!.replace('{n}', String(n));
  if (guide) {
    for (let i = 0; i < 30 && guide.flying; i++) await wait(100);
    const dot = guide.dot, point = Object.assign(document.createElement('i'), { className: 'point' }), far = 120 + Math.random() * 80;
    await dot.himself();
    document.body.append(point);
    // When he is not on the screen the point leaves in his direction.
    const to = () => { const g = dot.gapAt(gap); return { x: Math.min(innerWidth + 20, Math.max(-20, g.x)), y: Math.min(innerHeight + 20, Math.max(-20, g.y)) }; };
    await animate(still ? 300 : 1300, (t) => {
      const e = easeInOut(t), end = to(), up = still ? 0 : Math.sin(Math.PI * e) * far;
      point.style.transform = still ? `translate(${end.x}px, ${end.y}px)` : `translate(${lerp(from.x, end.x, e)}px, ${lerp(from.y, end.y, e) - up}px) scale(${1.6 - 0.9 * e})`;
    });
    point.remove();
    const before = NAMES.map((_, i) => (i < gap ? 1 : 0));
    animate(420, (t) => { dot.gaps(before.map((v, i) => (i === gap ? 1 - (1 - t) ** 2 * Math.cos(t * 5) : v)), n); }).then(show);
    if (!still) dot.hop();
    await guide.aside(`found-${n}`);
  }
  if (n === NAMES.length) finish();
}

/** All five: the dots become a portrait. Later the terminal can show it again. */
export async function finish() {
  if (busy) return;
  busy = true;
  try { await (await import('./points/portrait')).showPortrait(guide); } catch { /* offline: he is complete without it */ }
  busy = false;
  guide?.dot.complete(true); show();
}

/** For who does not want to play: a small button in the menu. No portrait, he is only complete. */
export function fill() {
  found.splice(0, found.length, ...NAMES); told = filled = true; whole = false; save(); changed(); guide?.dot.complete(true); show();
  if (!still) guide?.dot.hop();
  guide?.aside('found-5');
}

/** Has the visitor really found all of them? */
export const won = () => found.length === NAMES.length && !filled;

/** Begins again from nothing, also with his words: he says that he misses something, and all hints can come again. */
export async function restart() {
  found.length = 0; for (const n of NAMES) delete hinted[n];
  told = true; filled = whole = false; since = 45; hints = 0; save(); changed(); guide?.dot.complete(false); show();
  dispatchEvent(new Event('points-again'));
  await guide?.dot.himself(); // the duck goes with the points
  guide?.aside('missing-1');
}

// Each point has two hints, the second one clearer.
const hinted: Partial<Record<Name, number>> = {};
let asked: Name | undefined;
/** The next hint, or nothing when all points are found. */
export function hint() {
  const open = NAMES.filter((n) => !found.includes(n));
  if (!open.length) return '';
  // First the point that is close to the visitor now, then one without a hint.
  const near = open.find((n) => { const r = n in places && document.querySelector(places[n as keyof typeof places])?.getBoundingClientRect(); return r && r.bottom > -innerHeight * 0.5 && r.top < innerHeight * 1.5; });
  if (near && (hinted[near] ?? 0) < 2) asked = near;
  else if (!asked || !open.includes(asked) || (hinted[asked] ?? 0) > 1) asked = open.find((n) => !hinted[n]) ?? open[Math.floor(Math.random() * open.length)]!;
  hinted[asked] = Math.min(2, (hinted[asked] ?? 0) + 1);
  since = 0;
  const id = `hint-${asked}-${hinted[asked]}`;
  guide?.aside(id);
  return dotLines[id]!;
}

const parts = { bug: () => import('./points/bug'), late: () => import('./points/late'), outlier: () => import('./points/outlier'), signal: () => import('./points/signal') };
const places = { bug: '#work', late: '[data-late]', outlier: '.outlier', signal: '.morse' };

export function startMissing(g: Guide) {
  guide = g;
  show();
  if (whole) flee(g);
  if (found.length === NAMES.length) g.dot.complete(true);
  const lay = () => { const page = here; for (const name of Object.keys(parts) as (keyof typeof parts)[]) if (document.querySelector(places[name])) parts[name]().then((m) => { if (!page.aborted) m.start(g); }); }; // a quick visitor may be on another page when the file comes
  onPage(lay);
  parts.signal().then((m) => m.blink(g)).catch(() => { /* offline: no light */ });
  onPage(() => document.querySelector('.prompt .count button')?.addEventListener('click', restart));
  const tally = () => { const p = document.querySelector<HTMLElement>('.prompt .count'); if (p) { p.hidden = !found.length; p.querySelector('span')!.textContent = document.getElementById('points-status')!.dataset.count!.replace('{n}', String(found.length)); } };
  onPage(tally); addEventListener('points', tally);
  const label = () => { const b = document.querySelector<HTMLElement>('[data-fill]'); if (b) b.textContent = found.length === NAMES.length ? b.dataset.empty! : b.dataset.fill!; };
  onPage(label); addEventListener('points', label);
  document.addEventListener('click', (e) => { if ((e.target as Element).closest?.('[data-fill]')) { if (found.length === NAMES.length) restart(); else fill(); } });
  addEventListener('points-again', lay);
  console.log('%c●%c Dot is missing five data points. There is a small terminal at the end of the page. It knows more than it says.', 'color:#ee6a43', '');

  // Once, quietly, he says what is wrong with him. Then a hint comes now and then while somebody is here. Who has found nothing after four of them does not want to play.
  let active = performance.now();
  for (const e of ['pointermove', 'pointerdown', 'keydown', 'scroll']) addEventListener(e, () => { active = performance.now(); }, { passive: true });
  setInterval(() => {
    if (document.hidden || busy || performance.now() - active > 15_000 || g.talking || g.flying || !g.seat || g.dot.changed || document.querySelector('dialog[open], :popover-open') || document.documentElement.classList.contains('intro')) return;
    since++;
    if (!told && since > 40 && g.calm) { told = true; save(); g.aside('missing-1'); }
    else if (told && found.length < NAMES.length && since > 70 && g.calm && (found.length || hints < 4)) { hints++; hint(); }
  }, 1000);
}
