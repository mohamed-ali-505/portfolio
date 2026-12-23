// Engineering turns into data: a signal wave runs across the screen, breaks into points, and the points become a chart.
import { chance, fit, stamps } from './dots';
import { clamp, easeInOut, here, lerp, onSight, onSize, still, tall } from './util';

const BARS = [0.2, 0.34, 0.29, 0.5, 0.45, 0.68, 0.6, 0.86, 1]; // heights in the finished chart

/** Returns the last point of the chart, measured from the lower edge of the stage. The path of the milestones starts there. */
export function startLearning(pin: HTMLElement): () => { x: number; y: number; right: number } | null {
  if (still) return () => null;
  const box = pin.querySelector<HTMLElement>('.picture')!;
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  box.append(canvas);
  const g = canvas.getContext('2d')!;
  const choose = () => { pin.classList.toggle('live', tall.matches); wake(); };

  type Bit = { u: number; row: number; bx: number; by: number; col: number; tone: number; a: number; b: number };
  let bits: Bit[] = [], W = 0, H = 0, size = 5, left = 0, wide = 0, base = 0, high = 0, step = 12;
  // As many points as the chart needs: every column is filled with a grid of dots.
  function measure() {
    W = box.clientWidth; H = box.clientHeight;
    wide = Math.min(W * 0.84, 1080); left = (W - wide) / 2;
    base = H * 0.86; high = H * 0.62;
    const across = W < 640 ? 4 : 6, slot = wide / BARS.length;
    step = Math.min((slot * 0.68) / across, 15);
    size = step * 0.42;
    bits = [];
    BARS.forEach((height, col) => {
      const rows = Math.max(1, Math.round((height * high) / step));
      for (let y = 0; y < rows; y++) for (let x = 0; x < across; x++) {
        const n = bits.length;
        bits.push({ u: 0, row: n % 4, col, bx: left + slot * (col + 0.5) + (x - (across - 1) / 2) * step, by: base - (y + 0.5) * step, tone: x === 0 ? 0 : x === across - 1 ? 2 : 1, a: chance(n, 21), b: chance(n, 22) });
      }
    });
    // Along the wave the points keep the order of their columns, so nobody has to cross the whole screen.
    bits.forEach((p, n) => { p.u = clamp((n + 0.5) / bits.length + (p.a - 0.5) * 0.16); });
    [...bits].sort((p, q) => p.u - q.u).forEach((p, n) => { p.u = n / bits.length; p.row = n % 4; });
  }

  let seen = false, running = false, last = 0, at = 0;
  const goal = () => { const r = pin.getBoundingClientRect(); return clamp(-r.top / (r.height - innerHeight)); };
  function frame(now: number) {
    const dt = Math.min(0.05, (now - last) / 1000), t = now / 1000;
    last = now;
    at += (goal() - at) * Math.min(1, dt * 7);
    draw(t);
    if (seen && !document.hidden && tall.matches) requestAnimationFrame(frame); else running = false;
  }
  function wake() { if (!running && seen && tall.matches) { running = true; last = performance.now(); requestAnimationFrame(frame); } }

  const dot = (x: number, y: number, r: number, tone: number) => { if (r > 0) g.drawImage(stamps[tone]!, x - r, y - r, r * 2, r * 2); };
  function draw(t: number) {
    fit(canvas, g);
    const middle = H * 0.5, tallness = Math.min(H * 0.3, 210);
    for (const p of bits) {
      // The break runs along the wave from left to right, and so does the landing in the chart.
      const loose = easeInOut(clamp((at - 0.16 - p.u * 0.16 - p.a * 0.06) / 0.24)), home = easeInOut(clamp((at - 0.5 - p.u * 0.16 - p.b * 0.08) / 0.2));
      const phase = p.u * Math.PI * 7 - t * 2.2 + p.row * 0.34, envelope = 0.55 + 0.45 * Math.sin(p.u * 5 + t * 0.35);
      const wx = -20 + p.u * (W + 40), wy = middle + Math.sin(phase) * envelope * tallness * (1 - p.row * 0.17);
      const crest = 1 + 0.35 * Math.cos(phase * 2); // dots swell on the way
      // Loose points: a scatter that already leans upwards.
      const sx = left + p.u * wide + (p.a - 0.5) * W * 0.16 + Math.sin(t * 0.8 + p.b * 9) * 6;
      const sy = lerp(H * 0.78, H * 0.26, p.u) + (p.b - 0.5) * H * 0.42 + Math.cos(t * 0.9 + p.a * 9) * 6;
      const x = lerp(lerp(wx, sx, loose), p.bx, home), arc = Math.sin(Math.PI * home) * (30 + 50 * p.a);
      const y = lerp(lerp(wy, sy, loose), p.by, home) - arc;
      const r = lerp(lerp(size * (1.05 - p.row * 0.17) * crest, size * (0.7 + 0.8 * p.b), loose), size * (1 + 0.1 * Math.sin(t * 1.8 - p.bx * 0.012 + p.by * 0.01)), home);
      dot(x, y, r, home > 0.5 ? p.tone : p.row === 0 ? 1 : p.row === 3 ? 2 : 0);
    }
    // The line of the trend is drawn last, dot by dot, from top to top.
    const line = clamp((at - 0.86) / 0.11), slot = wide / BARS.length;
    if (line <= 0) return;
    const tops = BARS.map((height, i) => ({ x: left + slot * (i + 0.5), y: base - Math.max(1, Math.round((height * high) / step)) * step - step * 1.6 }));
    for (let i = 0; i < tops.length; i++) {
      const k = i / (tops.length - 1);
      if (k > line) break;
      const next = tops[i + 1];
      if (next) for (let s = 1; s < 8; s++) if (k + s / 8 / (tops.length - 1) <= line) dot(lerp(tops[i]!.x, next.x, s / 8), lerp(tops[i]!.y, next.y, s / 8), size * 0.42, 2);
      const fresh = clamp((line - k) * 12);
      dot(tops[i]!.x, tops[i]!.y, size * (i === tops.length - 1 ? 2.1 : 1.15) * (fresh + 0.5 * Math.sin(Math.PI * fresh)), i === tops.length - 1 ? 1 : 2);
    }
  }

  onSize(() => { measure(); wake(); }).observe(box);
  onSight(([e]) => { seen = e!.isIntersecting; wake(); }).observe(box);
  document.addEventListener('visibilitychange', wake, { signal: here });
  tall.addEventListener('change', choose, { signal: here });
  choose();
  return () => {
    if (!tall.matches || !wide) return null;
    const stage = box.parentElement!.getBoundingClientRect(), b = box.getBoundingClientRect(), slot = wide / BARS.length;
    const x = b.left - stage.left + left + slot * (BARS.length - 0.5), y = base - Math.max(1, Math.round((BARS.at(-1)! * high) / step)) * step - step * 1.6;
    return { x, y: b.top + y - stage.bottom, right: x + slot * 0.5 };
  };
}
