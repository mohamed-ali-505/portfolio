// You against the model: two real appointments, one was missed. The visitor picks, then the model, then the truth. Loads only near the game, with its data.
import data from '../content/play/no-show.json';
import { dotSays, quiet, still, wait } from './util';

type Side = 'a' | 'b';
type Card = [age: string, days: number, before: number, reminder: number, score: number];
type Pair = Record<Side, Card> & { missed: Side };
const ROUNDS = 5;
let deck: Pair[] = []; // no pair comes back before all of them were used

const fill = (text: string, values: Record<string, string | number>) => text.replace(/\{(\w+)\}/g, (_, name) => String(values[name]));
/** Whole numbers, or one more digit when both would look the same. */
const percent = (score: number, other: number) => `${Math.round(score) === Math.round(other) ? score.toFixed(1) : Math.round(score)}%`;

export function startGame(game: HTMLElement) {
  const texts: Record<string, string> = JSON.parse(game.dataset.texts!);
  const find = <T extends HTMLElement>(what: string) => game.querySelector<T>(what)!;
  const status = find('[role=status]'), next = find<HTMLButtonElement>('.next'), label = find('.round'), seat = find('.dot-seat');
  const cards: Record<Side, HTMLElement> = { a: find('[data-side=a]'), b: find('[data-side=b]') }, sides: Side[] = ['a', 'b'];
  let round = 0, open = false, pair: Pair, won = { you: 0, model: 0 };

  function deal() {
    if (!deck.length) deck = (data.pairs as unknown as Pair[]).map((p) => [Math.random(), p] as const).sort((x, y) => x[0] - y[0]).map(([, p]) => p);
    pair = deck.pop()!;
    label.textContent = fill(texts.round!, { n: ++round });
    status.textContent = texts.question!;
    for (const side of sides) {
      const card = cards[side], [age, days, before, reminder, score] = pair[side], write = (name: string, text: string | number) => { card.querySelector(`[data-is=${name}]`)!.textContent = String(text); };
      write('age', age); write('days', days); write('before', before); write('reminder', reminder ? texts.yes! : texts.no!);
      write('score', percent(score, pair[side === 'a' ? 'b' : 'a'][4]));
      card.querySelectorAll('.days circle').forEach((dot, i) => dot.classList.toggle('on', i < days));
      card.classList.remove('you', 'model', 'missed', 'came');
      card.removeAttribute('aria-disabled');
      if (!still) card.animate([{ opacity: 0.4 }, { opacity: 1 }], 320);
    }
    game.classList.remove('told', 'shown');
    open = true;
  }

  async function pick(side: Side) {
    if (!open) return;
    open = false;
    const model: Side = pair.a[4] > pair.b[4] ? 'a' : 'b', other: Side = model === 'a' ? 'b' : 'a', { missed } = pair;
    cards[side].classList.add('you');
    sides.forEach((s) => cards[s].setAttribute('aria-disabled', 'true')); // not "disabled": that would lose the focus
    status.textContent = fill(texts.pick!, { x: side.toUpperCase() });
    await wait(1100);
    cards[model].classList.add('model');
    game.classList.add('told');
    status.textContent = fill(model === side ? texts.same! : texts.other!, { x: model.toUpperCase(), p: percent(pair[model][4], pair[other][4]), q: percent(pair[other][4], pair[model][4]) });
    await wait(2300);
    sides.forEach((s) => cards[s].classList.add(s === missed ? 'missed' : 'came'));
    const right = { you: side === missed, model: model === missed };
    status.textContent = `${fill(texts.missed!, { x: missed.toUpperCase() })} ${right.you ? (right.model ? texts.both : texts.onlyYou) : right.model ? texts.onlyModel : texts.nobody}`;
    for (const who of ['you', 'model'] as const) {
      won[who] += Number(right[who]);
      const score = find(`.score [data-who=${who}]`);
      score.querySelectorAll('i')[round - 1]!.className = right[who] ? 'yes' : 'not';
      score.querySelector('.sr')!.textContent = String(won[who]);
    }
    next.textContent = round < ROUNDS ? texts.next! : texts.last!;
    game.classList.add('shown');
  }

  function end() {
    game.classList.add('done');
    label.textContent = texts.end!;
    status.textContent = find('.final').textContent = fill(texts.score!, won);
    find('.truth').textContent = texts.truth!;
    next.textContent = texts.again!;
    next.focus({ preventScroll: true }); // Safari does not focus a button that is clicked
    dotSays(seat, won.you > won.model ? 'game-win' : won.you < won.model ? 'game-lose' : 'game-draw');
  }

  function again() {
    game.classList.remove('done');
    seat.dataset.away = '';
    dispatchEvent(new Event('dot-seats')); // he goes back to his place beside the picture,
    quiet(seat.querySelector('p')!); // and his sentence goes after him
    find('.truth').textContent = '';
    game.querySelectorAll('.score i').forEach((i) => { i.className = ''; });
    game.querySelectorAll('.score .sr').forEach((s) => { s.textContent = '0'; });
    round = 0; won = { you: 0, model: 0 };
  }

  sides.forEach((side) => cards[side].addEventListener('click', () => pick(side)));
  next.addEventListener('click', (e) => {
    if (e.detail > 1) return; // a double click on "See the result" would start again at once
    if (round === ROUNDS && !game.classList.contains('done')) return end();
    if (round === ROUNDS) again();
    deal();
    cards.a.focus({ preventScroll: true }); // the button goes now
  });
  deal();
  game.classList.add('ready');
}
