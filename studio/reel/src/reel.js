// The reel: one render(t). Beads in 3D, the site's own scenes as sheets in space, and Dot at the end.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { ramp, E, clamp01 } from 'kit';
import { createDot } from 'site/dot/dot.js';
import { scenes as projects } from 'site/client/project-scenes.ts';
import { scenes as wheel } from 'site/client/scenes.ts';

const LOOPING = new URLSearchParams(location.search).has('loop'), TOTAL = 24, W = 1920, H = 1080, N = 5200;
const $ = (id) => document.getElementById(id), stage = $('stage'), flash = $('flash');
const LOOK = { night: '#17120f', paper: '#fbf8f4', coral: '#ee6a43', peach: '#ffb083' };
const lerp = (a, b, u) => a + (b - a) * u;
const rnd = (i, s) => { const v = Math.sin(i * 12.9898 + s * 78.233) * 43758.5453; return v - Math.floor(v); };

// --- the beads --------------------------------------------------------------
const renderer = new THREE.WebGLRenderer({ canvas: $('beads'), alpha: true, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(W, H, false);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.12;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(26, W / H, 0.05, 80);
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.5;
const sun = new THREE.DirectionalLight('#fff3e6', 2.6); sun.position.set(-2.6, 4, 4.5); scene.add(sun);
const mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 14, 10), new THREE.MeshStandardMaterial({ roughness: 0.6 }), N);
mesh.frustumCulled = false; scene.add(mesh);
const palettes = {
  night: ['#FFB083', '#EE6A43', '#A8432F', '#4a372c'], paper: ['#FFB083', '#EE6A43', '#A8432F', '#E3D3C7'],
  coral: ['#FFF1DC', '#FFE0C8', '#7d2a1b', '#d4532f'], peach: ['#FFF1DC', '#EE6A43', '#8d3324', '#ffc7a5'],
};
for (const k in palettes) palettes[k] = palettes[k].map((c) => new THREE.Color(c));
const m4 = new THREE.Matrix4(), pos = new THREE.Vector3(), quat = new THREE.Quaternion(), size = new THREE.Vector3(), front = new THREE.Vector3(0, 0, 1);
let used = 0, tones = palettes.night;
const bead = (x, y, z, r, tone, flat = null) => {
  if (used >= N || r <= 0.0005) return;
  if (flat) quat.setFromUnitVectors(front, flat); else quat.identity();
  mesh.setMatrixAt(used, m4.compose(pos.set(x, y, z), quat, size.set(r, r, flat ? r * 0.55 : r)));
  mesh.setColorAt(used++, tones[tone]);
};
/** Camera on an orbit: az 90 is straight ahead. */
function look(az, el, d, tx = 0, ty = 0, tz = 0, fov = 30, roll = 0) {
  const a = (az * Math.PI) / 180, e = (el * Math.PI) / 180;
  camera.position.set(tx + d * Math.cos(e) * Math.cos(a), ty + d * Math.sin(e), tz + d * Math.cos(e) * Math.sin(a));
  camera.up.set(Math.sin(roll), Math.cos(roll), 0); camera.lookAt(tx, ty, tz);
  if (camera.fov !== fov) { camera.fov = fov; } camera.updateProjectionMatrix();
}

