// One living picture made of dots: it gathers when it comes into view, breathes, and makes room for the pointer.
import { fit, loadPicture, paintPicture, smooth } from './dots';
import { here, onSight, onSize, still } from './util';

const AIR = 0.35; // extra canvas around the picture for flying dots, as a part of its size
export async function startPicture(root: HTMLElement) {
  const img = root.querySelector('img')!, signal = here;
  const picture = await loadPicture(img.src);
  if (signal.aborted) return;
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  root.append(canvas);
  root.classList.add('drawn');
  const g = canvas.getContext('2d')!, mouse = { x: 0, y: 0, on: 0 };
  let wanted = 0, grown = still ? 1 : 0, seen = false, running = false, last = 0;
  function frame(now: number) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    grown = Math.min(1, grown + dt / 1.5);
    mouse.on += (wanted - mouse.on) * 0.12;
    const { w, h } = fit(canvas, g), inner = 1 + 2 * AIR;
    paintPicture(g, picture, { x: w / 2, y: h / 2, w: w / inner, h: h / inner }, { w, h }, now / 1000, { loose: 1 - smooth(grown), mouse });
    if (seen && !document.hidden && !still) requestAnimationFrame(frame); else running = false;
  }
  const wake = () => { if (!running && seen) { running = true; last = performance.now(); requestAnimationFrame(frame); } };
  root.addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse') return; const r = canvas.getBoundingClientRect(); mouse.x = e.clientX - r.left; mouse.y = e.clientY - r.top; wanted = 1; });
  root.addEventListener('pointerleave', () => { wanted = 0; });
  onSight(([e]) => { seen = e!.isIntersecting; wake(); }).observe(root);
  onSize(wake).observe(root);
  document.addEventListener('visibilitychange', wake, { signal });
}
