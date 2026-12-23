// The questions near Dot on the first screen. The answers are fixed lines from content/dot.yaml.
import { dotLines, here } from './util';

export function startAsk() {
  const box = document.querySelector<HTMLElement>('.ask');
  if (!box) return;
  const buttons = [...box.querySelectorAll<HTMLButtonElement>('button')], more = box.querySelector('.more')!, aloud = box.querySelector('[aria-live]')!;
  let last = '';
  const show = () => buttons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.answer === last)));
  buttons.forEach((b) => b.addEventListener('click', () => {
    last = b.dataset.answer!;
    more.replaceChildren();
    aloud.textContent = dotLines[last]!;
    show();
    const asked = last;
    dispatchEvent(new CustomEvent('ask-dot', { detail: last }));
    addEventListener('dot-said', () => { // after the answer, one way to go on
      if (last !== asked) return;
      more.replaceChildren(Object.assign(document.createElement('a'), { href: b.dataset.link, textContent: `${b.dataset.text} →` }));
      more.animate([{ opacity: 0 }, { opacity: 1 }], 300);
    }, { once: true, signal: here });
  }));
}
