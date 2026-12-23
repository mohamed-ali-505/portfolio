// A football that was thrown away does not fly home alone: the seat of Dot becomes a goal, a small number ten runs in, seen from behind,
// shoots it back into the net, celebrates and runs off. Both are made of dots like Dot. Loaded with the first throw of the football, see home() in guide.ts.
import { clamp, lerp } from './util';

type V = [number, number, number]; // to the right, up, towards us
type Place = { x: number; y: number; w: number };
type Kick = {
  size: number;                              // the width of the picture of Dot
  ball: () => { x: number; y: number };      // where he is, in the window
  put: (x: number, y: number) => void;
  seat: () => Place;                         // where he belongs, in the page
  spin: (turns: number) => void; mine: () => boolean;
};
const SKIN = [236, 178, 138], HAIR = [104, 62, 40], SKY = [104, 178, 230], WHITE = [250, 248, 246], NIGHT = [44, 42, 58], GOLD = [245, 186, 50], SAND = [214, 188, 160], PAGE = '#fbf8f4';
const TEN = ['1.111', '1.1.1', '1.1.1', '1.1.1', '1.111'], TAU = Math.PI * 2, GAP = 0.0255; // between two dots, as a part of his height
const ease = (t: number) => t * t * (3 - 2 * t), part = (t: number, a: number, b: number) => ease(clamp((t - a) / (b - a)));
const add = (a: V, b: V, k = 1): V => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], unit = (a: V): V => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const layer = (w: number, h: number, z: number, fixed: boolean, name: string) => {
  const canvas = Object.assign(document.createElement('canvas'), { className: name }), s = Math.min(2, devicePixelRatio || 1);
  canvas.width = w * s; canvas.height = h * s; canvas.setAttribute('aria-hidden', 'true');
  Object.assign(canvas.style, { position: fixed ? 'fixed' : 'absolute', left: '0', top: '0', width: `${w}px`, height: `${h}px`, zIndex: String(z), pointerEvents: 'none' });
  return { canvas, s, g: canvas.getContext('2d')! };
};

/** The goal around the seat. hit(): the ball is in the net. */
function goal(seat: () => Place) {
  const { w } = seat(), W = w * 1.5, H = w * 1.15, { canvas, s, g } = layer(W, H, -1, false, 'goal');
  (document.querySelector('.dot-canvas') ?? document.body.lastElementChild!).before(canvas);
  const wide = w * 0.47, top = H * 0.1, foot = top + w * 0.86, step = w * 0.052, cx = W / 2, r = w * 0.0175;
  const dot = (x: number, y: number, size: number, c: number[], light = 1) => { g.fillStyle = `rgb(${c.map((v) => v * light).join()})`; g.beginPath(); g.arc(x, y, size, 0, 7); g.fill(); };
  let struck = -1;
  return {
    hit() { struck = performance.now(); },
    /** open: 0 to 1, his dots come one after the other and go again. */
    draw(open: number, now: number) {
      const at = seat(), t = struck < 0 ? 9 : (now - struck) / 1000, push = Math.exp(-t * 3.2) * Math.cos(t * 15) * w * 0.11, my = top + w * 0.5;
      canvas.style.transform = `translate(${at.x - W / 2}px, ${at.y + at.w * 0.41 - foot}px)`;
      g.setTransform(s, 0, 0, s, 0, 0); g.clearRect(0, 0, W, H);
      const come = (k: number) => clamp(open * 2 - k); // k: 0 for the first dots, 1 for the last
      for (let y = top + step; y < foot; y += step) for (let x = cx - wide + step; x < cx + wide - step / 2; x += step) {
        const dx = x - cx, dy = y - my, near = Math.exp(-(dx * dx + dy * dy) / (w * w * 0.07)), k = come(0.3 + 0.7 * ((y - top) / (foot - top)));
        if (k) dot(x + (dx / w) * near * push * 4, y + (dy / w) * near * push * 4 - Math.sin(((x - cx) / wide) * 1.57 + 1.57) * -w * 0.012, r * 0.42 * k * (1 + near * Math.max(0, push / w) * 5), SAND);
      }
      const bar = (x0: number, y0: number, x1: number, y1: number, from: number) => { const n = Math.round(Math.hypot(x1 - x0, y1 - y0) / (r * 2.25)); for (let i = 0; i <= n; i++) for (const [o, light] of [[-1.1, 0.92], [1.1, 0.76]] as const) { const u = i / n, k = come(from + 0.4 * u), up = y0 === y1; if (k) dot(lerp(x0, x1, u) + (up ? 0 : o * r), lerp(y0, y1, u) + (up ? o * r : 0), r * k, WHITE, light); } };
      bar(cx - wide, foot, cx - wide, top, 0); bar(cx + wide, foot, cx + wide, top, 0); bar(cx - wide, top, cx + wide, top, 0.3);
    },
    remove() { canvas.remove(); },
  };
}

