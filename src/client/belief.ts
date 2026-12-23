// A small Dot hops from word to word. Every landing leaves a point; at the end the points rise and become a chart.
import { chance, fit, paintBall, stamps } from './dots';
import { clamp, easeInOut, here, lerp, onSight, onSize, still, tall } from './util';

type Point = { x: number; y: number };

export function startBelief(section: HTMLElement) {
  if (still) return;
  const stage = section.querySelector<HTMLElement>('.stage')!;
  const words = [...stage.querySelectorAll<HTMLElement>('blockquote span')];
  const marks = [...stage.querySelectorAll('circle')].map((c) => ({ x: c.cx.baseVal.value / 660, y: c.cy.baseVal.value / 170 }));
  const canvas = Object.assign(document.createElement('canvas'), { className: 'trail' });
  canvas.setAttribute('aria-hidden', 'true');
  stage.append(canvas);
  const choose = () => section.classList.toggle('live', tall.matches);
  tall.addEventListener('change', choose, { signal: here });
  choose();
  const g = canvas.getContext('2d')!;
  const N = words.length;

  let landing: Point[] = [], chart: Point[] = [], sameLine: boolean[] = [], R = 20, room = 30;
  function measure() {
    const s = stage.getBoundingClientRect(), box = stage.querySelector('svg')!.getBoundingClientRect();
    const em = parseFloat(getComputedStyle(words[0]!).fontSize);
    R = em * 0.46;
    room = em * 0.62; // space between a word and the line above it
    landing = words.map((w) => ({ x: w.getBoundingClientRect().left - s.left + w.offsetWidth / 2, y: w.offsetTop + (w.offsetHeight - em * 1.09) / 2 + em * 0.12 }));
    sameLine = landing.map((p, i) => i > 0 && Math.abs(p.y - landing[i - 1]!.y) < em * 0.5);
    chart = marks.map((m) => ({ x: box.left - s.left + m.x * box.width, y: box.top - s.top + m.y * box.height }));
  }
  onSize(() => { measure(); wake(); }).observe(stage);
  document.fonts.ready.then(measure);

  // `at` is the word he stands on: -1 before the first, N on top of the chart. `rise` turns the points into the chart.
  let at = -1, rise = 0, roll = 0, seen = false, running = false, last = 0, stood = -1;
  function goal() {
    const r = section.getBoundingClientRect();
    const p = clamp(-r.top / (r.height - innerHeight));
    const word = p < 0.02 ? -1 : Math.min(N - 1, Math.floor(((p - 0.02) / 0.7) * N));
    return { word: p > 0.78 ? N : word, rise: p > 0.78 ? 1 : 0 };
  }

  function frame(now: number) {
    const dt = Math.min(0.05, (now - last) / 1000), t = now / 1000;
    last = now;
    const to = goal(), gap = to.word - at;
    // He always finishes a hop, and hurries when the visitor is ahead of him.
    const speed = Math.max(3.4, Math.abs(gap) * 3.2);
    const step = Math.sign(gap) * Math.min(Math.abs(gap), dt * speed);
    at += step;
    roll += step * 2.1;
    rise = clamp(rise + (to.rise && at > N - 1.5 ? dt / 1.25 : -dt / 0.6));
    const on = Math.floor(at + 0.35);
    words.forEach((w, i) => w.classList.toggle('on', i <= on));
    const foot = Math.round(at);
    if (Math.abs(at - foot) < 0.12 && foot !== stood) {
      stood = foot;
      words[foot]?.animate([{ transform: 'none' }, { transform: `translateY(${R * 0.2}px)` }, { transform: 'none' }], { duration: 260, easing: 'ease-out' });
    }
    draw(t);
    if (seen && !document.hidden) requestAnimationFrame(frame); else running = false;
  }
  function wake() { if (!running && seen) { running = true; last = performance.now(); requestAnimationFrame(frame); } }

  // Where point i is now: on its word, on its way up, or in the chart.
  const lift = (i: number) => easeInOut(clamp(rise * 1.7 - (i / N) * 0.7));
  function spot(i: number): Point {
    const a = landing[clamp(i, 0, N - 1)]!, b = chart[clamp(i, 0, N - 1)]!, e = lift(i);
    const swing = Math.sin(Math.PI * e) * (chance(i, 3) - 0.5) * 120;
    return { x: lerp(a.x, b.x, e) + swing, y: lerp(a.y - R * 0.14, b.y, e) };
  }
  const dot = (x: number, y: number, r: number, tone: number) => g.drawImage(stamps[tone]!, x - r, y - r, r * 2, r * 2);

  function draw(t: number) {
    const { w, h } = fit(canvas, g);
    if (!landing.length || !w || !h) return;
    const reached = Math.min(N - 1, at);
    // His trail: one dotted arc for each hop. In the chart the arcs become a straight line.
    for (let i = 1; i <= Math.ceil(reached); i++) {
      const a = spot(i - 1), b = spot(i), e = lift(i), shown = clamp(reached - i + 1);
      const long = Math.hypot(b.x - a.x, b.y - a.y), n = Math.max(3, Math.round(long / 8));
      g.globalAlpha = sameLine[i] ? 1 : clamp(e * 2 - 1); // the jump to a new line would cross the words
      for (let k = 1; k < n; k++) {
        const u = k / n;
        if (u > shown) break;
        dot(lerp(a.x, b.x, u), lerp(a.y, b.y, u) - Math.min(room * 0.6, long * 0.22) * 4 * u * (1 - u) * (1 - e), R * 0.08, 0);
      }
    }
    g.globalAlpha = 1;
    for (let i = 0; i <= Math.floor(reached + 0.02); i++) { const p = spot(i), fresh = clamp((reached - i) * 3 + 0.4); dot(p.x, p.y, lerp(R * 0.15, R * 0.24, lift(i)) * fresh, 1); }

    // The ball. Before the first word he waits above it; after the last one he jumps on the chart.
    const from = Math.floor(at), u = at - from;
    const stand = (i: number): Point => {
      if (i < 0) return { x: landing[0]!.x - R * 5, y: landing[0]!.y - R * 0.95 };
      if (i >= N) { const p = spot(N - 1); return { x: p.x, y: p.y - R - 4 }; }
      return { x: landing[i]!.x, y: landing[i]!.y - R * 0.95 };
    };
    const a = stand(from), b = stand(Math.min(N, from + 1));
    const far = Math.hypot(b.x - a.x, b.y - a.y), high = from + 1 >= N ? R * 3 : Math.min(room * 1.15, R * 1.2 + far * 0.12);
    const x = lerp(a.x, b.x, u), y = lerp(a.y, b.y, u) - high * 4 * u * (1 - u);
    const squash = u === 0 ? Math.sin(t * 3) * 0.02 : (0.5 - Math.abs(u - 0.5) < 0.09 ? 0.14 : -0.07);
    const enter = at < 0 ? clamp(at + 1 + 0.001 + (seenFor(t) > 0.2 ? 1 : 0)) : 1;
    if (enter > 0) paintBall(g, x, y, R * enter, roll, squash, Math.sign(b.x - a.x) * Math.min(1, u * 4, (1 - u) * 4));
  }
  let first = 0;
  const seenFor = (t: number) => t - (first ||= t);

  onSight(([e]) => { seen = e!.isIntersecting; wake(); }).observe(stage);
  document.addEventListener('visibilitychange', wake, { signal: here });
}
