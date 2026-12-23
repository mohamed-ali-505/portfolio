// The first screen: Dot's dots fly apart, draw a fact in the free space, and come back together. The same movement as in the opening.
import { chance } from './dots';
import type { Guide } from './guide';
import { animate, clamp, easeInOut, here, hover, lerp, onSize, sfx, small, still } from './util';

type Spot = { x: number; y: number; r: number; light: number; a: number }; // light: 0 dark, 1 light. a: how much of it can be seen
type Paint = (g: CanvasRenderingContext2D) => void;
const BALL = 1500, COUNT = small ? 750 : BALL, W = 520, H = 340;
const FLY = 1250, HOLD = 2800; // ms: one flight, and how long a picture stays after a tap

// Each picture is painted once with greys: every dot takes its place on the paint and its colour from the grey.
const grey = (l: number) => `rgb(${Math.round(l * 255)},0,0)`;
const poly = (g: CanvasRenderingContext2D, light: number, ...p: [number, number][]) => { g.fillStyle = grey(light); g.beginPath(); p.forEach((q) => g.lineTo(...q)); g.fill(); };
const disc = (g: CanvasRenderingContext2D, x: number, y: number, r: number, light = 0.5) => { g.fillStyle = grey(light); g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
const bar = (g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, light = 0.5) => { g.fillStyle = grey(light); g.fillRect(x, y, w, h); };
const word = (g: CanvasRenderingContext2D, text: string, x: number, y: number) => { g.fillStyle = grey(0.02); g.font = "800 82px 'Archivo Variable', sans-serif"; g.textAlign = 'center'; g.fillText(text, x, y); };
const pictures: Record<string, Paint> = {
  mountain(g) { // a high and a low peak, light from the left, snow on top
    poly(g, 0.62, [330, 330], [400, 128], [400, 330]); poly(g, 0.2, [400, 128], [512, 330], [400, 330]);
    poly(g, 0.98, [376, 197], [400, 128], [438, 197], [418, 186], [402, 204], [390, 188]);
    g.globalCompositeOperation = 'destination-out'; poly(g, 0, [-6, 340], [216, -4], [226, -4], [440, 340]); g.globalCompositeOperation = 'source-over';
    poly(g, 0.7, [8, 330], [216, 12], [234, 120], [206, 210], [232, 330]); poly(g, 0.12, [216, 12], [422, 330], [232, 330], [206, 210], [234, 120]);
    poly(g, 1, [157, 102], [216, 12], [275, 102], [252, 88], [232, 118], [212, 92], [184, 116], [172, 96]);
  },
  timeline(g) { // twelve months, one large point at a year, and it goes on
    bar(g, 24, 166, 372, 8, 0.75);
    for (let i = 0; i < 12; i++) disc(g, 24 + i * 29.5, 170, i ? 11 : 17, i ? 0.62 : 0.2);
    disc(g, 398, 170, 50, 0.25);
    g.globalCompositeOperation = 'destination-out'; disc(g, 398, 170, 36); g.globalCompositeOperation = 'source-over';
    disc(g, 398, 170, 26, 0.9);
    [466, 487, 504].forEach((x, i) => disc(g, x, 170, 8 - i * 1.8, 0.7 + i * 0.15));
  },
  groups(g) { // fifteen, and more
    for (let i = 0; i < 15; i++) { const x = 48 + (i % 5) * 86, y = 62 + Math.floor(i / 5) * 106; for (let k = 0; k < 6; k++) disc(g, x - k * 1.6, y - k * 2.2, 35 - k * 5.6, 0.12 + k * 0.17); }
    bar(g, 452, 158, 62, 18, 0.45); bar(g, 474, 136, 18, 62, 0.45);
  },
  clouds(g) { // data and AI, connected
    const cloud = (x: number, y: number, k: number) => { for (const [dx, dy, r] of [[-62, 14, 42], [-22, -26, 52], [36, -18, 46], [72, 18, 38], [0, 24, 50], [38, 26, 42], [-36, 28, 40]] as const) disc(g, x + dx * k, y + dy * k, r * k, 0.95); };
    for (let i = 0; i < 9; i++) disc(g, 226 + i * 9, 187 - i * 4.4, 4.6, 0.3);
    cloud(118, 214, 1.06); cloud(402, 122, 1.06);
    word(g, 'Data', 118, 250); word(g, 'AI', 404, 156);
  },
};
function sample(paint: Paint): Spot[] {
  const c = Object.assign(document.createElement('canvas'), { width: W, height: H }), g = c.getContext('2d', { willReadFrequently: true })!;
  paint(g);
  const { data } = g.getImageData(0, 0, W, H);
  let area = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i]! > 127) area++;
  // Rows of dots, a little further apart until they are few enough; those that are left over share a place.
  let spots: Spot[] = [];
  for (let pitch = Math.sqrt(area / COUNT / 0.866) * 0.9; ; pitch *= 1.004) {
    spots = [];
    for (let y = pitch / 2, row = 0; y < H; y += pitch * 0.866, row++) for (let x = (row % 2 ? 1 : 0.5) * pitch; x < W; x += pitch) {
      const at = (Math.floor(y) * W + Math.floor(x)) * 4;
      if (data[at + 3]! > 127) spots.push({ x: x - W / 2, y: y - H / 2, r: pitch * 0.4, light: data[at]! / 255, a: 1 });
    }
    if (spots.length <= COUNT) break;
  }
  return Array.from({ length: COUNT }, (_, i) => spots[i < spots.length ? i : (i * 37) % spots.length]!);
}