// Dot pictures of the site, three layers deep.
const TONES = ['#FFB083', '#EE6A43', '#A8432F', '#E3D3C7'], files = {};
async function load(name) {
  const text = await (await fetch(`shapes/${name}.svg`)).text(), [, w, h] = text.match(/viewBox="0 0 (\S+) (\S+)"/).map(Number), spots = [];
  for (const [, c, width, d] of text.matchAll(/stroke="(#\w+)" stroke-width="([\d.]+)" d="([^"]+)"/g)) for (const [, x, y] of d.matchAll(/M(-?\d+) (-?\d+)/g))
    spots.push({ x: (+x - w / 2) / 200, y: (h / 2 - y) / 200, r: +width / 400, tone: TONES.indexOf(c) });
  [...spots].sort((a, b) => a.x - b.x).forEach((s, i) => { s.rank = i / spots.length; });
  files[name] = spots;
}
/** A picture as beads. loose 0 = whole, 1 = flown apart. */
function picture(name, loose, t, { deep = true, fill = 1 } = {}) {
  files[name].forEach((s, i) => {
    const k = loose * loose, fx = (rnd(i, 1) - 0.5) * 11 * k, fy = (rnd(i, 2) - 0.5) * 8 * k, fz = (rnd(i, 3) - 0.35) * 9 * k;
    const wave = Math.sin(s.x * 2.2 + t * 6) * 0.03, tone = fill < 1 && s.rank > fill ? 3 : s.tone === 3 && fill >= 1 ? 3 : s.tone;
    const jump = fill < 1 && fill - s.rank > 0 && fill - s.rank < 0.06 ? 0.14 : 0;
    bead(s.x + fx, s.y + fy + wave, (1 - s.tone) * 0.12 + fz + jump, s.r * 1.02, tone);
    if (deep) for (let l = 1; l < 3; l++) bead(s.x + fx * (1 + l * 0.2), s.y + fy + wave, -l * 0.17 + fz, s.r * 0.95, 2);
  });
}
const ball = Array.from({ length: 1500 }, (_, i) => { const y = 1 - (2 * (i + 0.5)) / 1500, r = Math.sqrt(1 - y * y), a = i * Math.PI * (3 - Math.sqrt(5)); return new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r); });
const shade = (p) => { const l = 0.5 + p.y * 0.42 - p.x * 0.22; return l > 0.66 ? 0 : l > 0.34 ? 1 : 2; };

// --- the sheets ---------------------------------------------------------------
const sheets = {};
for (const [id, make] of Object.entries({ retention: projects['customer-retention'], noshow: projects['no-show-prediction'], clinic: projects['clinic-platform'], build: wheel[0] })) sheets[id] = { el: $(id), plate: $(id).firstElementChild, play: make($(id).querySelector('svg')) };
/** Shows a site scene at its own time s, held in space. */
function sheet(id, s, { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0 }) {
  const { el, plate, play } = sheets[id];
  el.style.visibility = 'visible';
  play.draw(Math.max(0, Math.min(play.length, s)));
  plate.style.transform = `translate3d(${x}px, ${y}px, ${z}px) rotateX(${rx}deg) rotateY(${ry}deg) rotateZ(${rz}deg)`;
}

const dot = createDot($('dot'), { interactive: false });
dot.gather(1); dot.face(0); dot.glance(0, 0);
let hopped = false;

