// A calm product film. Each shot is a small set in 3D: one thing moves, the rest is still.
// Every frame is the mean of many renders with a moved lens, light and moment: real soft shadows, depth of field and motion blur.
import * as THREE from 'three';
import { createDot } from 'site/dot/dot.js';

const query = new URLSearchParams(location.search), Z = Number(query.get('z') ?? 1); // z=2: 3840x2160
const $ = (id) => document.getElementById(id), TALL = query.has('tall'), W = (TALL ? 1080 : 1920) * Z, H = (TALL ? 2160 : 1080) * Z, C = { cream: '#fbf8f4', sand: '#f4ede5', line: '#e9e0d8', ink: '#231a16', muted: '#6f625a', dot: '#ee6a43', light: '#ffb083', dark: '#17120f', brick: '#a8432f' };
const clamp = (x) => Math.min(1, Math.max(0, x)), lerp = (a, b, t) => a + (b - a) * t;
const ease = (x) => { x = clamp(x); return x * x * x * (x * (x * 6 - 15) + 10); }; // long and soft on both ends
const span = (t, a, b) => ease((t - a) / (b - a)), out = (t, a, b) => 1 - (1 - clamp((t - a) / (b - a))) ** 4;

const gl = new THREE.WebGLRenderer({ canvas: $('gl'), antialias: false, preserveDrawingBuffer: true });
gl.setPixelRatio(1); gl.setSize(W, H, false); gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFShadowMap; gl.autoClear = false;
const camera = new THREE.PerspectiveCamera(24, W / H, TALL ? 2 : 0.5, TALL ? 500 : 120);

// ---- things
function paint(w, h, draw) { // 100 units of the drawing are 1 in space
  const S = Math.min(7, Math.sqrt(13e6 / (w * h))); // canvas pixels for each unit: sharp in the closest shots
  const c = document.createElement('canvas'); c.width = w * S; c.height = h * S;
  const g = c.getContext('2d'); g.scale(S, S); draw(g);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; return t;
}
const text = (g, s, x, y, size, weight = 500, color = C.ink, align = 'left') => { g.font = `${weight} ${size}px Archivo`; g.letterSpacing = `${-size * 0.02}px`; g.fillStyle = color; g.textAlign = align; g.fillText(s, x, y); };
const pill = (g, x, y, w, h, r, color) => { g.fillStyle = color; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
function outline(w, h, r) {
  const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0); s.lineTo(x + w, y + h - r); s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2);
  s.lineTo(x + r, y + h); s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI); s.lineTo(x, y + r); s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5); return s;
}
const matt = (o) => new THREE.MeshStandardMaterial({ roughness: 0.75, shadowSide: THREE.FrontSide, ...o });
/** A thick card with rounded, softly broken edges. Sizes in drawing units, front face painted. */
function card(w, h, r, d, color, draw, extra = {}) {
  const b = 0.018, g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.ExtrudeGeometry(outline(w / 100 - 2 * b, h / 100 - 2 * b, r / 100 - b), { depth: d - 2 * b, bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelSegments: 5, curveSegments: 20 }), matt({ color, ...extra }));
  body.position.z = b; body.castShadow = body.receiveShadow = true; g.add(body);
  if (draw) {
    const p = new THREE.PlaneGeometry(w / 100, h / 100), face = new THREE.Mesh(p, matt({ map: paint(w, h, draw), transparent: true, ...extra, color: '#fff' }));
    face.position.z = d + 0.002; face.receiveShadow = true; g.add(face); g.face = face;
  }
  g.body = body; g.depth = d; return g;
}
const put = (o, x, y, z = 0) => { o.position.set(x, y, z); return o; };
function set(color) {
  const scene = new THREE.Scene(); scene.background = new THREE.Color(color);
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(TALL ? 400 : 160, TALL ? 900 : 120), matt({ color, roughness: 1 })); wall.receiveShadow = true; scene.add(wall);
  const light = (size) => { const l = new THREE.DirectionalLight('#fff', 1); l.castShadow = true; l.shadow.mapSize.set(TALL ? 3072 : 2048, TALL ? 3072 : 2048); Object.assign(l.shadow.camera, { left: -size, right: size, top: size, bottom: -size, near: 6, far: 46 }); l.shadow.bias = -0.0007; l.shadow.normalBias = 0; scene.add(l, l.target); return l; };
  scene.key = light(TALL ? 16 : 11); scene.key.color.set('#fffaf4'); scene.dome = light(TALL ? 16 : 11); scene.add(new THREE.AmbientLight('#fff6ee', 0.36)); return scene;
}

