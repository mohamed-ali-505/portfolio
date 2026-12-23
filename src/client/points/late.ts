// Point 2: one chair in the calendar of the no-show project is empty. Who stays for fifteen seconds sees the patient arrive, with the point.
import { found, find } from '../missing';
import { animate, easeInOut, here, onSight, still } from '../util';

export function start() {
  const late = document.querySelector<SVGGElement>('[data-late]')!, gift = late.querySelector<SVGElement>('[data-gift]')!, signal = here;
  const sit = (o: number, x = 0, y = 0) => { late.setAttribute('opacity', String(o)); late.setAttribute('transform', `translate(${x} ${y})`); };
  gift.style.opacity = '';
  if (found.includes('late')) { gift.style.opacity = '0'; return sit(1); }
  sit(0);
  let seen = false, stayed = 0;
  onSight(([e]) => { seen = !!e!.isIntersecting; }, { threshold: 0.6 }).observe(late.ownerSVGElement!);
  const clock = setInterval(async () => {
    if (signal.aborted || found.includes('late')) return clearInterval(clock);
    if (!seen || document.hidden || ++stayed < 15) return;
    clearInterval(clock);
    await animate(still ? 600 : 3400, (t) => { if (signal.aborted) return false; if (still) sit(t); else sit(Math.min(1, t * 8), -300 * (1 - easeInOut(t)), -Math.abs(Math.sin(t * 22)) * 5 * (1 - t)); });
    if (signal.aborted) return;
    const r = gift.getBoundingClientRect();
    gift.style.opacity = '0';
    find('late', { x: r.left + r.width / 2, y: r.top + r.height / 2 });
  }, 1000);
  signal.addEventListener('abort', () => clearInterval(clock));
}
