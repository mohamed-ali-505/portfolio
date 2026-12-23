// What Dot does when nobody needs him: he reads a book, or he writes code on a laptop. Loaded with the first use, see pastime() in dot.js.
import * as THREE from 'three';

const { clamp, smoothstep, lerp } = THREE.MathUtils, FLOOR = -1.275;
const chance = (i) => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

export function createProps({ scene, lens, colors, still, nearer }) {
  const paint = (color, more = {}) => nearer(new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...more }), '0.0015'); // before his face, which is itself drawn nearer
  const box = (w, h, d, material, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material); m.position.set(x, y, z); m.castShadow = true; return m; };
  const spot = (r, color, x, y, z) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), paint(color)); m.position.set(x, y, z); m.scale.z = 0.5; return m; };

  // The book, open towards him: we see its cover. The title is a small chart made of dots.
  const book = new THREE.Group(), cover = paint(colors.dotDark), paper = paint('#fff1dc'), leaf = new THREE.Group();
  for (const side of [-1, 1]) {
    const half = new THREE.Group();
    half.add(box(0.5, 0.6, 0.025, cover, side * 0.25, 0.3, 0), box(0.46, 0.6, 0.05, paper, side * 0.24, 0.325, -0.04));
    if (side === 1) [1, 2, 4, 3].forEach((n, x) => { for (let y = 0; y < n; y++) half.add(spot(0.025, colors.dotLight, 0.13 + x * 0.08, 0.16 + y * 0.075, 0.014)); });
    half.rotation.y = side * 0.42; // the back of the book is nearest to us
    book.add(half);
  }
  leaf.add(box(0.46, 0.6, 0.006, paper, 0.23, 0.36, 0)); book.add(leaf);
  book.rotation.x = -0.16;

  // The laptop, seen from behind, with one dot where others have a fruit.
  const laptop = new THREE.Group(), shell = paint('#e9ddd2', { roughness: 0.35, metalness: 0.2 }), lid = new THREE.Group();
  lid.add(box(0.98, 0.58, 0.03, shell, 0, 0.29, 0), spot(0.055, colors.dot, 0, 0.31, 0.018));
  lid.position.z = 0.02; lid.rotation.x = 0.2;
  laptop.add(box(0.98, 0.035, 0.5, shell, 0, 0.018, -0.24), lid);

  // The code is seen in his sunglasses: lines of small dots that move up while he writes.
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d'));
  for (let row = 0; row < 8; row++) { const from = [0, 1, 2, 2, 1, 2, 1, 0][row], to = from + 3 + Math.floor(chance(row) * 6); for (let x = from; x < to; x++) { if (chance(row * 20 + x) < 0.14) continue; g.fillStyle = ['#ff9a62', '#ffe2b8', '#8fd6b4'][Math.floor(chance(row * 7 + (x >> 1)) * 3)]; g.beginPath(); g.arc(10 + x * 12, 8 + row * 16, 4.4, 0, 7); g.fill(); } }
  const code = new THREE.CanvasTexture(c); code.wrapS = code.wrapT = THREE.RepeatWrapping; code.colorSpace = THREE.SRGBColorSpace; code.repeat.set(1.75, 1.75); code.offset.set(0.5, 0.5);

  const things = { book, laptop }, size = { book: 0, laptop: 0 };
  for (const thing of Object.values(things)) { thing.visible = false; scene.add(thing); }
  let lit = false;
  return {
    /** t: seconds, k: sixtieths since the last picture, kind: what he does now, or ''. */
    step(t, k, kind) {
      for (const [name, thing] of Object.entries(things)) {
        size[name] = still ? +(name === kind) : clamp(size[name] + (name === kind ? 0.035 : -0.06) * k, 0, 1);
        const e = smoothstep(size[name], 0, 1); thing.visible = e > 0.01;
        if (!thing.visible) continue;
        thing.scale.setScalar(e);
        thing.position.set(0, FLOOR + Math.sin(Math.PI * e) * 0.25 + (name === 'book' ? 0.03 : 0), name === 'book' ? 1.12 : 1.22);
      }
      if (still) leaf.rotation.y = 0.42;
      else if (book.visible) { const m = (t % 5.2) / 5.2, turn = smoothstep(m, 0.82, 1); leaf.rotation.y = lerp(0.42, Math.PI - 0.42, turn); leaf.position.y = Math.sin(Math.PI * turn) * 0.09; } // one page, then the next
      if (laptop.visible && !still) laptop.rotation.z = Math.sin(t * 31) * 0.004 * (Math.sin(t * 2.3) > -0.4 ? 1 : 0); // he types hard
      const on = kind === 'laptop' && size.laptop > 0.6;
      if (on !== lit) { lit = on; lens.emissiveMap = on ? code : null; lens.emissive.set(on ? '#ffffff' : '#ff8a4c'); lens.emissiveIntensity = on ? 0.95 : 0; lens.needsUpdate = true; }
      if (lit && !still) code.offset.y = 0.5 - (Math.floor(t * 1.4) + smoothstep((t * 1.4) % 1, 0.7, 1)) / 8;
      return Math.max(size.book, size.laptop);
    },
  };
}
