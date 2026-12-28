// The choice "sound on or off". Off until the visitor turns it on, then remembered.
// The sound itself (sound.ts) loads only when it is on. Everything else only sends names of sounds: see sfx() in util.ts.
import { idea, onPage, voice, wait } from './util';

let ctx: AudioContext | null = null, want = false;
try { want = localStorage.getItem('sound') === 'on'; } catch { /* private mode: only for this page */ }

function show() {
  voice.on = want;
  document.querySelectorAll('[data-sound]').forEach((b) => b.setAttribute('aria-pressed', String(want)));
  document.querySelectorAll<HTMLElement>('[data-sound-set]').forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.soundSet === 'on') === want)));
}
/** An iPhone plays Web Audio like a ringtone: silent while the switch on its side is. As 'playback' it is heard, like a video. */
const category = (type: 'playback' | 'auto') => { const s = (navigator as { audioSession?: { type: string } }).audioSession; if (s) s.type = type; };
/** Browsers may refuse the sound until the first click or key on a page (Safari on every page), so this is tried again at each of them. */
function wake() {
  if (!want) return;
  category('playback');
  if (!ctx) { const c = (ctx = new AudioContext()); c.addEventListener('statechange', () => {
      if (c.state !== 'running') setTimeout(() => { if (want && !document.hidden && c.state !== 'running') c.resume(); }, 300); // the Mac stopped it, for example for another speaker
    });
    voice.starting = import('./sound').then(async (m) => { await m.start(c); dispatchEvent(new Event('sound-ready')); }).catch(() => { /* offline: silence */ }); }
  if (!document.hidden) ctx.resume();
}
function choose(on: boolean) {
  want = on;
  try { localStorage.setItem('sound', on ? 'on' : 'off'); } catch { /* as above */ }
  show();
  if (on) wake(); else { ctx?.suspend(); category('auto'); }
}
onPage(() => {
  show();
  document.querySelectorAll('[data-sound]').forEach((b) => b.addEventListener('click', () => choose(!want)));
  document.querySelectorAll<HTMLElement>('[data-sound-set]').forEach((b) => b.addEventListener('click', () => choose(b.dataset.soundSet === 'on')));
});
if (want) {
  wake();
  // After a refresh the browser stays silent until the first touch. He keeps his first sentence for it a moment, so it is not lost.
  const c = ctx!;
  voice.allowed = Promise.race([wait(5000), new Promise<void>((done) => { const look = () => { if (c.state === 'running') done(); }; c.addEventListener('statechange', look); look(); })]);
  // The browser waits for a first touch: say so, quietly, beside the sound button. The opening has its own button for that.
  if (idea('softPages') && !document.documentElement.classList.contains('intro')) setTimeout(() => {
    if (!want || ctx?.state === 'running') return;
    const show = (on: boolean) => document.documentElement.classList.toggle('tap-for-sound', on), end = () => { show(false); gone.abort(); }, gone = new AbortController();
    show(true);
    for (const e of ['pointerdown', 'keydown']) addEventListener(e, end, { signal: gone.signal, capture: true });
    ctx!.addEventListener('statechange', () => { if (ctx!.state === 'running') end(); }, { signal: gone.signal });
  }, 700);
}
for (const e of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown', 'focus']) addEventListener(e, () => { if (ctx?.state !== 'running') wake(); }, { passive: true });
document.addEventListener('visibilitychange', () => { if (document.hidden) ctx?.suspend(); else wake(); });
