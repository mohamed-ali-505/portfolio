// Dot can be picked up with the mouse and thrown. He bounces off the edges of the window and flies home. Loaded when a mouse comes near him.
import { clamp } from './util';

export type Carry = {
  canvas: HTMLElement; box: { x: number; y: number; w: number }; pointer: PointerEvent;
  mine: () => boolean; place: (b: { x: number; y: number; w: number }) => void; look: (x: number, y: number) => void; spin: (turns: number) => void;
};

/** Resolves when he should fly home: true after a real throw. */
export function carry({ canvas, box, pointer, mine, place, look, spin }: Carry) {
  return new Promise<boolean>((done) => {
    const { w } = box, r = w * 0.34, off = { x: box.x - pointer.pageX, y: box.y - pointer.pageY };
    let hand = { x: pointer.clientX, y: pointer.clientY }, x = box.x - scrollX, y = box.y - scrollY, vx = 0, vy = 0, held = true, thrown = 0, last = performance.now();
    const PULL = 20, speed = () => { vx = (hand.x + off.x - x) * PULL; vy = (hand.y + off.y - y) * PULL; }; // he hangs behind the hand, and how far behind tells how fast it is
    const move = (e: PointerEvent) => { hand = { x: e.clientX, y: e.clientY }; };
    const drop = () => {
      held = false; thrown = performance.now(); speed();
      vx = clamp(vx, -3200, 3200); vy = clamp(vy, -3200, 3200);
      spin(vx / 900);
    };
    const over = new AbortController(), on = { signal: over.signal };
    addEventListener('pointermove', move, { ...on, passive: true });
    for (const e of ['pointerup', 'pointercancel', 'blur']) addEventListener(e, drop, { ...on, once: true });
    canvas.classList.add('carried'); document.documentElement.classList.add('carrying');
    const end = (real: boolean) => { over.abort(); canvas.classList.remove('carried'); document.documentElement.classList.remove('carrying'); done(real); };
    function frame(now: number) {
      const t = Math.min(0.034, (now - last) / 1000);
      last = now;
      if (!mine()) return end(false);
      if (held) {
        const k = 1 - Math.exp(-t * PULL);
        speed(); x += (vx / PULL) * k; y += (vy / PULL) * k;
      } else {
        if (now - thrown < 60 && Math.hypot(vx, vy) < 320) return end(false); // put down, not thrown
        vy += 2600 * t; x += vx * t; y += vy * t;
        const wide = document.documentElement.clientWidth;
        if ((x < r && vx < 0) || (x > wide - r && vx > 0)) { vx *= -0.72; spin(vx / 700); }
        if (y < r && vy < 0) vy *= -0.6;
        if (y > innerHeight - r && vy > 0) { vy *= -0.66; vx *= 0.8; spin(vx / 900); }
        x = clamp(x, r, wide - r); y = clamp(y, r, innerHeight - r);
        if (now - thrown > 1900) return end(true);
      }
      place({ x: x + scrollX, y: y + scrollY, w });
      look(vx * 0.35, vy * 0.25);
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  });
}
