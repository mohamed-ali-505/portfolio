import type { Guide } from './guide';
import { startPages } from './pages';
import { clamp, here, idea, mouseAt, onPage, onSize, sfx, small, speak, still } from './util';

const root = document.documentElement;
if (idea('softPages')) startPages();
if (idea('visitAsData')) import('./track').catch(() => {}); // the path of this visit, in memory only

// A link for one company knows its name before anything is said: see company.ts.
let named = new URLSearchParams(location.search).has('for');
try { named ||= !!sessionStorage.getItem('company'); } catch { /* private mode */ }
const greeted = named && idea('companyLink') ? import('./company').catch(() => {}) : Promise.resolve();

// The text comes first. Three.js and Dot load when they are needed: after the opening has started, or after the first paint of a page without it.
let guide: Guide | null = null, loading: Promise<Guide | null> | undefined;
const loadGuide = () => (loading ??= greeted.then(() => import('./guide')).then((m) => m.createGuide()).catch(() => null) // offline or blocked: the still pictures stay
  .then((g) => { guide = g; if (!g) { root.classList.add('no-dot'); return g; } if (idea('dotsThatDraw')) import('./draw').then((m) => onPage(() => m.startDrawing(g))); if (idea('missingPoints')) import('./missing').then((m) => m.startMissing(g)); if (idea('showroom')) onPage(() => { if (document.querySelector('[data-showroom]')) import('./showroom').then((m) => m.startShowroom(g)); }); if ((idea('sleep') || idea('shapes') || idea('pastimes')) && !still) import('./idle').then((m) => m.startIdle(g)); return g; }));
addEventListener('ask-dot', (e) => { const id = (e as CustomEvent<string>).detail; if (guide) guide.answer(id); else speak(document.querySelector('.hero-dot p')!, id); });
const follow = () => { loadGuide().then((g) => g?.start()); };

if (root.classList.contains('intro')) greeted.then(() => import('./intro')).then((m) => m.runIntro(loadGuide), () => { root.classList.remove('intro'); follow(); });
else if (!small) requestAnimationFrame(() => setTimeout(follow, 50));
else { // a phone finishes the page first; a touch or a scroll brings him at once
  const soon = () => setTimeout(follow, 600), now = ['scroll', 'pointerdown', 'keydown'];
  now.forEach((e) => addEventListener(e, follow, { passive: true, once: true }));
  if (document.readyState === 'complete') soon(); else addEventListener('load', soon);
}

// He welcomes the visitor by himself. After eight quiet seconds he says that the page can scroll.
onPage(() => {
  const hero = document.querySelector<HTMLElement>('.hero-dot p');
  if (!hero) return;
  let quiet = 0;
  const say = () => {
    if (root.classList.contains('intro') || document.hidden || guide?.dot.changed || hero.dataset.own?.startsWith('ask-') || document.querySelector('dialog[open], .drawn-dots') || scrollY > innerHeight * 0.4 || !hero.classList.contains('said')) return restart();
    hero.dataset.own = 'hero-idle';
    events.forEach((e) => removeEventListener(e, restart));
    guide?.note('hero-idle');
    speak(hero, 'hero-idle', (on) => guide?.talk(on));
  };
  const restart = () => { clearTimeout(quiet); quiet = window.setTimeout(say, 8000); };
  const events = ['scroll', 'pointermove', 'pointerdown', 'keydown', 'intro-done', 'dot-said'];
  events.forEach((e) => addEventListener(e, restart, { passive: true, signal: here }));
  here.addEventListener('abort', () => clearTimeout(quiet));
  restart();
});
// Whoever stays hears a joke after 40 silent seconds, wherever he sits. They take turns, the one about scrolling only on the first screen.
let scrolled = 0;
addEventListener('scroll', () => { scrolled = performance.now(); }, { passive: true });
setInterval(() => {
  const g = guide, p = g?.seat?.querySelector('p');
  if (!g || !p || g.silence < 40 || performance.now() - scrolled < 3000 || document.hidden || g.dot.changed || g.dot.away || p.dataset.own?.startsWith('ask-') || root.classList.contains('intro') || document.querySelector('dialog[open], :popover-open, .drawn-dots, [data-showroom]')) return;
  g.remark(3, ...(g.seat!.classList.contains('hero-dot') ? ['hero-idle'] : []), 'idle-2', 'idle-3', 'idle-4', 'idle-5', 'idle-6');
}, 1000);

