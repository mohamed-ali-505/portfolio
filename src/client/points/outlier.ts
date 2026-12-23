// Point 3: one point sits far from the others. Dragged, or moved with the arrow keys, it finds its place in the line.
import { found, find } from '../missing';
import { animate, clamp, easeInOut, here, lerp } from '../util';

const START = { x: 70, y: 14 }, W = 320, H = 130;
export function start() {
  const box = document.querySelector<HTMLElement>('.outlier')!, point = box.querySelector('button')!, status = box.querySelector('[role=status]')!;
  const [hx, hy] = box.dataset.home!.split(' ').map(Number) as [number, number];
  let at = { ...START }, held = false, done = found.includes('outlier');
  const put = () => { point.style.left = `${(at.x / W) * 100}%`; point.style.top = `${(at.y / H) * 100}%`; };
  const settle = () => { box.classList.toggle('found', done); if (done) at = { x: hx, y: hy }; point.tabIndex = done ? -1 : 0; put(); };
  settle();
  if (done || box.dataset.ready) return;
  box.dataset.ready = '';
  const far = () => Math.hypot(at.x - hx, at.y - hy);
  async function check() {
    if (done || far() > 17) return;
    done = true; held = false;
    const from = { ...at };
    await animate(260, (t) => { const e = easeInOut(t); at = { x: lerp(from.x, hx, e), y: lerp(from.y, hy, e) }; put(); });
    settle();
    const r = point.getBoundingClientRect();
    find('outlier', { x: r.left + r.width / 2, y: r.top + r.height / 2 });
  }
  const move = (x: number, y: number) => { at = { x: clamp(x, 0, W), y: clamp(y, -10, H + 10) }; put(); };
  point.addEventListener('pointerdown', (e) => { if (done || e.button) return; held = true; point.setPointerCapture(e.pointerId); });
  point.addEventListener('pointermove', (e) => { if (!held) return; const r = box.getBoundingClientRect(); move(((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H); });
  for (const end of ['pointerup', 'pointercancel']) point.addEventListener(end, () => { if (held) { held = false; check(); } });
  point.addEventListener('keydown', (e) => {
    const step = { ArrowLeft: [-9, 0], ArrowRight: [9, 0], ArrowUp: [0, -9], ArrowDown: [0, 9] }[e.key];
    if (!step || done) return;
    e.preventDefault();
    const before = far();
    move(at.x + step[0]!, at.y + step[1]!);
    status.textContent = far() < before ? 'Closer.' : 'Further away.';
    check();
  });
  addEventListener('points', () => { if (!done && found.includes('outlier')) { done = true; settle(); } }, { signal: here }); // filled from the menu
  addEventListener('points-again', () => { done = false; at = { ...START }; settle(); });
}
