// Pages change inside the same document, so Dot, his voice and the sound go on. Without this file (or without JavaScript) every link is a normal link.
import { enterPage, leavePage } from './util';

const key = (u: URL | Location) => u.pathname + u.search;
const clean = (link: Element) => (link.getAttribute('href') ?? link.getAttribute('src'))!;

// Each entry of the history has a number, and the place where the visitor left it.
type Left = { y: number; link?: string };
let left: Record<string, Left> = {}, entry = '', here = key(location), visit = 0;
try { left = { ...JSON.parse(sessionStorage.getItem('left') ?? '{}') }; } catch { /* private mode: only for this page */ }
const mark = () => { entry = history.state?.entry ?? ''; if (!entry) { entry = Math.random().toString(36).slice(2, 9); history.replaceState({ ...history.state, entry }, ''); } };
const note = () => { left[entry] = { ...left[entry], y: scrollY }; };
const jump = (to: number | Element) => {
  if (typeof to === 'number') scrollTo({ top: to, behavior: 'instant' }); else to.scrollIntoView({ behavior: 'instant' });
  dispatchEvent(new Event('jump')); // see scroll.ts
};

const pages = new Map<string, Promise<string>>();
const get = (url: URL) => {
  const k = key(url);
  if (!pages.has(k)) pages.set(k, fetch(k).then((r) => { if (!r.ok) throw Error(k); return r.text(); }).catch((e) => { pages.delete(k); throw e; }));
  return pages.get(k)!;
};

const styles = new Set([...document.querySelectorAll('link[rel=stylesheet]')].map(clean)), scripts = new Set([...document.querySelectorAll('script[type=module]')].map((s) => s.getAttribute('src') ?? s.textContent!));
const loaded = (el: HTMLElement, place: Element) => new Promise((done) => { el.onload = el.onerror = done; place.append(el); });
/** The styles stay when a page is left: they belong to its own parts only. */
const dress = (next: Document) => Promise.all([...next.querySelectorAll('link[rel=stylesheet], head style')].map((s) => {
  const name = s.matches('link') ? clean(s) : s.textContent!;
  if (styles.has(name)) return;
  styles.add(name);
  const copy = document.importNode(s, true) as HTMLElement;
  if (s.matches('link')) return loaded(copy, document.head);
  document.head.append(copy);
}));
/** The scripts of a page run once. After that their parts start again on every page: see onPage() in util.ts. */
async function learn(found: HTMLScriptElement[]) {
  for (const s of found) {
    const name = s.getAttribute('src') ?? s.textContent!;
    if (scripts.has(name)) continue;
    scripts.add(name);
    const copy = Object.assign(document.createElement('script'), { type: 'module' });
    if (s.src) { copy.src = clean(s); await loaded(copy, document.head); } else { copy.textContent = s.textContent; document.head.append(copy); }
  }
}

async function open(url: URL, from: 'link' | 'history', link?: string) {
  const mine = ++visit;
  let next: Document;
  try {
    next = new DOMParser().parseFromString(await get(url), 'text/html');
    if (!next.querySelector('main')) throw Error('not a page of this site');
    if (next.documentElement.dataset.build !== document.documentElement.dataset.build) throw Error('a newer version of the site'); // its scripts would run beside the old ones, and Dot would be there twice
    await dress(next);
  } catch { if (mine === visit) { if (from === 'link') location.assign(url); else location.reload(); } return; }
  if (mine !== visit) return; // a newer wish
  if (from === 'link') {
    left[entry] = { y: scrollY, link };
    history.pushState(null, '', url);
  }
  mark();
  here = key(url);
  leavePage();
  next.querySelectorAll('noscript').forEach((n) => n.remove());
  const found = [...next.querySelectorAll<HTMLScriptElement>('script[type=module]')];
  found.forEach((s) => s.remove());
  document.title = next.title;
  document.querySelector('link[rel=canonical]')?.setAttribute('href', next.querySelector('link[rel=canonical]')?.getAttribute('href') ?? '');
  for (const name of ['name="description"', 'property="og:title"', 'property="og:description"']) document.querySelector(`meta[${name}]`)?.setAttribute('content', next.querySelector(`meta[${name}]`)?.getAttribute('content') ?? '');
  document.body.replaceWith(next.body);
  const place = left[entry], target = url.hash.length > 1 ? document.getElementById(decodeURIComponent(url.hash.slice(1))) : null;
  const arrive = () => { if (from === 'history' && place) jump(place.y); else if (target) jump(target); else jump(0); };
  arrive();
  enterPage();
  arrive(); // the parts have their real height now
  // Keyboard and screen reader go on at the beginning of the new page, or at the link they came from.
  const back = from === 'history' && place?.link ? [...document.querySelectorAll<HTMLElement>('main a')].find((a) => a.getAttribute('href') === place.link && !a.closest('[inert]')) : null;
  const start = back ?? target ?? document.querySelector<HTMLElement>('main h1')!;
  if (!back) start.tabIndex = -1;
  start.focus({ preventScroll: true });
  note();
  await learn(found);
  if (mine === visit && !moved) arrive();
}

let moved = false; // the visitor scrolls: from now on nothing jumps
for (const e of ['wheel', 'touchmove', 'keydown', 'pointerdown']) addEventListener(e, () => { moved = true; }, { passive: true, capture: true });

/** The address of a page of this site that this link opens, or nothing: then the browser does what it always does. */
function pageOf(e: Event) {
  const link = (e.target as Element).closest?.('a');
  if (!link || link.target || link.hasAttribute('download') || link.origin !== location.origin || !(link.pathname === '/' || link.pathname.startsWith('/projects/'))) return null;
  const url = new URL(link.href);
  if (url.searchParams.has('intro')) return null; // the opening needs a fresh page
  return key(url) === key(location) ? null : { url, name: link.getAttribute('href')! };
}

export function startPages() {
  mark();
  history.scrollRestoration = 'manual';
  addEventListener('beforeunload', () => { history.scrollRestoration = 'auto'; note(); try { sessionStorage.setItem('left', JSON.stringify(left)); } catch { /* as above */ } });
  addEventListener('pageshow', () => { history.scrollRestoration = 'manual'; });
  addEventListener('scroll', () => { if (history.state?.entry === entry && key(location) === here) note(); }, { passive: true }); // not the jump of a link to a section, before popstate has come, and not the old page while the next one loads
  // Loaded again: back to the same place, also when the page was still too short for the browser.
  const place = left[entry] && { ...left[entry] }, again = () => { if (place && !moved && !document.documentElement.classList.contains('intro')) jump(place.y); };
  if ((performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined)?.type !== 'navigate') { requestAnimationFrame(again); if (document.readyState !== 'complete') addEventListener('load', () => setTimeout(again)); }
  else note();
  document.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const page = pageOf(e);
    if (!page) return;
    e.preventDefault();
    moved = false;
    open(page.url, 'link', page.name);
  });
  for (const e of ['pointerover', 'focusin', 'touchstart']) document.addEventListener(e, (x) => { const page = pageOf(x); if (page) get(page.url).catch(() => { /* the click tries again */ }); }, { passive: true });
  addEventListener('popstate', () => {
    const known = !!history.state?.entry;
    moved = false;
    if (key(location) !== here) { entry = history.state?.entry ?? ''; open(new URL(location.href), 'history'); return; }
    visit++; // back on this page before another one had come
    mark();
    if (known && left[entry]) jump(left[entry]!.y); // without an entry it is a new link to a section: the browser scrolls
  });
}