// Large screens with a mouse or trackpad scroll a little softer and heavier. Phones, tablets and reduced motion keep the native scrolling and never load this.
if (!still && matchMedia('(hover: hover) and (pointer: fine) and (min-width: 60rem)').matches) import('./scroll');

// Small sounds under the pointer: buttons, links, projects and cards.
const things = 'a, button, #work li, .certificates li';
let over: Element | null = null;
addEventListener('pointerover', (e) => {
  const now = e.pointerType === 'mouse' ? (e.target as Element).closest?.(things) ?? null : null;
  if (now && now !== over) sfx('hover');
  over = now;
}, { passive: true });
addEventListener('click', (e) => { if ((e.target as Element).closest?.(things) && !(e.target as Element).closest('.run')) sfx('press'); }, { passive: true, capture: true });

// The header floats over the page. A line of Dot's fades out before it slides under the header.
onPage(() => {
  const header = document.querySelector('body > header')!, spoken = [...document.querySelectorAll<HTMLElement>('main .dot-seat p')];
  const clearHeader = () => {
    const h = header.getBoundingClientRect();
    for (const p of spoken) {
      const r = p.getBoundingClientRect();
      const near = r.bottom > 0 && r.left < h.right + 8 && r.right > h.left - 8;
      const seen = near ? clamp((r.top - h.bottom - 4) / 36) : 1;
      p.style.opacity = seen < 1 ? String(seen) : '';
    }
  };
  addEventListener('scroll', clearHeader, { passive: true, signal: here });
  onSize(clearHeader).observe(document.body);
  spoken.forEach((p) => onSize(clearHeader).observe(p)); // a longer line can reach the header
});

// Hold D, or the button in the menu: the page as raw data. The code comes with the first use: see data-view.ts.
if (idea('dataView')) {
  let held = false, told = false; // told: in this look at the data
  const say = () => {
    if (told) return true;
    if (!guide?.seat || guide.flying) return false;
    guide.remark(0.4, 'data-1', 'data-2');
    told = true;
    return true;
  };
  const show = (by: 'key' | 'button', from: { x: number; y: number }) => import('./data-view').then((m) => { if (by === 'button' || held) m.show(by, from, say); }).catch(() => { /* offline: the page stays the page */ });
  addEventListener('keydown', (e) => {
    if (e.repeat || !(e.code === 'KeyD' || /^d$/i.test(e.key)) || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || root.classList.contains('intro') || (e.target as Element).closest?.('input, textarea, select, [contenteditable]')) return;
    held = true; told = false;
    show('key', mouseAt.under ? { x: mouseAt.x, y: mouseAt.y } : { x: innerWidth / 2, y: innerHeight / 2 });
  });
  for (const e of ['keyup', 'blur']) addEventListener(e, () => { held = false; });
  document.addEventListener('click', (e) => {
    const button = (e.target as Element).closest('[data-view]');
    if (!button) return;
    const r = button.getBoundingClientRect();
    document.getElementById('menu')!.hidePopover();
    told = false;
    show('button', { x: r.left + r.width / 2, y: r.top + r.height / 2 });
  });
}

// Small remarks.
let leftAt = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) leftAt = performance.now();
  else if (leftAt && performance.now() - leftAt > 10_000) guide?.remark(1, 'back-1');
});
if (idea('remarks')) {
  document.addEventListener('copy', () => { if (!(document.activeElement instanceof HTMLInputElement)) guide?.remark(1, 'copy-1'); });
  if (new Date().getHours() < 5) setTimeout(() => { if (!guide?.talking) guide?.aside('night-1'); }, 45_000);
}
document.addEventListener('click', (e) => { if ((e.target as Element).closest('a[download]')) guide?.aside('cv-1'); });
