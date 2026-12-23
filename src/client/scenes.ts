// The four moving scenes of the wheel. Each picture is drawn finished in src/components/scenes/;
// here every part gets its place for a moment t, in seconds. At the end of the loop it is whole again, then it starts over.
import { chance } from './dots';
import { clamp, easeInOut, lerp } from './util';

type Pose = { x?: number; y?: number; s?: number; sx?: number; r?: number; o?: number };
/** A sound at a moment of the scene. note: half tones up or down. */
export type Cue = [at: number, name: string, note?: number];
export type Scene = { length: number; draw(t: number): void; cues?: Cue[]; phone?: { wide: number; x(t: number): number } }; // phone: a narrower view that moves along

export const out = (t: number) => 1 - (1 - t) ** 3;
export const pop = (t: number) => (t <= 0 ? 0 : 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2); // a small overshoot at the end
export const put = (el: SVGElement | null, { x = 0, y = 0, s = 1, sx = s, r = 0, o = 1 }: Pose) => {
  if (!el) return;
  el.style.transform = `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) rotate(${r.toFixed(2)}deg) scale(${Math.max(0, sx).toFixed(3)}, ${Math.max(0, s).toFixed(3)})`;
  el.style.opacity = String(clamp(o));
};
export const kit = (root: SVGSVGElement) => {
  const parts = new Map([...root.querySelectorAll<SVGElement>('[data-n]')].map((el) => [el.dataset.n!, el]));
  return (name: string) => parts.get(name) ?? null;
};
export const all = (root: Element | null, selector: string) => [...(root?.querySelectorAll<SVGElement>(selector) ?? [])];
export const during = (t: number, start: number, length: number) => clamp((t - start) / length);
/** Walks through [time, x, y] points with soft stops. */
export const path = (t: number, points: [number, number, number][]) => {
  const i = points.findIndex(([at]) => at > t);
  if (i <= 0) { const [, x, y] = i ? points.at(-1)! : points[0]!; return { x, y }; }
  const [t0, x0, y0] = points[i - 1]!, [t1, x1, y1] = points[i]!, e = easeInOut((t - t0) / (t1 - t0));
  return { x: lerp(x0, x1, e), y: lerp(y0, y1, e) };
};
export const press = (t: number, at: number) => 1 - 0.1 * Math.sin(Math.PI * during(t, at, 0.24));

function build(root: SVGSVGElement): Scene {
  const get = kit(root), count = get('count')!;
  const order = ['bar', 'side', 'title', 'stat0', 'stat1', 'stat2', 'button', 'row0', 'row1', 'row2'];
  // typing: one key for every part that clicks into place
  const cues: Cue[] = [...order.map((_, i): Cue => [0.75 + i * 0.17, ['type', 'typeB', 'typeC', 'typeB'][i % 4]!, chance(i, 3) * 3 - 1.5]), [6.2, 'click'], [7.2, 'good']];
  return { length: 9, cues, draw(t) {
    const w = during(t, 0, 0.6);
    put(get('window'), { s: 0.86 + 0.14 * pop(w), o: w * 2 });
    order.forEach((name, i) => { // loose parts fly in and click into place
      const e = during(t, 0.35 + i * 0.17, 0.75), k = 1 - pop(e);
      const fly = { x: (chance(i, 7) - 0.5) * 420 * k, y: (chance(i, 8) - 0.62) * 330 * k, r: (chance(i, 9) - 0.5) * 60 * k, s: 1 - 0.25 * k, o: e * 3 };
      if (name === 'button') fly.s *= press(t, 6.15);
      put(get(name), fly);
    });
    put(get('base'), { y: 60 * (1 - pop(during(t, 2.1, 0.6))), o: during(t, 2.1, 0.3) });
    for (let i = 0; i < 3; i++) { // rows of data travel from the database into the page; the third one is made by the click
      const start = i < 2 ? 2.9 + i * 0.65 : 6.45, e = during(t, start, 0.8), g = easeInOut(e);
      put(get(`chip${i}`), { x: lerp(0, 238, g), y: lerp(0, -23 + i * 60, g) - Math.sin(Math.PI * g) * 46, s: 1 + 0.25 * Math.sin(Math.PI * g), o: e > 0 && e < 1 ? 1 : 0 });
      const f = during(t, start + 0.72, 0.45);
      put(get(`fill${i}`), { x: -18 * (1 - out(f)), o: f });
    }
    count.textContent = t > 7.2 ? '13' : t > 2 ? '12' : String(Math.floor(during(t, 1, 1) * 12));
    put(count, { s: 1 + 0.25 * Math.sin(Math.PI * during(t, 7.2, 0.35)) });
    const c = path(t, [[5.1, 60, 200], [6.05, 0, 0], [6.7, 0, 0], [7.6, 40, 130]]);
    put(get('cursor'), { ...c, s: press(t, 6.15), o: during(t, 5.1, 0.25) - during(t, 7.5, 0.3) });
  } };
}

