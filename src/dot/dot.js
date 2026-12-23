// Dot: the site's mascot. Approved design. Three.js, no other dependency.
// createDot(canvas) -> { lift, hop, talk, gather, face, glance, lookAt, run, destroy }, see the end of the file.
// It follows the pointer, lifts the sunglasses when the pointer comes near, and hops when clicked.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export const COLORS = { dotDark: '#A8432F', dot: '#EE6A43', dotLight: '#FFB083', ink: '#17100E', lens: '#0D0A0A' };
const COUNT = 1500;
const { clamp, smoothstep } = THREE.MathUtils;
const surface = (x, y) => Math.sqrt(Math.max(0.05, 1 - x * x - y * y));

export function createDot(canvas, { interactive = true, mouthShape = /** @type {() => { w: number, h: number, teeth: number, round: number } | null} */ (() => null), onNear = () => {}, onHop = (/** @type {boolean} */ _quiet) => {}, onShape = (/** @type {string} */ _name) => {}, shapes = false, play = false, onGrab = (/** @type {PointerEvent} */ _e) => {}, onFall = () => {}, onRoom = (/** @type {number} */ _room, /** @type {number} */ _lift) => {} } = {}) {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 50);
  camera.position.set(0, 0.15, 6.9);
  camera.lookAt(0, -0.02, 0);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.5;

  const sun = new THREE.DirectionalLight('#fff3e6', 2.6);
  sun.position.set(-2.6, 4, 4.5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.radius = 7;
  Object.assign(sun.shadow.camera, { left: -2.4, right: 2.4, top: 2.4, bottom: -2.4 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.03;
  scene.add(sun);

  // The shadow fades out before the edge of the picture, so it is never cut off.
  const shade = new THREE.ShadowMaterial({ opacity: 0.16 });
  shade.onBeforeCompile = (s) => {
    s.vertexShader = 'varying vec4 vEdge;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vEdge = gl_Position;');
    s.fragmentShader = 'varying vec4 vEdge;\n' + s.fragmentShader.replace(/}\s*$/, ' gl_FragColor.a *= 1.0 - smoothstep(0.52, 0.96, max(abs(vEdge.x), abs(vEdge.y)) / vEdge.w);\n}');
  };
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(9, 9), shade);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -1.275;
  floor.receiveShadow = true;
  scene.add(floor);

  const ink = new THREE.MeshPhysicalMaterial({ color: COLORS.ink, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.08 });
  const lensMat = new THREE.MeshPhysicalMaterial({ color: COLORS.lens, roughness: 0.05, metalness: 0.35, clearcoat: 1 });
  // Eyes and mouth are always seen above the dots, and the glasses above both: they are drawn a little nearer than they are.
  const nearer = (m, by) => { m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>\n gl_Position.z -= ${by} * gl_Position.w;`); }; m.customProgramCacheKey = () => `nearer ${by}`; return m; };
  const FACE = '0.0007', LENS = '0.0011', faceInk = nearer(ink.clone(), FACE), frameInk = nearer(ink.clone(), '0.0009'); // 0.0007 is about an eighth of his radius
  nearer(lensMat, LENS);
  const root = new THREE.Group();
  const head = new THREE.Group();
  root.add(head);
  scene.add(root);

  // Invisible core: hides the dots at the back and casts the shadow.
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.975, 64, 48), new THREE.MeshBasicMaterial({ colorWrite: false }));
  core.castShadow = true;
  core.renderOrder = -1;
  head.add(core);

  // Dots on a sphere.
  const dots = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 14, 10), new THREE.MeshStandardMaterial({ roughness: 0.6 }), COUNT);
  dots.frustumCulled = false;
  const points = [];
  const lo = new THREE.Color(COLORS.dotDark), mid = new THREE.Color(COLORS.dot), hi = new THREE.Color(COLORS.dotLight), c = new THREE.Color();
  for (let i = 0; i < COUNT; i++) {
    const y = 1 - (2 * (i + 0.5)) / COUNT, r = Math.sqrt(1 - y * y), a = i * Math.PI * (3 - Math.sqrt(5));
    const p = new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
    points.push(p);
    const l = clamp(0.5 + y * 0.42 - p.x * 0.22, 0, 1);
    dots.setColorAt(i, l < 0.5 ? c.lerpColors(lo, mid, l * 2) : c.lerpColors(mid, hi, l * 2 - 1));
  }
  head.add(dots);

  // Face. front: everything on it, skin: eyes and mouth.
  const front = new THREE.Group(), skin = new THREE.Group();
  front.add(skin); head.add(front);
  const white = nearer(new THREE.MeshBasicMaterial({ color: '#fff' }), FACE);
  const eyes = [-1, 1].map((side) => {
    const g = new THREE.Group();
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.12, 32, 24), faceInk);
    eye.scale.set(1.2, 1.7, 0.42);
    const shine = new THREE.Mesh(new THREE.SphereGeometry(0.043, 16, 12), white);
    shine.position.set(0.04, 0.095, 0.045);
    g.add(eye, shine);
    const x = side * 0.31, y = 0.08;
    g.position.set(x, y, surface(x, y) + 0.018);
    g.rotation.y = Math.asin(x) * 0.9;
    skin.add(g);
    return g;
  });
  // The mouth: a line when it is closed, his smile. Open: a lip around a dark inside, and the upper teeth for F and V.
  const mouth = new THREE.Group();
  const lip = new THREE.Mesh(new THREE.BufferGeometry(), faceInk);
  const N = 14, strip = Array.from({ length: N }, (_, i) => [2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 2, 2 * i + 1, 2 * i + 3]).flat();
  const [inside, teeth] = ['#2b0b08', '#fff6ec'].map((color) => {
    const part = new THREE.Mesh(new THREE.BufferGeometry(), nearer(new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }), FACE));
    part.geometry.setIndex(strip);
    part.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array((N + 1) * 6), 3));
    part.frustumCulled = false;
    return part;
  });
  mouth.add(lip, inside, teeth);
  skin.add(mouth);
  let mouthNow = '';
  /** v: how much he smiles, 0 to 1. shape: { w, h, teeth, round }, see client/mouth.ts. */
  function drawMouth(v, shape) {
    const w = (shape?.w ?? 0.13) + 0.05 * v, h = shape?.h ?? 0, key = `${v.toFixed(2)} ${w.toFixed(3)} ${h.toFixed(3)} ${(shape?.teeth ?? 0).toFixed(1)} ${(shape?.round ?? 0).toFixed(1)}`;
    if (key === mouthNow) return;
    mouthNow = key;
    const open = h > 0.012, calm = 1 - Math.min(1, h / 0.08); // the crooked corner of the smile goes while it is open
    const at = (t, up, lift) => {
      const x = t * w, y = -0.33 + (0.03 * (0.4 + 0.6 * calm) + 0.06 * v) * t * t + (1 - v) * 0.022 * t * calm + h * up * Math.sqrt(1 - t * t);
      return new THREE.Vector3(x, y, surface(x, y) + lift);
    };
    const upper = 0.3 + 0.2 * (shape?.round ?? 0), lower = upper - 1, turn = Array.from({ length: 24 }, (_, i) => (i / 24) * Math.PI * 2);
    const line = open ? turn.map((a) => at(Math.cos(a), Math.sin(a) > 0 ? upper : lower, 0.03)) : [-1, -0.5, 0, 0.5, 1].map((t) => at(t, 0, 0.022));
    lip.geometry.dispose();
    lip.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(line, open), open ? 48 : 32, open ? 0.021 : 0.026, open ? 8 : 12, open);
    inside.visible = open;
    teeth.visible = open && shape.teeth > 0.3;
    for (const [part, wide, to, lift] of [[inside, 1, lower, 0.03], [teeth, 0.78, upper + (lower - upper) * 0.8, 0.036]]) {
      if (!part.visible) continue;
      const p = part.geometry.attributes.position;
      for (let i = 0; i <= N; i++) { const t = ((i / N) * 2 - 1) * wide; [upper, to].forEach((up, k) => { const q = at(t, up, lift); p.setXYZ(2 * i + k, q.x, q.y, q.z); }); }
      p.needsUpdate = true;
    }
  }
  drawMouth(0);

  // Sunglasses.
  const glasses = new THREE.Group();
  front.add(glasses);
  for (const side of [-1, 1]) {
    const shape = new THREE.Shape();
    for (let i = 0; i <= 40; i++) {
      const t = (i / 40) * Math.PI * 2, q = (v) => Math.sign(v) * Math.abs(v) ** 0.78;
      const x = 0.29 * q(Math.cos(t)), y = 0.235 * q(Math.sin(t)) + (Math.sin(t) > 0 ? 0.02 : 0);
      i ? shape.lineTo(x, y) : shape.moveTo(x, y);
    }
    const lens = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.05, bevelEnabled: true, bevelSize: 0.028, bevelThickness: 0.028, bevelSegments: 6, curveSegments: 40 }), lensMat);
    lens.position.set(side * 0.36, 0, -0.03);
    lens.rotation.y = side * 0.16;
    lens.castShadow = true;
    const path = [[0.64, 0.1, -0.03], [0.84, 0.1, -0.27], [1.0, 0.09, -0.6], [1.045, 0.05, -0.92], [1.0, -0.06, -1.2]];
    const arm = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(path.map(([x, y, z]) => new THREE.Vector3(side * x, y, z))), 40, 0.03, 12), frameInk);
    arm.castShadow = true;
    glasses.add(lens, arm);
  }
  const bridge = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.028, 12, 24, Math.PI), frameInk);
  bridge.position.set(0, 0.03, 0);
  glasses.add(bridge);

  // The five missing points: small gaps in him, and five little balls at his feet that count what is found. See client/missing.ts.
  const GAPS = [[-0.4, 0.68, 0.61], [0.52, 0.62, 0.59], [-0.68, -0.34, 0.65], [0.6, -0.48, 0.64], [0.03, -0.74, 0.67]].map((v) => new THREE.Vector3(...v).normalize());
  const filled = new Float32Array(COUNT).fill(1), gapOf = GAPS.map((g) => points.flatMap((p, i) => (p.angleTo(g) < 0.112 ? [i] : [])));
  const feet = new THREE.Group(), empty = new THREE.Color('#e0d2c6');
  /** all: how much of each gap is filled, 0 to 1. count: how many balls lie at his feet, null for none. */
  function gaps(all, count = /** @type {number | null} */ (null)) {
    all.forEach((v, k) => gapOf[k].forEach((i) => { filled[i] = v; }));
    if (count !== null && !feet.children.length) {
      for (let i = 0; i < 5; i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.042, 20, 14), new THREE.MeshStandardMaterial({ roughness: 0.6 })); b.position.set((i - 2) * 0.17, 0.045, 1.26); b.castShadow = true; feet.add(b); }
      scene.add(feet);
    }
    feet.visible = count !== null;
    feet.children.forEach((b, i) => { b.material.color.copy(i < (count ?? 0) ? mid : empty); b.scale.setScalar(i < (count ?? 0) ? 1 : 0.72); });
    const g = gathered; gathered = -1; gather(g);
  }
  /** The mark of a complete Dot: a small golden flower with a light heart, like a medal, low on his side. */
  function badge(on) {
    const at = new THREE.Vector3(-0.47, -0.6, 0.65).normalize(), near = points.map((p, i) => [p.angleTo(at), i]).sort((a, b) => a[0] - b[0]).slice(0, 7);
    near.forEach(([, i], k) => { const l = clamp(0.5 + points[i].y * 0.42 - points[i].x * 0.22, 0, 1); c.set(on ? (k ? '#f5b301' : '#fff6dc') : 0); if (!on) l < 0.5 ? c.lerpColors(lo, mid, l * 2) : c.lerpColors(mid, hi, l * 2 - 1); dots.setColorAt(i, c); tricks?.paint(i, c); });
    dots.instanceColor.needsUpdate = true;
  }

  // gather: 0 = dots scattered, 1 = Dot complete. Glasses drop in during the last part.
  const m4 = new THREE.Matrix4(), pos = new THREE.Vector3(), quat = new THREE.Quaternion(), size = new THREE.Vector3(), ahead = new THREE.Vector3(0, 0, 1);
  let gathered = -1, drop = 0;
  function gather(amount) {
    const e = clamp(amount, 0, 1);
    if (e === gathered) return;
    gathered = e;
    const q = 1 - (1 - e) ** 4, size0 = 0.0275 * (0.25 + 0.75 * q);
    points.forEach((p, i) => {
      const w = size0 * filled[i];
      pos.copy(p).multiplyScalar(1 + (1 - q) * (0.6 + 1.3 * Math.abs(Math.sin(i * 12.9898))));
      quat.setFromUnitVectors(ahead, p);
      dots.setMatrixAt(i, m4.compose(pos, quat, size.set(w, w, w * 0.55)));
    });
    dots.instanceMatrix.needsUpdate = true;
    const face = smoothstep(e, 0.45, 0.8);
    eyes.forEach((g) => (g.visible = face > 0.02));
    mouth.visible = glasses.visible = face > 0.02;
    drop = (1 - face) * 1.6;
  }

  // face: 0 = bare dots, 1 = eyes, mouth and glasses in place. The glasses fall from above and bounce once.
  let faceNow = 1;
  function face(amount) {
    faceNow = clamp(amount, 0, 1);
    const seen = smoothstep(faceNow, 0, 0.3);
    eyes.forEach((g) => (g.visible = seen > 0.02));
    mouth.visible = seen > 0.02;
    glasses.visible = faceNow > 0.2;
    const f = clamp((faceNow - 0.2) / 0.8, 0, 1);
    glasses.scale.setScalar(smoothstep(f, 0, 0.25)); // they grow in, because the picture ends just above him
    drop = f < 0.6 ? 1.25 * (1 - (f / 0.6) ** 2) : 0.16 * Math.sin(((f - 0.6) / 0.4) * Math.PI);
  }

  // Asleep: his glasses lie on the floor in front of him, his eyes are closed, and with every breath a small dot rises.
  const rest = new THREE.Vector3(), lying = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.35, 0.3, 0.04));
  let sleepy = 0, asleep = false, counted = 1;
  const snore = [0, 1, 2].map((i) => { const b = new THREE.Mesh(new THREE.SphereGeometry(0.045 + i * 0.012, 16, 12), new THREE.MeshStandardMaterial({ roughness: 0.6, color: [COLORS.dotDark, COLORS.dot, COLORS.dotLight][i], transparent: true })); b.visible = false; scene.add(b); return b; });
  // Alone he reads or writes code: see props.js.
  let pastime = '', busy = 0, props = /** @type {ReturnType<typeof import('./props.js').createProps> | null} */ (null);
  let complete = false; // all five points are found
  let px = null, py = null, moved = 0, forced = null, auto = true;
  let glance = null, talking = false, wasNear = false, forget = 0;
  let lifted = 0, speed = 0, ry = 0, rx = 0, frame = 0;
  const body = { y: 0, vy: 0, spin: 0 }; // how high he is, how fast, and how far he has turned
  const start = performance.now();
  const onMove = (e) => { px = e.clientX; py = e.clientY; moved = performance.now(); };
  // A finger leaves no pointer behind: look away again a moment after the touch.
  const onUp = (e) => { if (e.pointerType !== 'mouse') { clearTimeout(forget); forget = setTimeout(() => { px = null; }, 2500); } };
  const ball = new THREE.Vector3();
  // One jump on top of the other: every click sends him higher, as fast as the visitor likes.
  const hop = () => { if (!still) { body.spin += Math.PI * 2; body.vy = 0.085; } };
  const onClick = () => { const quiet = !!tricks && faceNow === 1 && tricks.click(performance.now()); if (!quiet) hop(); onHop(quiet); };

  // Held down he winds himself up and becomes something else, see shapes.js. That file comes with the first press.
  let tricks = /** @type {ReturnType<typeof import('./shapes.js').createShapes> | null} */ (null), loading = null, room = 1, then = 0, pressed = 0, holding = false;
  const load = () => (loading ??= import('./shapes.js').then((m) => {
    tricks = m.createShapes({ dots, points, filled, secret: () => complete, core, front, skin, head, still, body, onRoom: (r) => { room = r; raise(); resize(); }, onShape: (name) => { canvas.dataset.shape = name; onShape(name); } });
  }, () => { loading = null; }));
  function press() {
    if (!shapes) return;
    load(); clearTimeout(pressed); holding = false;
    pressed = setTimeout(async () => { const mine = pressed; await load(); if (mine !== pressed || !tricks || faceNow < 1) return; holding = true; tricks.hold(performance.now()); }, 230);
  }
  /** True: that was a long press, so the click that follows is none. */
  function release() { clearTimeout(pressed); pressed = 0; const was = holding; holding = false; if (was) tricks?.release(performance.now()); return was; }

  // High in the air his picture goes up with him. Then a click counts on him, and on the place where he was: so fast clicks never miss.
  let lift = 0, skip = false, top = 0, down = /** @type {PointerEvent | null} */ (null);
  function raise() { canvas.style.pointerEvents = lift || room > 1 ? 'none' : ''; onRoom(room, lift); }
  const hits = (e) => {
    if (e.target === canvas) return true; // also a click of a screen reader
    if (!e.isTrusted) return false;
    if (!lift && room === 1) return false;
    const [dx, dy, r] = away(e.clientX, e.clientY), box = canvas.getBoundingClientRect(), w = box.width / room, x = e.clientX - box.left - (box.width - w) / 2, yy = box.bottom + lift * w - e.clientY;
    return Math.hypot(dx, dy) < r || (x > 0 && x < w && yy > 0 && yy < w);
  };
  const own = (e) => { if (e.target !== canvas) { e.preventDefault(); e.stopPropagation(); } };
  const onDown = (e) => { skip = false; if (e.button || !hits(e)) return; own(e); down = e; press(); };
  let tugs = false;
  const onDrag = (e) => { // picked up with the mouse. A finger scrolls the page
    if (tugs && down) return void tricks?.tug(e.clientX - down.clientX);
    if (!play || !down || e.pointerType !== 'mouse' || Math.hypot(e.clientX - down.clientX, e.clientY - down.clientY) < 14) return;
    if (tricks && !tricks.ball) { tugs = skip = true; clearTimeout(pressed); pressed = 0; holding = false; tricks.let(); return; } // see shapes.js: only balls fly
    const from = down;
    down = null; clearTimeout(pressed); pressed = 0; holding = false; tricks?.let(); skip = true;
    onGrab(from);
  };
  const onEnd = () => { down = null; if (tugs) { tugs = false; tricks?.tug(null); skip = true; return; } if (pressed || holding) skip = release(); };
  const onTap = (e) => { if (!hits(e)) return; own(e); if (skip) { skip = false; return; } onClick(); };
  const onMenu = (e) => { if (pressed || holding || e.target === canvas) e.preventDefault(); }; // a long touch is for him
  const onSelect = (e) => { if (shapes && hits(e)) e.preventDefault(); }; // fast clicks and a drag select no words
  if (interactive) {
    addEventListener('pointermove', onMove, { passive: true });
    addEventListener('pointerdown', onMove, { passive: true });
    addEventListener('pointerup', onUp, { passive: true });
    addEventListener('pointerdown', onDown, true);
    addEventListener('mousedown', onSelect, true);
    addEventListener('pointermove', onDrag, { passive: true });
    addEventListener('pointerup', onEnd, true);
    addEventListener('pointercancel', onEnd, true);
    addEventListener('click', onTap, true);
    addEventListener('contextmenu', onMenu, true);
  }
  const resize = () => {
    if (!canvas.clientHeight) return; // hidden for a moment, as in a closing menu. A camera without a size gives NaN, and he would never be seen again
    renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
    camera.aspect = canvas.clientWidth / Math.max(1, canvas.clientHeight);
    if (room > 1) camera.setViewOffset(1, 1, (1 - room) / 2, 1 - room, room, room); else camera.clearViewOffset(); // more air above and beside him, he keeps his size
    camera.updateProjectionMatrix();
    renderer.render(scene, camera); // resizing clears the canvas, so draw again before the next paint
  };
  const watcher = new ResizeObserver(resize);
  watcher.observe(canvas);
  resize();

  /** How far a point of the screen is from the middle of the ball, and the radius of the ball as it is seen. Also while he jumps. */
  function away(x, yy) {
    const box = canvas.getBoundingClientRect();
    ball.set(0, root.position.y, 0);
    const far = ball.distanceTo(camera.position), seen = Math.sqrt(far * far - 1) * Math.tan((camera.fov * Math.PI) / 360);
    ball.project(camera);
    return [x - box.left - ((ball.x + 1) / 2) * box.width, yy - box.top - ((1 - ball.y) / 2) * box.height, box.height / room / 2 / seen];
  }

  /** The point of his surface under the pointer, turned with his head. */
  const spotAt = new THREE.Vector3(), back = new THREE.Quaternion();
  function spot(dx, dy, r) {
    const x = dx / r, yy = -dy / r, far = Math.hypot(x, yy);
    if (far > 0.97) return null;
    return spotAt.set(x, yy, Math.sqrt(1 - far * far)).applyQuaternion(back.copy(head.quaternion).invert());
  }

  function tick(now) {
    const t = now / 1000, k = clamp((now - then) * 0.06, 0.2, 3);
    then = now;
    if (auto) gather(still ? 1 : (now - start - 250) / 1700);
    let dx = 0, dy = 0, r = 1, near = false;
    if (px !== null && (!glance || glance[2])) {
      [dx, dy, r] = away(px, py);
      near = Math.hypot(dx, dy) < r * (wasNear ? 1.25 : 1.15); // down a little further out than up, so they do not tremble
    }
    if (glance) [dx, dy] = glance;
    if (near !== wasNear) { wasNear = near; if (near) { if (play) load(); onNear(); } }
    if (near && now - moved < 4000) tricks?.stay();
    if (play && tricks) tricks.touch(near && !still ? spot(dx, dy, r) : null);
    const idle = (px === null || now - moved > 4000) && !glance; // a pointer that rests is not interesting for long
    const ty = idle ? (still ? -0.2 : Math.sin(t * 0.5) * 0.32 - 0.1) : clamp(dx / 480, -0.62, 0.62);
    const tx = idle ? (still ? 0 : Math.sin(t * 0.8) * 0.05) : clamp(dy / 620, -0.3, 0.32);
    if (props) busy = props.step(t, k, pastime);
    if (pastime && props) { // his eyes go along the lines, his head goes with them
      const line = still ? 0.5 : (t / (pastime === 'book' ? 1.7 : 2.6)) % 1, along = line < 0.85 ? line / 0.85 : 1 - (line - 0.85) / 0.15;
      ry += ((along - 0.5) * (pastime === 'book' ? 0.34 : 0.2) - ry) * 0.12 * k; rx += (0.24 - rx) * 0.06 * k;
    } else { ry += (ty - ry) * 0.09; rx += (tx - rx) * 0.09; }
    speed = (speed + (((pastime ? pastime === 'book' : forced ?? near) ? 1 : 0) - lifted) * 0.05) * 0.78;
    lifted += speed;
    const fell = body.y > 0;
    const trick = tricks?.step(now, k) ?? null;
    if (!trick) { body.spin *= 0.92 ** k; body.y += body.vy * k; body.vy -= 0.006 * k; if (body.y < 0) body.y = body.vy = 0; }
    top = Math.max(top, body.y);
    if (body.y === 0) { if (fell && top > 3.2 && play) { tricks?.crash(); onFall(); } top = 0; }
    // Up to 0.7, one jump, he stays inside his picture. Above that the picture goes up with him, and the floor stays below.
    const rise = Math.max(0, body.y - 0.7) / 3.186;
    if (rise !== lift) { lift = rise; floor.position.y = -1.275 - lift * 3.186; raise(); }
    feet.position.y = floor.position.y - sleepy * 0.3;
    if (feet.visible) { const away = busy || body.y > 0.75 || /flying|carried/.test(canvas.className) ? 0 : 1; counted += (away - counted) * 0.2 * k; feet.scale.setScalar(Math.max(0.001, counted)); } // they stay on the ground: none travels with him
    sleepy += ((asleep ? 1 : 0) - sleepy) * (asleep ? 0.03 : 0.2) * k;
    snore.forEach((b, i) => { const m = ((t / 3.9 + i / 3) % 1); b.visible = sleepy > 0.6; if (b.visible) { b.position.set(0.62 + m * 0.5 + Math.sin(m * 9) * 0.05, 0.42 + m * 0.75, 0.5); b.material.opacity = Math.sin(Math.PI * m) * sleepy; b.scale.setScalar(0.5 + m * 0.8); } });
    const breath = still ? 0 : Math.sin(t * (sleepy > 0.5 ? 1.6 : 2)) * (0.012 + 0.014 * sleepy);
    const high = Math.min(body.y, 0.7), long = trick?.long ?? high, flat = trick?.squash ?? 0;
    root.position.y = -0.28 + high + flat + (trick?.rise ?? 0); root.position.x = trick?.side ?? 0;
    root.scale.set(1 - breath - long * 0.12 - flat * 0.6, 1 + breath + long * 0.2 + flat, 1 - breath - flat * 0.6);
    head.rotation.set(rx - (trick?.up ?? 0), ry + body.spin + (trick?.turn ?? 0), (still ? 0 : Math.sin(t * 0.7) * 0.025) + (trick?.lean ?? 0) + sleepy * 0.13);
    glasses.position.set(0, 0.1 + drop + lifted * 0.62, 1.02 - lifted * (0.33 - (trick?.clear ?? 0)));
    glasses.rotation.x = -lifted * 0.72; glasses.rotation.y = 0;
    glasses.rotation.z = (trick?.dizzy ?? 0) * (0.22 + 0.2 * Math.sin(t * 7)); // crooked, until he has found himself again
    if (faceNow === 1) glasses.scale.setScalar(Math.max(0.001, 1 - (trick?.bare ?? 0))); // some shapes wear none
    if (sleepy > 0.01) { // from his face down to the floor
      root.updateMatrixWorld(true);
      const e = smoothstep(sleepy, 0, 1), up = Math.sin(Math.PI * e) * 0.25;
      glasses.position.lerp(front.worldToLocal(rest.set(-0.12, floor.position.y + 0.16, 1.02)), e); glasses.position.y += up;
      glasses.quaternion.slerp(back.copy(head.quaternion).invert().multiply(lying), e); glasses.scale.setScalar(1 - 0.42 * e);
    }
    const blink = sleepy > 0.3 ? 0.09 : !still && t % 3.9 < 0.12 ? 0.1 : 1;
    eyes.forEach((g) => g.scale.set(1 + 0.12 * lifted, (1 + 0.16 * lifted) * blink * smoothstep(faceNow, 0, 0.3), 1));
    const guess = talking && !still ? { w: 0.15, h: 0.13 * Math.abs(Math.sin(t * 9.5) * Math.sin(t * 3.7)), teeth: 0, round: 0 } : null; // only for a sentence without its own shapes
    drawMouth(clamp(lifted, 0, 1), mouthShape() ?? guess);
    renderer.render(scene, camera);
    frame = requestAnimationFrame(tick);
  }
  frame = requestAnimationFrame(tick);
  let running = true;

  return {
    face, gaps,
    /** The place of a gap on the screen. */
    gapAt(k) { const v = GAPS[k].clone().applyMatrix4(head.matrixWorld).project(camera), b = canvas.getBoundingClientRect(); return { x: b.left + ((v.x + 1) / 2) * b.width, y: b.top + ((1 - v.y) / 2) * b.height }; },
    sleep(on) { asleep = on; },
    /** 'book', 'laptop', or '' to stop. */
    pastime(/** @type {string} */ kind) {
      pastime = kind;
      if (kind && !props) import('./props.js').then((m) => { props ??= m.createProps({ scene, lens: lensMat, colors: COLORS, still, nearer }); }, () => { pastime = ''; });
    },
    get near() { return wasNear; }, // the pointer is on him
    get away() { return asleep || !!pastime || busy > 0; }, // he sleeps, reads or writes
    complete(on) { complete = on; badge(on); },
    /** Light behind his sunglasses, 0 to 1. */
    lamp(v) { lensMat.emissive.set('#ff8a4c'); lensMat.emissiveIntensity = v * 1.5; },
    talk: (on) => (talking = on),           // he is saying something. The shapes come from mouthShape()
    glance: (dx, dy, calm) => (glance = dx === null ? null : [dx, dy, calm]), // look in a direction, null to follow the pointer. calm: still notices a pointer on him
    run(on) {                               // stop drawing when nobody can see him
      if (on === running) return;
      running = on;
      if (on) frame = requestAnimationFrame(tick); else { cancelAnimationFrame(frame); release(); tricks?.settle(); }
    },
    lift: (on) => (forced = on),            // true, false, or null to follow the pointer
    gather: (v) => { auto = false; gather(v); },
    lookAt: (x, yy) => { px = x; py = yy; moved = performance.now(); },
    hop, press, release, turn: (/** @type {number} */ v) => { body.spin += v * Math.PI * 2; }, click: onClick,
    keep: (/** @type {boolean} */ on) => tricks?.keep(on), // he stays what he is while he is carried
    become: () => load().then(() => tricks?.become()),
    show: (/** @type {string} */ name) => load().then(() => tricks?.show(name)), // this shape, now
    stay: () => tricks?.stay(),
    get changed() { return !!tricks?.busy; },  // he is, or becomes, something else
    /** Resolves when he is Dot. He turns back softly now, or with calm in his own time. */
    himself: (calm = false) => (running && tricks ? tricks.himself(calm) : Promise.resolve()),
    destroy() {
      tricks?.destroy();
      removeEventListener('pointerdown', onDown, true); removeEventListener('mousedown', onSelect, true); removeEventListener('pointermove', onDrag); removeEventListener('pointerup', onEnd, true); removeEventListener('pointercancel', onEnd, true); removeEventListener('click', onTap, true); removeEventListener('contextmenu', onMenu, true);
      cancelAnimationFrame(frame);
      watcher.disconnect();
      removeEventListener('pointermove', onMove);
      removeEventListener('pointerdown', onMove);
      removeEventListener('pointerup', onUp);
      scene.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); });
      pmrem.dispose();
      renderer.dispose();
    },
  };
}
