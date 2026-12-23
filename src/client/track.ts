// What the visitor does, for "your visit as data": kept in memory only, never stored and never sent. visit.ts makes the picture.
export type Point = [t: number, x: number, down: number, place: string]; // ms, across the screen 0..1, down the place 0..1
export const visit = { path: [] as Point[], stay: {} as Record<string, number>, looked: {} as Record<string, number>, time: 0 };

const MOST = 800; // points. When they are too many, every second one goes and new ones come half as often
let gap = 100, at = 0, last = performance.now(), moved = false, x = innerWidth / 2, y = innerHeight / 2;
/** A section of the first page, or a whole other page. */
const under = (px: number, py: number) => { const home = location.pathname === '/', e = document.elementFromPoint(px, py)?.closest(home ? 'main > *' : 'main'); return e && { e, name: home ? e.id : location.pathname }; };

function mark() {
  const now = performance.now();
  moved = true;
  if (now - at < gap) return;
  at = now; moved = false;
  const place = under(x, y);
  if (!place) return;
  const r = place.e.getBoundingClientRect();
  visit.path.push([visit.time + now - last, x / innerWidth, (y - r.top) / r.height, place.name]);
  if (visit.path.length > MOST) { visit.path = visit.path.filter((_, i) => i % 2); gap *= 2; }
}
const point = (e: PointerEvent) => { x = e.clientX; y = e.clientY; mark(); };
addEventListener('pointermove', point, { passive: true });
addEventListener('pointerdown', point, { passive: true });
addEventListener('scroll', mark, { passive: true });

setInterval(() => {
  const now = performance.now(), ms = Math.min(2000, now - last); // a computer that slept adds nothing
  last = now;
  if (document.hidden) return;
  visit.time += ms;
  if (moved) mark();
  const place = under(innerWidth / 2, innerHeight / 2);
  if (!place) return;
  visit.stay[place.name] = (visit.stay[place.name] ?? 0) + ms;
  const project = place.name.split('/')[2] ?? place.e.querySelector<HTMLElement>('.live .track > [data-project]:not([inert])')?.dataset.project;
  if (project) visit.looked[project] = (visit.looked[project] ?? 0) + ms;
}, 1000);
