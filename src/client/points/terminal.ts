// Point 5: the small terminal at the end of the home page.
import { found, find, finish, hint, restart, won } from '../missing';

export function startTerminal(box: HTMLElement) {
  const log = box.querySelector<HTMLElement>('.log')!, form = box.querySelector('form')!, input = box.querySelector('input')!, past: string[] = [];
  let at = 0, unknown = 0;
  const add = (part: Node) => { log.append(part); while (log.children.length > 40) log.firstElementChild!.remove(); log.scrollTop = log.scrollHeight; };
  const line = (text: string, className = '') => add(Object.assign(document.createElement('p'), { textContent: text, className })); // always plain text
  const answer = (name: string) => { const t = [...box.querySelectorAll<HTMLTemplateElement>('template[data-answer]')].find((x) => x.dataset.answer === name); if (t) add(t.content.cloneNode(true)); return !!t; };

  function run(text: string) {
    const word = text.toLowerCase().replace(/\s+/g, ' ');
    if (word === 'clear') return log.replaceChildren();
    line(`$ ${text}`, 'asked');
    if (word === 'signal') {
      if (found.includes('terminal')) return answer('signal again');
      answer('signal');
      const r = input.getBoundingClientRect();
      return find('terminal', { x: r.left + 40, y: r.top + r.height / 2 });
    }
    if (word === 'hint') { const text = hint(); return text ? line(text) : answer('complete'); }
    if (word === 'portrait' && won()) return finish();
    if (word.startsWith('sudo ') && word !== 'sudo hire mohamed') return answer('sudo');
    if (answer(word)) return;
    const all = box.querySelectorAll<HTMLTemplateElement>('template[data-unknown]');
    add(all[unknown++ % all.length]!.content.cloneNode(true));
  }
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const text = input.value.trim();
    input.value = '';
    if (!text) return;
    past.push(text); at = past.length;
    run(text);
  });
  input.addEventListener('keydown', (e) => { // the last commands, as in every terminal
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
    e.preventDefault();
    at = Math.min(past.length, Math.max(0, at + (e.key === 'ArrowUp' ? -1 : 1)));
    input.value = past[at] ?? '';
  });
}
