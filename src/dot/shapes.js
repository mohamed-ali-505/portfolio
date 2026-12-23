// Dot changes his shape while he jumps. Loaded at the first press on him, see dot.js.
// A click is always his normal jump. Held down, he turns faster and faster, leaps, his dots fly apart at the highest point, and he lands as something else.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const { clamp, smoothstep, lerp } = THREE.MathUtils, TURN = Math.PI * 2;
const color = (hex) => new THREE.Color(hex);
const DARK = color('#A8432F'), DOT = color('#EE6A43'), LIGHT = color('#FFB083'), INK = color('#231a16'), CREAM = color('#FFF1DC'), SILVER = color('#80879b'), SAND = color('#e2bb84');
const chance = (i, k = 1) => { const v = Math.sin(i * 12.9898 * k + k * 78.233) * 43758.5453; return v - Math.floor(v); };
const ballPoint = (i, n) => { const y = 1 - (2 * (i + 0.5)) / n, r = Math.sqrt(1 - y * y), a = i * Math.PI * (3 - Math.sqrt(5)); return new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r); };
const sphere = (r) => new THREE.SphereGeometry(r, 48, 32);

// A shape is a list of dots { p: place, n: the side it looks to, c: colour, w: size, part } and
// core: what hides the dots behind it and throws the shadow. front: where his face sits. g, jumps, bounce, heavy, slow, spins: how he moves in it.
const builders = {
  football(count) {
    const t = (1 + Math.sqrt(5)) / 2, five = [], six = [];
    for (const a of [-1, 1]) for (const b of [-t, t]) five.push([0, a, b], [a, b, 0], [b, 0, a]);
    for (const a of [-1, 1]) for (const b of [-1, 1]) { for (const d of [-1, 1]) six.push([a, b, d]); six.push([0, a / t, b * t], [a / t, b * t, 0], [a * t, 0, b / t]); }
    // Turned so that a white field is in front, with a black one above it: so no black dots lie under his eyes and his mouth.
    const unit = (v) => new THREE.Vector3(...v).normalize(), tilt = new THREE.Quaternion().setFromUnitVectors(unit(six[0]), new THREE.Vector3(0, -0.1, 1).normalize());
    const top = five.map((v) => unit(v).applyQuaternion(tilt)).sort((a, b) => b.z - a.z)[0], roll = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2 - Math.atan2(top.y + 0.1, top.x));
    const to = (l) => l.map((v) => unit(v).applyQuaternion(tilt).applyQuaternion(roll)), F = to(five), S = to(six);
    const dots = Array.from({ length: count }, (_, i) => {
      const p = ballPoint(i, count), near = (l) => l.map((v) => v.angleTo(p)).sort((a, b) => a - b), f = near(F)[0], [s, s2] = near(S);
      const seam = f > 0.36 && s2 - s < 0.075;
      return { p, n: p, c: f < 0.36 || seam ? INK : CREAM, w: f < 0.36 ? 1.16 : seam ? 0.6 : 1.12 };
    });
    return { dots, core: sphere(0.975), bounce: 0.68, jumps: [0.085, 0.112, 0.135], g: 1, ball: true };
  },
  disco(count) {
    const dots = [], rows = 30, step = Math.PI / rows;
    for (let r = 0; r < rows; r++) {
      const v = (r + 0.5) * step, n = Math.max(3, Math.round((Math.sin(v) * TURN) / step));
      for (let k = 0; k < n; k++) { const a = (k / n) * TURN, p = new THREE.Vector3(Math.sin(v) * Math.sin(a), Math.cos(v), Math.sin(v) * Math.cos(a)); dots.push({ p, n: p, c: DARK, w: 1.4, tile: true }); }
    }
    for (let i = 0; i < 9; i++) dots.push({ p: new THREE.Vector3(0, 1.02 + i * 0.045, 0), n: new THREE.Vector3(0, 0, 1), c: INK, w: 0.8, still: true });
    for (let i = 0; dots.length < count; i++) { const n = ballPoint((i * 89) % 340, 340); dots.push({ p: n, n, c: DOT, w: 1.9, light: true }); } // what his mirrors throw into the room, only for the party
    return { dots: dots.slice(0, count), core: sphere(0.97), g: 0.9, jumps: [0.085, 0.108, 0.13], disco: true, act: 9000 };
  },
  planet(count) {
    const size = 0.76, ring = 620, dots = Array.from({ length: count - ring }, (_, i) => {
      const n = ballPoint(i, count - ring), band = Math.sin(n.y * 9 + Math.sin(n.x * 3) * 0.35);
      return { p: n.clone().multiplyScalar(size), n, c: band > 0.45 ? LIGHT : band < -0.5 ? DARK : DOT, w: 0.98 };
    });
    const lines = [1.0, 1.09, 1.18, 1.32, 1.41], all = lines.reduce((a, b) => a + b);
    lines.forEach((r, l) => { const n = l === 4 ? count - dots.length : Math.round((ring * r) / all); for (let k = 0; k < n; k++) { const a = ((k + l / 2) / n) * TURN; dots.push({ p: new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r), n: new THREE.Vector3(0, 1, 0), c: l === 3 ? DARK : l === 1 ? LIGHT : SAND, w: 1.02, part: 1 }); } });
    return { dots, core: sphere(size * 0.965), front: [size * 0.92, size * 0.92, 0.1, 0.06], g: 0.8, jumps: [0.078, 0.1, 0.122], ring: true, act: 3200, bare: true };
  },
  pharaoh(count) {
    // The cloth: an outline seen from the front, wide at the shoulders, with a window for the face and two strips that hang down.
    const wide = (y) => (y > 0.3 ? 0.86 * Math.sqrt(Math.max(0, 1 - ((y - 0.3) / 0.74) ** 2)) : lerp(0.86, 1.2, clamp((0.3 - y) / 0.95, 0, 1) ** 0.85)), deep = (y) => Math.min(0.66, wide(y) * 0.78);
    const dots = [], face = 340, down = 0.084, cloth = [];
    for (let i = 0; i < face * 2.4 && dots.length < face; i++) { const n = ballPoint(i, Math.round(face * 2.4)); if (n.z > -0.05 && n.y < 0.62 && n.y > -0.9) dots.push({ p: new THREE.Vector3(n.x * 0.66, n.y * 0.72 - 0.06, n.z * 0.7 + 0.12), n, c: DOT, w: 1.24 }); }
    for (let row = 0, y = 1.0; y > -0.72; row++, y = 1.0 - row * down) {
      const w = wide(y), d = deep(y), n = Math.max(5, Math.round((Math.PI * (w + d)) / 0.098));
      for (let k = 0; k < n; k++) {
        const a = ((k + (row % 2) / 2) / n) * TURN, x = Math.sin(a) * w, z = Math.cos(a) * d;
        if (z > 0 && y < 0.44 && Math.abs(x) < 0.68) continue; // the window
        const band = y < 0.55 && y > 0.4 && z > -0.1;
        const line = Math.floor((y + Math.max(0, Math.abs(x) - 0.62) * 0.75 + 2) / down) % 2;
        cloth.push({ p: new THREE.Vector3(x, y, z), n: new THREE.Vector3(Math.sin(a) / w, y > 0.3 ? (y - 0.3) * 1.5 : 0.1, Math.cos(a) / d).normalize(), c: band ? SAND : line ? INK : SAND, w: 1.55 });
      }
    }
    for (const side of [-1, 1]) for (let r = 0; r < 9; r++) for (let k = 0; k < 4; k++) dots.push({ p: new THREE.Vector3(side * (0.57 + k * 0.088), -0.26 - r * down, 0.55), n: new THREE.Vector3(side * 0.15, 0, 1).normalize(), c: r % 2 ? INK : SAND, w: 1.5 });
    for (let i = 0; i < 16; i++) { const t = i / 15; dots.push({ p: new THREE.Vector3(Math.sin(t * 5) * 0.03, 0.46 + t * 0.3, 0.68 + Math.sin(t * Math.PI) * 0.12), n: new THREE.Vector3(0, 0, 1), c: t > 0.75 ? DOT : DARK, w: 1.35 }); } // the cobra
    for (let r = 0; r < 7; r++) for (let k = 0; k < 7; k++) { const a = (k / 7) * TURN; dots.push({ p: new THREE.Vector3(Math.cos(a) * 0.075, -0.64 - r * 0.052, 0.6 + Math.sin(a) * 0.075), n: new THREE.Vector3(Math.cos(a), 0, Math.sin(a)), c: r % 2 ? DARK : INK, w: 0.95 }); } // the beard
    for (let i = 0; i < 44; i++) { const r = 0.3 * Math.sqrt((i + 0.5) / 44), a = i * 2.39996; cloth.push({ p: new THREE.Vector3(Math.cos(a) * r, 1.06 - r * r * 0.6, Math.sin(a) * r * 0.78), n: new THREE.Vector3(0, 1, 0), c: SAND, w: 1.55 }); } // closed at the top
    dots.push(...cloth);
    // A black cat with a collar. It sits behind him until its moment comes.
    const cat = (x, y, z, c, w = 1.45, more = {}) => dots.push({ p: new THREE.Vector3(x, y, z), n: new THREE.Vector3(x, 0.05, z + 0.1).normalize(), c, w, cat: 1, ...more });
    for (let i = 0; i < 78; i++) { const b = ballPoint(i, 78); cat(b.x * (0.17 - b.y * 0.04), 0.23 + b.y * 0.23, b.z * 0.15, b.y > 0.62 && b.y < 0.86 ? DOT : INK); }
    for (let i = 0; i < 40; i++) { const b = ballPoint(i, 40); cat(b.x * 0.145, 0.56 + b.y * 0.12, 0.03 + b.z * 0.125, INK); }
    for (const side of [-1, 1]) { [[0.09, 0.66], [0.115, 0.7], [0.11, 0.74], [0.07, 0.69]].forEach(([x, y]) => cat(side * x, y, 0.03, INK, 1.1)); cat(side * 0.055, 0.58, 0.165, color('#ffc45e'), 1.05); }
    for (let i = 0; i < 13; i++) cat(0.15 + i * 0.022, 0.05, -0.04, INK, 1.1, { tail: i / 12 });
    const outline = Array.from({ length: 28 }, (_, i) => { const y = -0.74 + (i / 27) * 1.74; return new THREE.Vector2(Math.max(0.001, wide(y) * 0.95), y); });
    const inside = new THREE.LatheGeometry([new THREE.Vector2(0.001, -0.74), ...outline], 48); inside.scale(1, 1, 0.52);
    const head = sphere(1); head.scale(0.63, 0.69, 0.67); head.translate(0, -0.06, 0.12);
    const strips = [-1, 1].map((s) => { const b = new THREE.BoxGeometry(0.32, 0.78, 0.1); b.translate(s * 0.7, -0.6, 0.46); return b; });
    return { dots, core: mergeGeometries([inside, head, ...strips].map((x) => (x.index ? x.toNonIndexed() : x))), front: [0.68, 0.72, -0.05, 0.12, 0.74], act: 5600, clear: 0.5, g: 1.9, jumps: [0.1, 0.122, 0.142], heavy: 1, proud: true };
  },
  pie(count) {
    // A pizza that is cut like a pie chart.
    const R = 1.1, half = 0.17, cuts = [0, 0.2, 0.52, 1], tones = ['#ffd27f', '#ffb347', '#ffc25f'].map(color), CRUST = color('#c9783a'), BASE = color('#dda05e'); // the first slice opens
    const salami = [[0.52, 0.62], [-0.66, 0.6], [-0.84, -0.12], [0.84, -0.1], [0.55, -0.68], [-0.42, -0.76], [-0.02, 0.76], [0.16, -0.7]];
    const at = (a) => ((Math.PI / 2 - a + TURN * 2) % TURN) / TURN, dots = [];
    const slice = (x, y) => { const v = at(Math.atan2(y, x)); return cuts.findIndex((c, i) => v >= c && v < (cuts[i + 1] ?? 2)); };
    const add = (x, y, z, n, w, c) => {
      const s = slice(x, y), mid = Math.PI / 2 - ((cuts[s] + cuts[s + 1]) / 2) * TURN;
      dots.push({ p: new THREE.Vector3(x + Math.cos(mid) * 0.035, y + Math.sin(mid) * 0.035, z), n, c: c ?? (salami.some(([a, b]) => Math.hypot(x - a, y - b) < 0.155) ? DARK : tones[s]), w, part: s === 0 ? 1 : 0 });
    };
    for (const [n, side, w] of [[850, 1, 1.32], [390, -1, 1.95]]) for (let i = 0; i < n; i++) { const r = R * Math.sqrt((i + 0.5) / n), a = i * 2.39996; add(Math.cos(a) * r, Math.sin(a) * r, half * side, new THREE.Vector3(0, 0, side), w, side < 0 ? BASE : r > R * 0.93 ? CRUST : undefined); }
    for (let r = 0; r < 3; r++) for (let k = 0; k < 84; k++) { const a = ((k + (r % 2) / 2) / 84) * TURN; add(Math.cos(a) * R, Math.sin(a) * R, half - 0.06 - r * 0.1, new THREE.Vector3(Math.cos(a), Math.sin(a), 0), 1.35, CRUST); }
    const wedge = (from, to) => { const a0 = Math.PI / 2 - to * TURN, a1 = Math.PI / 2 - from * TURN, s = new THREE.Shape(); s.moveTo(0, 0); s.absarc(0, 0, R * 0.985, a0, a1, false); s.closePath(); const g = new THREE.ExtrudeGeometry(s, { depth: half * 2 - 0.03, bevelEnabled: false, curveSegments: 40 }); g.translate(0, 0, -half); return g; };
    const out = Math.PI / 2 - (cuts[1] / 2) * TURN;
    return { dots, core: wedge(cuts[1], 1), piece: wedge(0, cuts[1]), out: [Math.cos(out), Math.sin(out)], front: [1.02, 1, 0, 0.0, 0.24], act: 2600, clear: 0.75, g: 1.1, jumps: [0.085, 0.11, 0.132], heavy: 0.4 };
  },
  cup(count) {
    // A mug: the wall, a light rim, the coffee, a handle, and steam that rises.
    const R = 0.78, low = -0.92, high = 0.5, rows = 18, dots = [], wide = (y) => R * (0.9 + 0.1 * clamp((y - low) / 0.5, 0, 1)), COFFEE = color('#5a2c1a');
    for (let r = 0; r < rows; r++) { const y = low + (r / (rows - 1)) * (high - low), w = wide(y), n = Math.round((w * TURN) / 0.083); for (let k = 0; k < n; k++) { const a = ((k + (r % 2) / 2) / n) * TURN, rim = r >= rows - 1, band = r === 2 || r === 3; dots.push({ p: new THREE.Vector3(Math.sin(a) * w, y, Math.cos(a) * w), n: new THREE.Vector3(Math.sin(a), 0, Math.cos(a)), c: rim ? CREAM : band ? LIGHT : DARK.clone().lerp(DOT, clamp(0.5 - Math.sin(a) * 0.35 + y * 0.35, 0, 1)), w: rim ? 1.35 : 1.25 }); } }
    for (let i = 0; i < 150; i++) { const r = 0.69 * Math.sqrt((i + 0.5) / 150), a = i * 2.39996; dots.push({ p: new THREE.Vector3(Math.cos(a) * r, high - 0.05, Math.sin(a) * r), n: new THREE.Vector3(0, 1, 0), c: r < 0.3 ? SAND : COFFEE, w: 1.35 }); }
    for (let r = 0; r < 13; r++) for (let k = 0; k < 6; k++) { const a = -1.35 + (r / 12) * 2.7, b = (k / 6) * TURN, o = 0.34 + Math.cos(b) * 0.075, n = new THREE.Vector3(Math.cos(a) * Math.cos(b), Math.sin(a) * Math.cos(b), Math.sin(b)); dots.push({ p: new THREE.Vector3(0.72 + Math.cos(a) * o, -0.2 + Math.sin(a) * o, Math.sin(b) * 0.075), n, c: DOT, w: 1.1 }); }
    for (let i = 0; i < 48; i++) dots.push({ p: new THREE.Vector3(((i % 3) - 1) * 0.26, high, 0), n: new THREE.Vector3(0, 0, 1), c: SAND, w: 1, steam: (Math.floor(i / 3) + 0.5) / 16, side: i % 3 });
    for (let i = 0; i < 120; i++) dots.push({ p: new THREE.Vector3(0, high - 0.2, 0), n: new THREE.Vector3(0, 1, 0), c: COFFEE, w: 1.5, pour: (i + 0.5) / 120 });
    const wall = new THREE.CylinderGeometry(R * 0.965, R * 0.87, high - low - 0.06, 48); wall.translate(0, (high + low) / 2 - 0.03, 0);
    const loop = new THREE.TorusGeometry(0.34, 0.06, 10, 24, 2.7); loop.rotateZ(-1.35); loop.translate(0.72, -0.2, 0);
    return { dots, core: mergeGeometries([wall, loop]), front: [0.76, 0.76, -0.16, 0.06, 0.8], act: 4600, clear: 0.33, g: 1.3, jumps: [0.08, 0.105, 0.13], heavy: 0.7 };
  },
  // The secret one: a rubber duck, the oldest tool for finding bugs.
  duck(count) {
    const parts = [ // middle, half sizes, share of the dots
      { m: [0, -0.52, -0.08], r: [0.92, 0.55, 0.78], n: 0.5 }, { m: [0, 0.34, 0.1], r: [0.58, 0.56, 0.56], n: 0.3 },
      { m: [-0.84, -0.42, -0.1], r: [0.13, 0.25, 0.4], n: 0.07 }, { m: [0.84, -0.42, -0.1], r: [0.13, 0.25, 0.4], n: 0.07 }, { m: [0, 0.12, 0.7], r: [0.27, 0.085, 0.24], n: 0.06, beak: 1 }];
    const inside = (p, own) => parts.some((q) => q !== own && ((p.x - q.m[0]) / q.r[0]) ** 2 + ((p.y - q.m[1]) / q.r[1]) ** 2 + ((p.z - q.m[2]) / q.r[2]) ** 2 < 0.96);
    const dots = parts.flatMap((q, k) => { const n = Math.round(count * q.n); return Array.from({ length: n }, (_, i) => {
      const b = ballPoint(i, n), v = new THREE.Vector3(b.x * q.r[0] + q.m[0], b.y * q.r[1] + q.m[1], b.z * q.r[2] + q.m[2]);
      return { p: v, n: new THREE.Vector3(b.x / q.r[0], b.y / q.r[1], b.z / q.r[2]).normalize(), c: q.beak ? DARK : color(k > 1 ? '#ff9d3c' : '#ffbe3d').lerp(b.y > 0 ? CREAM : DOT, Math.abs(b.y) * (b.y > 0 ? 0.35 : 0.55)), w: q.beak ? 1.1 : k > 1 ? 1.15 : 1.3, hidden: inside(v, q) };
    }); }).filter((d) => !d.hidden);
    const core = mergeGeometries(parts.map(({ m, r }) => { const g = sphere(0.965); g.scale(...r); g.translate(...m); return g; }));
    return { dots, core, front: [0.6, 0.6, 0.36, 0.1], g: 0.9, jumps: [0.075, 0.1, 0.13], bounce: 0.35 };
  },
};
export const names = Object.keys(builders);
const G = 0.006, STAY = 14_000, WIND = 1400;

