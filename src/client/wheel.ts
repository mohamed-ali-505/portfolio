// The pinned wheel: scrolling turns one huge circle, larger than the screen. Between two stops the picture falls into dots,
// and the same dots become the next one. It starts with the Mountain mark.
import { chance, fit, loadPicture, stamps } from './dots';
import { scenes, type Scene } from './scenes';
import { clamp, easeInOut, here, idea, lerp, onSight, onSize, sfx, still, tall } from './util';

type Place = { x: number; y: number; r: number; tone: number };

export function startWheel(section: HTMLElement) {
  if (still) return; // the list stays
  const stage = section.querySelector<HTMLElement>('.stage')!, seat = stage.querySelector<HTMLElement>('.dot-seat')!;
  const rotor = stage.querySelector<HTMLElement>('.rotor')!;
  const list = stage.querySelector('ol')!, items = [...list.children] as HTMLElement[];
  const marks = [...rotor.querySelectorAll<HTMLElement>('i')], names = [...rotor.querySelectorAll<HTMLElement>('span')];
  const svgs = items.map((li) => li.querySelector<SVGSVGElement>('.scene'));
  const plays: (Scene | null)[] = svgs.map((svg, i) => (svg && scenes[i] ? scenes[i](svg) : null));
  const words = items.map((li) => li.querySelector<HTMLElement>('.words')!), pictures = items.map((li) => li.querySelector<HTMLElement>('.picture')!);
  const canvas = Object.assign(document.createElement('canvas'), { className: 'cloud' });
  canvas.setAttribute('aria-hidden', 'true');
  stage.querySelector('.wheel')!.after(canvas);
  const g = canvas.getContext('2d')!, count = items.length;
  const whole = section.classList.contains('whole'), wheel = stage.querySelector<HTMLElement>('.wheel')!; // ideas.newWheel: a complete circle that rolls in
  const inside = whole ? [list, stage.querySelector<HTMLElement>('.centre')!, seat, canvas] : [];

  // --- where every dot stands in every picture ----------------------------
  let shapes: Place[][] = [], circle = { y: 0, r: 0 }, turn = 0;
  let mark: Awaited<ReturnType<typeof loadPicture>> | null = null;
  loadPicture(stage.querySelector<HTMLImageElement>('.centre img')!.src).then((p) => { mark = p; measure(); wake(); }, () => {});
  function measure() {
    if (!tall.matches) return;
    const s = stage.getBoundingClientRect(), l = list.getBoundingClientRect();
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize), under = getComputedStyle(seat).position === 'relative' ? seat.getBoundingClientRect() : l;
    const top = whole ? wheel.offsetTop : under.top - s.top - parseFloat(getComputedStyle(stage).getPropertyValue('--rim')) * rem, r = rotor.offsetWidth / 2 || 1;
    circle = { y: top + r, r };
    // The stops before and after stand as far away as their names have room beside them.
    turn = Math.min(36, (Math.asin(clamp((s.width / 2 - 3.4 * rem) / (r - 2.75 * rem))) * 180) / Math.PI);
    if (whole) turn = Math.min(360 / marks.length, (Math.asin(clamp((s.width / 2 - 2.1 * rem) / (r - 2.75 * rem))) * 180) / Math.PI); // spread over the whole circle
    else stage.style.setProperty('--top', `${top}px`);
    rotor.style.setProperty('--turn', `${turn}deg`);
    rotor.style.setProperty('--ticks', String(Math.round((2 * Math.PI * r) / 28))); // small dots 28 px apart
    rotor.style.setProperty('--px', String(100 / r)); // one screen pixel in the units of the ring
    if (!mark) return;
    const w = pictures[0]!.offsetWidth, h = (whole ? pictures[0]!.offsetHeight : l.height) - 8, size = Math.min((w * 0.86) / mark.w, (h * 0.86) / mark.h, 0.86), cx = l.left - s.left + l.width / 2, cy = l.top - s.top + (whole ? pictures[0]!.offsetHeight : h) * 0.5;
    const first = mark.spots.map((p) => ({ x: cx + p.x * size, y: cy + p.y * size, r: p.r * size, tone: p.tone }));
    const n = first.length;
    shapes = [first, ...svgs.map((svg) => (svg ? sample(svg, s, n) : first))];
  }
  // The dots of a scene lie on its large surfaces: half of them on the edges, so the outline can be read.
  function sample(svg: SVGSVGElement, s: DOMRect, n: number): Place[] {
    const box = svg.getBoundingClientRect(), size = Math.min(box.width / 640, box.height / 420);
    const ox = box.left - s.left + (box.width - 640 * size) / 2, oy = box.top - s.top + (box.height - 420 * size) / 2;
    const solids = [...svg.querySelectorAll<SVGGraphicsElement>('[data-solid]')].map((el) => { const b = el.getBBox(); return { ...{ x: b.x, y: b.y, w: b.width, h: b.height }, tone: Number(el.dataset.solid) }; });
    const weight = solids.map((b) => (b.w + b.h) * 2 + b.w * b.h * 0.02), sum = weight.reduce((a, b) => a + b, 0);
    const places: Place[] = [];
    solids.forEach((b, k) => {
      const m = k === solids.length - 1 ? n - places.length : Math.round((n * weight[k]!) / sum);
      for (let i = 0; i < m && places.length < n; i++) {
        let x, y;
        if (i % 5 < 3) {
          let d = ((i / m) * 1.0001 * 2 * (b.w + b.h)) % (2 * (b.w + b.h));
          if (d < b.w) [x, y] = [d, 0]; else if ((d -= b.w) < b.h) [x, y] = [b.w, d]; else if ((d -= b.h) < b.w) [x, y] = [b.w - d, b.h]; else [x, y] = [0, b.h - (d - b.w)];
        } else [x, y] = [b.w * chance(i + k * 99, 11), b.h * chance(i + k * 99, 12)];
        places.push({ x: ox + (b.x + x) * size, y: oy + (b.y + y) * size, r: 3.6 * size + 0.4, tone: b.tone === 3 ? (i % 3 ? 0 : 1) : b.tone }); // white cards get light dots
      }
    });
    while (places.length < n) places.push(places[places.length % Math.max(1, places.length)]!);
    return places;
  }

  // --- the movement -------------------------------------------------------
  let come = 0; // the arrival of the new wheel, 0 to 1
  let pos = 0, speed = 0, target = 0, gathered = 0, running = false, seen = false, last = 0, moved = 0;
  const since = items.map(() => 0); // seconds each scene has been playing
  function read() {
    const r = section.getBoundingClientRect(), first = whole ? innerHeight * 0.6 : 0, p = clamp((-r.top - first) / (r.height - innerHeight - first), 0, 0.9999) * (count + 1);
    const i = Math.min(count, Math.floor(p)), f = p - i;
    // Each stop stands still for a while, then the wheel turns with the scroll.
    target = i === count ? count : i + easeInOut(clamp((f - 0.5) / 0.5));
    return r;
  }
  addEventListener('scroll', () => { moved = performance.now(); }, { passive: true, signal: here });

  // It comes in from the left as a complete, smaller wheel on the ground, rolls to the middle and grows into its place.
  // The scroll moves it; when the visitor stops it finishes by itself. It rolls once for each arrival, never backwards.
  function rollIn(top: number, dt: number) {
    if (top > innerHeight * 0.9) come = 0;
    else if (top < innerHeight * 0.45) come = Math.min(1, Math.max(come + dt / 3, come + (clamp((innerHeight * 0.5 - top) / (innerHeight * 1.1)) - come) * 0.1));
    const away = come < 0.85;
    if (away !== 'away' in seat.dataset) { seat.toggleAttribute('data-away', away); dispatchEvent(new Event('dot-seats')); } // Dot flies in when it stands: see guide.ts
    const { r } = circle, H = stage.offsetHeight, small = Math.min(1, (H - wheel.offsetTop - 24) / (2 * r)) * 0.74;
    const roll = easeInOut(clamp(come / 0.78)), grow = easeInOut(clamp((come - 0.5) / 0.5)), size = lerp(small, 1, grow);
    const x = -(innerWidth / 2 + r * small * 1.1) * (1 - roll), ground = H - 24 - r * small;
    wheel.style.transform = come === 1 ? '' : `translate(${x.toFixed(2)}px, ${((ground - wheel.offsetTop - r) * (1 - grow)).toFixed(2)}px) scale(${size.toFixed(4)})`;
    const shown = String(clamp((come - 0.8) / 0.2));
    inside.forEach((el) => { el.style.opacity = shown; });
    return (x / (r * small)) * (180 / Math.PI); // it does not slide: the way it rolls is the way it turns
  }

  function frame(now: number) {
    const dt = Math.min(0.05, (now - last) / 1000), t = now / 1000;
    last = now;
    const r = read();
    // It never rests between two stops.
    if (now - moved > 160) target = Math.round(target);
    const k = 55;
    for (let i = 0; i < 4; i++) { speed += ((target - pos) * k - speed * 2 * Math.sqrt(k)) * (dt / 4); pos += speed * (dt / 4); }
    if (Math.abs(target - pos) < 0.0004 && Math.abs(speed) < 0.001) { pos = target; speed = 0; }
    gathered += (clamp(whole ? (come - 0.72) / 0.28 : (innerHeight * 0.62 - r.top) / (innerHeight * 0.6)) - gathered) * 0.12;
    const rolled = whole ? rollIn(r.top, dt) : 0;

    rotor.style.transform = `rotate(${(-pos * turn + rolled).toFixed(4)}deg)`;
    const near = Math.round(pos), topic = near ? items[near - 1]!.dataset.topic! : '';
    if (Math.abs(pos - near) < 0.3 && seat.dataset.topic !== topic) { if (seat.dataset.topic !== undefined) sfx('stop'); seat.dataset.topic = topic; dispatchEvent(new Event('dot-topic')); } // see guide.ts
    marks.forEach((m, i) => m.classList.toggle('now', i === near));
    // A name fades before the side of the screen can cut it.
    names.forEach((m, i) => { m.classList.toggle('now', i + 1 === near); m.style.opacity = String(Math.max(whole ? clamp((0.9 - come) / 0.2) : 0, clamp((1.22 - Math.abs(i + 1 - pos)) / 0.2))); });
    items.forEach((li, i) => {
      const d = Math.abs(pos - (i + 1)), picture = clamp(1 - (d - 0.03) / 0.17), text = clamp(1 - (d - 0.03) / 0.3);
      li.style.opacity = d < 0.4 ? '1' : '0';
      pictures[i]!.style.opacity = String(picture);
      words[i]!.style.opacity = String(text);
      words[i]!.style.transform = `translateX(${(i + 1 - pos) * 70}px)`;
      if (d >= 0.4) { since[i] = 0; return; }
      const play = plays[i];
      if (!play || !picture) return;
      if (d < 0.15) {
        const before = since[i]!, after = (since[i] = before + dt);
        if (idea('effects') && i + 1 === near) play.cues?.forEach(([at, name, note]) => { if (at > before && at <= after) sfx(name, { note }); }); // once for each arrival: a loop that rattles on is noise
      }
      const at = since[i]! % (play.length + 0.5);
      play.draw(Math.min(at, play.length));
      svgs[i]!.style.opacity = String(at > play.length - 0.1 ? 1 - clamp((at - play.length + 0.1) / 0.5) : 1);
    });
    cloud(t);
    if (seen && !document.hidden && tall.matches) requestAnimationFrame(frame); else running = false;
  }
  function choose() { // pinned, or the plain list with finished pictures
    section.classList.toggle('live', tall.matches);
    if (whole) seat.toggleAttribute('data-away', tall.matches && come < 0.85);
    if (!tall.matches) inside.forEach((el) => el.style.removeProperty('opacity'));
    if (!tall.matches) items.forEach((li, i) => { [li, pictures[i]!, words[i]!, svgs[i]].forEach((el) => el?.removeAttribute('style')); plays[i]?.draw(plays[i]!.length); });
    measure();
    wake();
  }
  tall.addEventListener('change', choose, { signal: here });
  choose();
  function wake() { if (!running && seen && tall.matches) { running = true; last = performance.now(); requestAnimationFrame(frame); } }

  function cloud(t: number) {
    const { w, h } = fit(canvas, g);
    if (!shapes.length) return;
    const i = clamp(Math.floor(pos), 0, count - 1), u = clamp(pos - i), from = shapes[i]!, to = shapes[i + 1]!;
    // The mark itself is made of dots. Scenes are not: their dots show only while the wheel turns.
    const seenDots = Math.min(i === 0 ? 1 : clamp(u / 0.1), clamp((1 - u) / 0.1));
    if (seenDots <= 0) return;
    g.globalAlpha = seenDots;
    const loose = 1 - easeInOut(gathered), cx = w / 2, cy = h * 0.62;
    from.forEach((a, n) => {
      const b = to[(n * 7) % to.length]!, late = chance(n, 1) * 0.3, e = easeInOut(clamp((u - 0.06 - late * 0.8) / 0.62));
      let x = lerp(a.x, b.x, e), y = lerp(a.y, b.y, e);
      const mid = Math.sin(Math.PI * e), dx = x - cx, dy = y - cy, spin = -mid * 0.5; // swept along by the turn
      x = cx + dx * Math.cos(spin) - dy * Math.sin(spin) + (chance(n, 2) - 0.5) * 170 * mid;
      y = cy + dx * Math.sin(spin) + dy * Math.cos(spin) + (chance(n, 3) - 0.5) * 150 * mid;
      let r = lerp(a.r, b.r, e) * (1 - 0.25 * mid);
      if (i === 0 && e === 0) { y += Math.sin(a.x * 0.012 + t * 1.5) * 1.8; r *= 1 + 0.12 * Math.sin(a.x * 0.01 - a.y * 0.01 + t * 1.8); }
      if (loose > 0.002) { // they arrive from below, inside the circle
        x += (chance(n, 4) - 0.5) * w * 0.8 * loose; y += (chance(n, 5) - 0.3) * h * 0.7 * loose;
        if (Math.hypot(x - cx, y - circle.y) > circle.r - 30) return;
      }
      g.drawImage(stamps[e < 0.5 ? a.tone : b.tone]!, x - r, y - r, r * 2, r * 2);
    });
    g.globalAlpha = 1;
  }

  onSight(([e]) => { seen = e!.isIntersecting; wake(); }).observe(stage);
  document.addEventListener('visibilitychange', wake, { signal: here });
  onSize(() => { measure(); wake(); }).observe(stage);
  document.fonts.ready.then(measure);
}
