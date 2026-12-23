// One slide in the centre, its neighbours at the edges. Endless in both directions.
// Glides by itself and never stands still, unless the visitor is using it, has paused it, or cannot see it.
import { fit, loadPicture, paintPicture, smooth, type Picture } from './dots';
import { burst, BURST, burstAt, clamp, easeInOut, here, hover, mouseAt, onSight, onSize, still } from './util';

const REST = 10_000; // quiet time after the visitor used it
const EACH = 4.5; // seconds for one slide, from centre to centre
// Speed in slides per second at a distance from the centre: a slow drift while the text can be read, then on to the next.
// The bell takes 78% of the time, the two numbers add up to one whole slide.
const glide = (far: number) => 1 / (EACH * (0.22 + 4.89 * Math.exp(-((far / 0.09) ** 2))));
const AIR = 60; // empty pixels above and below the pictures, so flying dots are not cut off (see .pictures)

export function startCarousel(root: HTMLElement) {
  const track = root.querySelector<HTMLElement>('.track')!;
  const slides = [...track.children] as HTMLElement[];
  const count = slides.length;
  const now = root.querySelector<HTMLElement>('[data-now]');
  const pauseButton = root.querySelector<HTMLElement>('[data-pause]');
  const wrap = (i: number) => ((i % count) + count) % count;

  let pos = 0, target = 0, speed = 0; // in slides; whole numbers are at rest, and they never wrap around
  let gap = 1, seen = false, running = false, last = 0;
  const measure = () => { gap = Math.max(slides[0]!.offsetWidth * 0.74, track.offsetWidth * 0.41); measurePictures(); wake(); };

  // --- the pictures -------------------------------------------------------
  // Drawn as loose dots: whole in the centre, turned and pulled apart towards the edges.
  const canvas = Object.assign(document.createElement('canvas'), { className: 'pictures' });
  canvas.setAttribute('aria-hidden', 'true');
  const g = canvas.getContext('2d')!;
  const images = slides.map((s) => s.querySelector('img'));
  const pictures: (Picture | null)[] = slides.map(() => null);
  const fills: number[] = slides.map(() => (still ? 1 : 0)); // numbers fill up to their real value each time they arrive
  const mouse = { x: 0, y: 0, on: 0 }; // the pointer, and how much it pushes the dots
  let burstTime = BURST, since = Infinity, done = -1; // the picture in the centre comes apart and falls together when the pointer arrives
  let grown = still ? 1 : 0; // the pictures grow and gather as the section scrolls in

  function paint(t: number, dt: number) {
    const { w, h } = fit(canvas, g);
    const { top, left } = canvas.getBoundingClientRect();
    mouse.x = mouseAt.x - left; mouse.y = mouseAt.y - top;
    // Is the mouse on the picture in the middle? Asked in every picture, so it also counts when the page or the slide has moved under it.
    const front = boxes[shown], inside = over && !held && !!front && mouse.y > 0 && mouse.y < front.y + front.h && Math.abs(mouse.x - w / 2) < front.w / 2;
    if (!inside) { since = Infinity; done = -1; } else if (since === Infinity) since = t;
    if (inside && done !== shown && t - since > 0.11 && Math.abs(pos - Math.round(pos)) < 0.2 && burst(slides[shown]!.dataset.project, () => { burstTime = 0; })) done = shown; // not when it only passes
    const enter = still ? 1 : clamp((innerHeight - top - h * 0.1) / (innerHeight * 0.42));
    grown += (enter - grown) * 0.16;
    mouse.on += (Number(over) - mouse.on) * 0.12;
    const loose = 1 - smooth(grown), apart = burstAt((burstTime += dt)) * 0.36;
    slides.forEach((_, i) => {
      const picture = pictures[i], box = boxes[i];
      if (!picture || !box) return;
      const off = Math.min(wrap(i - pos), wrap(pos - i));
      if (off < 0.4 && grown > 0.7) fills[i] = Math.min(1, fills[i]! + dt / 1.9); else if (off > 1.4 && !still) fills[i] = 0;
      // The same picture can show on both sides when there are only a few.
      for (let d = wrap(i - pos) - count; d < 1.7; d += count) if (d > -1.7) paintPicture(g, picture, { x: w / 2 + d * gap, y: box.y + box.h / 2, w: box.w, h: box.h }, { w, h }, t, { d, loose: off < 0.5 ? Math.max(loose, apart) : loose, mouse, fill: easeInOut(fills[i]!) });
    });
    g.globalAlpha = 1;
  }

  let boxes: ({ y: number; w: number; h: number } | null)[] = [];
  function measurePictures() {
    // offset sizes ignore the transform, so this works at any moment
    boxes = images.map((img) => (img ? { y: AIR + img.offsetTop, w: img.offsetWidth, h: img.offsetHeight } : null));
  }
  Promise.all(images.map((img, i) => img && loadPicture(img.src).then((p) => { pictures[i] = p; }))).then(() => {
    track.before(canvas);
    root.classList.add('drawn');
    measure();
  }).catch(() => { /* the still pictures stay */ });
  // Dot sits above some carousels and talks about the slide in the middle: see guide.ts.
  const seat = slides[0]!.dataset.topic === undefined ? null : root.parentElement!.querySelector<HTMLElement>('.dot-seat');
  const waits = () => (seat && 'telling' in seat.dataset ? clamp((0.06 - (pos - Math.round(pos))) / 0.12) : 1); // down to a crawl, so his line can be read

  let shown = -1, middle = -1;
  function draw(t = performance.now(), dt = 0) {
    if (canvas.isConnected) paint(t / 1000, dt);
    const front = wrap(Math.round(pos));
    slides.forEach((slide, i) => {
      let d = wrap(i - pos);
      if (d > count / 2) d -= count;
      const far = Math.abs(d);
      slide.style.transform = `translateX(${d * gap}px)`;
      slide.style.setProperty('--text', String(1 - smooth(clamp(far * 2.4))));
      slide.style.visibility = far < 1.6 ? 'visible' : 'hidden';
    });
    if (seat && front !== middle && Math.abs(pos - Math.round(pos)) < 0.16) { middle = front; seat.dataset.topic = slides[front]!.dataset.topic; dispatchEvent(new Event('dot-topic')); }
    if (front === shown) return;
    shown = front;
    slides.forEach((slide, i) => { slide.inert = i !== front; });
    if (now) now.textContent = String(front + 1);
  }

  function wake() { if (!running) { running = true; last = performance.now(); requestAnimationFrame(frame); } }
  function frame(t: number) {
    const dt = Math.min(0.05, (t - last) / 1000);
    last = t;
    if (!held) {
      if (still) { pos = target; speed = 0; }
      else if (free) {
        push += (1 - push) * Math.min(1, dt * 2.2);
        speed += (push * Math.max(0.013, waits() * glide(Math.abs(pos - Math.round(pos)))) - speed) * Math.min(1, dt * 10);
        pos += speed * dt;
        target = Math.round(pos);
      } else {
        // A spring without bounce: quick start, soft landing.
        for (let i = 0; i < 4; i++) { speed += ((target - pos) * k - speed * 2 * Math.sqrt(k)) * (dt / 4); pos += speed * (dt / 4); }
        if (Math.abs(target - pos) < 0.0005 && Math.abs(speed) < 0.001) { pos = target; speed = 0; }
      }
    }
    draw(t, dt);
    if (seen && !document.hidden && (held || pos !== target || !still)) requestAnimationFrame(frame);
    else running = false;
  }

  // --- the visitor --------------------------------------------------------
  let used = -Infinity, paused = false, over = false;
  let free = false, push = 0, k = 46; // gliding by itself, how far it is up to speed, and the spring that takes over
  const stop = (stiff: number) => {
    if (free) target = Math.round(pos + speed * 0.3);
    free = false;
    k = stiff;
  };
  const byHand = () => {
    stop(46);
    used = performance.now();
    now?.setAttribute('aria-live', 'polite'); // turns by itself are not read aloud
    wake();
  };
  const go = (step: number) => { byHand(); target += step; };
  root.addEventListener('click', (e) => {
    const button = (e.target as Element).closest('button');
    if (button?.dataset.step) go(Number(button.dataset.step));
    if (button === pauseButton && button) {
      paused = !paused;
      button.setAttribute('aria-label', paused ? 'Play' : 'Pause');
      used = -Infinity;
      choose();
    }
  });
  root.addEventListener('keydown', (e) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (step && count > 1) { e.preventDefault(); go(step); }
  });

  // Drag and swipe. Up and down still scrolls the page.
  let held = false, moved = 0, side = 0, startX = 0, trail: [number, number][] = [];
  track.addEventListener('pointerdown', (e) => {
    if (count < 2 || e.button) return;
    byHand();
    held = true; moved = 0; speed = 0; startX = e.clientX; trail = [[performance.now(), startX]];
    track.classList.add('held');
  });
  addEventListener('pointermove', (e) => {
    if (!held) return;
    if (e.pointerType === 'mouse' && !e.buttons) return release(e); // let go where the page did not see it: another window, a menu of the Mac
    const x = e.clientX, before = trail.at(-1)![1];
    moved += Math.abs(x - before);
    if (moved > 6 && !track.hasPointerCapture(e.pointerId)) track.setPointerCapture(e.pointerId);
    pos -= (x - before) / gap;
    trail.push([performance.now(), x]);
    trail = trail.slice(-6);
  }, { signal: here });
  track.addEventListener('click', (e) => { if (moved > 6 || side) { e.preventDefault(); e.stopPropagation(); } }, true); // a drag, or a click on a neighbour, does not open a page
  track.addEventListener('dragstart', (e) => e.preventDefault());
  const release = (e: PointerEvent) => {
    if (!held) return;
    held = false;
    track.classList.remove('held');
    used = performance.now();
    side = 0;
    const [t0, x0] = trail[0]!, [t1, x1] = trail.at(-1)!;
    const flick = used - t1 < 80 && t1 > t0 ? -(x1 - x0) / (t1 - t0) : 0; // pixels per millisecond
    if (e.type === 'pointerup' && moved <= 6) { // a click on a neighbour brings it to the centre
      const box = track.getBoundingClientRect(), hit = Math.round(pos + (e.clientX - box.left - box.width / 2) / gap);
      side = clamp(hit - Math.round(pos), -1, 1);
      target = Math.round(pos) + side;
    } else {
      const pulled = (startX - x1) / gap; // a short pull or a quick flick is enough for one slide
      target = Math.abs(pulled) > 1 ? Math.round(pos) : target + (Math.abs(pulled) > 0.16 || Math.abs(flick) > 0.4 ? Math.sign(pulled) : 0);
      speed = clamp((flick * 1000) / gap, -6, 6);
    }
    wake();
  };
  addEventListener('pointerup', release, { signal: here });
  addEventListener('pointercancel', release, { signal: here });

  // Trackpads: sideways scrolling turns it, one slide for each push.
  let slid = 0, pushed = 0;
  track.addEventListener('wheel', (e) => {
    if (count < 2 || Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
    e.preventDefault();
    const t = performance.now();
    if (t - pushed > 160) slid = 0;
    pushed = t;
    if (slid === Infinity) return;
    slid += e.deltaX;
    if (Math.abs(slid) > 40) { go(Math.sign(slid)); slid = Infinity; }
  }, { passive: false });

  hover(root, (on) => { over = on; if (on) choose(); });

  onSight(([e]) => { seen = e!.isIntersecting; if (seen) wake(); }).observe(track);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && seen) wake(); }, { signal: here });
  const sizes = onSize(measure);
  [track, ...images].forEach((el) => el && sizes.observe(el)); // pictures load late
  root.classList.add('live');
  measure();
  draw();

  // May it glide now? Asked a few times a second, and at once when the pointer arrives.
  function choose() {
    if (still || count < 2) return;
    const box = track.getBoundingClientRect(), half = box.top + box.height / 2;
    const wait = paused || held || over || half < 0 || half > innerHeight || document.hidden || performance.now() - used < REST
      || root.querySelector(':focus-visible') || document.querySelector('html.intro, #menu:popover-open');
    if (wait) { if (free) stop(14); } else if (!free) { free = true; push = 0; now?.setAttribute('aria-live', 'off'); wake(); }
  }
  const clock = setInterval(choose, 200);
  here.addEventListener('abort', () => clearInterval(clock));
}