// ---- the shots. go(u, t): u seconds inside the shot. view: where the lens looks, from where, how open.
const between = (a, b, p) => a.map((v, i) => lerp(v, b[i], p));
function retention() {
  const s = set('#f1e8df'), rowH = 104, gap = 1.16;
  const names = [['Salma', 86], ['Laila', 78], ['Dina', 61], ['Omar', 53], ['Tarek', 46], ['Mona', 94], ['Karim', 32], ['Hany', 25]];
  const row = ([name, n], lit) => (g) => {
    pill(g, 26, 22, 60, 60, 30, lit ? '#fff1dc' : C.sand); text(g, name[0], 56, 62, 28, 600, lit ? C.brick : C.muted, 'center');
    text(g, name, 112, 65, 36, 560, lit ? '#fff' : C.ink);
    pill(g, 340, 45, 440, 14, 7, lit ? 'rgba(255,255,255,.3)' : C.line); pill(g, 340, 45, 4.4 * n, 14, 7, lit ? '#fff' : C.light);
  };
  const base = card(900, 1090, 44, 0.22, '#fffdfb', (g) => { text(g, 'Customers', 48, 88, 46, 640); text(g, 'Chance of buying again', 852, 86, 26, 480, C.muted, 'right'); });
  s.add(put(base, 0, 0, 0.35));
  const rows = names.map((n) => { const c = card(826, rowH, 26, 0.09, '#ffffff', row(n, false)); s.add(c); return c; });
  const hero = rows[5], bright = card(826, rowH, 26, 0.091, C.dot, row(names[5], true)); s.add(bright);
  const plain = hero.face.clone(); plain.position.z += 0.003; bright.add(plain);
  const y = (i) => 3.55 - i * gap;
  return { s, close: (q) => ({ at: between([-1.6, 1.9, 0.6], [-0.5, 1.1, 0.6], q), from: between([-5.6, -2.6, 6.6], [-3.9, -3.1, 6.4], q), lens: 0.13, focus: new THREE.Vector3(...between([-1.6, 1.9, 0.6], [-0.5, 1.1, 0.6], q)) }), words: ['Know who\ncomes back.', 110, 744, C.ink], go(u) {
    const p = span(u, 0.55, 2.75), up = Math.sin(Math.PI * clamp(p)) ** 0.8;
    rows.forEach((r, i) => { const k = i < 5 ? span(u, 0.55 + (5 - i) * 0.2, 1.75 + (5 - i) * 0.2) : 0; put(r, 0, y(i + k), 0.6); });
    put(hero, 0, lerp(y(5), y(0), p), 0.6 + 1.15 * up + 0.2 * p); hero.visible = p < 0.002;
    const c = clamp((p - 0.0) / 0.35); put(bright, 0, hero.position.y, hero.position.z); bright.visible = !hero.visible;
    bright.body.material.color.set('#ffffff').lerp(new THREE.Color(C.dot), c); plain.material.opacity = 1 - c; plain.visible = c < 1;
    const q = span(u, -1.2, 5); return { at: between([-2.75, -0.1, 0.7], [-2.7, 1.75, 0.7], q), from: between([-8.6, -6.4, 15.5], [-6.6, -4.2, 15.2], q), lens: 0.16, focus: hero.position.clone().add(new THREE.Vector3(-1, 0, 0)) };
  } };
}
function noShow() {
  const s = set('#241a15'), times = ['9:00', '9:30', '10:00', '10:30', '11:00', '11:30'], who = ['Ali', 'Nour', 'Hana', 'Sami', 'Rana', 'Adel', 'Mai', 'Ziad', 'Farah', 'Amr', 'Noha', 'Sara', 'Khaled', 'Reem', 'Tamer', 'Lina', 'Hadi', 'Aya', 'Nabil', 'Yara', 'Bassel', 'Judy', 'Ramy', 'Malak', 'Essam', 'Dalia', 'Wael', 'Heba', 'Sherif', 'Nada'];
  const pick = 26, spot = (i) => [(i % 6 - 2.5) * 2.62, (4 - Math.floor(i / 6)) * 1.86];
  let turn;
  who.forEach((n, i) => {
    const c = card(240, 166, 26, 0.12, '#fff8ee', (g) => { text(g, times[i % 6], 24, 44, 25, 500, C.muted); text(g, n, 24, 96, 38, 620); pill(g, 24, 122, 96, 10, 5, C.line); });
    const [x, y] = spot(i);
    if (i !== pick) return s.add(put(c, x, y, 0.3));
    turn = new THREE.Group(); c.position.z = -0.06; turn.add(c);
    const b = card(240, 166, 26, 0.02, C.dot, (g) => { text(g, 'May not', 24, 82, 48, 660, '#fff'); text(g, 'come', 24, 132, 48, 660, '#fff'); });
    b.rotation.y = Math.PI; b.position.z = -0.061; turn.add(b); s.add(put(turn, x, y, 0.36));
  });
  return { s, turn, close: (q) => { const [x, y] = spot(pick), c = between([x - 1.8, y + 2.2, 0.4], [x - 0.4, y + 1.0, 0.4], q); return { at: c, from: between([x + 1.6, y - 1.6, 6.4], [x + 2.2, y - 2.4, 6.2], q), lens: 0.13, focus: new THREE.Vector3(...c), glow: 0.9 }; }, words: ['And who won’t.', 110, 860, '#fff1dc'], go(u) {
    const p = span(u, 0.75, 2.45); turn.position.z = 0.36 + 1.5 * Math.sin(Math.PI * p) ** 0.9 + 0.35 * p; turn.rotation.y = -Math.PI * p; turn.scale.setScalar(1 + 0.1 * p);
    const q = span(u, -1.4, 4.6), [x, y] = spot(pick); return { at: between([x + 1.0, y - 0.55, 0.4], [x + 0.75, y - 0.42, 0.6], q), from: between([x + 5.4, y - 6.2, 12.6], [x + 3.2, y - 4.2, 11.4], q), lens: 0.17, focus: new THREE.Vector3(x, y, 0.6), glow: 0.9 };
  } };
}
function clinic() {
  const s = set('#ebe3da'), list = ['Dental caries', 'Gum recession', 'Gingivitis', 'Tooth wear', 'Abscess', 'Bruxism', 'Cracked tooth', 'Dry socket', 'Malocclusion', 'Enamel loss', 'Periodontitis', 'Missing tooth'];
  const kinds = list.map((n, i) => card(250, 92, 24, 0.1, '#fffdfb', (g) => { pill(g, 22, 34, 24, 24, 12, i % 3 ? C.line : C.light); text(g, n, 62, 56, 27, 560); }));
  for (let r = 0; r < 14; r++) for (let c = 0; c < 15; c++) { if (r === 12 && c === 7) continue; const k = kinds[(r * 7 + c * 5) % 12].clone(); s.add(put(k, (c - 7) * 2.7 + (r % 2) * 1.35, (12 - r) * 1.12, 0.2)); }
  const one = card(250, 92, 24, 0.13, C.dot, (g) => { pill(g, 22, 34, 24, 24, 12, '#fff1dc'); text(g, 'Pulpitis', 62, 57, 31, 640, '#fff'); });
  s.add(one);
  return { s, close: (q) => { const c = between([-3.4, 4.4, 0.3], [-1.6, 2.9, 0.3], q); return { at: c, from: between([-6.6, -1.6, 4.6], [-4.4, -2.6, 4.8], q), lens: 0.15, focus: new THREE.Vector3(...c) }; }, words: ['17,000 diagnoses.\nOne search.', 110, 790, C.ink], go(u) {
    const p = span(u, 0.6, 2.6); put(one, 0, 0.1 * p, 0.2 + 1.7 * p); one.scale.setScalar(1 + 0.35 * p); one.rotation.x = 0.12 * p;
    const q = span(u, -1.4, 4.6); return { at: between([-1.7, -0.9, 0.4], [-1.35, -0.6, 0.6], q), from: between([-6, -10, 11.2], [-4.6, -8.4, 11.8], q), lens: 0.24, focus: one.position.clone() };
  } };
}
function sharing() {
  const s = set('#f0dccd'), N = 5, who = ['Huda', 'Seif', 'Rowan', 'Anas', 'Jana'], piece = 0.62;
  // The table lies flat here: the camera looks along it, and the cases pile up towards it.
  who.forEach((n, i) => s.add(put(card(236, 330, 34, 0.12, '#fffdfb', (g) => { text(g, n, 118, 292, 36, 620, C.ink, 'center'); }), (i - 2) * 2.5, 0, 0)));
  const block = (color) => card(168, 168, 38, piece - 0.05, color, null, { roughness: 0.55 });
  let last;
  for (let i = 0; i < N; i++) for (let k = 0; k < 4; k++) { const b = block(i === 2 && k === 3 ? C.dot : k % 2 ? '#ffc39f' : '#ffd2b4'); s.add(put(b, (i - 2) * 2.5, 0.42, 0.13 + k * piece)); if (i === 2 && k === 3) last = b; }
  return { s, close: (q) => { const c = between([-3.2, 0.2, 1.7], [-1.2, 0.2, 1.9], q); return { at: c, from: between([-1.4, -9.4, 4.4], [0.9, -9.2, 4.6], q), up: true, lens: 0.13, focus: new THREE.Vector3(c[0], -0.6, 1.9) }; }, words: ['Fair shares.', 110, 104, C.ink], go(u) {
    const p = span(u, 0.5, 2.5); put(last, 0, 0.42 , 0.13 + 3 * piece + 2.3 * (1 - p)); last.rotation.z = 0.5 * (1 - p);
    const q = span(u, -1.4, 4.6); return { at: between([-0.1, 0.4, 2.05], [-0.2, 0.3, 1.95], q), from: between([4.4, -18.6, 8.4], [2.6, -17.6, 8], q), up: true, lens: 0.16, focus: new THREE.Vector3(0, -0.4, 2) };
  } };
}
function electro() {
  const s = set('#ebe0d4'), phone = new THREE.Group(), shell = card(420, 860, 74, 0.34, '#2b201a', null, { roughness: 0.35, metalness: 0.15 });
  phone.add(shell);
  const screen = card(388, 828, 60, 0.03, '#fff1dc', (g) => {
    pill(g, 0, 0, 388, 828, 60, '#fff1dc'); pill(g, 144, 26, 100, 26, 13, '#17120f');
    text(g, 'Old phone', 40, 136, 28, 520, C.muted); text(g, 'Ready to', 40, 196, 54, 660); text(g, 'recycle', 40, 254, 54, 660);
    // our own sign: an arrow that comes back to where it started
    g.strokeStyle = C.light; g.lineWidth = 30; g.lineCap = 'round'; g.beginPath(); g.arc(194, 472, 104, -Math.PI * 0.32, Math.PI * 1.38); g.stroke();
    g.fillStyle = C.light; g.save(); g.translate(194 + 104 * Math.cos(Math.PI * 1.42), 472 + 104 * Math.sin(Math.PI * 1.42)); g.rotate(Math.PI * 1.42 + Math.PI / 2 + 0.12); g.beginPath(); g.moveTo(-6, -46); g.lineTo(52, 0); g.lineTo(-6, 46); g.closePath(); g.fill(); g.restore();
    pill(g, 40, 690, 308, 84, 42, C.ink); text(g, 'Hand it in', 194, 743, 32, 620, '#fff1dc', 'center');
  }, { roughness: 0.4 });
  screen.position.z = 0.33; phone.add(screen); s.add(put(phone, -0.4, 0.1, 0.9)); phone.rotation.z = 0.1;
  const tag = card(430, 250, 44, 0.13, C.dot, (g) => { g.fillStyle = '#fff1dc'; g.beginPath(); g.arc(352, 72, 17, 0, 7); g.fill(); text(g, 'Your next', 42, 122, 34, 520, '#fff1dc'); text(g, 'discount', 40, 196, 76, 680, '#fff'); });
  tag.rotation.z = -0.05; s.add(tag);
  return { s, close: (q) => { const c = between([-1.3, 3.0, 1.2], [-0.9, 1.0, 1.2], q); return { at: c, from: between([-5.4, 0.2, 8.6], [-4.4, -2.2, 8.4], q), lens: 0.13, focus: new THREE.Vector3(...c) }; }, words: ['Old phones in.\nDiscounts out.', 110, 744, C.ink], go(u) {
    const p = span(u, 0.5, 2.5); put(tag, lerp(-0.2, 4.15, p), -1.2, lerp(0.5, 0.62, p));
    const q = span(u, -1.4, 4.6); return { at: between([-2.1, -0.05, 0.8], [-1.8, -0.15, 0.8], q), from: between([-9.4, -5.2, 21.5], [-7, -4.1, 20.8], q), lens: 0.15, focus: new THREE.Vector3(0.6, -1, 1) };
  } };
}
/** The dashboard: cards with solid charts on a dark table. One bar rises above the others. */
function analysis() {
  const s = set('#241a15'), Z0 = 0.35, top = Z0 + 0.14;
  const title = (t) => (g) => text(g, t, 38, 66, 34, 620);
  const bars = put(card(640, 560, 44, 0.14, '#fff8ee', title('Sales by month')), 0, 0, Z0), share = put(card(430, 430, 44, 0.14, '#fff8ee', title('Share')), 5.7, -0.65, Z0), trend = put(card(640, 330, 44, 0.14, '#fff8ee', title('Trend')), 0, 4.8, Z0), side = put(card(430, 460, 44, 0.14, '#fff8ee', title('Regions')), 5.7, 4.15, Z0);
  s.add(bars, share, trend, side);
  const block = (w, h, d, color, x, y) => { const m = card(w * 100, h * 100, 9, d, color, null, { roughness: 0.55 }); s.add(put(m, x, y, top - 0.03)); return m; };
  const heights = [1.3, 1.75, 1.5, 2.1, 1.85], pale = ['#ffd2b4', '#ffc39f'];
  heights.forEach((h, i) => block(0.66, h, 0.34, pale[i % 2], -2.35 + i * 0.93, -2.4 + h / 2));
  const hero = new THREE.Mesh(new THREE.BoxGeometry(0.66, 1, 0.34).translate(0, 0.5, 0.17), matt({ color: C.dot, roughness: 0.55 })); hero.castShadow = hero.receiveShadow = true; s.add(put(hero, 2.3, -2.4, top));
  // a ring in three parts
  [[0, 0.52, C.light], [0.545, 0.27, '#8a5a45'], [0.84, 0.135, '#e9cdb6']].forEach(([from, part, color]) => {
    const a0 = Math.PI / 2 - from * 2 * Math.PI, a1 = a0 - part * 2 * Math.PI, o = new THREE.Shape(); o.absarc(0, 0, 1.25, a0, a1, true); o.absarc(0, 0, 0.74, a1, a0, false);
    const m = new THREE.Mesh(new THREE.ExtrudeGeometry(o, { depth: 0.26, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 4, curveSegments: 64 }), matt({ color, roughness: 0.55 })); m.castShadow = m.receiveShadow = true; s.add(put(m, 5.7, -0.95, top - 0.02));
  });
  const line = new THREE.CatmullRomCurve3([[-2.6, 4.05], [-1.7, 4.5], [-0.8, 4.25], [0.2, 4.95], [1.1, 4.8], [2.55, 5.5]].map(([x, y]) => new THREE.Vector3(x, y, top + 0.1)));
  const wire = new THREE.Mesh(new THREE.TubeGeometry(line, 120, 0.06, 16), matt({ color: '#8a5a45', roughness: 0.5 })); wire.castShadow = true; s.add(wire);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.15, 40, 28), matt({ color: C.light, roughness: 0.5 })); knob.castShadow = true; s.add(put(knob, 2.55, 5.5, top + 0.12));
  [3.1, 2.4, 1.9, 1.3].forEach((w, i) => block(w, 0.36, 0.2, i ? pale[i % 2] : C.light, 4.05 + w / 2, 4.95 - i * 0.72));
  return { s, hero, close: (q) => { const c = between([5.4, 1.4, 0.7], [4.4, -0.4, 0.7], q); return { at: c, from: between([9.4, -3.4, 7.2], [7.6, -5.4, 7.4], q), lens: 0.14, focus: new THREE.Vector3(...c), glow: 0.9 }; }, words: ['Raw data.\nClear answers.', 110, 744, '#fff1dc'], go(u) {
    const p = span(u, 0.5, 2.6); hero.scale.y = lerp(0.5, 3.75, p); hero.position.z = top;
    const q = span(u, -1.4, 4.6); return { at: between([-2.6, 0.1, 0.5], [-2.15, 0.15, 0.6], q), from: between([5.6, -8.2, 14.2], [3.4, -6.4, 13.6], q), lens: 0.16, focus: new THREE.Vector3(2.3, -0.4, 0.8), glow: 0.9 };
  } };
}
// The end: the orange bar falls apart into dots, and the dots become Dot. Seen by the camera of the shot before, which goes on.
const DOT = { x: W / 2, y: (TALL ? 1040 : 470) * Z, r: 217 * Z }; // where Dot stands in the picture, see #dot in build.mjs
function gather(before) {
  const s = set('#241a15'), cols = 18, n = cols * 88, m = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 9), matt({ color: '#fff', roughness: 0.55 }), n), o = new THREE.Object3D(); m.castShadow = true; s.add(m); m.frustumCulled = false;
  const from = new THREE.Color(C.dot), a = new THREE.Vector3(), b = new THREE.Vector3(), eye = new THREE.PerspectiveCamera(), tone = new THREE.Color(), light = new THREE.Color(C.light), R = 0.6;
  return { s, go(u, gone = 0) {
    const v = before.go(u + 3.5); before.hero.updateMatrixWorld();
    eye.position.set(...v.from); eye.lookAt(...v.at); eye.updateMatrixWorld();
    const f = 1 / Math.tan(THREE.MathUtils.degToRad(12)) * H / 2, far = R * f / DOT.r, cx = (DOT.x - W / 2) * far / f, cy = -(DOT.y - H / 2) * far / f;
    for (let i = 0; i < n; i++) {
      const c = i % cols, r = Math.floor(i / cols), k = Math.abs(Math.sin(i * 127.1) * 43758.5453 % 1), p = ease((u - 0.1 - 0.5 * k) / 1.25), g = i * 2.399963, z = 1 - 2 * (i + 0.5) / n, q = Math.sqrt(1 - z * z), arc = Math.sin(Math.PI * p);
      before.hero.localToWorld(a.set((c / (cols - 1) - 0.5) * 0.64, 1 - r / 87, 0.34));
      b.set(cx + Math.cos(g) * q * R + arc * Math.cos(g) * 0.35, cy + z * R + arc * z * 0.25, -far + Math.sin(g) * q * R + arc * k * 0.8); eye.localToWorld(b);
      o.position.lerpVectors(a, b, p); o.scale.setScalar(lerp(0.022, 0.015, p) * (1 - gone)); o.updateMatrix(); m.setMatrixAt(i, o.matrix);
      m.setColorAt(i, tone.copy(from).lerp(light, p * clamp(0.5 + z * 0.8)));
    }
    m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true;
    return { ...v, focus: v.focus.clone().lerp(eye.localToWorld(b.set(0, 0, -far)), ease(u / 1.4)), lens: lerp(v.lens, 0.05, ease(u / 1.4)) };
  } };
}