/** Resolves when the ball leaves his foot, with the function to call when it is in the net. He celebrates and goes by himself. */
export function kick({ size, ball, put, seat, spin, mine }: Kick) {
  return new Promise<false | (() => void)>((done) => {
    const r = size * 0.34, H = clamp(size * 0.95, 125, Math.min(330, innerHeight * 0.46)), W = H * 1.7, T = H * 1.45, ground = innerHeight - 8;
    const { canvas, s, g } = layer(W, T, 16, true, 'kicker'), net = goal(seat);
    document.body.append(canvas);
    const from = ball(), dir = seat().x - scrollX >= from.x ? 1 : -1;
    const stand = clamp(from.x, r + H * 0.34, innerWidth - r - H * 0.34), at = stand - dir * (r * 0.8 + H * 0.12), far = dir > 0 ? -H * 0.5 : innerWidth + H * 0.5;
    const RUN = clamp(Math.abs(at - far) / (H * 3.6), 0.5, 1.05), SWING = 0.42, JOY = 1.25, OFF = clamp(Math.abs(at - far) / (H * 3.4), 0.5, 1.2), start = performance.now();
    let gone = false, y = from.y, vy = 0, last = start;

    let right: V = [1, 0, 0], ahead: V = [0, 0, -1];
    /** The skin of a round limb from a to b, as dots on its near side. color(u, x, back): along it, from his left to his right, 1 on his back. */
    const limb = (a: V, b: V, ra: number, rb: number, color: (u: number, x: number, back: number) => number[]) => {
      const axis = unit(add(b, a, -1)), long = Math.hypot(...add(b, a, -1)), e1 = unit(add(right, axis, -(right[0] * axis[0] + right[1] * axis[1] + right[2] * axis[2]))), e2 = cross(axis, e1);
      const flip = e2[0] * ahead[0] + e2[1] * ahead[1] + e2[2] * ahead[2] > 0 ? -1 : 1;
      g.strokeStyle = PAGE; g.lineCap = 'round'; g.lineWidth = Math.min(ra, rb) * 1.96 * H; g.beginPath(); g.moveTo(a[0] * H, -a[1] * H); g.lineTo(b[0] * H, -b[1] * H + 0.01); g.stroke(); // what is behind him does not shine through
      const rows = Math.max(2, Math.round((long + ra + rb) / (GAP * 0.92)));
      for (let i = 0; i <= rows; i++) {
        const d = lerp(-ra * 0.94, long + rb * 0.94, i / rows), over = d < 0 ? d / ra : d > long ? (d - long) / rb : 0, full = lerp(ra, rb, clamp(d / (long || 1))), wide = full * Math.sqrt(1 - over * over), n = Math.max(1, Math.round((TAU * wide) / GAP));
        for (let k = 0; k < n; k++) {
          const q = ((k + (i % 2) / 2) / n) * TAU, c = Math.cos(q), z = Math.sin(q), flat = Math.sqrt(1 - over * over);
          const nx = (e1[0] * c + e2[0] * z) * flat + axis[0] * over, ny = (e1[1] * c + e2[1] * z) * flat + axis[1] * over, nz = (e1[2] * c + e2[2] * z) * flat + axis[2] * over;
          if (nz < 0.06) continue;
          const light = 0.8 + 0.3 * (nx * -0.42 + ny * 0.66 + nz * 0.5), rgb = color(clamp(d / (long || 1)), c * flat, z * flip * flat), m = add(a, axis, d);
          g.fillStyle = `rgb(${rgb.map((v) => Math.min(255, v * light)).join()})`; g.beginPath();
          g.ellipse((m[0] + (e1[0] * c + e2[0] * z) * wide) * H, -(m[1] + (e1[1] * c + e2[1] * z) * wide) * H, GAP * 0.43 * H * Math.max(0.4, nz), GAP * 0.43 * H, Math.atan2(-ny, nx), 0, 7); g.fill();
        }
      }
    };
    const reach = (p: V, angle: number, long: number, out = 0): V => { const f = Math.sin(angle) * long, d = -Math.cos(angle) * long; return add(add(add(p, ahead, f), [0, 1, 0], d), right, out * long); }; // 0: down, forwards is positive

    function draw(t: number) {
      const run = clamp(t / RUN), swing = clamp((t - RUN) / SWING), joy = clamp((t - RUN - SWING) / JOY), off = clamp((t - RUN - SWING - JOY) / OFF), pace = t < RUN ? 1 : off > 0 ? Math.min(1, off * 6) : Math.max(0, 1 - swing * 6);
      const x = off > 0 ? lerp(at, far, off ** 1.3) : lerp(far, at, 1 - (1 - run) ** 1.3), up = part(joy, 0, 0.16) * (1 - part(joy, 0.86, 1)), hop = up * Math.abs(Math.sin(joy * JOY * 7.5)) * 0.11, step = t * 14;
      const turn = off > 0 ? lerp(0.35, -1.05, part(off, 0, 0.18)) : lerp(1.0, 0.35, Math.max(part(t, RUN * 0.8, RUN + SWING * 0.3), 0)) * (1 - 0.65 * up), yaw = turn * dir; // he runs to the side and into the page, so we see his back
      ahead = [Math.sin(yaw), 0, -Math.cos(yaw)]; right = [Math.cos(yaw), 0, Math.sin(yaw)];
      const back = part(swing, 0, 0.4), through = part(swing, 0.4, 0.62), calm = joy > 0 ? 1 : part(swing, 0.82, 1), shot = (1 - calm) * (swing > 0 ? 1 : 0);
      const lean = 0.2 * pace + (0.12 * through - 0.1 * back) * shot, bob = Math.abs(Math.sin(step)) * 0.03 * pace + hop;
      const hip: V = [0, 0.345 + bob, 0], neck = add(add(hip, ahead, Math.sin(lean) * 0.31), [0, 1, 0], Math.cos(lean) * 0.31), shoulders = add(neck, [0, -1, 0], 0.045);
      g.setTransform(s, 0, 0, s, 0, 0); g.clearRect(0, 0, W, T); g.translate(W / 2, T - H * 0.05);
      g.save(); g.scale(1, 0.16); g.fillStyle = 'rgb(80 60 50 / 0.14)'; g.beginPath(); g.arc(0, 0, H * (0.2 - hop * 0.5), 0, 7); g.fill(); g.restore();

      const parts: [number, () => void][] = [], put3 = (depth: number, f: () => void) => parts.push([depth, f]);
      const leg = (side: number, thigh: number, bend: number) => {
        const h = add(hip, right, side * 0.062), knee = reach(h, thigh, 0.15), foot = reach(knee, thigh - bend, 0.15), toe = add(foot, unit(add(ahead, [0, 1, 0], -0.1 - bend * 0.55)), 0.06);
        put3(Math.min(knee[2], foot[2]) - 0.02, () => { limb(foot, toe, 0.036, 0.03, () => GOLD); limb(knee, foot, 0.043, 0.036, (u) => (u > 0.3 ? WHITE : SKIN)); limb(h, knee, 0.066, 0.052, (u) => (u < 0.78 ? NIGHT : SKIN)); });
      };
      const arm = (side: number, swingBy: number, bend: number) => {
        const a = add(shoulders, right, side * 0.135), elbow = reach(a, lerp(swingBy, 2.75, up), 0.115, side * lerp(0.25, 0.42, up)), hand = reach(elbow, lerp(swingBy + bend, 3.05, up), 0.115, side * 0.12);
        put3((a[2] + hand[2]) / 2 + 0.01, () => { limb(elbow, hand, 0.032, 0.034, () => SKIN); limb(a, elbow, 0.05, 0.038, (u) => (u < 0.62 ? SKY : SKIN)); });
      };
      const stride = Math.sin(step) * 0.95 * pace, near = (v: number) => Math.max(0.06, v), kicking = dir; // he shoots with the foot that is next to the ball
      for (const side of [-1, 1]) {
        const mine = side === kicking ? 1 : -1, shoots = side === kicking ? shot : 0;
        leg(side, stride * mine + (-1.05 * back + 2.3 * through) * shoots, near((0.75 - Math.cos(step + (mine > 0 ? 0 : Math.PI)) * 0.75) * pace) + 1.3 * back * (1 - through) * shoots);
        arm(side, -stride * mine * 0.9 + (side === kicking ? -0.9 * through : 0.9 * back) * shot, 1.2 * pace + 0.2);
      }
      put3(0.03, () => {
        limb(hip, add(hip, [0, 1, 0], 0.03), 0.112, 0.115, () => NIGHT);
        limb(add(hip, unit(add(neck, hip, -1)), 0.075), add(neck, [0, -1, 0], 0.075), 0.115, 0.13, (_, x) => (Math.abs(Math.round(x * 3.4)) % 2 ? WHITE : SKY));
        const spine = unit(add(neck, hip, -1)), middle = add(hip, spine, 0.185), up3 = spine;
        TEN.forEach((row, j) => [...row].forEach((on, i) => { // the ten, on his back
          if (on !== '1') return;
          const across = (i - 2) * 0.0285, deep = Math.sqrt(0.128 ** 2 - across ** 2), m = add(add(add(middle, right, across), up3, (2 - j) * 0.0285), ahead, -deep), nz = (right[2] * across - ahead[2] * deep) / 0.128;
          if (nz > 0.1) { g.fillStyle = `rgb(${NIGHT.join()})`; g.beginPath(); g.ellipse(m[0] * H, -m[1] * H, 0.0148 * H * Math.max(0.45, nz), 0.0148 * H, 0, 0, 7); g.fill(); }
        }));
      });
      const head = add(add(neck, ahead, Math.sin(lean) * 0.08), [0, 1, 0], 0.115);
      put3(0.05, () => {
        limb(add(neck, [0, -1, 0], 0.02), add(neck, [0, 1, 0], 0.03), 0.05, 0.05, () => SKIN);
        for (const side of [-1, 1]) limb(add(head, right, side * 0.138), add(add(head, right, side * 0.142), [0, -1, 0], 0.02), 0.022, 0.02, () => SKIN); // his ears
        limb(add(head, [0, -1, 0], 0.012), add(head, [0, 1, 0], 0.012), 0.132, 0.14, (u, _, behind) => (behind < -0.35 && u < 0.6 ? SKIN : HAIR));
      });
      parts.sort((a, b) => a[0] - b[0]).forEach(([, f]) => f());
      canvas.style.transform = `translate(${x - W / 2}px, ${ground - T + H * 0.05}px)`;
    }

    function frame(now: number) {
      const t = (now - start) / 1000, dt = Math.min(0.034, (now - last) / 1000), all = RUN + SWING + JOY + OFF;
      last = now;
      if (t > all || (!gone && !mine()) || !canvas.isConnected) { canvas.remove(); net.remove(); if (!gone) done(false); return; }
      if (!gone) { // the ball comes to rest, and waits for the foot
        vy += 2600 * dt; y += vy * dt; if (y > innerHeight - r) { y = innerHeight - r; vy = Math.abs(vy) > 160 ? vy * -0.5 : 0; }
        put(lerp(from.x, stand, ease(clamp(t / RUN))), y);
        if (t > RUN + SWING * 0.52) { gone = true; spin(dir * 2); done(net.hit); }
      }
      net.draw(Math.min(part(t, 0, 0.6), 1 - part(t, all - 0.7, all)), now);
      draw(t);
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  });
}