// --- the shots: [end, look, draw(u 0..1, s seconds since the cut, t)] ------------
const scatter = (p, i, k) => { const q = 1 + k * (1.2 + 5.5 * rnd(i, 5)); return [p.x * q, p.y * q * 0.8, p.z * q]; };
const icon = (name, { az = [60, 118], d = [9, 6.2], el = [4, 8], open = 0.35, burst = 0.6, ease = 'in2', roll = 0 } = {}) => (u, s, t) => {
  const e = E[ease](u);
  look(lerp(...az, e), lerp(...el, e), lerp(...d, e), 0, 0, 0, 30, roll * (1 - e));
  picture(name, open * (1 - ramp(u, 0, 0.42, 'out3')) + burst * ramp(u, 0.72, 1, 'in3'), t);
};
const SHOTS = [
  // Messy data: the beads fly out of the last frame of the loop and slow down.
  [1.3, 'night', (u, s, t) => { const k = lerp(0.62, 1, ramp(u, 0, 0.8, 'out3')); look(90 + 30 * ramp(u, 0, 1, 'in2'), 6 * u, lerp(6.9, 5.1, ramp(u, 0.45, 1, 'in3')), 0, -0.28 * (1 - u), 0, 26);
    ball.forEach((p, i) => { const [x, y, z] = scatter(p, i, k); bead(x + Math.sin(t * 2 + i) * 0.05, y - 0.28, z, 0.03 + 0.045 * rnd(i, 6), shade(p)); }); }],
  // Engineering: the signal.
  [2.15, 'paper', (u, s, t) => { look(lerp(118, 84, E.out2(u)), lerp(34, 9, E.io2(u)), lerp(9, 6.4, E.in3(u)), 0, 0, 0, 34);
    for (let a = 0; a < 110; a++) for (let b = 0; b < 20; b++) { const x = (a - 55) * 0.115, z = (b - 10) * 0.2, y = Math.sin(x * 1.5 - s * 9 + b * 0.22) * 0.62 * (0.6 + 0.4 * Math.sin(b * 0.5 + s * 3)); bead(x, y, z, 0.034 + 0.018 * (y + 0.6), y > 0.25 ? 0 : y > -0.3 ? 1 : 2); } }],
  [2.8, 'coral', icon('bag', { az: [40, 104], d: [10, 5.6] })],
  // The customers sort themselves, and fifty names rise.
  [4.2, 'paper', (u) => sheet('retention', lerp(2.35, 4.7, E.io2(u)), { x: lerp(330, 420, u), y: lerp(60, -20, u), z: lerp(-160, 260, E.in3(u)), rx: lerp(16, 7, E.out3(u)), ry: lerp(-30, -15, E.out3(u)), rz: lerp(4, 1, u) })],
  [5.35, 'peach', (u) => sheet('retention', lerp(5.0, 7.3, E.out2(u)), { x: lerp(-470, -540, u), y: lerp(120, 60, u), z: lerp(420, 640, E.in3(u)), rx: 5, ry: lerp(24, 12, E.out3(u)), rz: -2 })],
  // The number it reached.
  [6.25, 'night', (u, s, t) => { look(lerp(72, 98, E.out3(u)), lerp(-6, 4, u), lerp(11.4, 8.4, E.in3(u)), 0, 0, 0, 34); picture('number-72.6-percent', 0.5 * ramp(u, 0.86, 1, 'in3'), t, { fill: 0.72 * ramp(u, 0.05, 0.75, 'io2') + 0.003 }); }],
  [6.85, 'coral', icon('calendar', { az: [130, 78], d: [9.5, 5.8] })],
  // A calendar fills up, three appointments light up.
  [8.2, 'paper', (u) => sheet('noshow', lerp(0.7, 4.1, E.io2(u)), { x: lerp(300, 330, u), y: lerp(90, 0, E.out3(u)), z: lerp(-200, 330, E.in3(u)), rx: lerp(38, 10, E.out3(u)), ry: lerp(12, -8, u), rz: lerp(-8, 0, E.out3(u)) })],
  [9.0, 'paper', (u) => sheet('noshow', lerp(4.4, 7, u), { x: lerp(-470, -530, u), y: lerp(100, 40, u), z: lerp(300, 520, E.in2(u)), rx: 4, ry: lerp(26, 14, E.out3(u)), rz: 1 })],
  // Patients shared between four students: one tooth becomes four equal groups.
  [10.2, 'night', (u, s, t) => { look(lerp(58, 96, E.io2(u)), lerp(10, 16, u), lerp(7, 9.6, E.io2(u)), 0, 0, 0, 30); const part = ramp(u, 0.36, 0.8, 'io3');
    files.tooth.forEach((p, i) => { const g = i % 4, j = Math.floor(i / 4), q = ball[Math.floor((j / (files.tooth.length / 4)) * 1500)], gx = (g - 1.5) * 1.9, spin = Math.sin(Math.PI * part); const a = t * 1.4, cx = q.x * Math.cos(a) + q.z * Math.sin(a), cz = q.z * Math.cos(a) - q.x * Math.sin(a);
      bead(lerp(p.x, gx + cx * 0.68, part), lerp(p.y, q.y * 0.68, part) + spin * (rnd(i, 4) - 0.3) * 1.4, lerp((1 - p.tone) * 0.12, cz * 0.68, part) + spin * (rnd(i, 7) - 0.5) * 2, lerp(p.r, 0.047, part), part > 0.5 ? shade(q) : p.tone);
      if (part < 0.5) for (let l = 1; l < 3; l++) bead(p.x, p.y, -l * 0.17, p.r * (1 - part * 2), 2); }); }],
  // The search narrows down while the doctor types.
  [11.75, 'paper', (u) => sheet('clinic', lerp(0.8, 3.65, u), { x: lerp(-480, -520, u), y: lerp(150, 100, u), z: lerp(260, 560, E.io2(u)), rx: lerp(10, 3, E.out3(u)), ry: lerp(20, 7, E.out3(u)), rz: lerp(-2, 0, u) })],
  [12.5, 'peach', (u) => sheet('clinic', lerp(3.65, 5.6, u), { x: 0, y: 0, z: lerp(420, -260, E.out3(u)), rx: lerp(0, 14, u), ry: lerp(7, -18, E.out3(u)), rz: lerp(0, 2, u) })],
  // A workflow runs from node to node and ends with a sent message.
  [15.1, 'night', (u, s, t) => {
    const run = ramp(u, 0.04, 0.72, 'io2') * 3, X = (i) => (i - 1.5) * 3.1, Y = (i) => Math.sin(i * 2.1) * 0.55, head = X(run), hy = lerp(Y(Math.floor(run)), Y(Math.min(3, Math.floor(run) + 1)), E.io2(run % 1)), done = ramp(u, 0.72, 0.86, 'out3');
    look(lerp(66, 90, E.out3(u)), lerp(20, 4, u), lerp(4.6, 5.6, done), lerp(head, X(3), done), lerp(hy, Y(3), done), 0, 32);
    for (let i = 0; i < 4; i++) {
      const on = ramp(run, i - 0.12, i + 0.1, 'out3'), hit = Math.sin(Math.PI * clamp01((run - i + 0.05) / 0.35));
      if (i < 3) { const R = 0.62 + 0.14 * hit; for (let l = 0; l < 3; l++) for (let k = 0; k < 44; k++) { const a = (k / 44) * Math.PI * 2 + t * (l % 2 ? 0.6 : -0.6); bead(X(i) + Math.cos(a) * (R + l * 0.1), Y(i) + Math.sin(a) * (R + l * 0.1), -l * 0.12, 0.034 * (1 + hit * 0.5), on > 0.5 ? l : 3); }
        for (let k = 0; k < 150; k++) { const p = ball[k * 10], z = p.z; bead(X(i) + p.x * 0.36, Y(i) + p.y * 0.36, z * 0.36, 0.036, on > 0.5 ? shade(p) : 3); }
        for (let k = 1; k < 24; k++) { const v = k / 24, x = lerp(X(i) + 0.85, X(i + 1) - 0.85, v), y = lerp(Y(i), Y(i + 1), E.io2(v)), lit = run - i > (x - X(i)) / 3.1; bead(x, y, 0, lit ? 0.04 : 0.024, lit ? 1 : 3); } }
    }
    for (let k = 0; k < 46; k++) { const back = k * 0.011, r = Math.max(0, run - back), i = Math.min(2, Math.floor(r)), v = r - i; if (run >= 3) break; bead(X(i) + v * 3.1, lerp(Y(i), Y(i + 1), E.io2(v)) + (rnd(k, 8) - 0.5) * 0.12 * (k / 14), (rnd(k, 9) - 0.5) * 0.12 * (k / 14), 0.085 * (1 - k / 50), k < 12 ? 0 : 1); }
    if (done > 0) { const b = files.chat, grow = 0.62; b.forEach((p, i) => { const l = 1 - done; bead(X(3) + p.x * grow + (rnd(i, 1) - 0.7) * 4 * l, Y(3) + p.y * grow + (rnd(i, 2) - 0.5) * 3 * l, (1 - p.tone) * 0.1 + (rnd(i, 3) - 0.5) * 3 * l, p.r * grow * done, p.tone); }); }
  }],
  // Applications put themselves together.
  [16.3, 'peach', (u) => sheet('build', lerp(0.35, 3.1, E.out2(u)), { x: 0, y: lerp(60, 0, u), z: lerp(-420, 120, E.in2(u)), rx: lerp(24, 6, E.out3(u)), ry: lerp(26, -10, E.io2(u)), rz: lerp(6, 0, E.out3(u)) })],
  // Dashboards: a chart grows, the camera cranes around it.
  [17.75, 'night', (u, s, t) => { look(lerp(150, 62, E.io2(u)), lerp(8, 26, E.out2(u)), lerp(7.6, 9.4, E.out2(u)) - 3 * ramp(u, 0.8, 1, 'in3'), 0, 1.25, 0, 30);
    [2, 4, 3, 6, 5, 8, 7, 11, 14].forEach((n, c) => { const g = ramp(u, -0.12 + c * 0.045, 0.32 + c * 0.045, 'out3') * n; for (let y = 0; y < Math.ceil(g); y++) for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) { const top = clamp01(g - y); bead((c - 4) * 0.66 + (a - 1) * 0.17, y * 0.18 + (1 - top) * 0.5, (b - 1) * 0.17, 0.083 * top, a === 0 ? 0 : b === 0 ? 2 : 1); } }); }],
  // Everything once more, faster.
  ...[['plug', 'coral'], ['tooth', 'paper'], ['chat', 'night'], ['folder', 'peach'], ['bag', 'paper'], ['calendar', 'coral']].map(([n, l], i) => [17.75 + 0.27 * (i + 1), l, (u, s, t) => { look(lerp(i % 2 ? 122 : 58, 90, E.out2(u)), i % 2 ? 9 : -7, lerp(5.2, 6.6, E.out3(u)), 0, 0, 0, 30, (i % 2 ? 1 : -1) * 0.12 * (1 - u)); picture(n, 0.12 * (1 - E.out3(u)), t); }]),
  // All the dots gather.
  [21.05, 'night', (u, s, t) => { look(90, 0, 1, 0, 0, 0, 26); lastCamera(); const turn = (1 - ramp(u, 0, 1, 'out3')) * 7;
    ball.forEach((p, i) => { const late = rnd(i, 4) * 0.3, e = E.io3(clamp01((u - late) / 0.66)), [x, y, z] = scatter(p, i, 1.25), a = (1 - e) * 2.6 + 0, c = Math.cos(a), q = Math.sin(a), h = Math.cos(turn), g = Math.sin(turn), bx = p.x * h + p.z * g, bz = p.z * h - p.x * g; flat.set(bx, p.y, bz);
      bead(lerp(x * c + z * q, bx, e), lerp(y, p.y, e) - 0.28, lerp(z * c - x * q, bz, e), lerp(0.03 + 0.045 * rnd(i, 6), 0.0275, e), e > 0.6 ? exact(p) : shade(p), e > 0.96 ? flat : null); }); }],
  // Dot.
  [23.45, 'night', (u, s) => { showDot(1); dot.face(ramp(s, 0.05, 0.9)); dot.glance(s < 1 ? 0 : s < 1.35 ? -110 : s < 1.9 ? 80 : 0, s < 1 ? 20 : 10); dot.lift(s > 1.25 && s < 2.1); if (s > 1.62 && !hopped) { hopped = true; dot.hop(); } if (s < 1) hopped = false; }],
  // And she falls apart again: the loop.
  [TOTAL, 'night', (u) => { look(90, 0, 1, 0, 0, 0, 26); lastCamera(); const k = 0.62 * ramp(u, 0.08, 1, 'in2'); ball.forEach((p, i) => { const [x, y, z] = scatter(p, i, k), r = u; bead(x, y - 0.28, z, lerp(0.0275, 0.03 + 0.045 * rnd(i, 6), r), shade(p)); }); }],
];
const flat = new THREE.Vector3(), exact = shade;
// The loop for the Re-Electro page (?loop=electro): a plug becomes points, the points become a discount, and back.
const LOOP = 7;
let parts;
function electro(t) {
  parts ??= (() => {
    const plug = files.plug, n = plug.length, sign = files['number-72.6-percent'], xs = [...new Set(sign.map((p) => p.x))].sort((a, b) => a - b), step = xs[1] - xs[0], cut = xs.findLast((x, i) => i && x - xs[i - 1] > step * 1.9) - 0.001, raw = sign.filter((p) => p.x > cut);
    const mid = (k) => (Math.min(...raw.map((p) => p[k])) + Math.max(...raw.map((p) => p[k]))) / 2, tall = Math.max(...raw.map((p) => p.y)) - Math.min(...raw.map((p) => p.y)), k = 2.3 / tall, mx = mid('x'), my = mid('y');
    return plug.map((p, i) => { const c = i % 4, a = Math.floor(i / 4) * 2.39996, r = Math.sqrt(Math.floor(i / 4) / (n / 4)) * 0.95, q = raw[Math.floor((i / n) * raw.length)]; return { p, coin: [Math.cos(a) * r, (c - 1.5) * 0.52 - 0.07, Math.sin(a) * r, c], q: [(q.x - mx) * k, (q.y - my) * k, q] }; });
  })();
  const a = ramp(t, 1.3, 2.4, 'io3'), b = ramp(t, 3.7, 4.8, 'io3'), c = ramp(t, 6, 7, 'io3');
  look(90 + 16 * Math.sin((t / LOOP) * Math.PI * 2), 8 + 14 * a * (1 - b), 8.2, 0, 0, 0, 30);
  parts.forEach(({ p, coin, q }, i) => {
    const w = [(1 - a) + c, a * (1 - b), b * (1 - c)], air = (Math.sin(Math.PI * a) + Math.sin(Math.PI * b) + Math.sin(Math.PI * c)) * 0.9, turn = t * 1.2, cx = coin[0] * Math.cos(turn) + coin[2] * Math.sin(turn), cz = coin[2] * Math.cos(turn) - coin[0] * Math.sin(turn);
    const pz = (1 - p.tone) * 0.12, tone = w[1] > 0.5 ? (Math.hypot(cx, cz) > 0.78 ? 2 : coin[3] % 2) : w[2] > 0.5 ? shade({ x: q[0] / 1.2, y: q[1] / 1.2 }) : p.tone;
    for (let l = 0; l < 3; l++) bead(p.x * w[0] + cx * w[1] + q[0] * w[2] + (rnd(i, 1) - 0.5) * air * 2.2, p.y * w[0] + (coin[1] + l * 0.075) * w[1] + q[1] * w[2] + (rnd(i, 2) - 0.5) * air * 2.2, (pz - l * 0.17) * (w[0] + w[2]) + cz * w[1] + (rnd(i, 3) - 0.5) * air * 2.2, 0.036, l && w[1] < 0.5 ? 2 : tone);
  });
}
function lastCamera() { camera.up.set(0, 1, 0); camera.position.set(0, 0.15, 6.9); camera.lookAt(0, -0.02, 0); }
const showDot = (o) => { $('dot').style.opacity = o; };

