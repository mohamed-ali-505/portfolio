// A link for one company or one person: /?for=Valeo. The name comes from the address, so it is only ever used as plain text.
import { dotLines, onPage, screen } from './util';

const words = JSON.parse(document.getElementById('company-words')!.textContent!) as { whatsapp: string; email: string };
const remember = (name: string) => { try { if (name) sessionStorage.setItem('company', name); else sessionStorage.removeItem('company'); } catch { /* private mode: only this page knows it */ } };
/** Letters of any language, digits, spaces and & . - up to 30 characters. Anything else is no name, and the site is the normal one. */
export const nameFrom = (text: string) => { const name = text.normalize('NFC').trim().replace(/ +/g, ' '); return /^(?=.*[\p{L}\p{N}])[\p{L}\p{M}\p{N} &.-]+$/u.test(name) && [...name].length <= 30 ? name : ''; };

const asked = new URLSearchParams(location.search).get('for');
if (asked !== null) remember(nameFrom(asked));
let name = nameFrom(asked ?? '');
if (asked === null) try { name = nameFrom(sessionStorage.getItem('company') ?? ''); } catch { /* as above */ }

/** The terminal, Dot's first sentence and the ready messages know the company. */
export function greet() {
  if (!name) return;
  const say = (text: string) => text.replace('{name}', () => name);
  document.querySelectorAll('[data-command]').forEach((c) => c.append(` --for ${/[ &]/.test(name) ? `"${name}"` : name}`));
  // The same number of words as he speaks, so each one still comes out of his mouth at its time: his voice says "there".
  screen['hero-team'] = dotLines['hero-team']!.replace(' there.', () => ` ${name.replaceAll(' ', '\u00a0')}.`);
  const seat = document.querySelector<HTMLElement>('.hero-dot');
  if (seat) {
    seat.dataset.dot = 'hero-team';
    seat.querySelector('p')!.textContent = screen['hero-team'];
    const room = document.createElement('i'); // the place for the longer sentence
    room.dataset.room = screen['hero-team']; room.setAttribute('aria-hidden', 'true');
    seat.querySelector('.say')!.append(room);
  }
  document.querySelectorAll<HTMLAnchorElement>('a[href^="https://wa.me/"]:not([data-own])').forEach((a) => { const url = new URL(a.href); url.search = `?text=${encodeURIComponent(say(words.whatsapp))}`; a.href = url.href; });
  document.querySelectorAll<HTMLAnchorElement>('a[href^="mailto:"]').forEach((a) => { a.href = `${a.href.split('?')[0]}?subject=${encodeURIComponent(say(words.email))}`; });
}
onPage(greet);
