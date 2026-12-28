// Opening terminal: a wobbling window made of dots runs one command, falls apart, and the same dots become Dot.
import type { Guide } from './guide';
import { animate, clamp, easeInOut, lerp, sfx, small, speak, wait } from './util';

const BALL = 1500; // the dots of Dot himself
const COUNT = small ? 750 : BALL; // on a phone every second one
const DARK = [[23, 18, 15], [35, 27, 22], [50, 37, 30], [68, 49, 39]];
const TONES = [[168, 67, 47], [238, 106, 67], [255, 176, 131]];
const css = (c: number[]) => `rgb(${c.map(Math.round).join(',')})`;
const mix = (a: number[], b: number[], t: number) => a.map((v, i) => lerp(v, b[i]!, t));
const random = (i: number, salt: number) => { const v = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453; return v - Math.floor(v); };

/** Shows the page parts marked data-rise, one after the other. */
export function rise(group: string) {
  document.querySelectorAll<HTMLElement>(`[data-rise="${group}"]`).forEach((el, i) => {
    el.classList.add('risen');
    el.animate([{ opacity: 0, translate: '0 14px' }, { opacity: 1, translate: '0 0' }], { duration: 700, delay: i * 90, fill: 'backwards', easing: 'cubic-bezier(.2,.8,.2,1)' });
  });
}