function render(tt) {
  if (LOOPING) {
    used = 0; tones = palettes.night; stage.style.background = LOOK.night; showDot(0);
    electro(((tt % LOOP) + LOOP) % LOOP);
    mesh.count = used; mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    return renderer.render(scene, camera);
  }
  const t = ((tt % TOTAL) + TOTAL) % TOTAL, n = SHOTS.findIndex(([end]) => t < end), [end, name, draw] = SHOTS[n], start = n ? SHOTS[n - 1][0] : 0, s = t - start;
  used = 0; tones = palettes[name]; showDot(0);
  for (const k in sheets) sheets[k].el.style.visibility = 'hidden';
  stage.style.background = LOOK[name];
  draw(s / (end - start), s, t);
  flash.style.opacity = 0;
  mesh.count = used; mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  renderer.render(scene, camera);
}
Promise.all([document.fonts.load('600 20px "Archivo Variable"'), document.fonts.load('400 20px "IBM Plex Mono"'), ...['bag', 'calendar', 'chat', 'folder', 'plug', 'tooth', 'number-72.6-percent'].map(load)]).then(() => {
  mesh.setColorAt(0, tones[0]);
  const q = new URLSearchParams(location.search);
  window.__recordFrame = (s) => render(s + +(q.get('from') ?? 0));
  render(+(q.get('t') ?? q.get('from') ?? 0));
  if (!q.has('t') && !window.__recording) { const t0 = performance.now(); const loop = () => { render((performance.now() - t0) / 1000); requestAnimationFrame(loop); }; loop(); }
  window.__ready = true; window.__render = render;
});
