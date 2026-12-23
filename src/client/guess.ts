// Draw your guess: the visitor draws the missing months, then the real year grows over it, dot by dot.
import { revenue } from '../content/play/sales-2017.json';
import { fit, TONES } from './dots';
import { animate, clamp, dotSays, here, lerp, onSight, onSize, quiet, still, voice } from './util';

const real = revenue.map((v) => v / 1e6);
const round = (v: number) => Math.round(v * 10) / 10;
const PAD = 16; // the canvas is larger than the chart, so a dot on the edge stays whole: see Guess.astro

/** How close a line of all twelve months is. off: the average gap in millions. simple: the same for a guess that needs no thinking,
 *  the average of the given months again and again. near: at least as good as that one, with the numbers as they are shown. */
function score(line: number[], known: number) {
  const gap = (at: (i: number) => number) => round(real.slice(known).reduce((sum, v, i) => sum + Math.abs(at(i + known) - v), 0) / (12 - known));
  const average = real.slice(0, known).reduce((a, b) => a + b) / known;
  const off = gap((i) => line[i]!), simple = gap(() => average);
  const right = real.map((_, i) => i).filter((i) => i >= known && Math.sign(line[i]! - line[i - 1]!) === Math.sign(real[i]! - real[i - 1]!));
  return { off, simple, right, near: off <= simple };
}