// ---- one frame
const half = () => new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, depthBuffer: true, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
const one = half(), sum = new THREE.WebGLRenderTarget(W, H, { type: THREE.FloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
const screen = (frag, o = {}) => { const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: { m: { value: null }, k: { value: 1 }, seed: { value: 0 } }, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: `varying vec2 v;uniform sampler2D m;uniform float k,seed;${frag}`, depthTest: false, depthWrite: false, ...o })); q.frustumCulled = false; const s = new THREE.Scene(); s.add(q); s.u = q.material.uniforms; return s; };
const adding = screen('void main(){gl_FragColor=vec4(min(texture2D(m,v).rgb,vec3(4.))*k,1.);}', { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation });
const show = screen(`float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233))+seed)*43758.5453);}
void main(){vec3 c=texture2D(m,v).rgb;vec2 q=(v-.5)*vec2(1.,.8);c*=1.-.42*dot(q,q);c=mix(c*12.92,1.055*pow(max(c,0.),vec3(1./2.4))-.055,step(.0031308,c));c+=(h(gl_FragCoord.xy)-.5)/200.;gl_FragColor=vec4(c,1.);}`);
const flat = new THREE.Camera(), halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
const seeds = Array.from({ length: 256 }, (_, i) => [2, 3, 5, 7, 11, 13, 17, 19].map((b) => halton(i + 1, b)));
let shots, dot;

