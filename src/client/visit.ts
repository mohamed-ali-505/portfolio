// Your visit as data: the path of the visitor as a picture made of dots. Loads when it is asked for. Everything stays in this browser.
import { chance, fit, paintBall, smooth } from './dots';
import { visit, type Point } from './track';
import { animate, clamp, dotSays, here, lerp, onSize, quiet, still, voice, wait } from './util';

type Texts = Record<'title' | 'time' | 'stay' | 'looked' | 'joke' | 'short' | 'start' | 'now' | 'stop' | 'site' | 'name', string> & { jokes: string[]; places: Record<string, string>; projects: Record<string, string> };
type Seen = typeof visit;
type Mark = { x: number; y: number; r: number; age: number };
type Size = { w: number; h: number };

const DARK = '#17120F', CREAM = '#FFF1DC', MUTED = '#B9A896', FAINT = '#3A2E27', SHADES = 24;
const mix = (a: number[], b: number[], t: number) => `rgb(${a.map((v, i) => Math.round(lerp(v, b[i]!, t))).join()})`;
const LIGHT = [255, 176, 131], MIDDLE = [238, 106, 67], DEEP = [168, 67, 47]; // --dot-light, --dot, --dot-dark
const shades = Array.from({ length: SHADES }, (_, i) => { const t = i / (SHADES - 1); return t < 0.5 ? mix(LIGHT, MIDDLE, t * 2) : mix(MIDDLE, DEEP, t * 2 - 1); });