function test(root: SVGSVGElement): Scene {
  const get = kit(root), legs = all(root, '[data-leg]'), sparks = all(root, '[data-spark]');
  const word = get('savetext')!, back = get('saveback')!;
  return { length: 11, cues: [[1.85, 'click', -2], [3.1, 'lens'], [6.4, 'catch'], [8.15, 'click'], [8.9, 'good', -2]], draw(t) {
    const a = during(t, 0, 0.6);
    put(get('app'), { y: 40 * (1 - out(a)), o: a * 1.6 });
    for (let i = 0; i < 3; i++) { const e = during(t, 0.5 + i * 0.28, 0.4); get(`field${i}`)!.style.clipPath = `inset(0 ${(1 - e) * 100}% 0 0)`; }
    const broken = t > 1.95 && t < 7.3, shake = Math.sin(t * 62) * 7 * (1 - during(t, 1.95, 0.55)) * (t > 1.95 ? 1 : 0);
    put(get('save'), { x: broken ? shake : 0, y: 40 * (1 - out(a)), r: broken ? 3.2 * out(during(t, 2.2, 0.3)) * (1 - pop(during(t, 6.7, 0.5))) : 0, s: press(t, 1.8) * press(t, 8.1), o: a * 1.6 });
    back.style.fill = broken && t < 6.7 ? '#c9bcb1' : t > 8.25 ? '#17120f' : '#ee6a43';
    word.textContent = t > 8.25 ? 'Saved' : 'Save';
    word.style.fill = t > 8.25 ? '#fff1dc' : '#17120f';

    // The bug crawls out of the button and walks over the form until the lens catches it.
    const at = path(t, [[2.1, -40, 40], [2.9, -60, -20], [3.6, -10, -70], [4.4, 0, 0], [6.5, 0, 0]]);
    const next = path(t + 0.06, [[2.1, -40, 40], [2.9, -60, -20], [3.6, -10, -70], [4.4, 0, 0], [6.5, 0, 0]]);
    const walks = Math.hypot(next.x - at.x, next.y - at.y) > 0.4;
    put(get('bug'), { ...at, r: walks ? (Math.atan2(next.y - at.y, next.x - at.x) * 180) / Math.PI + 90 : Math.sin(t * 9) * 5, s: pop(during(t, 2.1, 0.4)) * (1 - during(t, 6.35, 0.2)), o: during(t, 2.1, 0.1) });
    legs.forEach((leg, i) => put(leg, { r: Math.sin(t * (walks ? 34 : 12) + i * 2.1) * 9 }));
    const lens = path(t, [[3, 120, -190], [3.9, 26, -44], [4.5, 0, 0], [6.4, 0, 0], [7.1, 130, -200]]);
    put(get('glass'), { ...lens, s: 1 + 0.06 * Math.sin(Math.PI * during(t, 4.5, 0.5)), o: during(t, 3, 0.3) - during(t, 6.8, 0.3) });

    const r = during(t, 4.3, 0.6);
    put(get('report'), { x: 60 * (1 - out(r)), r: 4 * (1 - pop(r)), o: r * 2 });
    for (let i = 0; i < 3; i++) { const e = during(t, 4.75 + i * 0.33, 0.35); put(get(`step${i}`), { x: 16 * (1 - out(e)), o: e }); }
    const state = (i: number, from: number, to: number) => put(get(`state${i}`), { s: pop(during(t, from, 0.35)), o: t >= from && t < to ? 1 : 0 });
    state(0, 5.4, 6.75); state(1, 6.75, 8.9); state(2, 8.9, 99);

    const b = during(t, 6.4, 0.7);
    sparks.forEach((s, i) => { const d = 30 + 75 * chance(i, 4), w = i * 2.4; put(s, { x: Math.cos(w) * d * out(b), y: Math.sin(w) * d * out(b) + 40 * b * b, s: 1 - b * 0.7, o: b > 0 && b < 1 ? 1 - b : 0 }); });
    const c = path(t, [[0.9, 120, 60], [1.75, 0, 0], [2.4, 0, 0], [3.2, 90, 46], [7.2, 90, 46], [8, 0, 0], [8.7, 0, 0], [9.6, 90, 40]]);
    put(get('cursor'), { ...c, s: press(t, 1.8) * press(t, 8.1), o: during(t, 0.9, 0.25) - during(t, 2.9, 0.3) + during(t, 7.2, 0.25) - during(t, 9.3, 0.3) });
  } };
}