export function startGuess(section: HTMLElement) {
  const find = <T extends HTMLElement>(what: string) => section.querySelector<T>(what)!;
  const texts: Record<string, string> = JSON.parse(section.dataset.texts!), gone = here;
  const plot = find('.plot'), canvas = find<HTMLCanvasElement>('canvas'), g = canvas.getContext('2d')!, tip = find('.tip');
  const show = find<HTMLButtonElement>('[data-show]'), again = find('[data-again]'), left = find('[data-left]'), status = find('[role=status]'), table = find('[data-table]'), seat = find('.dot-seat');
  const sliders = [...section.querySelectorAll('input')], known = 12 - sliders.length, from = +sliders[0]!.min, to = +sliders[0]!.max;
  const name = (i: number) => sliders[i - known]!.dataset.month!;

  let line: (number | undefined)[] = [], shown: number[] = [], size: number[] = []; // the values, where their dots are now, and how large
  let grown = known - 1, hand: { x: number; v: number } | null = null, seen = false, running = false, last = 0;
  const before = (i: number): number => line[i] ?? before(i - 1); // a month without a value starts where the one before it is
  const full = () => line.every((v) => v !== undefined);

  function reset() {
    line = real.map((v, i) => (i < known ? v : undefined));
    shown = []; size = []; grown = known - 1; hand = null;
    section.classList.remove('started', 'shown', 'done');
    sliders.forEach((s) => { s.disabled = false; });
    table.replaceChildren(); status.textContent = '';
    sync();
  }
  function sync() {
    sliders.forEach((s, n) => {
      const v = line[n + known];
      s.value = String(before(n + known));
      s.setAttribute('aria-valuetext', `${name(n + known)}, ${v === undefined ? texts.empty : `${v.toFixed(1)} million dollars`}`);
    });
    const missing = line.filter((v) => v === undefined).length;
    show.disabled = missing > 0;
    left.textContent = missing ? texts.left!.replace('{n}', String(missing)) : texts.ready!;
    wake();
  }
  function put(i: number, v: number) {
    if (i < known || i > 11) return;
    const was = full();
    line[i] = round(clamp(v, from, to));
    section.classList.add('started');
    sync();
    if (!was && full()) status.textContent = `${texts.ready} ${texts.show}.`;
  }

  // The pointer. x is counted in months, v in millions.
  const at = (e: PointerEvent) => { const r = plot.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width) * 12 - 0.5, v: clamp(lerp(to, from, (e.clientY - r.top) / r.height), from, to) }; };
  /** A fast hand jumps over months: every month between two moments gets the value of the line at its place. */
  function trace(a: { x: number; v: number }, b: { x: number; v: number }) {
    for (let i = known; i < 12; i++) if (a.x !== b.x && (i - a.x) * (i - b.x) <= 0) put(i, lerp(a.v, b.v, (i - a.x) / (b.x - a.x)));
    const near = Math.round(b.x);
    if (Math.abs(near - b.x) < 0.3 || (near >= known && line[near] === undefined)) put(near, b.v); // on its way to the next month the hand changes this one no more
    hand = b;
    point(clamp(near, known, 11));
  }
  let finger: { id: number; x: number; y: number; start: { x: number; v: number }; waits: boolean } | null = null;
  plot.addEventListener('pointerdown', (e) => {
    if (e.button || !e.isPrimary || section.classList.contains('shown')) return;
    finger = { id: e.pointerId, x: e.clientX, y: e.clientY, start: at(e), waits: e.pointerType === 'touch' }; // a finger may want to scroll: wait for its direction
    if (finger.waits) return;
    plot.setPointerCapture(e.pointerId);
    trace(finger.start, finger.start);
  });
  plot.addEventListener('pointermove', (e) => {
    if (e.pointerId !== finger?.id) return;
    if (finger.waits) {
      const dx = Math.abs(e.clientX - finger.x);
      if (dx < 6 || dx < Math.abs(e.clientY - finger.y)) return;
      finger.waits = false;
      hand = finger.start;
    }
    trace(hand ?? finger.start, at(e));
  });
  const lift = (e: PointerEvent) => {
    if (e.pointerId !== finger?.id) return;
    if (finger.waits && e.type === 'pointerup') trace(finger.start, finger.start); // a tap sets one month
    finger = hand = null;
    point();
  };
  plot.addEventListener('pointerup', lift);
  plot.addEventListener('pointercancel', lift);

  // The keyboard: left and right choose the month, up and down move it. The other keys of a slider, and screen readers, come as input.
  sliders.forEach((s, n) => {
    const i = n + known;
    s.addEventListener('keydown', (e) => {
      const side = { ArrowLeft: -1, ArrowRight: 1 }[e.key], up = { ArrowUp: 0.2, ArrowDown: -0.2 }[e.key];
      if (side === undefined && up === undefined) return;
      e.preventDefault();
      if (up) { put(i, before(i) + up); point(i); } else sliders[n + side!]?.focus();
    });
    s.addEventListener('input', () => { put(i, +s.value); point(i); });
    s.addEventListener('focus', () => { sliders.forEach((x) => { x.tabIndex = x === s ? 0 : -1; }); if (s.matches(':focus-visible')) point(i); });
    s.addEventListener('blur', () => point());
  });

  const X = (i: number) => PAD + ((canvas.clientWidth - 2 * PAD) * (i + 0.5)) / 12, Y = (v: number) => PAD + (canvas.clientHeight - 2 * PAD) * (1 - (v - from) / (to - from));
  /** The small label at the month that changes now, or none. */
  let pointed = -1;
  function point(i = -1) {
    pointed = i;
    tip.classList.toggle('on', i >= 0);
    if (i >= 0) {
      tip.textContent = `${name(i)}: ${line[i] === undefined ? texts.empty : `${line[i]!.toFixed(1)}M`}`;
      const half = tip.offsetWidth / 2, y = Y(before(i)) - PAD;
      tip.style.transform = `translate(${clamp(X(i) - PAD, half, plot.clientWidth - half) - half}px, ${y > 60 ? y - 48 : y + 22}px)`; // above the dot, or under it at the top
    }
    wake();
  }

  const dot = (x: number, y: number, r: number, tone: number) => { if (r <= 0) return; g.fillStyle = TONES[tone]!; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }; // few and small: real circles are sharper than the stamps
  function dots(ax: number, ay: number, bx: number, by: number, r: number, tone: number, until = 1) {
    const n = Math.max(2, Math.round(Math.hypot(bx - ax, by - ay) / (r * 4.2)));
    for (let k = 1; k < n; k++) if (k / n <= until) dot(lerp(ax, bx, k / n), lerp(ay, by, k / n), r, tone);
  }
  function draw(t: number) {
    fit(canvas, g);
    const R = clamp((canvas.clientWidth / 12) * 0.13, 4.5, 8.5), small = R * 0.34;
    // The gaps, as far as the real line has come.
    if (section.classList.contains('shown')) for (let i = known; i <= grown + 0.01 && i < 12; i++) dots(X(i), Y(shown[i]!), X(i), Y(real[i]!), small * 0.8, 3);
    // The line of the visitor.
    for (let i = known; i < 12; i++) {
      if (line[i] === undefined) continue;
      if (line[i - 1] !== undefined) dots(X(i - 1), Y(i === known ? real[i - 1]! : shown[i - 1]!), X(i), Y(shown[i]!), small, 0, size[i]);
      dot(X(i), Y(shown[i]!), R * size[i]!, 0);
    }
    if (hand && !finger?.waits) {
      const i = clamp(Math.round(hand.x), known, 11);
      if (hand.x > known - 0.5 && line[i] !== undefined) dots(X(i), Y(shown[i]!), X(hand.x), Y(hand.v), small, 0);
      dot(X(hand.x), Y(hand.v), R * 0.7, 0);
    } else if (pointed >= 0 && line[pointed] === undefined) { g.globalAlpha = 0.5; dot(X(pointed), Y(before(pointed)), R, 0); g.globalAlpha = 1; }
    // The invitation: light dots set out from the last known month and fade.
    if (!section.classList.contains('started')) {
      const x = X(known - 1), y = Y(real[known - 1]!), beat = still ? 0.6 : (t / 2.8) % 1;
      g.globalAlpha = still ? 0.35 : 0.5 * (1 - beat); dot(x, y, R * (1 + beat * 1.6), 0);
      for (let k = 1; k <= 9; k++) { g.globalAlpha = still ? 1 - k / 10 : clamp(beat * 14 - k) * clamp((1 - beat) * 4); dot(x + k * R * 1.9, y, small * 1.2, 0); }
      g.globalAlpha = 1;
    }
    // The real line, on top.
    for (let i = 0; i <= grown + 1 && i < 12; i++) {
      const part = clamp(grown - i + 1), pop = clamp((part - 0.8) * 5);
      if (i) dots(X(i - 1), Y(real[i - 1]!), X(i), Y(real[i]!), small, 1, i < known ? 1 : part);
      dot(X(i), Y(real[i]!), R * (i < known ? 1 : pop + 0.35 * Math.sin(Math.PI * pop)), 1);
    }
  }
  function frame(now: number) {
    running = false;
    if (gone.aborted) return;
    const k = still ? 1 : Math.min(1, ((now - last) / 1000) * 16);
    last = now;
    let moving = !!hand;
    line.forEach((v, i) => {
      if (v === undefined || i < known) return;
      shown[i] = lerp(shown[i] ?? v, v, k); size[i] = lerp(size[i] ?? 0, 1, k);
      if (Math.abs(shown[i]! - v) > 0.002 || size[i]! < 0.995) moving = true;
    });
    draw(now / 1000);
    const invites = !still && seen && !section.classList.contains('started');
    if (!document.hidden && (moving || invites)) wake();
  }
  function wake() { if (running) return; running = true; requestAnimationFrame((now) => { if (now - last > 100) last = now - 16; frame(now); }); }

  show.addEventListener('click', async () => {
    section.classList.add('shown');
    point();
    sliders.forEach((s) => { s.disabled = true; });
    if (still) grown = 11;
    else await animate((12 - known) * 330, (t) => { if (gone.aborted) return false; grown = lerp(known - 1, 11, t); wake(); });
    if (gone.aborted) return;
    wake();
    const { off, simple, right, near } = score(line as number[], known);
    const say = (where: string, text: string) => { find(`${where} span`).textContent = text; return text; };
    const said = [
      say('[data-off]', texts.off!.replace('{n}', off.toFixed(1))), texts.offText,
      say('[data-simple]', texts.simple!.replace('{n}', simple.toFixed(1))),
      say('[data-direction]', (right.length ? texts.direction! : texts.directionNone!).replace('{n}', String(right.length)).replace('{months}', right.map(name).join(', '))),
    ];
    status.textContent = said.map((s) => s!.replace(/[^.]$/, '$&.')).join(' ');
    table.innerHTML = `<table><caption>${texts.axis}</caption><tr><th>Month</th><th>${texts.real}</th><th>${texts.yours}</th></tr>${sliders.map((_, n) => `<tr><th>${name(n + known)}</th><td>${real[n + known]!.toFixed(1)} million</td><td>${line[n + known]!.toFixed(1)} million</td></tr>`).join('')}</table>`;
    section.classList.add('done');
    if (document.activeElement === document.body) again.focus({ preventScroll: true }); // the pressed button is gone
    dotSays(seat, near ? 'guess-near' : 'guess-far');
  });
  again.addEventListener('click', async () => {
    reset();
    if (!still) canvas.animate([{ opacity: 0 }, { opacity: 1 }], 400);
    sliders[0]!.focus({ preventScroll: true });
    // Dot takes his sentence back and is free to go.
    const p = seat.querySelector('p')!;
    seat.dataset.away = ''; p.dataset.own = ''; voice.missed = undefined;
    dispatchEvent(new Event('dot-seats'));
    await quiet(p);
    if ('away' in seat.dataset) { p.getAnimations().forEach((a) => a.cancel()); p.classList.remove('said'); }
  });

  find('.hint').style.bottom = `${((real[known - 1]! - from) / (to - from)) * 100}%`;
  reset();
  onSize(() => { point(pointed); }).observe(canvas);
  onSight(([e]) => { seen = e!.isIntersecting; if (seen) wake(); }).observe(plot);
  document.addEventListener('visibilitychange', () => wake(), { signal: here });
}