/** Draws layers [[shot, seconds inside, share], …] as the mean of n renders. */
function draw(layers, n) {
  gl.setRenderTarget(sum); gl.setClearColor(0, 1); gl.clear();
  let done = 0;
  for (const [shot, u, share, light = 1, more] of layers) {
    const count = Math.max(1, Math.round(n * share));
    for (let i = 0; i < count; i++) {
      const [a, b, c, d, e, f, g, h] = seeds[i % 256], v = shot.go(u + (h - 0.5) / 120, more), s = shot.s;
      camera.up.set(0, v.up ? 0 : 1, v.up ? 1 : 0); camera.position.set(...v.from); camera.lookAt(...v.at); camera.updateMatrixWorld(); camera.updateProjectionMatrix();
      const far = Math.max(1, v.focus.clone().applyMatrix4(camera.matrixWorldInverse).z * -1), r = Math.sqrt(a) * v.lens, w = b * Math.PI * 2, dx = Math.cos(w) * r, dy = Math.sin(w) * r;
      const P = camera.projectionMatrix.elements; P[8] = -P[0] * dx / far + (c - 0.5) * 2 / W; P[9] = -P[5] * dy / far + (d - 0.5) * 2 / H; camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      camera.translateX(dx); camera.translateY(dy); camera.updateMatrixWorld();
      const t = new THREE.Vector3(v.at[0], v.at[1], 0), kr = Math.sqrt(e) * 5.2, kw = f * Math.PI * 2;
      s.key.target.position.copy(t); s.key.position.set(t.x - 11 + Math.cos(kw) * kr, t.y + (v.up ? -9 : 13) + Math.sin(kw) * kr, 19); s.key.intensity = 1.98 * (v.glow ?? 1) / 0.72;
      const z = lerp(0.3, 1, g), q = Math.sqrt(1 - z * z), dw = (a * 7 + f) * Math.PI * 2; s.dome.target.position.copy(t); s.dome.position.set(t.x + Math.cos(dw) * q * 26, t.y + Math.sin(dw) * q * 26, z * 26); s.dome.intensity = 1.05 / 0.65;
      gl.setRenderTarget(one); gl.clear(); gl.render(s, camera);
      adding.u.m.value = one.texture; adding.u.k.value = share * light / count; gl.setRenderTarget(sum); gl.render(adding, flat);
    }
    done += count;
  }
  show.u.m.value = sum.texture; show.u.seed.value = 0; gl.setRenderTarget(null); gl.render(show, flat);
}
function words(shot, u, end) {
  const el = $('words'), [t, x, y, color] = shot.words ?? ['', 0, 0, ''], k = out(u, 0.35, 1.5), o = Math.min(k, 1 - clamp((u - end) / 0.4));
  if (el.textContent !== t) el.textContent = t; Object.assign(el.style, { left: `${TALL && x ? 100 : x}px`, top: `${TALL && x ? (shot.low ? 1440 : 480) : y}px`, color, opacity: o, transform: `translateY(${26 * (1 - k)}px)`, textAlign: 'left', width: 'auto' });
}
/** The upright version: the same shots from the same side, from further away, so that the width (in units) fits. Words above, the thing below them. With a fifth number (how far the thing goes up, in widths) the words stand below. */
const UPRIGHT = { retention: [0, 1.2, 0.6, 9.9], noShow: [-1.3, 0, 0.6, 7.6, -0.02], clinic: [0, 0, 0.5, 7.4, -0.12], sharing: [0, 0.3, 1.5, 13.4], electro: [1.4, 0, 0.9, 10.2], analysis: [0.4, 1.5, 0.6, 7.6, -0.33] };
function upright(go, middle, wide, down) {
  return (u, more) => {
    const v = go(u, more), at = new THREE.Vector3(...v.at), side = new THREE.Vector3(...v.from).sub(at); if (v.up) side.z *= 2; // steeper on the table
    const far = wide * (1.03 - 0.03 * span(u, -1.4, 4.6)) / 2 / Math.tan(THREE.MathUtils.degToRad(12)) * H / W, k = far / side.length();
    const m = middle.clone(); m[v.up ? 'z' : 'y'] += wide * down;
    return { ...v, at: m.toArray(), from: side.multiplyScalar(k).add(m).toArray(), lens: v.lens * k };
  };
}
/** The film: six projects, each first very close and then the one thing that moves. Then the dots become Dot. */
const ORDER = ['retention', 'noShow', 'clinic', 'sharing', 'electro', 'analysis'], NEAR = 2.5, PART = 6.4, END = ORDER.length * PART;
export const LENGTH = 44;
function render(t, n = Number(query.get('n') ?? 56)) {
  const i = Math.min(ORDER.length - 1, Math.floor(t / PART)), shot = shots[ORDER[i]], v = t - i * PART, u = v - NEAR, last = i === ORDER.length - 1;
  const light = span(v, 0, 0.6) * (last ? 1 : 1 - span(v, PART - 0.5, PART)), g = t - END + 0.5, mix = span(g, 0, 0.4), d = span(g, 1.5, 2.0);
  if (g >= 0.4) draw([[shots.gather, g + 0.05, 1, 1, d]], n);
  else if (g > 0) draw([[shot, u, 1 - mix], [shots.gather, g + 0.05, mix]], n * 1.4);
  else draw([[u < 0 ? shot.macro : shot, u < 0 ? v : u, 1, light]], n);
  const end = $('words').style;
  if (g > 0.4) { words({ words: ['Mohamed Ali', 0, TALL ? 1390 : 760, '#fff1dc'] }, g - 1.5, 99); Object.assign(end, { width: '100%', textAlign: 'center' }); }
  else if (u > 0) words(shot, u, last ? 2.9 : 3.0); else end.opacity = 0;
  $('dot').style.opacity = d; dot.face(clamp((g - 1.75) / 0.75)); dot.glance(0, 20);
}
(async () => {
  await document.fonts.load('600 40px Archivo'); await document.fonts.load('500 40px Archivo');
  shots = { retention: retention(), noShow: noShow(), clinic: clinic(), sharing: sharing(), electro: electro(), analysis: analysis() };
  for (const x of Object.values(shots)) x.macro = { s: x.s, go: (v) => { x.go(0); return x.close(clamp((v + 0.3) / (NEAR + 0.6))); } }; // an even glide
  if (TALL) for (const [name, [x, y, z, wide, down]] of Object.entries(UPRIGHT)) { shots[name].go = upright(shots[name].go, new THREE.Vector3(x, y, z), wide, down ?? 0.15); shots[name].low = down < 0; }
  shots.gather = gather(shots.analysis);
  dot = createDot($('dot'), { interactive: false }); dot.gather(1); dot.run?.(true);
  const from = Number(query.get('from') ?? 0);
  if (query.has('shot')) { const x = shots[query.get('shot')], u = Number(query.get('u') ?? 3), near = query.has('near'); draw([[near ? x.macro : x, near ? 1.3 : u, 1]], Number(query.get('n') ?? 160)); if (!near) words(x, u, 9); window.__ready = true; return; }
  window.__recordFrame = (t) => render(from + t); render(query.has('t') ? Number(query.get('t')) : from); window.__ready = true;
})();
