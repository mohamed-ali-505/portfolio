// Pictures made of dots, drawn on a 2D canvas. The dots come from the same SVG files that show without JavaScript.
import { clamp, still } from './util';

export type Spot = { x: number; y: number; r: number; tone: number; a: number; b: number; rank?: number }; // a and b: two fixed random numbers
export type Picture = { w: number; h: number; spots: Spot[]; share?: number }; // share: the filled part of a number, from left to right

export const smooth = (t: number) => t * t * (3 - 2 * t);
export const TONES = ['#FFB083', '#EE6A43', '#A8432F', '#E3D3C7'];
export const chance = (i: number, salt: number) => { const v = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453; return v - Math.floor(v); };

const files = new Map<string, Promise<Picture>>();
/** Reads the dots of a picture. x and y are centred, in the units of the file. */
export function loadPicture(src: string) {
  if (!files.has(src)) files.set(src, fetch(src).then((r) => { if (!r.ok) throw Error(src); return r.text(); }).then((text) => {
    const [, w, h] = text.match(/viewBox="0 0 (\S+) (\S+)"/)!.map(Number) as [number, number, number];
    const spots: Spot[] = [];
    for (const [, color, width, d] of text.matchAll(/stroke="(#\w+)" stroke-width="([\d.]+)" d="([^"]+)"/g))
      for (const [, x, y] of d!.matchAll(/M(-?\d+) (-?\d+)/g))
        spots.push({ x: +x! - w / 2, y: +y! - h / 2, r: +width! / 2, tone: TONES.indexOf(color!), a: chance(spots.length, 1), b: chance(spots.length, 2) });
    const empty = spots.filter((s) => s.tone === 3).length;
    if (!empty) return { w, h, spots };
    [...spots].sort((a, b) => a.x - b.x || b.y - a.y).forEach((s, i) => { s.rank = i / spots.length; });
    return { w, h, spots, share: 1 - empty / spots.length };
  }));
  return files.get(src)!;
}

/** Ready-made circles in the site's colours: much cheaper than drawing thousands of arcs on every frame. */
export const stamps = TONES.map((color) => {
  const c = Object.assign(document.createElement('canvas'), { width: 48, height: 48 }), g = c.getContext('2d')!;
  g.fillStyle = color; g.arc(24, 24, 24, 0, 7); g.fill();
  return c;
});

/** Sizes a canvas to its box, sharp on any screen. Returns the box in CSS pixels, ready to draw. */
export function fit(canvas: HTMLCanvasElement, g: CanvasRenderingContext2D) {
  const scale = Math.min(2, devicePixelRatio || 1), w = canvas.clientWidth, h = canvas.clientHeight;
  if (canvas.width !== Math.round(w * scale) || canvas.height !== Math.round(h * scale)) { canvas.width = Math.round(w * scale); canvas.height = Math.round(h * scale); }
  g.setTransform(scale, 0, 0, scale, 0, 0);
  g.clearRect(0, 0, w, h);
  return { w, h };
}