const TONES = [[168, 67, 47], [238, 106, 67], [255, 176, 131]] as const;
const colors = Array.from({ length: 33 }, (_, i) => { const l = i / 16, k = Math.min(1, Math.floor(l)), t = l - k; return `rgb(${TONES[k]!.map((v, n) => Math.round(lerp(v, TONES[k + 1]![n]!, t))).join()})`; });

/** On every page that has the facts. */
export function startDrawing(guide: Guide) {
  const hero = document.querySelector<HTMLElement>('.hero'), rows = [...(hero?.querySelectorAll<HTMLElement>('dl > [data-draw]') ?? [])];
  if (!hero || !rows.length) return;
  const seat = hero.querySelector<HTMLElement>('.dot-seat')!, text = seat.querySelector<HTMLElement>('.say')!, place = seat.querySelector<HTMLElement>('.dot-place')!;
  const canvas = Object.assign(document.createElement('canvas'), { className: 'drawn-dots' }), g = canvas.getContext('2d')!;
  canvas.setAttribute('aria-hidden', 'true');
  const made = new Map<string, Spot[]>();

  // The ball: the same spiral as in dot.js, so nothing jumps when the real Dot takes over.
  const globe = Array.from({ length: COUNT }, (_, i) => {
    const n = Math.floor(i * (BALL / COUNT)), y = 1 - (2 * (n + 0.5)) / BALL, ring = Math.sqrt(1 - y * y), a = n * Math.PI * (3 - Math.sqrt(5)), x = Math.cos(a) * ring;
    return { x: x * Math.cos(0.1) + Math.sin(a) * ring * Math.sin(0.1), y, z: Math.sin(a) * ring * Math.cos(0.1) - x * Math.sin(0.1), light: clamp(0.5 + y * 0.42 - x * 0.22) };
  });
  // Upper left dots go to the upper left of a picture: they never cross in a mess.
  const order = globe.map((_, i) => i).sort((a, b) => (globe[a]!.x - globe[a]!.y * 0.35) - (globe[b]!.x - globe[b]!.y * 0.35));

  let now: Spot[] = [], from: Spot[] = [], to: Spot[] = [], shown: string | null = null, flight = 0, view = { x: 0, y: 0, w: 1, h: 1 };
  function measure() { // the canvas covers the free space around him and the air for flying dots
    const h = hero!.getBoundingClientRect(), d = place.getBoundingClientRect(), s = text.getBoundingClientRect(), air = 70;
    const left = small ? h.left + 20 : d.left - d.width * 0.42, right = small ? h.right - 20 : s.left - 26;
    const w = right - left, tall = Math.min(small ? d.height * 1.04 : d.height * 1.12, (w * H) / W);
    view = { x: left - h.left - air, y: d.top - h.top + d.height / 2 - tall / 2 - air - (small ? d.height * 0.05 : 0), w: w + air * 2, h: tall + air * 2 };
    const scale = Math.min(small ? 1.5 : 2, devicePixelRatio || 1);
    Object.assign(canvas.style, { left: `${view.x}px`, top: `${view.y}px`, width: `${view.w}px`, height: `${view.h}px` });
    canvas.width = view.w * scale; canvas.height = view.h * scale;
    g.setTransform(scale, 0, 0, scale, 0, 0);
    const cx = d.left - h.left - view.x + d.width / 2, cy = d.top - h.top - view.y + d.height / 2 + d.width * 0.082, R = d.width * 0.317;
    return {
      ball: () => globe.map((p) => ({ x: cx + p.x * R, y: cy - p.y * R, r: R * 0.0275 * (0.55 + 0.45 * Math.max(0, p.z)), light: p.light, a: p.z < 0 ? 0 : 1 })),
      picture: (name: string) => {
        if (!made.has(name)) made.set(name, sample(pictures[name]!).sort((a, b) => (a.x + a.y * 0.35) - (b.x + b.y * 0.35)));
        const out: Spot[] = [], size = Math.min(w / W, tall / (name === 'timeline' ? 110 : H)); // the timeline is low, so it can be wider
        made.get(name)!.forEach((p, i) => { out[order[i]!] = { ...p, x: view.w / 2 + p.x * size, y: view.h / 2 + p.y * size, r: p.r * size }; });
        return out;
      },
    };
  }
  function paint(t: number) {
    g.clearRect(0, 0, view.w, view.h);
    const mx = view.w / 2, my = view.h / 2;
    now = to.map((b, i) => {
      const a = from[i]!, late = chance(i, 4) * 0.24, e = easeInOut(clamp((t - late) / 0.76)), mid = Math.sin(Math.PI * e), swirl = mid * 0.55;
      const x = lerp(a.x, b.x, e) - mx + (chance(i, 2) - 0.5) * 90 * mid, y = lerp(a.y, b.y, e) - my + (chance(i, 3) - 0.5) * 70 * mid;
      return { x: mx + x * Math.cos(swirl) - y * Math.sin(swirl), y: my + x * Math.sin(swirl) + y * Math.cos(swirl), r: lerp(a.r, b.r, e), light: lerp(a.light, b.light, e), a: lerp(a.a, b.a, e) };
    });
    for (const p of now) {
      if (p.a < 0.02) continue;
      g.globalAlpha = p.a; g.fillStyle = colors[Math.round(clamp(p.light) * 32)]!;
      g.beginPath(); g.arc(p.x, p.y, p.r, 0, 7); g.fill();
    }
    g.globalAlpha = 1;
  }

  let over: string | null = null, late = 0; // the fact under the pointer or the focus
  const mine = () => guide.seat === seat && !document.querySelector('dialog[open], #menu:popover-open');
  const ready = () => mine() && !guide.flying && !document.documentElement.classList.contains('intro');
  const mark = (name: string | null) => rows.forEach((r) => r.classList.toggle('drawing', r.dataset.draw === name));
  /** Dot, or one of the pictures. A new wish takes the dots from wherever they are. */
  async function show(name: string | null) {
    if (name && !shown && !ready()) { clearTimeout(late); late = window.setTimeout(() => { if (over === name) show(name); }, 200); return; } // he is still on his way
    if (name === shown) return;
    const first = !shown && !canvas.isConnected, id = ++flight;
    shown = name;
    mark(name);
    if (small) text.style.opacity = name ? '0' : '';
    if (name && guide.dot.changed) { await guide.dot.himself(); if (id !== flight) return; }
    const { ball, picture } = measure();
    if (first) {
      hero!.append(canvas);
      guide.dot.glance(0, 0);
      if (!still) await animate(300, (t) => { if (id !== flight) return false; guide.dot.face(1 - t); }); // the sunglasses first
      if (id !== flight) return;
      now = ball();
      canvas.style.opacity = '1';
    }
    from = now.length ? now : ball();
    to = name ? picture(name) : ball();
    if (still) { // no flying: one picture fades into the other
      await canvas.animate([{ opacity: 1 }, { opacity: 0 }], first ? 1 : 160).finished;
      paint(1);
      guide.canvas.style.opacity = name ? '0' : '1';
      if (!name) return end(id);
      canvas.animate([{ opacity: 0 }, { opacity: 1 }], 260);
      return;
    }
    paint(0);
    canvas.style.opacity = '1'; // it may be fading out, when the next wish comes while he puts his sunglasses on
    guide.canvas.style.opacity = '0';
    if (!name) sfx('patter');
    await animate(FLY, (t) => { if (id !== flight) return false; if (!mine()) { end(id); return false; } paint(t); });
    if (id !== flight || name) return;
    guide.dot.face(0);
    guide.canvas.style.opacity = '1';
    await animate(200, (t) => { if (id !== flight) return false; canvas.style.opacity = String(1 - t); }); // a new wish keeps it visible
    if (id !== flight) return;
    setTimeout(() => sfx('glasses'), 420);
    await animate(700, (t) => (id === flight ? guide.dot.face(t) : false));
    end(id);
  }
  function end(id = flight) { // he is himself again, at once
    if (id !== flight) return;
    flight++;
    shown = null; now = [];
    mark(null);
    text.style.opacity = '';
    canvas.remove();
    guide.dot.glance(null, 0); guide.dot.face(1);
    guide.canvas.style.opacity = '1';
  }

  // --- the visitor ----------------------------------------------------------
  let back = 0;
  const wish = (name: string | null) => { // a pointer that only passes by changes nothing
    over = name;
    clearTimeout(back);
    back = window.setTimeout(() => show(over), name ? 90 : 30); // leaving: at once, but not between two facts
  };
  rows.forEach((row) => {
    row.tabIndex = 0;
    hover(row, (on) => wish(on ? row.dataset.draw! : null));
    row.addEventListener('focus', () => { if (row.matches(':focus-visible')) wish(row.dataset.draw!); });
    row.addEventListener('blur', () => wish(null));
    row.addEventListener('click', () => { // a tap
      if (matchMedia('(hover: hover)').matches) return;
      clearTimeout(back);
      show(row.dataset.draw!);
      back = window.setTimeout(() => show(null), HOLD + FLY);
    });
  });
  addEventListener('scroll', () => { if (shown && !mine()) end(); }, { passive: true, signal: here });
  addEventListener('ask-dot', () => { over = null; clearTimeout(back); if (shown) show(null); }, { signal: here });
  here.addEventListener('abort', () => { clearTimeout(back); clearTimeout(late); if (shown) end(); });
  onSize(() => { if (shown) end(); }).observe(hero);
}