const STARTS = [0, 1.25, 2.3, 3.6];
function automate(root: SVGSVGElement): Scene {
  const get = kit(root);
  const beads = [0, 1, 2, 3].map((i) => all(get(`wire${i}`), '[data-bead]')), typing = [0, 1, 2, 3].map((i) => all(get(`typing${i}`), '[data-type]'));
  const cues = STARTS.flatMap((s, i): Cue[] => [[s + 0.12, 'message', i], [s + 0.66, 'link', i * 2], [s + 0.84, 'link', i * 2 + 5], [s + (i === 3 ? 2.8 : 2.5), i === 3 ? 'good' : 'link', i * 2 + (i === 3 ? 0 : 12)]]);
  return { length: 9.4, cues, draw(t) {
    for (let i = 0; i < 4; i++) {
      const s = t - STARTS[i]!; // they come closer together, like on a busy day
      const q = during(s, 0.1, 0.45);
      put(get(`from${i}`), { s: pop(during(s, 0, 0.4)) * (1 + 0.12 * Math.sin(Math.PI * during(s, 0.1, 0.5))), o: during(s, 0, 0.1) });
      put(get(`ask${i}`), { x: -40 * (1 - out(q)), s: 0.9 + 0.1 * pop(q), o: q * 2 });
      beads[i]!.forEach((b, k) => { const e = during(s, 0.6 + k * 0.06, 0.3); put(b, { s: 1 + 1.3 * Math.sin(Math.PI * e), o: e * 2 }); });
      const p = during(s, 1.05, 0.35), wait = i === 3 ? 0.9 : 0.6;
      put(get(`reply${i}`), { x: 30 * (1 - out(p)), s: 0.9 + 0.1 * pop(p), o: p * 2 });
      put(get(`typing${i}`), { o: s > 1.05 && s < 1.4 + wait ? 1 : 0 });
      typing[i]!.forEach((d, k) => put(d, { y: -6 * Math.max(0, Math.sin(s * 11 - k * 0.9)) }));
      const w = during(s, 1.4 + wait, 0.4);
      get(`words${i}`)!.style.clipPath = `inset(-10% ${(1 - w) * 100}% -10% 0)`;
      put(get(`words${i}`), { o: w > 0 ? 1 : 0 });
      put(get(`tick${i}`), { s: pop(during(s, 1.85 + wait, 0.35)), o: during(s, 1.85 + wait, 0.1) });
    }
  } };
}

function analyze(root: SVGSVGElement): Scene {
  const get = kit(root), columns = [0, 1, 2, 3, 4, 5, 6].map((i) => root.querySelector<SVGElement>(`[data-column="${i}"]`)!);
  const grains = columns.map((c) => all(c, '[data-grain]')), line = get('line')!;
  // every column sounds when its last point lands: the higher the column, the higher the note
  const full = grains.map((c, i) => ({ at: 1.95 + Math.floor((c.length - 1) / 3) * 0.13 + i * 0.09, n: c.length })).sort((a, b) => a.at - b.at);
  full.forEach((f, i) => { if (i) f.at = Math.max(f.at, full[i - 1]!.at + 0.13); });
  const top = Math.max(...full.map((f) => f.n)), cues: Cue[] = [...full.map((f): Cue => [f.at, 'bar', Math.round((f.n / top) * 14) - 7]), [3.75, 'line'], [4.7, 'bar', 12], [7.25, 'good']];
  return { length: 9.6, cues, draw(t) {
    const a = during(t, 0, 0.5);
    put(get('card'), { s: 0.92 + 0.08 * pop(a), o: a * 2 });
    put(get('title'), { o: during(t, 0.3, 0.4) });
    put(get('floor'), { sx: out(during(t, 0.3, 0.6)) });
    const lit = during(t, 4.7, 0.5);
    grains.forEach((column, i) => {
      columns[i]!.style.opacity = String(i === 3 ? 1 : 1 - 0.55 * lit);
      column.forEach((g, k) => { // first a restless cloud, then every point falls into its column
        const n = i * 40 + k, e = during(t, 1.25 + Math.floor(k / 3) * 0.13 + i * 0.09 + chance(n, 2) * 0.25, 0.7), f = e * e;
        const cloud = 1 - f, sway = Math.sin(t * 1.7 + n) * 9;
        put(g, { x: ((chance(n, 5) - 0.5) * 330 - (i - 3) * 50 + sway) * cloud, y: (-150 + Math.floor(k / 3) * 15 + (chance(n, 6) - 0.5) * 170 + Math.cos(t * 1.4 + n) * 8) * cloud, s: 0.7 + 0.3 * e, o: during(t, 0.25 + chance(n, 3) * 0.5, 0.3) });
      });
    });
    const l = easeInOut(during(t, 3.6, 1.1));
    line.style.strokeDashoffset = String(1 - l);
    line.style.opacity = l > 0 ? '1' : '0';
    put(get('best'), { s: pop(during(t, 4.6, 0.4)) * (1 + 0.12 * Math.sin(t * 4)), o: during(t, 4.6, 0.1) });
    put(get('tip'), { y: 14 * (1 - pop(during(t, 4.85, 0.4))), o: during(t, 4.85, 0.25) });
    const p = during(t, 5.2, 0.5);
    put(get('panel'), { x: 40 * (1 - out(p)), o: p * 1.6 });
    for (let i = 0; i < 3; i++) get(`source${i}`)!.style.clipPath = `inset(0 ${(1 - out(during(t, 5.55 + i * 0.16, 0.7))) * 100}% 0 0)`;
    const c = during(t, 6.6, 0.5);
    put(get('choice'), { y: 40 * (1 - pop(c)), o: c * 2 });
    put(get('done'), { s: pop(during(t, 7.2, 0.4)), o: during(t, 7.2, 0.1) });
  } };
}

export const scenes = [build, test, automate, analyze];
