// Point 1: the ladybug from the Test scene has escaped. Now and then it walks along the edge between two sections. Catch it.
import { found, find } from '../missing';
import { animate, here, still, wait } from '../util';

const legs = [-1, 1].flatMap((s) => [-12, 0, 12].map((y) => `<path class="leg" d="M0 ${y}q${s * 14} ${y * 0.5 - 6} ${s * 24} ${y * 0.9 + 4}"/>`)).join('');
const drawing = `<svg viewBox="-34 -40 68 74" aria-hidden="true">${legs}<path d="M-7-22q-4-12-12-14M7-22q4-12 12-14"/><ellipse rx="16" ry="21" fill="#b8432a"/><path d="M0-16v36" style="stroke:#17120f;stroke-width:2.5"/><circle cy="-20" r="9.5" fill="#17120f"/><g fill="#17120f"><circle cx="-7" cy="-6" r="3"/><circle cx="7" cy="-6" r="3"/><circle cx="-6" cy="7" r="3"/><circle cx="6" cy="7" r="3"/></g></svg>`;

let out: AbortSignal | undefined; // the page it walks on
export async function start() {
  const signal = here;
  if (out === signal || found.includes('bug')) return;
  out = signal;
  const label = document.getElementById('points-status')!.dataset.bug!;
  const edges = [...document.querySelectorAll<HTMLElement>('main > section')].slice(1);
  let first = true;
  while (!signal.aborted && !found.includes('bug')) {
    await wait(first ? 9000 : 14_000); first = false;
    // An edge in the middle of the screen. When there is none it comes a little later.
    let edge: HTMLElement | undefined;
    while (!signal.aborted && !(edge = edges.find((s) => { const y = s.getBoundingClientRect().top; return y > innerHeight * 0.18 && y < innerHeight * 0.86; }))) await wait(700);
    if (signal.aborted || !edge || document.hidden) continue;
    await walk(edge, label, signal);
  }
  if (out === signal) out = undefined;
}

async function walk(edge: HTMLElement, label: string, signal: AbortSignal) {
  const bug = document.createElement('button'), back = Math.random() < 0.5, wide = document.documentElement.clientWidth;
  bug.type = 'button'; bug.className = `bug walks${back ? ' back' : ''}`; bug.setAttribute('aria-label', label); bug.innerHTML = drawing;
  const y = edge.getBoundingClientRect().top + scrollY;
  edge.before(bug);
  const base = bug.offsetParent ? bug.offsetParent.getBoundingClientRect().top + scrollY : 0;
  bug.style.top = `${y - base}px`;
  let caught = false, x = back ? wide + 30 : -30, last = performance.now(), rest = 0;
  bug.addEventListener('click', () => { caught = true; });
  await animate(still ? 9000 : 90_000, () => {
    const now = performance.now(), t = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (caught || signal.aborted) return false;
    if (still) { x = wide * 0.7; bug.classList.remove('walks'); }
    else {
      // It stops when a pointer or the keyboard comes to it, and sometimes to think.
      if (rest <= 0 && Math.random() < t * 0.12) rest = 0.6 + Math.random() * 1.6;
      rest -= t;
      const stops = rest > 0 || bug.matches(':hover, :focus-visible');
      bug.classList.toggle('walks', !stops);
      if (!stops) x += (back ? -1 : 1) * 52 * t;
    }
    // Never wider than the page: at the edges it comes out from behind the side.
    bug.style.left = `${x}px`;
    bug.style.clipPath = `inset(-10px ${Math.max(0, x + 22 - wide)}px -10px ${Math.max(0, 22 - x)}px)`;
    bug.style.translate = `${Math.min(0, wide - x - 22)}px 0`;
    if (x < -31 || x > wide + 31) return false;
  });
  const r = bug.getBoundingClientRect();
  if (caught) {
    find('bug', { x: r.left + r.width / 2, y: r.top + r.height / 2 });
    await bug.animate([{ scale: 1 }, { scale: 1.25, offset: 0.3 }, { scale: 0 }], still ? 1 : 420).finished;
  }
  bug.remove();
}
