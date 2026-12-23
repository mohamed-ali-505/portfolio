// What Dot does by himself. Two clocks:
// - His shape: when nobody has changed him for a while he becomes something else, also while the visitor is busy with the page.
// - The visitor is away: he reads, he writes code, and in the end he falls asleep. The first movement brings him back.
import type { Guide } from './guide';
import { idea, still } from './util';

type Thing = 'book' | 'laptop' | 'sleep';
const SHAPE = 30, DAY: [number, Thing][] = [[40, 'book'], [95, 'laptop'], [160, 'sleep']], LONG = 22, PAUSE = 6; // seconds: as himself, without a visitor, how long he reads or writes, and himself for a moment between two things

export function startIdle(guide: Guide) {
  const day = still ? [] : DAY.filter(([, t]) => idea(t === 'sleep' ? 'sleep' : 'pastimes'));
  const say = (id: string) => guide.remark(2, id);
  let quiet = 0, own = 0, next = 0, asleep = false, busy = '', since = 0;
  const stop = () => { guide.dot.pastime(''); guide.drop(`${busy}-1`); busy = ''; own = 0; };
  setInterval(() => {
    if (document.hidden || asleep || document.querySelector('dialog[open], :popover-open, [data-showroom]') || document.documentElement.classList.contains('intro')) return;
    quiet++;
    if (busy) {
      since++;
      if (since === 3 && guide.dot.away) say(`${busy}-1`); // only when the book is really in front of him
      if (since > LONG) stop();
      return;
    }
    if (guide.dot.changed) { own = 0; return; } // by himself or by hand: the clock begins again
    own++;
    if (own < PAUSE || guide.flying || guide.talking || !guide.seat || document.querySelector('.drawn-dots')) return;
    if (next < day.length && quiet > day[next]![0]) {
      const thing = day[next++]![1];
      if (thing === 'sleep') { asleep = true; guide.dot.sleep(true); } else { busy = thing; since = 0; guide.dot.pastime(thing); }
    } else if (own > SHAPE && idea('shapes') && !still && (!guide.dot.near || quiet > 10) && !guide.seat.closest('#learning')) guide.dot.become(); // in Learning his glasses have something to say
  }, 1000);
  const wake = () => {
    quiet = next = 0;
    if (busy) stop();
    if (!asleep) return;
    asleep = false; own = 0; guide.dot.sleep(false); guide.dot.hop();
    say('sleep-1');
  };
  for (const e of ['pointermove', 'pointerdown', 'keydown', 'scroll', 'dot-says', 'page-leave']) addEventListener(e, wake, { passive: true });
  // While the visitor is in another tab, the name of this one says that he sleeps.
  let title = '';
  if (idea('sleep')) document.addEventListener('visibilitychange', () => {
    if (document.hidden) { title = document.title; document.title = `zzz · ${title}`; } else if (title) { document.title = title; title = ''; }
  });
}