export function createShapes({ dots, points, filled, secret, core, front, skin, head, still, body, onRoom, onShape }) {
  const count = points.length, own = { g: 1, jumps: [0.085, 0.112, 0.135], name: '', core: core.geometry, front: [1, 1, 0], dots: points.map((p, i) => ({ p, n: p, c: new THREE.Color().fromArray(dots.instanceColor.array, i * 3), w: 1 })) };
  const made = { '': own };
  const piece = new THREE.Mesh(own.core, core.material); piece.castShadow = true; piece.visible = false; piece.renderOrder = -1;
  core.parent.add(piece);
  /** The dots of a shape in the order of the dots of Dot, from the top to the bottom: so none crosses the whole picture. */
  const make = (name) => made[name] ??= (() => {
    const s = builders[name](count), list = s.dots.slice(0, count);
    while (list.length < count) list.push({ ...list[(list.length * 7) % s.dots.length], w: 0 }); // spare dots hide
    return { front: [1, 1, 0], ...s, name, dots: list.sort((a, b) => b.p.y - a.p.y) };
  })();

  // A different one each time. After the hidden game the secret one comes first when he is held, and then it is one of them.
  // What was there is remembered for this visit, so a new page does not begin again.
  const stored = (() => { try { return JSON.parse(sessionStorage.getItem('shapes') ?? '{}'); } catch { return {}; } })();
  let bag = (stored.bag ?? []).filter((n) => n in builders), shown = !!stored.shown;
  const next = (byHand = true) => {
    const duck = byHand && secret() && !shown;
    if (duck) { shown = true; bag = bag.filter((n) => n !== 'duck'); }
    if (!secret()) { shown = false; bag = bag.filter((n) => n !== 'duck'); }
    if (!duck && !bag.length) {
      bag = names.filter((n) => n !== 'duck' || secret()).sort(() => Math.random() - 0.5);
      if (bag.at(-1) === now.name) bag.unshift(bag.pop());
    }
    const name = duck ? 'duck' : bag.pop();
    try { sessionStorage.setItem('shapes', JSON.stringify({ bag, shown })); } catch { /* private mode: only for this page */ }
    return make(name);
  };

  let now = own, morph = null, wish = null;            // the shape he has, the way to the next one, and the one that waits for the highest point
  // body = { y, vy, spin }: shared with dot.js, which moves him while he is Dot.
  let air = false, up = 0, fade = 0.92, lean = 0, squash = 0, squashV = 0, lag = 0, lagV = 0, open = 0, openV = 0, pride = 0;
  let last = 0, room = 1, calls = [], kicks = 0;
  let dizzy = 0, hand = 0, touching = false;           // after a fall, and how far his dots make room for the pointer
  const finger = new THREE.Vector3(0, 0, 1);
  let held = 0, wound = 0, loose = 0;                  // since when he is held, how far he is wound up (0 to 1), how loose his dots are
  const setRoom = (r) => { if (r !== room) { room = r; onRoom(r); } };
  const p = new THREE.Vector3(), n = new THREE.Vector3(), q = new THREE.Quaternion(), size = new THREE.Vector3(), m4 = new THREE.Matrix4(), z = new THREE.Vector3(0, 0, 1), c = new THREE.Color(), white = new THREE.Color(1.9, 1.75, 1.5);
  const mirror = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);
  let kept = false, off = 0, pull = null, tilt = 0, tiltV = 0, splash = 0, shake = 0;  // in the hand of the visitor, and how a shape answers when it cannot be thrown
  // Each shape that cannot be thrown has its own act: the coffee spills, the cat comes, the pizza is tossed, the ring swings like a hoop.
  let actAt = 0, act = 0, rested = 0, tip = 0, whirl = 0, hoop = 0, cat = 0, party = 0;
  const between = (a, b) => { const e = clamp((act - a) / (b - a), 0, 1); return e * e * (3 - 2 * e); }, upright = new THREE.Quaternion(), FLAT = new THREE.Vector3(0, 0, 1), dish = new THREE.Vector3(), beam = new THREE.Color();
  function perform(t) {
    if (still || !now.act || actAt || air || morph || wish || held) return;
    actAt = t; if (!now.ring) setRoom(1.8);
    if (now.piece) { air = true; body.vy = up = 0.085; }
  }
  // The beams of the party: a fan of soft light behind him.
  const RAYS = 9, fan = new THREE.BufferGeometry(), rays = new THREE.Mesh(fan, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }));
  fan.setAttribute('position', new THREE.BufferAttribute(new Float32Array(RAYS * 9), 3)); fan.setAttribute('color', new THREE.BufferAttribute(new Float32Array(RAYS * 12), 4));
  rays.frustumCulled = rays.visible = false; rays.position.set(0, -0.28, -1); head.parent.parent.add(rays);
  function shine(t) {
    rays.visible = party > 0.01;
    if (!rays.visible) return;
    for (let i = 0; i < RAYS; i++) {
      const a = (i / RAYS) * TURN + t * 0.00035 + Math.sin(t * 0.0009 + i * 2.1) * 0.22, wide = 0.1 + 0.05 * Math.sin(t * 0.0013 + i), far = 1.85, glow = party * (0.42 + 0.18 * Math.sin(t * 0.0026 + i * 1.9));
      beam.setHSL((i / RAYS + t * 0.00006) % 1, 1, 0.54);
      [[0, 0], [Math.cos(a - wide) * far, Math.sin(a - wide) * far], [Math.cos(a + wide) * far, Math.sin(a + wide) * far]].forEach(([x, y], k) => { fan.attributes.position.setXYZ(i * 3 + k, x, y, 0); fan.attributes.color.setXYZW(i * 3 + k, beam.r, beam.g, beam.b, k ? 0 : glow * 1.6); });
    }
    fan.attributes.position.needsUpdate = fan.attributes.color.needsUpdate = true;
  }
  const ringTurn = new THREE.Quaternion(), ringTilt = new THREE.Euler(), axis = new THREE.Vector3();

  /** Where dot i of a shape is in this moment, with the parts that move by themselves. */
  function put(s, i, t, out) {
    const d = s.dots[i];
    out.p.copy(d.p); out.n.copy(d.n); out.c.copy(d.c); out.w = s === own ? d.w * filled[i] : d.w; // the missing points are gaps in himself only: every other shape is whole
    if (s.ring && d.part) { out.p.applyQuaternion(ringTurn); out.n.applyQuaternion(ringTurn); out.p.y += lag; }
    if (s.piece && d.part) { out.p.x += s.out[0] * open; out.p.y += s.out[1] * open; }
    if (s.piece && whirl) { out.p.applyAxisAngle(FLAT, whirl); out.n.applyAxisAngle(FLAT, whirl); }
    if (s.disco) { out.p.applyQuaternion(mirror); out.n.applyQuaternion(mirror); }
    if (d.pour) { // over the edge, down, and into a puddle that dries. In the room, not in the cup: so it is turned back
      const go = clamp((act - 0.2 - d.pour * 0.3) / 0.09, 0, 1), gone = between(0.8, 0.97), a = i * 2.39996, r = Math.sqrt(chance(i, 7)) * 0.42;
      if (!go || gone === 1 || s !== now) { out.w = 0; return out; }
      out.p.set(lerp(-0.93, -1.12 + Math.cos(a) * r, go), lerp(-0.04, -0.985, go * go) - 0.12 * tip, Math.sin(a) * r * go).applyQuaternion(upright); out.w *= 1 - gone;
      out.n.set(0, 1, 0).applyQuaternion(upright);
      return out;
    }
    if (d.cat) {
      if (s !== now || cat < 0.02) { out.w = 0; return out; }
      if (d.tail !== undefined) { const a = d.tail * 2.1, sway = Math.sin(t * 0.004 - d.tail * 2) * 0.09 * d.tail; out.p.set(0.13 + Math.sin(a) * 0.2 + sway, 0.04 + (1 - Math.cos(a)) * 0.2, -0.06); }
      else if (d.p.y > 0.46) out.p.applyAxisAngle(UP, Math.sin(t * 0.0021) * 0.55); // it looks around
      out.p.y += lerp(0.2, 1.02, cat) + Math.sin(Math.PI * cat) * 0.24; out.p.z -= (1 - cat) * 0.45; out.w *= Math.min(1, cat * 2);
      return out;
    }
    if (d.steam) { // it rises in three soft lines and fades
      const m = (d.steam + t * 0.00022) % 1, own = still ? d.steam : m;
      out.p.x += Math.sin(own * 7 + d.side * 2 + t * 0.0012) * 0.07 * (0.3 + own); out.p.y += 0.04 + own * 0.62; out.w = 1.25 * Math.sin(Math.PI * Math.min(1, own * 1.05)) * (1 + splash);
    }
    if (d.light) { // spots of light that travel around the room while he turns, on the wall behind him and on the floor
      if (s !== now || party < 0.02) { out.w = 0; return out; }
      const a = Math.atan2(d.n.x, d.n.z) + t * 0.00055, flat = Math.sqrt(1 - d.n.y * d.n.y), x = Math.sin(a) * flat * 1.62, y = d.n.y * 1.5 + 0.12, back = Math.cos(a) * flat, low = y < -0.97;
      out.w *= party * (low ? 1 : clamp((0.1 - back) * 5, 0, 1)) * (0.55 + 0.45 * Math.sin(t * 0.005 + i)) * clamp((1.58 - Math.abs(x)) * 6, 0, 1);
      out.p.set(x, low ? -0.985 : y, low ? 0.35 + back * 0.9 : -0.95).applyQuaternion(upright); out.n.set(0, low ? 1 : 0, low ? 0 : 1).applyQuaternion(upright);
      out.c.setHSL((((Math.atan2(y, x) / TURN) * 2 + t * 0.00006) % 1 + 1) % 1, 1, 0.5);
      return out;
    }
    if (d.tile) { // each small mirror catches the light for a moment while the ball turns
      const a = Math.atan2(out.n.x, out.n.z) + head.rotation.y, k = Math.floor(chance(i, 3) * 4), hit = Math.max(0, Math.cos(a * (3 + k) + d.n.y * 9 + chance(i) * 5 + t * 0.0006)) ** 14;
      const base = 0.5 + 0.5 * Math.cos(a - 0.5) * Math.sqrt(1 - d.n.y * d.n.y) + d.n.y * 0.3;
      out.c.copy(DARK).lerp(DOT, clamp(base * 1.7 - 0.45, 0, 1) * chance(i, 6) ** 0.5).lerp(CREAM, chance(i, 5) > 0.72 ? clamp(base * 1.4 - 0.4, 0, 1) : 0).lerp(SILVER, party * 0.75).lerp(white, Math.max(hit, party * Math.max(0, Math.sin(t * 0.0032 + chance(i, 8) * 40)) ** 30));
      if (party) for (let j = 0; j < 4; j++) { // four coloured lamps shine on him
        const on = Math.max(0, Math.cos(a - t * 0.0021 * (j % 2 ? 1 : -1) - j * 1.7 + d.n.y * 1.4)) ** 6;
        if (on > 0.02) out.c.lerp(beam.setHSL((j / 4 + t * 0.00006) % 1, 1, 0.42 + 0.3 * hit), on * party * (0.55 + 0.45 * chance(i, 9)));
      }
    }
    return out;
  }
  const A = { p: new THREE.Vector3(), n: new THREE.Vector3(), c: new THREE.Color(), w: 1 }, B = { p: new THREE.Vector3(), n: new THREE.Vector3(), c: new THREE.Color(), w: 1 };
  function write(t) {
    upright.copy(head.quaternion).invert();
    ringTurn.setFromEuler(ringTilt.set(0.46 + lag * 0.5 + Math.sin(t * 0.009) * 0.34 * hoop, -body.spin * 0.25, -0.2 + lag * 0.9 + Math.cos(t * 0.009) * 0.34 * hoop)); // in front it passes under his mouth
    mirror.setFromAxisAngle(UP, still ? 0 : t * 0.0009); // the mirrors turn, his face does not
    const m = morph ? morph.t : 1, burst = morph ? Math.max(loose, Math.sin(Math.PI * m) * morph.burst) : loose;
    for (let i = 0; i < count; i++) {
      const to = put(now, i, t, B); let w = to.w;
      if (morph) {
        const from = put(morph.from, i, t, A), own = clamp(m * 1.3 - chance(i, 2) * 0.3, 0, 1), e = own * own * (3 - 2 * own);
        p.lerpVectors(from.p, to.p, e); n.lerpVectors(from.n, to.n, e).normalize(); c.lerpColors(from.c, to.c, e); w = lerp(from.w, to.w, e);
        if (still) { w = m < 0.5 ? from.w * (1 - m * 2) : to.w * (m * 2 - 1); const s = m < 0.5 ? from : to; p.copy(s.p); n.copy(s.n); c.copy(s.c); }
        else { p.addScaledVector(axis.copy(ownDir(i)), burst * (0.35 + 0.65 * chance(i, 4))); w *= 1 + burst * 0.25; }
      } else { p.copy(to.p).addScaledVector(ownDir(i), burst * (0.35 + 0.65 * chance(i, 4))); n.copy(to.n); c.copy(to.c); }
      if (hand > 0.01) { // his dots step aside for the pointer, like a crowd
        const near = Math.exp(-(p.distanceToSquared(finger)) / 0.07) * hand;
        if (near > 0.01) { p.addScaledVector(axis.copy(p).sub(finger).normalize(), near * 0.16).setLength(d0i(i)); c.lerp(CREAM, near * 0.55); }
      }
      const s = 0.0275 * w;
      dots.setMatrixAt(i, m4.compose(p, q.setFromUnitVectors(z, n), size.set(s, s, s * 0.55)));
      dots.setColorAt(i, c);
    }
    dots.instanceMatrix.needsUpdate = dots.instanceColor.needsUpdate = true;
    // his face goes with the shape: smaller on the planet, flat on the pie
    const [w1, h1, y1, z1 = 0, d1 = w1] = now.front, f = morph?.from.front ?? now.front, e = m * m * (3 - 2 * m), [w0, h0, y0, z0 = 0, d0 = w0] = f;
    front.scale.set(lerp(w0, w1, e), lerp(h0, h1, e), lerp(d0, d1, e)); front.position.set(0, lerp(y0, y1, e), lerp(z0, z1, e));
    skin.visible = still ? Math.abs(m - 0.5) > 0.3 : burst < 0.3;
    const s = !morph || (m < 0.5 ? false : true) ? now : morph.from, k = morph ? Math.max(0.02, Math.abs(m * 2 - 1)) ** 0.7 : 1;
    core.geometry = s.core; core.scale.setScalar(k);
    piece.visible = !!s.piece; if (s.piece) { piece.geometry = s.piece; piece.scale.setScalar(k); piece.position.copy(dish.set(s.out[0] * open, s.out[1] * open, 0).applyAxisAngle(FLAT, whirl)); }
    core.rotation.z = piece.rotation.z = s.piece ? whirl : 0;
  }
  const ownDir = (i) => points[i], d0i = (i) => now.dots[i].p.length();

  function change(to, ms, burst) {
    if (to === now) return;
    morph = { from: now, t: 0, ms, burst }; now = to; actAt = act = rested = tip = whirl = hoop = cat = party = 0; open = openV = 0;
    onShape(to.name);
  }
  const kick = () => { air = true; body.vy = up = now.jumps[0]; body.spin += TURN; fade = 0.92; squashV = -0.03; openV = -0.06; pride = 0; };
  /** The big jump: at its highest point he changes. */
  function leap(to) {
    wish = to; air = true; body.vy = up = now.jumps[2]; fade = 0.95; squashV = 0.03; openV = -0.06; pride = 0;
    setRoom(1.8);
  }
  /** The turning goes on in the same direction and ends with his face in front. */
  const unwind = (turns) => { body.spin = (((body.spin % TURN) + TURN) % TURN) + TURN * turns; };
  function settle() { // at once, for when nobody sees him
    if (now !== own || morph || loose) { const was = now; now = own; morph = null; loose = 0; if (was !== own) onShape(''); write(0); }
    actAt = act = rested = tip = whirl = hoop = cat = party = 0;
    wish = null; air = kept = false; pull = null; tilt = tiltV = splash = shake = 0; body.y = body.vy = body.spin = dizzy = hand = lean = squash = squashV = lag = lagV = open = openV = pride = held = wound = kicks = 0; setRoom(1); shine(0);
    calls.splice(0).forEach((f) => f());
  }

  return {
    get busy() { return now !== own || !!morph || !!wish || !!held || calls.length > 0; },
    /** A click. False: he is Dot, so dot.js does his normal jump. */
    click(t) {
      last = t;
      if (now === own && !morph && !wish) return false;
      if (!still) { if (morph || wish) kicks = 1; else kick(); }
      return true;
    },
    /** Can he be picked up and thrown? Dot and the balls. */
    get ball() { return !morph && !wish && (now === own || !!now.ball); },
    keep(on) { kept = on; },
    /** The hand pulls at a shape that is no ball: how far, in pixels. null: it lets go. Each one answers in its own way. */
    tug(dx) {
      if (still || morph || wish) return;
      if (dx !== null && pull === null && !actAt) { if (now.act) perform(performance.now()); else { squashV -= 0.07; shake = 1; } }
      pull = dx === null ? null : clamp(-dx / 420, -0.42, 0.42); last = performance.now();
    },
    /** By himself, without a hand: the jump and the change. */
    become() { if (still || held || morph || wish || now !== own) return; last = performance.now(); squashV = -0.05; unwind(1); leap(next(false)); },
    /** This shape at once, from whatever he is. The same one again: its act, or a jump. */
    show(name) {
      const to = make(name); last = performance.now();
      if (held) { held = wound = 0; unwind(0); }
      if (to === now) { if (still || morph) return; if (now.act && !air) { if (!actAt) perform(last); } else kick(); return; }
      wish = null; if (!still) { setRoom(1.8); body.spin += TURN; }
      change(to, still ? 700 : 460, still ? 0 : 0.5); rested = 90;
    },
    /** Somebody is busy with him: he stays what he is. */
    stay() { last = performance.now(); },
    /** Held: he turns faster and faster until he changes. */
    hold(t) { if (!held && !morph && !wish) { held = last = t; wound = 0; } },
    /** Let go. Too early: he jumps, the higher the longer he was held, and stays what he is. */
    release(t) {
      if (!held) return;
      held = 0; last = t;
      if (still) return;
      unwind(1); fade = 0.94; air = true; body.vy = up = 0.05 + 0.07 * wound; wound = 0;
    },
    /** Himself again, softly, where he is. calm: in his own time. */
    himself(calm) {
      if (now === own && !morph && !wish && !held) return Promise.resolve();
      const done = new Promise((ok) => calls.push(ok));
      if (!calm) { if (held) { held = wound = 0; unwind(0); } wish = null; kicks = 0; if (now !== own) change(own, 380, 0.22); }
      return done;
    },
    settle,
    paint(i, c) { own.dots[i].c.copy(c); },
    /** The pointer is on the ball, at this point of his own surface, or null. */
    touch(at) { touching = !!at && now === own && !morph && !held && !wish; if (touching) { if (hand < 0.05) finger.copy(at); else finger.lerp(at, 0.3).normalize(); } },
    /** He fell from very high: his dots fly apart on the floor, he gathers himself, and is dizzy. */
    crash() { if (still || now !== own || morph || wish || held) return; dizzy = 1; loose = 0.85; squashV = -0.12; setRoom(1.8); },
    /** The hand moves him away: no change now. */
    let() { if (held) { held = wound = 0; unwind(0); } },
    /** One picture. k: how many sixtieths of a second have passed. null: he is Dot and nothing happens, dot.js moves him. */
    step(t, k) {
      if (kept || pull !== null) last = t; else if (actAt) last = Math.max(last, t - STAY + 6000); // never back to Dot in somebody's hand, or in the middle of his act
      if (!held && !wish && now === own && !morph && loose < 0.004 && Math.abs(squash) < 0.002 && Math.abs(squashV) < 0.002 && dizzy < 0.01) {
        const felt = hand > 0.01;
        hand = touching || hand > 0.01 ? hand + ((touching ? 1 : 0) - hand) * 0.14 * k : 0;
        if (loose || felt || hand > 0.01) { loose = 0; write(t); }
        dizzy = 0;
        squash = squashV = lean = 0; air = false;
        if (body.y <= 0 || room === 1) setRoom(1);
        if (calls.length) calls.splice(0).forEach((f) => f());
        shine(t);
        return null;
      }
      if (held) {
        wound = Math.min(1, (t - held) / (still ? 500 : WIND));
        if (still) { if (wound === 1) { held = wound = 0; last = t; change(next(), 700, 0); } }
        else {
          body.spin -= (0.05 + 0.55 * wound * wound) * k;
          squashV += (-0.13 * wound - squash) * 0.1 * k; lean = Math.sin(t / 23) * 0.035 * wound; loose = 0.16 * wound * wound;
          if (wound === 1) { held = wound = 0; last = t; unwind(3); leap(next()); }
        }
      } else { loose *= (dizzy ? 0.93 : 0.86) ** k; lean *= 0.85 ** k; }
      dizzy = Math.max(0, dizzy - 0.007 * k); hand += ((touching ? 1 : 0) - hand) * 0.14 * k;
      if (air || body.y > 0) {
        const slow = body.vy < 0.03 && (wish || (morph && morph.burst > 0.5 && morph.t < 0.8)) ? 0.1 : 1; // he hangs in the air until the shape is there
        body.y += body.vy * k; body.vy -= G * (slow < 1 ? slow : now.g) * k;
        if (wish && body.vy < 0.018) { change(wish, wish === own ? 520 : 640, 1.05); wish = null; body.spin += TURN * 0.5; unwind(1); }
        if (body.y <= 0 && body.vy < 0) {
          const hit = Math.min(-body.vy, Math.max(up, 0.16)); body.y = 0;
          squashV -= Math.min(0.17, hit) * (0.5 + (now.heavy ?? 0.1) * 1.3);
          if (now.bounce && Math.min(hit, up) > 0.022) { body.vy = up = Math.min(hit, up) * now.bounce; } // never faster than he left, so the ball comes to rest
          else { body.vy = 0; air = false; if (now.piece) openV = 0.05; if (now.proud) pride = 1; }
        }
      }
      if (morph) { morph.t = Math.min(1, morph.t + (k * 1000) / 60 / morph.ms); if (morph.t === 1) { morph = null; if (kicks) { kicks = 0; if (now !== own) kick(); } } }
      if (!air && !morph && !held) {
        if (now !== own && !actAt && t - last > STAY) { if (still) change(own, 700, 0); else { body.spin += TURN; leap(own); } }
        else if (!wish && loose < 0.03 && !actAt) setRoom(1);
        if (now.act && !actAt && pull === null && t - last < STAY - 7000 && (rested += k) > 130) { rested = -240; perform(t); } // also by himself, now and then
      }
      if (!held) body.spin *= (now === own && !morph && !wish ? 0.92 : fade) ** k;
      // A shape that is no ball cannot be thrown: it leans after the hand and swings back.
      tiltV += (((pull ?? 0) - tilt) * 0.09 - tiltV * (pull === null ? 0.1 : 0.4)) * k; tilt = clamp(tilt + tiltV * k, -0.5, 0.5);
      if (actAt) {
        act = (t - actAt) / now.act;
        if (act >= 1) actAt = act = 0;
        tip = between(0.06, 0.2) - between(0.6, 0.76); hoop = between(0, 0.2) - between(0.7, 1); cat = between(0.04, 0.16) - between(0.86, 0.96); party = now.disco ? between(0, 0.1) - between(0.86, 1) : 0;
        whirl = now.piece ? between(0, 0.85) * TURN * 2 : 0; if (now.piece && act > 0.05 && act < 0.45) openV += 0.012 * k;
        if (!act) tip = hoop = cat = whirl = party = 0;
      }
      const spill = now.name === 'cup' ? tip : 0, dance = now.proud && act ? Math.sin((act - 0.24) * TURN * 5) * (between(0.24, 0.3) - between(0.76, 0.84)) : 0; // his head slides from side to side, as on the walls
      splash *= 0.97 ** k; shake *= 0.95 ** k;
      squashV += (-squash * 0.16 - squashV * 0.24) * k; squash = clamp(squash + squashV * k, -0.22, 0.2);
      lagV += ((-body.vy * 2.6 - lag) * 0.07 - lagV * 0.13) * k; lag = clamp(lag + lagV * k, -0.34, 0.34); // the ring follows late
      openV += (((now.piece && !air && !morph ? 0.24 : 0) - open) * 0.05 - openV * 0.24) * k; open = Math.max(0, open + openV * k);
      off = clamp(off + (kept && now.name === 'football' ? 0.09 : -0.05) * k, 0, 1); // a ball in the air wears no glasses
      write(t); shine(t);
      return { long: Math.min(0.35, Math.abs(body.vy) * 3), clear: now.clear ?? 0, bare: Math.max(off, lerp(morph?.from.bare ? 1 : now.bare && !morph ? 1 : 0, now.bare ? 1 : 0, morph ? morph.t : 1)), turn: Math.sin(t / 95) * shake * 0.5, side: dance * 0.2, rise: spill * 0.12, lean: lean + tilt * (1 - spill) + spill * 0.62, squash, up: pride * 0.1, dizzy };
    },
    destroy() { Object.values(made).forEach((s) => { s.core?.dispose(); s.piece?.dispose(); }); },
  };
}
