// The radio in Learning: a wave lost in noise and one dial. Turned slowly to the right place, the dots gather into a clean radio wave.
import { chance, fit, smooth, TONES } from './dots';
import { clamp, here, lerp, onSight, onSize, still } from './util';

const RIGHT = 0.7, WINDOW = 0.2; // the place of the signal on the dial (0 to 1), and how far from it the noise begins to clear
const FALSE = 0.3; // here a weak wave shows for a moment, and it is not the one
const SWEEP = 1.5 * Math.PI; // the dial turns three quarters of a circle
const TAU = 2 * Math.PI;
const dot = (g: CanvasRenderingContext2D, x: number, y: number, r: number, tone: number) => { g.fillStyle = TONES[tone]!; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }; // few and small: real circles are sharper than the stamps

const clearAt = (v: number) => smooth(clamp(1 - Math.abs(v - RIGHT) / WINDOW));
/** Near the right place the dial is pulled into it, softly: nothing at 0.06 away, all of it at 0.02. */
const pulled = (v: number) => lerp(RIGHT, v, smooth(clamp((Math.abs(v - RIGHT) - 0.02) / 0.04)));

export function startRadio(root: HTMLElement) {
  const find = <T extends HTMLElement>(what: string) => root.querySelector<T>(what)!;
  const wave = find<HTMLCanvasElement>('.wave'), dial = find('.dial'), knob = find<HTMLCanvasElement>('.dial canvas'), slider = find<HTMLInputElement>('input'), gone = here;
  const g = wave.getContext('2d')!, k = knob.getContext('2d')!, words: Record<string, string> = JSON.parse(root.dataset.texts!);

  let goal = +slider.value / 100, at = goal; // where the hand wants the dial, and where it is
  let speed = 0, clear = 0, weak = 0, stay = 0, foundFor = -1; // seconds since it was found
  let hand: { id: number; x: number; y: number; axis: [number, number] | null; free: boolean; v: number; when: number } | null = null;

  function tell() {
    const d = Math.abs(goal - RIGHT);
    slider.setAttribute('aria-valuetext', words[d < 0.015 ? 'clear' : d < 0.08 ? 'almost' : d < WINDOW ? 'mostly' : Math.abs(goal - FALSE) < 0.03 ? 'weak' : 'noise']!);
  }
  function turn(v: number) { goal = clamp(v); slider.value = String(goal * 100); tell(); wake(); }
  function found() {
    foundFor = 0;
    root.classList.add('found');
    find('[role=status]').textContent = words.found!;
  }

  // The hand: around the dial, or a straight pull. Right and up turn it on. Far outside the dial a circle becomes a straight pull too.
  const from = (e: PointerEvent) => { const r = dial.getBoundingClientRect(); return { x: e.clientX - r.left - r.width / 2, y: e.clientY - r.top - r.height / 2, R: r.width / 2 }; };
  dial.addEventListener('pointerdown', (e) => {
    if (e.button || !e.isPrimary) return;
    const { x, y, R } = from(e);
    dial.setPointerCapture(e.pointerId);
    root.classList.add('by-hand');
    slider.focus({ preventScroll: true }); // so the arrow keys go on from here
    e.preventDefault();
    goal = at; // a dial on its way stops under the hand
    hand = { id: e.pointerId, x, y, axis: null, free: Math.hypot(x, y) > R * 0.3, v: 0, when: e.timeStamp };
    dial.classList.add('held');
  });
  dial.addEventListener('pointermove', (e) => {
    if (!hand || e.pointerId !== hand.id) return;
    const { x, y, R } = from(e), dx = x - hand.x, dy = y - hand.y, far = Math.hypot(x, y), long = Math.hypot(dx, dy);
    if (!long) return;
    let by = Math.atan2(hand.x * y - hand.y * x, hand.x * x + hand.y * y) / SWEEP;
    if (!hand.free) by = (dx - dy) / 240;
    else if (far > R * 2) { hand.axis ??= [(dx / long) * (Math.sign(by) || 1), (dy / long) * (Math.sign(by) || 1)]; by = (dx * hand.axis[0] + dy * hand.axis[1]) / 240; }
    else hand.axis = null;
    const dt = Math.max(1, e.timeStamp - hand.when) / 1000;
    Object.assign(hand, { x, y, when: e.timeStamp, v: lerp(hand.v, by / dt, 0.4) });
    turn(goal + by);
  });
  const lift = (e: PointerEvent) => {
    if (!hand || e.pointerId !== hand.id) return;
    const v = e.timeStamp - hand.when > 80 ? 0 : hand.v;
    hand = null;
    dial.classList.remove('held');
    turn(pulled(goal + clamp(v * 0.12, -0.12, 0.12))); // it runs on a little
  };
  dial.addEventListener('pointerup', lift);
  dial.addEventListener('pointercancel', lift);
  slider.addEventListener('keydown', () => root.classList.remove('by-hand'));
  slider.addEventListener('input', () => turn(+slider.value / 100));

  // The dots of the wave. Each one has a place in the noise and a place on the line.
  let W = 0, H = 0, dots: { a: number; b: number; c: number; u: number }[] = [];
  const line = { x: [] as number[], y: [] as number[] };
  function measure() {
    W = wave.clientWidth; H = wave.clientHeight;
    const n = Math.round(W * 0.56);
    dots = Array.from({ length: n }, (_, i) => ({ a: chance(i, 31), b: chance(i, 32), c: chance(i, 33), u: (i + 0.5) / n }));
  }
  /** A carrier inside a slow envelope, with the dots at equal steps along the line, not along x: so its steep parts are as full as its tops. */
  function trace(t: number, cycles: number, tallness: number) {
    const n = Math.ceil(W / 2), sum = [0], ys: number[] = [];
    for (let i = 0; i <= n; i++) {
      const u = i / n, swell = 0.22 + 0.78 * (0.5 - 0.5 * Math.cos(TAU * (u * 1.8 - 0.35) - t * 0.55)), ends = smooth(clamp(Math.min(u, 1 - u) * 9));
      ys.push(H / 2 + Math.sin(TAU * cycles * u - t * 2) * swell * ends * tallness);
      if (i) sum.push(sum[i - 1]! + Math.hypot(W / n, ys[i]! - ys[i - 1]!));
    }
    let j = 1;
    dots.forEach((p, i) => {
      const s = p.u * sum[n]!;
      while (j < n && sum[j]! < s) j++;
      const f = (s - sum[j - 1]!) / (sum[j]! - sum[j - 1]!);
      line.x[i] = ((j - 1 + f) / n) * W; line.y[i] = lerp(ys[j - 1]!, ys[j]!, f);
    });
  }
  function drawWave(t: number) {
    fit(wave, g);
    const faint = weak > clear;
    trace(t, W / (faint ? 90 : 44), H * (faint ? 0.26 : 0.44));
    dots.forEach((p, i) => {
      // They join one after the other.
      const on = smooth(clamp(Math.max(clear, weak) * 1.7 - p.c * 0.7));
      const spread = (p.b + chance(i, 34) - 1) * 0.94; // more of them in the middle
      const nx = p.a * W + Math.sin(t * 0.7 + p.b * 20) * 5, ny = H / 2 + spread * H * 0.5 + Math.sin(t * (1.1 + p.c) + p.a * 30) * 7;
      const x = lerp(nx, line.x[i]!, on), y = lerp(ny, line.y[i]!, on), edge = clamp(Math.min(x, W - x) / 26 + 0.25);
      const pass = foundFor >= 0 ? Math.max(0, 1 - Math.abs(foundFor * 1.1 - x / W - 0.1) * 7) : 0; // once, a swell runs along the clean wave
      const loose = (0.9 + p.c * 1.5) * (0.85 + 0.25 * Math.sin(t * 2.3 + p.b * 40));
      const r = lerp(loose, 2.05 + pass * 1.3, on) * edge, high = (y - H / 2) / H;
      const tone = on > 0.5 ? (faint ? 0 : high < -0.13 ? 0 : high < 0.17 ? 1 : 2) : p.c < 0.5 ? 3 : p.c < 0.85 ? 0 : 1;
      dot(g, x, y, r, tone);
    });
  }
  const seeds = Array.from({ length: 92 }, (_, i) => ({ d: Math.sqrt((i + 0.5) / 92), a: i * 2.39996 }));
  function drawDial() {
    const { w } = fit(knob, k), R = w / 2, inner = R * 0.7, angle = (at - 0.5) * SWEEP;
    // The scale: the dots behind the mark are coloured, the one at the mark is larger.
    for (let i = 0; i <= 30; i++) {
      const a = (i / 30 - 0.5) * SWEEP, near = clamp(1 - Math.abs(i / 30 - at) * 24);
      dot(k, R + Math.sin(a) * R * 0.93, R - Math.cos(a) * R * 0.93, 1.35 + near * 1.3, i / 30 <= at + 0.005 ? 1 : 3);
    }
    // The knob turns, the light on it does not.
    for (const { d, a } of seeds) {
      const x = Math.sin(a + angle) * d * inner, y = -Math.cos(a + angle) * d * inner, light = (-x * 0.6 - y) / inner;
      dot(k, R + x, R + y, inner * 0.082, light > 0.42 ? 0 : light > -0.5 ? 1 : 2);
    }
    k.save();
    k.translate(R, R); k.rotate(angle);
    k.strokeStyle = '#231A16'; k.lineWidth = 4; k.lineCap = 'round';
    k.beginPath(); k.moveTo(0, -inner * 0.92); k.lineTo(0, -inner * 0.46); k.stroke();
    k.restore();
  }

  let seen = false, running = false, last = 0;
  function frame(now: number) {
    running = false;
    if (gone.aborted) return;
    const dt = clamp((now - last) / 1000, 0, 0.05), to = hand ? pulled(goal) : goal, before = at;
    last = now;
    at = still || Math.abs(to - at) < 0.0004 ? to : lerp(at, to, 1 - Math.exp(-dt * (hand ? 15 : 7)));
    speed = lerp(speed, dt ? Math.abs(at - before) / dt : 0, 0.2);
    // The noise clears slowly, and only for a hand that turns slowly.
    const calm = still ? 1 : 1 - clamp((speed - 0.25) / 0.6), near = clamp(1 - Math.abs(at - FALSE) / 0.05);
    stay = near ? stay + dt : 0;
    const ease = still ? 1 : 1 - Math.exp(-dt * 3.2);
    // One wave has to go before the other comes.
    clear = lerp(clear, weak < 0.05 ? clearAt(at) * calm : 0, ease);
    weak = lerp(weak, clear < 0.05 && stay < 2.2 ? smooth(near) * 0.85 * calm : 0, ease);
    if (foundFor < 0 && Math.abs(at - RIGHT) < 0.012 && clear > 0.9) found(); else if (foundFor >= 0) foundFor = still ? 9 : foundFor + dt;
    drawWave(still ? 0 : now / 1000);
    drawDial();
    if (!still) wake();
  }
  function wake() { if (running || !seen || document.hidden) return; running = true; requestAnimationFrame(frame); }
  onSize(() => { measure(); wake(); }).observe(wave);
  onSight((all) => { seen = all.at(-1)!.isIntersecting; wake(); }).observe(root);
  document.addEventListener('visibilitychange', wake, { signal: here });
}
