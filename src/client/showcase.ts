// Turns the pages of a project window. The bar inside the active marker is the clock: when it is full, the next page comes.
import { burst, clamp, here, hover, onSight, still } from './util';

export function startShowcase(root: HTMLElement, index: number) {
  const deep = root.querySelector<HTMLElement>('.deep')!, frame = root.querySelector<HTMLElement>('.window')!, box = root.querySelector<HTMLElement>('.pages')!;
  const pages = [...box.querySelectorAll('img')], marks = [...root.querySelectorAll<HTMLElement>('[data-page]')], pause = root.querySelector<HTMLElement>('[data-pause]');
  const count = pages.length;
  let at = 0, wanted = 0, paused = false, over = false, focused = false, seen = false, ready = false;
  const near = (i: number) => pages[(i + count) % count]!.classList.add('near'); // from now on the browser may load it
  near(0);
  root.classList.add('live');

  async function go(to: number, way: number) {
    to = (to + count) % count;
    if (to === wanted) return;
    wanted = to;
    near(to);
    await pages[to]!.decode().catch(() => {}); // never an empty page
    if (wanted !== to || at === to) return;
    root.style.setProperty('--way', String(way));
    pages.forEach((p, i) => p.classList.toggle('gone', i === at));
    void box.offsetWidth; // the new page starts from the correct side
    pages[at]!.classList.remove('on');
    pages[to]!.classList.add('on');
    marks[at]!.removeAttribute('aria-current');
    marks[to]!.setAttribute('aria-current', 'true');
    at = to;
    if (seen) near(to + 1);
  }

  // The clock stops while the visitor looks closely, has paused it, or cannot see it.
  const clock = () => root.style.setProperty('--play', !ready || paused || over || focused || !seen || document.hidden ? 'paused' : 'running');
  if (count > 1) {
    root.addEventListener('animationend', (e) => { if (e.animationName.includes('turn')) go(at + 1, 1); });
    root.addEventListener('click', (e) => {
      const button = (e.target as Element).closest<HTMLElement>('button');
      if (button?.dataset.page) { const to = Number(button.dataset.page); go(to, Math.sign(to - at) || 1); }
      if (button && button === pause) { paused = !paused; pause.setAttribute('aria-label', paused ? 'Play' : 'Pause'); clock(); }
    });
    root.addEventListener('focusin', (e) => { focused = (e.target as Element).matches(':focus-visible'); clock(); });
    root.addEventListener('focusout', () => { focused = false; clock(); });
    document.addEventListener('visibilitychange', clock, { signal: here });
    clock();
    if (!still) root.classList.add('auto');
    onSight(([e]) => {
      seen = e!.intersectionRatio > 0.45;
      if (seen) near(at + 1);
      // The windows on one page do not turn at the same moment.
      if (seen && !ready) setTimeout(() => { ready = true; clock(); }, (index % 3) * 1300);
      clock();
    }, { threshold: [0, 0.46] }).observe(frame);

    // Swipe, or drag with the mouse. A drag is not a click on the link.
    let from: number | null = null, dragged = false;
    box.addEventListener('pointerdown', (e) => { if (!e.button) { from = e.clientX; dragged = false; } });
    addEventListener('pointermove', (e) => {
      if (e.pointerType === 'mouse' && !e.buttons) from = null; // let go where the page did not see it
      if (from === null || Math.abs(e.clientX - from) < 34) return;
      go(at + (e.clientX < from ? 1 : -1), e.clientX < from ? 1 : -1);
      from = null; dragged = true;
    }, { signal: here });
    const end = () => { from = null; };
    addEventListener('pointerup', end, { signal: here }); addEventListener('pointercancel', end, { signal: here });
    frame.addEventListener('click', (e) => { if (dragged) { e.preventDefault(); dragged = false; } });
    frame.addEventListener('dragstart', (e) => e.preventDefault());
  }

  deep.addEventListener('animationend', () => deep.classList.remove('apart'));
  const apart = () => { if (over && !burst(root.dataset.project, () => deep.classList.add('apart'))) setTimeout(apart, 200); };
  hover(root, (on) => {
    over = on; clock();
    if (on) setTimeout(apart, 110); // not when it only passes
    else { root.style.setProperty('--rx', '0deg'); root.style.setProperty('--ry', '0deg'); }
  });
  if (still) return;
  root.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    const r = root.getBoundingClientRect();
    root.style.setProperty('--ry', `${(clamp((e.clientX - r.left) / r.width) - 0.5) * 8}deg`);
    root.style.setProperty('--rx', `${(0.5 - clamp((e.clientY - r.top) / r.height)) * 6}deg`);
  });
  // It rises into place the first time it is seen.
  if (root.getBoundingClientRect().top < innerHeight) return;
  root.classList.add('waiting');
  const rise = onSight(([e]) => { if (e!.isIntersecting) { root.classList.remove('waiting'); rise.disconnect(); } }, { rootMargin: '0px 0px -12% 0px' });
  rise.observe(deep);
}