export function inWords(ms: number) {
  const s = Math.round(ms / 1000), m = Math.floor(s / 60);
  return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : m ? `${m} min ${s % 60} s` : `${s} s`;
}
const clock = (ms: number) => { const s = Math.round(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const most = (all: Record<string, number>, names: Record<string, string>) => { const best = Object.entries(all).filter(([id, ms]) => names[id] && ms >= 2000).sort((a, b) => b[1] - a[1])[0]; return best && names[best[0]]; };

/** The rows of the picture, in the order of the page. The project pages share one row, only when one was open. */
const rowOf = (place: string) => (place.startsWith('/projects/') ? 'pages' : place);
const rowsOf = (seen: Seen, texts: Texts) => Object.entries(texts.places).map(([id, name]) => ({ id, name, ms: Object.entries(seen.stay).reduce((sum, [place, ms]) => sum + (rowOf(place) === id ? ms : 0), 0) }))
  .filter((r) => r.id !== 'pages' || r.ms || seen.path.some((p) => rowOf(p[3]) === 'pages'));

/** Everything that stands still in one size of the picture: the rows, and each dot of the path with its place, size and age. */
function plan({ w, h }: Size, seen: Seen, texts: Texts) {
  const narrow = w < 560, left = narrow ? 84 : 124, right = narrow ? 44 : 64, unit = clamp(Math.min(w, h * 1.4) / 700, 0.7, 1.2), top = narrow ? 14 : 18, foot = 44;
  // Every row has room for its name; the rest of the height goes where the time went, so the picture is full where the visit was.
  const LINE = 18, found = rowsOf(seen, texts), free = h - top - foot - found.length * LINE, whole = found.reduce((sum, r) => sum + r.ms, 0) || 1;
  let y = top;
  const rows = found.map((r) => { const high = LINE + free * (r.ms / whole || (whole === 1 ? 1 / found.length : 0)); return { ...r, high, y: (y += high) - high }; });
  const spot = ([t, x, down, place]: Point) => { const row = rows.find((r) => r.id === rowOf(place)); return { t, x: lerp(left + 36 * unit, w - right - 36 * unit, clamp(x)), y: row ? row.y + clamp(down, 0.06, 0.94) * row.high : -1, high: row?.high ?? 0 }; };
  const rest = Object.entries(seen.stay).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'top';
  let path = seen.path.map(spot).filter((p) => p.y >= 0);
  if (!path.length) path = [spot([0, 0.5, 0.5, rowOf(rest) in texts.places ? rest : 'top'])]; // only looked: one stop in the middle
  const far = path.reduce((sum, p, i) => (i ? sum + Math.hypot(p.x - path[i - 1]!.x, p.y - path[i - 1]!.y) : 0), 0), wide = Math.max(1, far / (1100 * 7)); // a long visit has more air between its dots
  const lone = far < 160 * unit; // hardly a path: its last stop becomes one large flower
  const dots: Mark[] = [];
  let owed = 0;
  path.forEach((p, i) => {
    const next = path[i + 1], until = next?.t ?? seen.time, pause = (until - p.t) / 1000;
    // A stop: dots around the place like the seeds of a sunflower, more of them the longer it was.
    const large = lone && !next ? Math.min(2, p.high / (100 * unit)) : 1;
    if (pause > 1.2 || large !== 1) for (let k = 0, n = large !== 1 ? 130 : Math.min(90, Math.round(5 + 9 * Math.sqrt(pause))); k < n; k++) {
      const a = k * 2.39996, r = (2.7 - (1.2 * k) / n) * unit * large, out = 4.3 * unit * large * Math.sqrt(k);
      dots.push({ x: clamp(p.x + Math.cos(a) * out, left + 6, w - right - 6), y: clamp(p.y + Math.sin(a) * out, 6, h - foot + 4), r, age: lerp(p.t, until, k / n) });
    }
    if (!next) return;
    // On the way: small and far apart when the hand was fast.
    const before = path[i - 1] ?? p, after = path[i + 2] ?? next, long = Math.hypot(next.x - p.x, next.y - p.y), slow = 1 - smooth(clamp(long / unit / Math.max(0.05, pause) / 1500));
    const r = lerp(1.15, 2.5, slow) * unit, step = (r * 2.5 + 1.5 * unit) * wide;
    const curve = (a: number, b: number, c: number, d: number, t: number) => b + ((c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3) / 2;
    for (owed += long; owed > step; owed -= step) {
      const t = clamp(1 - (owed - step) / (long || 1));
      dots.push({ x: clamp(curve(before.x, p.x, next.x, after.x, t), left + 6, w - right - 6), y: clamp(curve(before.y, p.y, next.y, after.y, t), 6, h - foot + 4), r, age: lerp(p.t, until, t) });
    }
  });
  return { rows, dots, left, right, narrow, foot };
}

/** Draws the picture as far as `done` (0..1). The first dots come from Dot. */
function paint(g: CanvasRenderingContext2D, { w, h }: Size, p: ReturnType<typeof plan>, texts: Texts, time: number, done = 1, dot?: { x: number; y: number }) {
  const { rows, dots, left, right, narrow, foot } = p, edge = narrow ? 14 : 22, size = narrow ? 11.5 : 13;
  // The empty table: a field of faint dots, a name for each row, and the time spent there.
  g.textBaseline = 'middle';
  rows.forEach(({ name, ms, y, high }, i) => {
    g.fillStyle = FAINT;
    g.beginPath();
    for (let cy = y + (high % 16) / 2 + (high < 16 ? 0 : 8); cy < y + high - 3; cy += 16) for (let x = left + 14; x < w - right - 8; x += 16) { g.moveTo(x + 1, cy); g.arc(x, cy, 0.9, 0, 7); }
    g.fill();
    if (i) g.fillRect(edge, y, w - 2 * edge, 1);
    g.fillStyle = ms ? CREAM : MUTED;
    g.font = `500 ${size}px "Archivo Variable", sans-serif`;
    g.fillText(name, edge, y + high / 2);
    if (!ms) return;
    g.font = `${size - 0.5}px "IBM Plex Mono", monospace`;
    g.textAlign = 'right'; g.fillText(clock(ms), w - edge, y + high / 2); g.textAlign = 'left';
  });
  // The path. Dots of one shade are drawn together.
  const birth = 40, head = done * (dots.length + birth);
  for (let i = 0; i < dots.length && i < head;) {
    const shade = Math.min(SHADES - 1, Math.floor((dots[i]!.age / (time || 1)) * SHADES));
    g.fillStyle = shades[shade]!;
    g.beginPath();
    for (; i < dots.length && i < head && Math.min(SHADES - 1, Math.floor((dots[i]!.age / (time || 1)) * SHADES)) === shade; i++) {
      const d = dots[i]!, b = clamp((head - i) / birth), fly = dot && i < 70 ? 1 - smooth(b) : 0;
      const x = lerp(d.x, dot?.x ?? 0, fly), y = lerp(d.y, dot?.y ?? 0, fly) + Math.sin(Math.PI * fly) * (chance(i, 3) - 0.5) * 90, r = d.r * (b + 0.5 * Math.sin(Math.PI * b));
      g.moveTo(x + r, y); g.arc(x, y, r, 0, 7);
    }
    g.fill();
  }
  // How to read it.
  const y = h - foot / 2 + 3, font = `${narrow ? 11 : 12.5}px "Archivo Variable", sans-serif`;
  g.font = font;
  let x = left + 14;
  const say = (text: string) => { g.fillStyle = MUTED; g.font = font; g.fillText(text, x, y); x += g.measureText(text).width + 9; };
  const ball = (r: number, color: string) => { g.fillStyle = color; g.beginPath(); g.arc(x + r, y, r, 0, 7); g.fill(); x += r * 2 + 4; };
  say(texts.start);
  for (let i = 0; i < 6; i++) ball(2.6, shades[Math.round((i / 5) * (SHADES - 1))]!);
  x += 5; say(texts.now);
  x += narrow ? 8 : 22;
  for (let k = 0; k < 16; k++) { const a = k * 2.39996, o = 1.9 * Math.sqrt(k); g.fillStyle = shades[12]!; g.beginPath(); g.arc(x + 8 + Math.cos(a) * o, y + Math.sin(a) * o, 1.2, 0, 7); g.fill(); }
  x += 24; say(texts.stop);
}

/** The picture to keep: the path, the facts, and where it comes from. */
async function poster(seen: Seen, texts: Texts, facts: string[][], joke: string) {
  await Promise.all(['500 20px "Archivo Variable"', '12px "IBM Plex Mono"'].map((f) => document.fonts.load(f)));
  const tall = innerHeight > innerWidth, w = tall ? 600 : 800, h = tall ? 800 : 600, pad = 36;
  const canvas = Object.assign(document.createElement('canvas'), { width: w * 2, height: h * 2 }), g = canvas.getContext('2d')!;
  g.scale(2, 2);
  g.fillStyle = DARK; g.fillRect(0, 0, w, h);
  const write = (text: string, x: number, y: number, size: number, color: string, room: number, font = 'Archivo Variable') => { do g.font = `500 ${size}px "${font}"`; while (g.measureText(text).width > room && (size -= 0.5) > 8); g.fillStyle = color; g.fillText(text, x, y); };
  write(texts.title, pad, 56, 28, CREAM, w - 2 * pad);
  const box = { w: w - 2 * (pad - 22), h: tall ? 484 : 350 };
  g.save(); g.translate(pad - 22, 74); paint(g, box, plan(box, seen, texts), texts, seen.time); g.restore();
  g.textBaseline = 'alphabetic';
  const columns = tall ? 2 : 3, wide = (w - 2 * pad) / columns, y = 74 + box.h + 32;
  facts.forEach(([label, value], i) => { const x = pad + (i % columns) * wide, at = y + Math.floor(i / columns) * 58; write(label!, x, at, 12, MUTED, wide - 20); write(value!, x, at + 26, 22, CREAM, wide - 20); });
  write(`${texts.joke} ${joke}`, pad, h - 74, 13.5, '#FFB083', w - 2 * pad);
  g.fillStyle = FAINT; g.fillRect(pad, h - 56, w - 2 * pad, 1);
  paintBall(g, pad + 14, h - 29, 14, 0.6);
  write(texts.name, pad + 38, h - 24, 13, CREAM, 200);
  g.textAlign = 'right';
  write(texts.site, w - pad, h - 24, 12, MUTED, w - 2 * pad - 150, 'IBM Plex Mono');
  return new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/png'));
}

let told = Math.floor(Math.random() * 6); // the next joke comes the next time
const ready = new WeakMap<HTMLElement, () => void>();

/** Opens the picture under the button, or folds it away again. */
export function openVisit(section: HTMLElement) {
  if (!ready.has(section)) ready.set(section, start(section));
  ready.get(section)!();
}

function start(section: HTMLElement) {
  const find = <T extends HTMLElement>(what: string) => section.querySelector<T>(what)!;
  const texts: Texts = JSON.parse(section.dataset.texts!), gone = here;
  const button = find('.see'), panel = find('.panel'), canvas = find<HTMLCanvasElement>('canvas'), g = canvas.getContext('2d')!, title = find('h2'), seat = find('.dot-seat'), says = seat.querySelector('p')!;
  let seen: Seen = visit, facts: string[][] = [], joke = '', done = 0, turn = 0, from: { x: number; y: number } | undefined, scene: ReturnType<typeof plan> | null = null;

  const size = () => ({ w: canvas.clientWidth, h: canvas.clientHeight });
  const draw = () => { if (panel.hidden) return; fit(canvas, g); paint(g, size(), (scene ??= plan(size(), seen, texts)), texts, seen.time, done, from); };

  async function open() {
    const mine = ++turn;
    seen = structuredClone(visit); // the visit goes on, the picture stays
    done = still ? 1 : 0; scene = null;
    const names = { ...texts.places, ...Object.fromEntries(Object.entries(texts.projects).map(([id, name]) => [`/projects/${id}/`, name])) };
    const all = { time: inWords(seen.time), stay: most(seen.stay, names), looked: most(seen.looked, texts.projects) };
    facts = Object.entries(all).flatMap(([name, value]) => {
      const row = find(`[data-fact=${name}]`);
      row.hidden = !value;
      row.querySelector('dd')!.textContent = value ?? '';
      return value ? [[texts[name as 'time'], value]] : [];
    });
    find('[data-joke]').textContent = joke = texts.jokes[told++ % texts.jokes.length]!;
    find('.short').hidden = seen.time > 15_000;
    find('[data-table]').innerHTML = `<table>${rowsOf(seen, texts).filter((r) => r.ms).map((r) => `<tr><th>${r.name}</th><td>${inWords(r.ms)}</td></tr>`).join('')}</table>`;
    button.setAttribute('aria-expanded', 'true');
    panel.hidden = false;
    title.focus({ preventScroll: true });
    dispatchEvent(new Event('jump')); // a push of the wheel that still glides would win: see scroll.ts
    panel.scrollIntoView({ behavior: still ? 'instant' : 'smooth' });
    if (!still) panel.animate([{ opacity: 0 }, { opacity: 1 }], 500);
    await document.fonts.load('12px "IBM Plex Mono"').catch(() => { /* another font is fine */ });
    draw();
    if (!still) await wait(750);
    const on = () => mine === turn && !gone.aborted;
    if (!on()) return;
    dotSays(seat, 'visit-1');
    if (still) return;
    await wait(900); // he arrives, and the dots set out from him
    if (!on()) return;
    const a = seat.querySelector('.dot-place')!.getBoundingClientRect(), b = canvas.getBoundingClientRect();
    from = { x: a.left + a.width / 2 - b.left, y: a.top + a.height / 2 - b.top };
    await animate(clamp(scene!.dots.length * 12, 1200, 3200), (t) => { if (!on()) return false; done = t; draw(); });
  }
  async function close() {
    turn++;
    button.setAttribute('aria-expanded', 'false');
    panel.hidden = true;
    button.focus({ preventScroll: true });
    button.scrollIntoView({ block: 'end', behavior: 'instant' }); // not the centre: Dot's picture still hangs below the page and would let it scroll too far
    dispatchEvent(new Event('jump'));
    // Dot takes his sentence back and goes to the next seat.
    seat.dataset.away = ''; says.dataset.own = ''; voice.missed = undefined;
    dispatchEvent(new Event('dot-seats'));
    await quiet(says);
    if ('away' in seat.dataset) { says.getAnimations().forEach((a) => a.cancel()); says.classList.remove('said'); }
  }

  find('[data-close]').addEventListener('click', close);
  document.addEventListener('keydown', (e) => { // Safari gives a pressed button no focus: then the key comes from the body
    if (e.key === 'Escape' && !panel.hidden && !document.querySelector('dialog[open], #menu:popover-open') && (section.contains(e.target as Node) || e.target === document.body)) close();
  }, { signal: here });
  find('[data-save]').addEventListener('click', async () => {
    const file = await poster(seen, texts, facts, joke);
    if (!file) return;
    const href = URL.createObjectURL(file);
    Object.assign(document.createElement('a'), { href, download: 'my-visit.png' }).click();
    setTimeout(() => URL.revokeObjectURL(href), 60_000);
  });
  onSize(() => { scene = null; draw(); }).observe(canvas);
  return () => { if (panel.hidden) open(); else close(); };
}
