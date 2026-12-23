// The path of the milestones: it leaves the chart, runs down through them as the page scrolls, and a small Dot rolls along it.
import { fit, paintBall } from './dots';
import { clamp, here, onSight, onSize, still } from './util';

type Point = { x: number; y: number };

export function startJourney(root: HTMLElement, chartEnd: () => (Point & { right: number }) | null) {
  if (still) return;
  const canvas = document.createElement('canvas'), svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), g = canvas.getContext('2d')!;
  const guide = document.createElementNS(svg.namespaceURI, 'path') as SVGPathElement; // only measured, never shown
  canvas.setAttribute('aria-hidden', 'true');
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('path');
  root.prepend(svg); root.append(canvas);
  const milestones = [...root.querySelectorAll<HTMLElement>('ol > li')], cards = root.querySelector<HTMLElement>('.certificates'), languages = root.querySelector<HTMLElement>('.languages')!;
  root.classList.add('moving');

  const GAP = 13; // from dot to dot
  let dots: { x: number; y: number; at: SVGCircleElement }[] = [], nodes: number[] = [], drawn = 0, R = 20;

  function measure() {
    const box = root.getBoundingClientRect(), W = box.width, small = matchMedia('(max-width: 60rem)').matches;
    R = small ? 15 : 21;
    // offset sizes: the words are still moving while this is measured
    const place = (e: HTMLElement) => { let x = 0, y = 0; for (let n: HTMLElement | null = e; n && n !== root; n = n.offsetParent as HTMLElement | null) { x += n.offsetLeft; y += n.offsetTop; } return { x, y, w: e.offsetWidth, h: e.offsetHeight }; };
    const marks = milestones.map((li, i) => { const r = place(li.querySelector('.node')!); return { x: r.x + r.w / 2 + (small ? 0 : (i % 2 ? -1 : 1) * 2.5 * parseFloat(getComputedStyle(document.documentElement).fontSize)), y: r.y + r.h / 2 }; });
    const end = chartEnd(), first = marks[0] ?? { x: W / 2, y: 0 }, rail = first.x;
    const points: Point[] = [];
    if (end) {
      // Out of the last point of the chart, around its last column and down.
      const side = small ? W + 3 : Math.min(W + 24, end.right + 46);
      points.push({ x: end.x, y: end.y }, { x: side, y: end.y + (small ? 60 : 110) }, { x: side, y: small ? 0 : -30 });
    } else points.push({ x: first.x, y: 0 });
    points.push(...marks);
    if (cards) { const c = place(cards); points.push(small ? { x: rail, y: c.y - 10 } : { x: W / 2 - 150, y: c.y + 16 }, { x: small ? rail : W / 2, y: c.y + c.h * 0.6 }); }
    const l = place(languages);
    points.push(small ? { x: rail, y: l.y + l.h * 0.62 } : { x: W / 2, y: l.y + l.h * 0.42 });
    guide.setAttribute('d', points.map((p, i) => { if (!i) return `M${p.x} ${p.y}`; const b = points[i - 1]!, m = (b.y + p.y) / 2; return i === 1 && end ? `C${p.x} ${b.y} ${p.x} ${b.y} ${p.x} ${p.y}` : `C${b.x} ${m} ${p.x} ${m} ${p.x} ${p.y}`; }).join(''));
    const count = Math.floor(guide.getTotalLength() / GAP);
    dots = Array.from({ length: count + 1 }, (_, i) => {
      const p = guide.getPointAtLength(i * GAP), at = document.createElementNS(svg.namespaceURI, 'circle') as SVGCircleElement;
      at.setAttribute('cx', p.x.toFixed(1)); at.setAttribute('cy', p.y.toFixed(1)); at.setAttribute('r', '2.6'); at.setAttribute('fill', i % 3 ? 'var(--dot-light)' : 'var(--dot)');
      at.style.display = 'none';
      return { x: p.x, y: p.y, at };
    });
    svg.replaceChildren(...dots.map((d) => d.at));
    nodes = marks.map((m) => m.y);
    drawn = 0;
  }

  // Where he should be: a little below the middle of the screen. He leaves the chart when it lets go, and catches up quickly.
  function goal() {
    if (!dots.length) return 0;
    const top = root.getBoundingClientRect().top, start = dots[0]!.y, gone = innerHeight - top; // scrolled since the chart came to rest
    if (start < 0 && gone <= 0) return 0;
    const line = innerHeight * 0.6 - top, y = start < 0 ? Math.min(line, start + gone * 2.6) : line;
    let lo = 0, hi = dots.length - 1;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (dots[mid]!.y < y) lo = mid + 1; else hi = mid; }
    return lo;
  }

  let at = 0, turn = 0, seen = false, running = false, last = 0;
  function frame(now: number) {
    const dt = clamp((now - last) / 1000, 0, 0.05), to = goal(), before = at; // the first frame can be stamped before wake()
    last = now;
    at += (to - at) * Math.min(1, dt * 6);
    if (Math.abs(to - at) < 0.02) at = to;
    const step = ((at - before) * GAP) / R;
    turn += step;
    if (Math.abs(step) < 0.05) turn += (Math.round(turn / (2 * Math.PI)) * 2 * Math.PI - turn) * Math.min(1, dt * 5); // at rest he stands upright
    draw();
    if (seen && !document.hidden) requestAnimationFrame(frame); else running = false;
  }
  function draw() {
    if (!dots.length) return;
    const n = at > 0.05 ? Math.floor(at) + 1 : 0;
    while (drawn < n) dots[drawn++]!.at.style.display = '';
    while (drawn > n) dots[--drawn]!.at.style.display = 'none';
    const i = Math.min(dots.length - 2, Math.floor(at)), a = dots[i]!, b = dots[i + 1]!, u = at - i, x = a.x + (b.x - a.x) * u, y = a.y + (b.y - a.y) * u;
    milestones.forEach((li, k) => li.classList.toggle('on', y > nodes[k]! - 12));
    languages.classList.toggle('on', at > dots.length - 1 - 230 / GAP);
    const { w, h } = fit(canvas, g);
    canvas.style.transform = `translate(${x - w / 2}px, ${y - h / 2}px)`;
    const size = R * clamp(at / 4);
    if (size < 1) return;
    g.translate(w / 2, h / 2);
    g.rotate(turn);
    paintBall(g, 0, 0, size, 0);
  }
  const wake = () => { if (!running && seen) { running = true; last = performance.now(); requestAnimationFrame(frame); } };

  onSize(() => { measure(); at = Math.min(at, dots.length - 1); draw(); wake(); }).observe(root);
  onSight(([e]) => { seen = e!.isIntersecting; wake(); }, { rootMargin: '100% 0px 20%' }).observe(root); // the path also crosses the chart above
  document.addEventListener('visibilitychange', wake, { signal: here });
  if (cards) { const open = onSight(([e]) => { if (e!.isIntersecting) { cards.classList.add('open'); open.disconnect(); } }, { rootMargin: '0px 0px -30%' }); open.observe(cards.querySelector('ul')!); }
}