type Place = { x: number; y: number; w: number; h: number }; // centre and room
export type Mouse = { x: number; y: number; on: number }; // the pointer, and how much it pushes the dots
/** Draws a picture. d is its distance from the centre in slides, loose is 1 while its dots are still scattered. */
export function paintPicture(g: CanvasRenderingContext2D, picture: Picture, at: Place, view: { w: number; h: number }, t: number, { d = 0, loose = 0, mouse, fill = 1 }: { d?: number; loose?: number; mouse: Mouse; fill?: number }) {
  const side = Math.sign(d), far = Math.min(1.5, Math.abs(d)), k = smooth(clamp(far)), apart = smooth(clamp((far - 0.12) / 0.9));
  const size = Math.min(at.w / picture.w, at.h / picture.h) * (1 - 0.5 * loose);
  const half = (picture.w * size) / 2;
  const lean = d * 1.02 + (still ? 0 : Math.sin(t * 0.7) * 0.07 + ((mouse.x - at.x) / view.w) * mouse.on * 0.5) * (1 - k);
  const [sin, cos] = [Math.sin(lean), Math.cos(lean)];
  const pull = half * 1.5 * k; // how far the outer edge is stretched
  const level = picture.share === undefined || fill >= 1 ? 1 : fill * picture.share; // where the colour has arrived
  for (const p of picture.spots) {
    const lx = p.x * size, ly = p.y * size, deep = (1 - p.tone) * half * 0.13; // light dots stand in front of dark ones
    // The turn, with a little perspective.
    const zz = lx * sin + deep * cos, near = 1 / (1 + zz / (half * 5.2));
    let x = (lx * cos - deep * sin) * near, y = ly * near;
    // The outer half is pulled towards the edge of the screen, every row at its own speed, and breaks into dots.
    const out = clamp((lx * side) / half / 2 + 0.5), row = 0.55 + 0.45 * Math.sin(p.y * 0.055 + d * 2.2);
    const go = out ** 1.6 * apart;
    x += side * pull * go * (0.35 + 0.65 * row) * (0.5 + p.a);
    x += side * (p.tone - 1) * -half * 0.13 * apart; // the three colours slide apart
    y += (p.b - 0.5) * half * 0.95 * go * go + Math.sin(t * 0.9 + p.a * 9) * 3 * apart;
    let r = p.r * size * near * (1 - 0.62 * go * p.b);
    if (loose > 0.002) { x += (p.a - 0.5) * half * 5 * loose * loose; y += (p.b - 0.25) * half * 3.4 * loose * loose; r *= 1 - 0.35 * loose; }
    if (!still && k < 0.5) {
      // At rest a slow wave runs through the picture, and the dots make room for the pointer.
      y += Math.sin(p.x * 0.014 + t * 1.5) * 1.6 * (1 - 2 * k);
      r *= 1 + 0.13 * Math.sin(p.x * 0.011 - p.y * 0.008 + t * 1.8) * (1 - 2 * k);
      if (mouse.on > 0.01) {
        const mx = at.x + x - mouse.x, my = at.y + y - mouse.y, q = mx * mx + my * my, reach = half * 0.42;
        if (q < reach * reach * 4) { const f = mouse.on * Math.exp(-q / (reach * reach)) * reach * 0.62, l = Math.sqrt(q) || 1; x += (mx / l) * f; y += (my / l) * f; }
      }
    }
    let tone = p.tone;
    if (level < 1 && tone !== 3) { // the dots jump a little as the colour reaches them
      const behind = level - p.rank! + (p.b - 0.5) * 0.02;
      if (behind < 0) tone = 3; else if (behind < 0.05) { const jump = Math.sin((Math.PI * behind) / 0.05); r *= 1 + 0.55 * jump; y -= 5 * jump; }
    }
    x += at.x; y += at.y;
    if (x < -8 || x > view.w + 8 || y < -8 || y > view.h + 8) continue;
    g.drawImage(stamps[tone]!, x - r, y - r, r * 2, r * 2);
  }
}

// A tiny Dot: the same ball of dots, seen from the front, with his sunglasses.
const globe = Array.from({ length: 190 }, (_, i) => { const y = 1 - (2 * (i + 0.5)) / 190, r = Math.sqrt(1 - y * y), a = i * Math.PI * (3 - Math.sqrt(5)); return { x: Math.cos(a) * r, y, z: Math.sin(a) * r }; });
export function paintBall(g: CanvasRenderingContext2D, x: number, y: number, r: number, roll: number, squash = 0, look = 0) {
  g.save();
  g.translate(x, y + r * squash);
  g.scale(1 + squash, 1 - squash);
  g.fillStyle = '#FBF8F4'; g.beginPath(); g.arc(0, 0, r * 0.97, 0, 7); g.fill(); // hides what is behind him
  const sin = Math.sin(roll), cos = Math.cos(roll);
  for (const p of globe) {
    const px = p.x * cos + p.z * sin, pz = p.z * cos - p.x * sin;
    if (pz < 0) continue;
    const light = p.y * 0.55 - px * 0.3, size = r * 0.085 * (0.6 + 0.4 * pz);
    g.drawImage(stamps[light > 0.22 ? 0 : light > -0.32 ? 1 : 2]!, px * r - size, -p.y * r - size, size * 2, size * 2);
  }
  const ex = look * r * 0.16, ey = -r * 0.08;
  g.fillStyle = '#0D0A0A'; g.strokeStyle = '#17100E'; g.lineWidth = r * 0.09;
  g.beginPath(); g.moveTo(-r * 0.98, ey - r * 0.1); g.lineTo(r * 0.98, ey - r * 0.1); g.stroke();
  for (const s of [-1, 1]) { g.beginPath(); g.roundRect(ex + s * r * 0.37 - r * 0.31, ey - r * 0.2, r * 0.62, r * 0.46, r * 0.19); g.fill(); }
  g.lineWidth = r * 0.07; g.lineCap = 'round';
  g.beginPath(); g.arc(ex, r * 0.36, r * 0.15, 0.5, 2.3); g.stroke();
  g.restore();
}
