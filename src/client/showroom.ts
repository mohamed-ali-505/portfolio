// The page /dot/: every button shows one thing that Dot does. The arrow keys go through all of them.
import type { Guide } from './guide';
import { animate, clamp, here, still, wait } from './util';

const SHAPES = ['pie', 'cup', 'pharaoh', 'planet', 'disco', 'football', 'duck'];

export function startShowroom(guide: Guide) {
  const signal = here, dot = guide.dot, find = (s: string) => document.querySelector<HTMLElement>(`[data-showroom] ${s}`)!;
  const buttons = [...document.querySelectorAll<HTMLButtonElement>('[data-do]')];
  let at = -1, turn = 0;
  const stop = () => { dot.pastime(''); dot.sleep(false); dot.lift(null); };
  const acts: Record<string, (mine: () => boolean) => unknown> = {
    jump: () => dot.hop(),
    high: async (mine) => { for (let i = 0; i < 6 && mine(); i++) { dot.hop(); await wait(90); } },
    fall: async (mine) => { for (let i = 0; i < 15 && mine(); i++) { dot.hop(); await wait(90); } },
    glasses: async (mine) => { dot.lift(true); await wait(2600); if (mine()) dot.lift(null); },
    apart: (mine) => (still ? null : animate(2600, (t) => { if (!mine()) { dot.gather(1); return false; } dot.gather(t < 0.3 ? 1 - t / 0.3 : clamp((t - 0.45) / 0.5)); })),
    talk: () => guide.aside('click-1'),
    book: () => dot.pastime('book'),
    laptop: () => dot.pastime('laptop'),
    sleep: () => dot.sleep(true),
    morse: async (mine) => (await import('./points/signal')).word(guide, mine),
    portrait: async () => (await import('./points/portrait')).showPortrait(guide),
  };
  async function show(i: number) {
    at = (i + buttons.length) % buttons.length;
    const button = buttons[at]!, id = button.dataset.do!, id2 = ++turn, mine = () => id2 === turn && !signal.aborted;
    buttons.forEach((b) => b.setAttribute('aria-pressed', String(b === button)));
    find('[data-name]').textContent = button.textContent; find('.about [data-how]').textContent = button.dataset.how!;
    find('[data-count]').textContent = `${at + 1}/${buttons.length}`;
    stop();
    if (guide.passing && guide.seat) guide.sit(guide.seat); // the ball is back at once
    for (let n = 0; n < 30 && guide.flying && mine(); n++) await wait(100);
    if (!mine()) return;
    if (id === 'football' && guide.canvas.dataset.shape === id) return void guide.pass();
    if (SHAPES.includes(id)) return void dot.show(id);
    await dot.himself();
    if (mine()) await Promise.resolve(acts[id]?.(mine)).catch(() => { /* offline: he stays as he is */ });
  }
  buttons.forEach((b, i) => b.addEventListener('click', () => show(i)));
  document.querySelectorAll<HTMLElement>('[data-showroom] [data-step]').forEach((b) => b.addEventListener('click', () => show(at < 0 ? 0 : at + Number(b.dataset.step))));
  document.addEventListener('keydown', (e) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!step || e.metaKey || e.ctrlKey || e.altKey || document.querySelector('dialog[open], :popover-open')) return;
    e.preventDefault(); show(at < 0 ? 0 : at + step);
  }, { signal });
  const clock = setInterval(() => { if (SHAPES.includes(buttons[at]?.dataset.do ?? '')) dot.stay(); }, 1000); // no way back while somebody looks at it
  signal.addEventListener('abort', () => { turn++; clearInterval(clock); stop(); });
}