export async function runIntro(loadGuide: () => Promise<Guide | null>) {
  const root = document.documentElement;
  const intro = document.getElementById('intro')!;
  const canvas = intro.querySelector<HTMLCanvasElement>('.grains')!;
  const pane = intro.querySelector<HTMLElement>('.window')!;
  const birth = intro.querySelector<HTMLElement>('.birth')!;
  const caption = birth.querySelector('p')!;
  const command = intro.querySelector<HTMLElement>('[data-command]')!;
  const run = intro.querySelector<HTMLButtonElement>('.run')!;
  const behind = document.querySelectorAll<HTMLElement>('main, body > header, body > .skip');
  const g = canvas.getContext('2d')!;

  root.classList.add('intro-on');
  try { sessionStorage.setItem('intro', String(Date.now())); } catch { /* private mode: it will show again */ }
  const address = new URL(location.href); // the next load is a normal one
  address.searchParams.delete('intro'); address.hash = '';
  history.replaceState(history.state, '', address);
  scrollTo(0, 0);
  behind.forEach((el) => (el.inert = true));

  let over = false;
  let guide = null as Guide | null;
  const finish = () => {
    if (over) return;
    over = true;
    behind.forEach((el) => (el.inert = false));
    root.classList.remove('intro', 'intro-on');
    removeEventListener('keydown', onKey);
    removeEventListener('resize', layout);
    dispatchEvent(new Event('intro-done'));
  };

  // --- the dots -----------------------------------------------------------
  type Grain = { x: number; y: number; edge: number; vx: number; vy: number; late: number; sx: number; sy: number; sz: number; tone: number[] };
  let grains: Grain[] = [], outline: [number, number][] = [], pitch = 12, scale = 1;
  let seatBox = { x: 0, y: 0, w: 0 };
  const PAD = 6, ROUND = 34;
  // Ready-made circles: cheaper than filling 1500 arcs on every frame.
  const stamps = DARK.map((color) => {
    const c = Object.assign(document.createElement('canvas'), { width: 40, height: 40 }), s = c.getContext('2d')!;
    s.fillStyle = css(color); s.arc(20, 20, 20, 0, 7); s.fill();
    return c;
  });
  function layout() {
    scale = Math.min(small ? 1.5 : 2, devicePixelRatio || 1);
    canvas.width = innerWidth * scale;
    canvas.height = innerHeight * scale;
    const r = pane.getBoundingClientRect();
    const [x0, y0, w, h] = [r.left - PAD, r.top - PAD, r.width + PAD * 2, r.height + PAD * 2];
    pitch = Math.sqrt((w * h) / COUNT / 0.866);
    const inside = (x: number, y: number) => {
      const dx = Math.max(x0 + ROUND - x, x - (x0 + w - ROUND), 0), dy = Math.max(y0 + ROUND - y, y - (y0 + h - ROUND), 0);
      return Math.hypot(dx, dy) <= ROUND;
    };
    const spots: [number, number][] = [];
    const rows = Math.round(h / (pitch * 0.866)), columns = Math.round(w / pitch);
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= columns - (j % 2); i++) {
      const x = x0 + ((i + (j % 2) / 2) / columns) * w, y = y0 + (j / rows) * h;
      if (inside(x, y)) spots.push([x, y]);
    }
    const cx = x0 + w / 2, cy = y0 + h / 2;
    grains = spots.map(([x, y], i) => {
      // Place on the ball: the same spiral as in dot.js, so the picture matches when the real Dot takes over.
      const n = Math.floor(((i * 929) % spots.length) * (BALL / spots.length));
      const sy = 1 - (2 * (n + 0.5)) / BALL, ring = Math.sqrt(1 - sy * sy), a = n * Math.PI * (3 - Math.sqrt(5));
      const sx = Math.cos(a) * ring, light = clamp(0.5 + sy * 0.42 - sx * 0.22);
      const away = Math.hypot(x - cx, y - cy) || 1;
      const push = 40 + 190 * random(i, 1);
      return {
        x, y, edge: Math.min(x - x0, x0 + w - x, y - y0, y0 + h - y),
        vx: ((x - cx) / away) * push + (random(i, 2) - 0.5) * 160, vy: ((y - cy) / away) * push * 0.7 - 120 * random(i, 3),
        late: random(i, 4) * 0.32, sx, sy, sz: Math.sin(a) * ring,
        tone: light < 0.5 ? mix(TONES[0]!, TONES[1]!, light * 2) : mix(TONES[1]!, TONES[2]!, light * 2 - 1),
      };
    });
    outline = [];
    const corners = [[x0 + w - ROUND, y0 + ROUND, -90], [x0 + w - ROUND, y0 + h - ROUND, 0], [x0 + ROUND, y0 + h - ROUND, 90], [x0 + ROUND, y0 + ROUND, 180]] as const;
    corners.forEach(([x, y, from], c) => {
      for (let k = 0; k <= 6; k++) { const a = ((from + k * 15) * Math.PI) / 180; outline.push([x + Math.cos(a) * ROUND, y + Math.sin(a) * ROUND]); }
      const [nx, ny, nf] = corners[(c + 1) % 4]!, a = (nf * Math.PI) / 180, last = outline.at(-1)!;
      for (let k = 1; k < 14; k++) outline.push([lerp(last[0], nx + Math.cos(a) * ROUND, k / 14), lerp(last[1], ny + Math.sin(a) * ROUND, k / 14)]);
    });
    const b = birth.querySelector('.dot-place')!.getBoundingClientRect();
    seatBox = { x: b.left + b.width / 2, y: b.top + b.height / 2, w: b.width };
  }

  let loose = 1; // 0: the straight window of the first paint, 1: it wobbles
  const wobble = (x: number, y: number, t: number): [number, number] => [
    x + (Math.sin(y * 0.011 + t * 1.5) * 5 + Math.sin(y * 0.023 - t * 0.9) * 2.5) * loose,
    y + (Math.sin(x * 0.0095 - t * 1.3) * 5 + Math.sin(x * 0.021 + t * 1.1) * 2.5) * loose,
  ];
  let arrive = 0, fallAt = 0, ballAt = 0, skipped = false;
  function frame(now: number) {
    if (over) return;
    if (small && !fallAt && (skipped = !skipped)) return void requestAnimationFrame(frame); // a waiting phone draws every second frame
    const t = now / 1000;
    g.setTransform(scale, 0, 0, scale, 0, 0);
    g.clearRect(0, 0, innerWidth, innerHeight);
    if (!fallAt) block(t); else ball(t, (now - fallAt) / 1000);
    requestAnimationFrame(frame);
  }
  function block(t: number) {
    if (arrive > 0.6) {
      g.globalAlpha = clamp((arrive - 0.6) / 0.3);
      g.fillStyle = css(DARK[0]!);
      g.beginPath();
      outline.forEach(([x, y]) => g.lineTo(...wobble(x, y, t)));
      g.fill();
      g.globalAlpha = 1;
    }
    grains.forEach((d, i) => {
      const e = 1 - (1 - clamp((arrive - d.late * 0.9) / 0.7)) ** 3;
      if (e === 0) return;
      let [x, y] = wobble(d.x, d.y, t);
      x += (1 - e) * d.vx * 1.6; y += (1 - e) * d.vy * 1.6;
      // Slow light running through the block, so the dots stay visible behind the text.
      const light = Math.sin(d.x * 0.012 + d.y * 0.008 - t * 1.1) + Math.sin(d.y * 0.017 + t * 0.7) * 0.6 + (random(i, 5) - 0.5) * 0.5;
      const r = pitch * 0.5 * e;
      g.drawImage(stamps[light > 1.1 ? 3 : light > 0.6 ? 2 : light > 0 ? 1 : 0]!, x - r, y - r, r * 2, r * 2);
    });
  }
  function ball(t: number, s: number) {
    if (s < 0.22) { // the solid part melts first
      g.globalAlpha = 1 - s / 0.22; g.fillStyle = css(DARK[0]!); g.beginPath();
      outline.forEach(([x, y]) => g.lineTo(...wobble(x, y, t))); g.fill(); g.globalAlpha = 1;
    }
    const cx = seatBox.x, cy = seatBox.y + seatBox.w * 0.082, R = seatBox.w * 0.317;
    const turn = 0.1 - Math.max(0, 1.9 - s) * 2.2; // the ball spins to a stop
    const [sin, cos] = [Math.sin(turn), Math.cos(turn)];
    for (const d of grains) {
      const e = easeInOut(clamp((s - 0.4 - d.late) / 1.15));
      const [hx, hy] = wobble(d.x, d.y, t);
      const go = Math.min(s, 1.6);
      const fx = hx + d.vx * go, fy = hy + d.vy * go + 210 * go * go;
      const z = d.sz * cos - d.sx * sin, bx = cx + (d.sx * cos + d.sz * sin) * R, by = cy - d.sy * R;
      const swirl = Math.sin(Math.PI * e) * 0.9, dx = fx - cx, dy = fy - cy;
      const x = lerp(cx + dx * Math.cos(swirl) - dy * Math.sin(swirl), bx, e), y = lerp(cy + dx * Math.sin(swirl) + dy * Math.cos(swirl), by, e);
      const r = lerp(pitch * 0.5 * (1 - 0.45 * clamp(s / 0.6)), R * 0.0275 * (0.55 + 0.45 * Math.max(0, z)), e);
      g.globalAlpha = z < 0 ? 1 - e : 1; // the far side of the ball is hidden
      if (g.globalAlpha < 0.02) continue;
      g.fillStyle = css(mix(DARK[1]!, d.tone, clamp((s - d.late) / 0.55)));
      g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    }
    g.globalAlpha = 1;
    if (e1(s)) ballAt ||= performance.now();
  }
  const e1 = (s: number) => s > 1.87;

  // --- controls -----------------------------------------------------------
  let start!: () => void;
  const started = new Promise<void>((done) => (start = done));
  const skip = () => { finish(); canvas.remove(); fetchGuide(); if (guide) { guide.dot.face(1); guide.sit(document.querySelector<HTMLElement>('.hero-dot')!); guide.start(); } };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') skip();
    if (e.key === 'Enter' && !(e.target as Element).closest('.bar, .sound')) start();
  };
  addEventListener('keydown', onKey);
  addEventListener('resize', layout);
  pane.addEventListener('click', (e) => { if (!(e.target as Element).closest('.sound')) start(); }); // the Run button is inside the window
  intro.querySelector('.skip-intro')!.addEventListener('click', skip);
  // Small screens load Three.js and Dot after Run or Skip, others as soon as the command is typed.
  let guideReady: Promise<Guide | null> | undefined;
  const fetchGuide = () => { guideReady ??= loadGuide().then((ready) => { if (over) ready?.start(); else guide = ready; return ready; }); };
  started.then(fetchGuide);

  // --- the story ----------------------------------------------------------
  const text = command.textContent!;
  command.parentElement!.style.minHeight = `${command.parentElement!.offsetHeight}px`; // a long name of a company takes two lines from the start
  command.textContent = '';
  layout();
  if (small) { // the window stands there from the first paint; now its edge comes loose
    arrive = 1; loose = 0;
    requestAnimationFrame(frame);
    animate(900, (t) => { loose = easeInOut(t); });
  } else {
    pane.style.opacity = '0';
    requestAnimationFrame(frame);
    await animate(750, (t) => { arrive = t; });
    if (over) return;
    pane.style.opacity = '1';
  }
  pane.style.transition = 'opacity 200ms';

  let hurry = false;
  started.then(() => (hurry = true));
  const type = async () => {
    let n = 0;
    await animate(text.length * 47, (t) => {
      const now = Math.ceil(t * text.length);
      if (now > n && text[now - 1] !== ' ') sfx('key');
      n = now; command.textContent = text.slice(0, n);
      return hurry || over ? false : undefined;
    });
    command.textContent = text;
  };
  let typed = false;
  addEventListener('sound-ready', () => { if (typed && !hurry && !over) type(); }, { once: true }); // sound turned on here: it types the command once more, so it can be heard
  await type();
  typed = true;
  if (!small) fetchGuide();
  intro.classList.add('waiting'); // it never starts by itself
  await started;
  intro.classList.remove('waiting');
  if (over) return;
  run.disabled = true;
  sfx('run');

  for (const line of intro.querySelectorAll('[data-print]')) {
    if (over) return;
    line.classList.add('printed');
    await wait(230);
  }
  await wait(750);
  if (small) await Promise.race([guideReady!, wait(4000)]); // making the 3D Dot stops a phone for a moment: before the dots fall, not in the middle
  if (over) return;

  pane.style.opacity = '0';
  fallAt = performance.now();
  setTimeout(() => { if (!over) sfx('patter'); }, 350);
  await wait(1950);
  while (!over && !ballAt) await wait(50); // the tab was in the background
  // The ball keeps standing while Three.js loads. After four seconds, use the still picture.
  await Promise.race([guideReady!, wait(4000)]);
  if (over) return;

  const talk = (on: boolean) => guide?.talk(on);
  if (guide) {
    guide.dot.face(0);
    guide.sit(birth);
    await wait(180);
    animate(200, (t) => { canvas.style.opacity = String(1 - t); });
    setTimeout(() => { if (!over) sfx('glasses'); }, 580);
    await animate(850, (t) => (over ? false : guide!.dot.face(t)));
  } else {
    birth.classList.add('still');
    canvas.style.opacity = '0';
    await wait(500);
  }
  if (over) return;
  await speak(caption, 'intro-1', talk);
  await wait(850);
  if (over) return;
  intro.classList.add('open');
  rise('1');
  await speak(caption, 'intro-2', talk);
  await wait(900);
  if (over) return;
  caption.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, fill: 'forwards' });
  rise('2');
  await guide?.fly(document.querySelector<HTMLElement>('.hero-dot')!, 1100);
  if (over) return;
  finish();
  guide?.start();
}
