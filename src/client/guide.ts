// The live Dot: one canvas that lives in the page and flies from seat to seat.
import { createDot } from '../dot/dot.js';
import { animate, clamp, easeInOut, fade, here, hush, idea, lerp, onPage, quiet, sfx, speak, still, voice, wait } from './util';
import { lineOf, mouth } from './mouth';

type Box = { x: number; y: number; w: number }; // centre and width, in the coordinates of the canvas parent

export type Guide = NonNullable<ReturnType<typeof createGuide>>;

export function createGuide() {
  const root = document.documentElement;
  const canvas = document.createElement('canvas');
  canvas.className = 'dot-canvas flying'; // cannot be clicked until he sits
  if (idea('shapes')) { // the jump is for the keyboard as well
    canvas.tabIndex = 0; canvas.setAttribute('role', 'button'); canvas.setAttribute('aria-label', 'Dot, the mascot of this site');
    const key = (e: KeyboardEvent) => (e.key === 'Enter' || e.key === ' ') && !flying;
    canvas.addEventListener('keydown', (e) => { if (key(e)) { e.preventDefault(); if (!e.repeat) dot.press(); } });
    canvas.addEventListener('keyup', (e) => { if (key(e) && !dot.release()) dot.click(); });
    canvas.addEventListener('blur', () => dot.release());
  } else canvas.setAttribute('aria-hidden', 'true');
  canvas.style.opacity = '0';
  document.body.append(canvas);

  let alone = 0; // the clock of the football, see rollAway()
  let dot: ReturnType<typeof createDot>;
  try {
    dot = createDot(canvas, {
      mouthShape: mouth,
      onNear: () => { if (flying) return; sfx('up'); if (!dot.changed) remark(1.5, 'near-1', 'near-2'); },
      onHop: (quietly) => { sfx('land'); if (!quietly) remark(0.7, 'click-1', 'click-2', 'click-3'); },
      shapes: idea('shapes'),
      play: idea('playWithDot'),
      onShape: (name) => { clearTimeout(alone); if (name === 'football' && idea('playWithDot')) alone = window.setTimeout(rollAway, 3000); },
      onFall: () => remark(1, 'fall-1'),
      onGrab: (e) => { grab(e); },
      onRoom: (r, l) => { room = r; lift = l; root.classList.toggle('dot-high', r > 1 || l > 0); place(box); },
    });
  } catch {
    canvas.remove(); // no WebGL: the still pictures stay
    return null;
  }
  canvas.addEventListener('webglcontextlost', () => { root.classList.remove('dot-live'); root.classList.add('no-dot'); canvas.hidden = true; });
  dot.gather(1);
  lineOf('hero-1'); // the times of all sentences are there before he speaks

  let menu: HTMLElement, seats: HTMLElement[] = [], words: HTMLElement[] = []; // of the page that is open now: see enter()
  let box: Box = { x: 0, y: 0, w: 1 };
  let seat: HTMLElement | null = null;
  const takeSeat = (s: HTMLElement | null) => { if (seat !== s) seat?.removeAttribute('data-here'); s?.setAttribute('data-here', ''); seat = s; }; // see Dot.astro: where he is not, nothing speaks
  let room = 1, lift = 0;
  let flying = false, flight = 0, following = false;

  let talking = false;
  let spoke = 0; // when he said something last
  const talk = (on: boolean) => { talking = on; dot.talk(on); spoke = performance.now(); };
  const textOf = (s: HTMLElement) => s.querySelector<HTMLElement>('p')!;
  // He lives in the page, or in a layer of his own seat (menu, terminal, pinned section), so he moves with it and stays under his words.
  const hostOf = (s: HTMLElement) => s.closest<HTMLElement>('#menu, #intro, .dot-host') ?? document.body;
  function origin() {
    const host = canvas.parentElement!;
    if (host === document.body) return [-scrollX, -scrollY] as const;
    const r = host.getBoundingClientRect();
    return [r.left - host.scrollLeft, r.top - host.scrollTop] as const;
  }
  function moveTo(host: HTMLElement) {
    if (canvas.parentElement === host) return;
    const [ax, ay] = origin(), focused = document.activeElement === canvas;
    host.append(canvas);
    if (focused) canvas.focus({ preventScroll: true });
    const [bx, by] = origin();
    place({ ...box, x: box.x + ax - bx, y: box.y + ay - by });
  }
  function boxOf(s: HTMLElement): Box {
    const r = s.querySelector('.dot-place')!.getBoundingClientRect(), [ox, oy] = origin();
    return { x: r.left - ox + r.width / 2, y: r.top - oy + r.height / 2, w: r.width };
  }
  // In flight he never crosses words that can be seen: a line in his way hides until he has passed.
  function clearWay() {
    const c = canvas.getBoundingClientRect();
    for (const p of words) {
      const r = p.getBoundingClientRect();
      const inWay = flying && r.left < c.right + 4 && r.right > c.left - 4 && r.top < c.bottom + 4 && r.bottom > c.top - 4;
      if (p.classList.contains('behind') === inWay) continue;
      p.classList.toggle('behind', inWay);
      if (!inWay) p.animate([{ opacity: 0 }, {}], 240);
    }
  }
  // The canvas is drawn at its real size, so it stays sharp. In flight it is drawn once at the larger size and scaled.
  // room: when his dots fly apart the picture grows, and he keeps his size and his place. lift: how far above his place he is, in widths.
  let drawn = 0;
  function place(b: Box, size = b.w) {
    box = b;
    if (Math.abs(size * room - drawn) > 0.5) { drawn = size * room; canvas.style.width = canvas.style.height = `${drawn}px`; }
    canvas.style.transform = `translate(${b.x - (b.w * room) / 2}px, ${b.y + b.w / 2 - b.w * (room + lift)}px) scale(${b.w / size})`;
  }

  function sit(s: HTMLElement) {
    flight++;
    flying = false;
    canvas.classList.remove('flying');
    dot.glance(null, 0);
    takeSeat(s);
    moveTo(hostOf(s));
    place(boxOf(s));
    clearWay();
    canvas.style.opacity = '1';
    draw();
  }

  async function fly(s: HTMLElement, ms = 1000, keep = false) { // keep: after a throw he comes back as what he is
    if (still) { await dot.himself(); sit(s); return true; }
    const id = ++flight;
    if (dot.changed && !keep) {
      const back = dot.himself();
      await back; if (id !== flight) return false;
    }
    if (seat && seat !== s) hush(textOf(seat));
    takeSeat(s);
    flying = true;
    talk(false);
    canvas.classList.add('flying');
    canvas.style.opacity = '1';
    draw();
    moveTo(document.body);
    // Coming from far away, he enters at the edge of the screen instead of crossing the whole page.
    const from = { ...box, y: clamp(box.y, scrollY - box.w, scrollY + innerHeight + box.w) };
    const size = Math.max(from.w, boxOf(s).w);
    await animate(ms, (t) => {
      if (id !== flight) return false;
      const to = boxOf(s), e = easeInOut(t), arc = Math.sin(Math.PI * e);
      const far = Math.hypot(to.x - from.x, to.y - from.y);
      place({ x: lerp(from.x, to.x, e), y: lerp(from.y, to.y, e) - arc * Math.min(90, far * 0.16), w: lerp(from.w, to.w, e) * (1 - arc * 0.08) }, size);
      clearWay();
      dot.glance((to.x - from.x) * (1 - e) * 1.4, (to.y - from.y) * (1 - e) * 1.2);
    });
    if (id !== flight) return false;
    sit(s);
    sfx('land');
    return true;
  }

  // Picked up and thrown with the mouse: see carry.ts. Then he flies home.
  async function grab(e: PointerEvent) {
    if (still || !seat || flying || !following || seat.closest('#menu, #intro')) return;
    const s = seat, id = ++flight;
    flying = true;
    draw();
    moveTo(document.body);
    dot.keep(true);
    let real = await import('./carry').then(({ carry }) => carry({ canvas, box, pointer: e, mine: () => id === flight, place, look: (x, y) => dot.glance(x, y), spin: dot.turn })).catch(() => false); // offline: he only flies home
    await home(s, id, real, real);
  }
  // A football that nobody comes near throws itself.
  let passing = false;
  function rollAway() {
    if (canvas.dataset.shape !== 'football' || !following) return;
    if (dot.near || talking || document.querySelector('dialog[open], :popover-open') || !visible) alone = window.setTimeout(rollAway, 1000); else pass();
  }
  /** He flies back to his seat. A football is kicked back: see kicker.ts. */
  async function home(s: HTMLElement, id: number, real: boolean, line: boolean) {
    passing = true;
    const kicked: false | (() => void) = real && canvas.dataset.shape === 'football' && await import('./kicker').then(({ kick }) => kick({
      size: box.w, ball: () => ({ x: box.x - scrollX, y: box.y - scrollY }), put: (x, y) => place({ ...box, x: x + scrollX, y: y + scrollY }),
      seat: () => boxOf(s), spin: dot.turn, mine: () => id === flight,
    })).catch(() => false); // offline: he flies home alone
    const there = id === flight && await fly(s, kicked ? 560 : 900, true);
    if (id === flight || !flying) passing = false;
    if (there && kicked) kicked();
    if (there && line) { if (kicked) remark(0.5, 'kick-1', 'kick-2'); else remark(0.5, 'throw-1', 'throw-2'); }
    dot.keep(false);
  }
  /** The football rolls away and is kicked back, without a hand. */
  async function pass() {
    if (still || !seat || flying) return;
    const s = seat, id = ++flight;
    flying = passing = true;
    draw();
    moveTo(document.body);
    dot.keep(true);
    const from = { ...box }, side = from.x - scrollX > innerWidth / 2 ? -1 : 1, to = { x: from.x + side * Math.min(innerWidth * 0.4, 460), y: scrollY + innerHeight - from.w * 0.34 };
    dot.turn(side * 2);
    await animate(1100, (t) => { if (id !== flight) return false; const fall = Math.min(1, t / 0.55), hop = t > 0.55 ? Math.sin(((t - 0.55) / 0.45) * Math.PI) * from.w * 0.3 : 0; place({ ...from, x: lerp(from.x, to.x, t), y: lerp(from.y, to.y, fall * fall) - hop }); });
    await home(s, id, true, true);
  }

  // Which seat should he be in? The visible one closest to the middle; he does not leave a good seat for a small gain.
  // A seat at the edge of a large picture counts as the whole picture.
  const middle = (s: HTMLElement) => { const r = (s.closest('[data-area]') ?? s).getBoundingClientRect(); return (r.top + r.height / 2) / innerHeight; };
  // At the end of a page the last seat cannot reach the middle, so there he looks lower.
  const aim = () => 0.5 + 0.3 * clamp(1 - (document.documentElement.scrollHeight - innerHeight - scrollY) / (innerHeight * 0.3));
  const off = (s: HTMLElement) => Math.abs(middle(s) - aim());
  const near = (s: HTMLElement) => Math.min(off(s), Math.abs(middle(s) - 0.5)) < 0.44; // looking lower must not cost him a seat that everybody can see
  async function follow() {
    if (!following) return;
    const left = !!seat && seats.includes(seat) && 'away' in seat.dataset; // his seat went away: he goes to the next one, however far
    const best = seats.filter((s) => (left || near(s)) && !('away' in s.dataset)).sort((a, b) => off(a) - off(b))[0];
    if (!best || best === seat || (!left && seat && seats.includes(seat) && off(seat) < 0.42 && off(seat) - off(best) < 0.08)) return;
    if (await fly(best)) arrive(best);
  }
  async function arrive(s: HTMLElement) {
    const own = s.dataset.dot!, topic = s.dataset.topic;
    if (again.test(own)) { if (!fresh(own)) await tell(s, own); }
    else if (!textOf(s).classList.contains('said') && !(topic && s.closest('#at-work'))) { greeted = topic; await tell(s, own); } // the wheel already stands at a stop: that comes first
    else if (topic === undefined && textOf(s).dataset.own === own && told[own] && Date.now() - told[own] > AGAIN) await tell(s, own); // back here after a while
    comment();
  }

  // A carousel or the wheel writes on his seat what stands in the middle (data-topic). He says its line once,
  // then he only looks. While he talks and a moment longer (data-telling) the carousel waits for him.
  let greeted: string | undefined, tells = 0, asked = 0, started = false;
  // When he said what. A sentence about a project or a stop comes again only when the visitor returns to it after AGAIN:
  // as long as it keeps coming by, he stays silent.
  const AGAIN = 3 * 60_000, again = /^(project|stop|say)-/;
  let told: Record<string, number> = {};
  try { told = { ...JSON.parse(sessionStorage.getItem('told') ?? '{}') }; } catch { /* private mode: only for this page */ }
  const note = (id: string) => { told[id] = Date.now(); try { sessionStorage.setItem('told', JSON.stringify(told)); } catch { /* as above */ } };
  const fresh = (id: string) => { const yes = Date.now() - (told[id] ?? 0) < AGAIN; if (yes) note(id); return yes; };
  /** They take turns: the one that rested longest, and only when it rested for so many minutes. */
  const remark = (minutes: number, ...ids: string[]) => {
    const at = (id: string) => told[id] ?? 0, id = [...ids].sort((a, b) => at(a) - at(b))[0]!;
    if (Date.now() - at(id) < minutes * 60_000 || !canRemark()) return;
    note(id); aside(id);
  };
  async function tell(s: HTMLElement, id: string) {
    const p = textOf(s), mine = ++tells;
    remarks++; remarking = false;
    p.dataset.own = id;
    s.dataset.telling = '';
    const start = performance.now(), whole = await speak(p, id, talk);
    if ((whole || performance.now() - start > 2000) && !(voice.on && voice.missed === id)) note(id); // left near its end: heard as well. Not when the browser kept him silent
    if (whole) {
      await wait(id === s.dataset.dot ? 600 : 1300);
    }
    if (mine === tells) delete s.dataset.telling;
  }
  async function comment() {
    const s = seat, topic = s?.dataset.topic, mine = ++asked;
    if (!s || topic === undefined || (remarking && topic === greeted)) return; // aside() goes on from there
    await wait(200); // not for something that only passes by
    if (mine !== asked || seat !== s || flying || !following || s.dataset.topic !== topic) return;
    const p = textOf(s), own = s.dataset.dot!, now = p.dataset.own;
    if (now === topic || (now === own && (!topic || (topic === greeted && 'telling' in s.dataset)))) return; // his own line comes first
    if (topic && !fresh(topic)) tell(s, topic);
    else if (now) { tells++; remarks++; p.dataset.own = ''; delete s.dataset.telling; talk(false); quiet(p); }
  }
  addEventListener('speech-ready', () => { // the sound has just come, or come back: a sentence that could not be heard is said once more, if it still stands here
    if (!seat || flying || !following || !visible || !voice.missed) return;
    const id = voice.missed;
    if (id !== (textOf(seat).dataset.own || seat.dataset.dot)) return;
    voice.missed = undefined;
    tell(seat, id);
  });
  addEventListener('dot-says', async (e) => {
    const { seat: s, id } = (e as CustomEvent<{ seat: HTMLElement; id: string }>).detail;
    if (!seats.includes(s) || !following) return;
    if ((seat !== s || flying) && !(await fly(s))) return;
    tell(s, id);
  });
  addEventListener('dot-topic', comment);
  addEventListener('dot-seats', () => { if (seat && 'away' in seat.dataset) talk(false); follow(); }); // a seat came or went
  function look(s: HTMLElement) {
    const thing = s.dataset.look ? document.querySelector(s.dataset.look) : s.dataset.topic === undefined ? null : s.parentElement!.querySelector('.track, ol');
    if (!thing) return;
    if (!talking && performance.now() % 11_000 > 5000) return dot.glance(null, 0); // in between he looks around, and at the visitor
    const r = thing.getBoundingClientRect(), c = canvas.getBoundingClientRect();
    dot.glance(r.left + r.width / 2 - c.left - c.width / 2, r.top + r.height * 0.4 - c.top - c.height / 2, true);
  }

  // A short remark in the seat he is in, then his own line comes back.
  let remarks = 0, remarking = false, current = '';
  const canRemark = () => !!seat && !flying && (following || !!seat.closest('#menu'));
  async function aside(id: string) {
    if (!seat || !canRemark()) return;
    current = id;
    const s = seat, p = textOf(s), mine = ++remarks;
    remarking = true;
    if (await speak(p, id, talk)) await wait(2200);
    if (mine === remarks) back(s);
  }
  /** What stood there before the remark stands there again. He does not say it a second time. */
  function back(s: HTMLElement) {
    const p = textOf(s);
    remarking = false; spoke = performance.now();
    const own = p.dataset.own ?? s.dataset.dot!; // in the hero main.ts gives him a second line
    if (s.dataset.topic && s.dataset.topic !== own && !fresh(s.dataset.topic)) comment(); else if (!own) quiet(p); else fade(p, own, true);
  }
  /** He stops in the middle of this remark: it is not true any more. */
  function drop(id: string) { if (!remarking || current !== id || !seat) return; remarks++; talk(false); back(seat); }

  // Draw only while someone can see him.
  let visible = true;
  let keeping = false;
  const awake = () => (visible || flying || lift > 0) && !document.hidden && (!!seat || flying); // not before he has a place
  function draw() {
    dot.run(awake());
    if (!keeping && awake()) { keeping = true; requestAnimationFrame(keep); }
  }
  // Whatever moves his seat (resize, zoom, a font, a late picture), he is back on it in the next frame.
  function keep() {
    if (!awake()) { keeping = false; return; }
    if (seat && !flying) {
      look(seat);
      const to = boxOf(seat);
      if (to.w && Math.abs(to.x - box.x) + Math.abs(to.y - box.y) + Math.abs(to.w - box.w) > 0.1) place(to);
    }
    requestAnimationFrame(keep);
  }
  new IntersectionObserver(([e]) => { visible = e!.isIntersecting; draw(); }, { rootMargin: '80px' }).observe(canvas);
  document.addEventListener('visibilitychange', draw);

  let queued = false;
  addEventListener('scroll', () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; follow(); });
  }, { passive: true });
  const page = new ResizeObserver(() => { if (seat && !flying) place(boxOf(seat)); follow(); });

  // The menu is above everything, so he moves into it and back.
  const onMenu = (e: Event) => {
    const open = (e as ToggleEvent).newState === 'open';
    sfx(open ? 'open' : 'close');
    if (open) {
      following = false;
      const s = menu.querySelector<HTMLElement>('.dot-seat')!;
      sit(s);
      dot.hop();
      if (Date.now() - (told['menu-1'] ?? 0) < 60_000) fade(textOf(s), 'menu-1', true); else { note('menu-1'); speak(textOf(s), 'menu-1', talk); }
    } else {
      talk(false);
      document.body.append(canvas);
      takeSeat(null);
      box = { x: innerWidth / 2, y: scrollY - 100, w: 112 };
      place(box);
      following = true;
      follow();
    }
  };

  // The page changes under him: he keeps his place on the screen, and flies from there to his seat on the new page.
  let was = { x: 0, y: 0, w: 1 };
  addEventListener('page-leave', () => {
    const r = canvas.getBoundingClientRect();
    was = { x: r.left + r.width / 2, y: r.bottom + (lift - 0.5) * (r.width / room), w: r.width / room };
    dot.himself();
    flight++; tells++; remarks++; asked++;
    remarking = false; greeted = undefined;
    if (seat) hush(textOf(seat));
    talk(false);
    takeSeat(null); flying = true; following = false;
    page.disconnect();
  });
  const first = () => seats.filter((x) => (off(x) < 0.6 || near(x)) && !('away' in x.dataset)).sort((a, b) => off(a) - off(b))[0];
  onPage(() => {
    menu = document.getElementById('menu')!;
    menu.addEventListener('toggle', onMenu);
    seats = [...document.querySelectorAll<HTMLElement>('main .dot-seat')];
    words = [...document.querySelectorAll<HTMLElement>('.dot-seat p')];
    page.observe(document.body);
    if (!started) return;
    document.body.append(canvas);
    canvas.classList.add('flying');
    const signal = here;
    requestAnimationFrame(() => { // the page stands at its place now
      if (signal.aborted) return;
      place({ ...was, x: was.x + scrollX, y: was.y + scrollY });
      following = true;
      const s = first();
      if (s) fly(s, 850).then((there) => { if (there) arrive(s); });
      else { flying = false; canvas.style.opacity = '0'; } // he comes when his place is near
    });
  });

  /** He answers a question in the seat he is in, and the answer stays there. */
  async function answer(id: string) {
    const p = textOf(seats[0]!), mine = ++remarks;
    remarking = false;
    p.dataset.own = id;
    return speak(p, id, talk);
  }

  return {
    dot, answer, canvas, get flying() { return flying; }, fly, sit, talk, aside, drop, remark, note, pass, get passing() { return passing; },
    /** Nothing was said for a while, so a small remark does not disturb. */
    get calm() { return this.silence > 20; },
    /** Seconds since his last word. */
    get silence() { return talking || remarking ? 0 : (performance.now() - spoke) / 1000; },
    get seat() { return seat; }, get talking() { return talking || remarking; },
    /** From now on he follows the visitor down the page. */
    start() {
      root.classList.add('dot-live');
      started = following = true;
      if (seat) return arrive(seat);
      const s = first() ?? seats[0]!;
      sit(s);
      arrive(s);
    },
  };
}
