// The end of the hidden game: all dots of the screen, and Dot himself, fly together and form the portrait of Mohamed with the sunset.
import file from '../../assets/portrait-dots.json?url';
import type { Guide } from '../guide';
import { animate, clamp, easeInOut, fade, small, still } from '../util';

type Data = { w: number; h: number; background: string; colors: string[]; dots: [number, number, number, number][]; line: { color: string; opacity: number; r: number; points: [number, number][] } };
let data: Promise<Data> | undefined;
const load = () => (data ??= fetch(file).then((r) => { if (!r.ok) throw Error('portrait'); return r.json() as Promise<Data>; }).catch((e) => { data = undefined; throw e; }));

export async function showPortrait(guide: Guide | null) {
  const picture = await load(), box = document.querySelector<HTMLDialogElement>('#portrait')!, canvas = box.querySelector('canvas')!, g = canvas.getContext('2d')!, words = box.querySelector('p')!;
  const { w, h, dots, colors, line } = picture;
  if (box.open) return;

  // Where the dots come from: a part from Dot, a part from the pictures that can be seen now, the others from everywhere.
  const pictures = [...document.querySelectorAll('main img, main svg, main canvas, main video')].map((e) => e.getBoundingClientRect()).filter((r) => r.width > 40 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth);
  const me = guide?.canvas.getBoundingClientRect(), wide = innerWidth, high = innerHeight, rnd = Math.random;
  const from = dots.map((_, i) => {
    if (me && i % 9 === 0) { const a = rnd() * 7, r = Math.sqrt(rnd()) * me.width * 0.32; return [me.left + me.width / 2 + Math.cos(a) * r, me.top + me.height * 0.55 + Math.sin(a) * r] as const; }
    const r = pictures.length && i % 3 ? pictures[Math.floor(rnd() * pictures.length)]! : { left: 0, top: 0, width: wide, height: high };
    return [r.left + rnd() * r.width, r.top + rnd() * r.height] as const;
  });
  const late = dots.map(() => rnd()), bend = dots.map(() => (rnd() - 0.5) * 260);
  const flies = small ? Math.ceil(dots.length / 3500) : 1; // a phone moves fewer dots, the finished picture has all of them
  const stamps = colors.map((color) => { const c = Object.assign(document.createElement('canvas'), { width: 32, height: 32 }), p = c.getContext('2d')!; p.fillStyle = color; p.arc(16, 16, 16, 0, 7); p.fill(); return c; });

  let k = 1, ox = 0, oy = 0, W = 0, H = 0;
  const fit = () => {
    const s = Math.min(3, devicePixelRatio || 1);
    W = canvas.clientWidth; H = canvas.clientHeight;
    canvas.width = Math.round(W * s); canvas.height = Math.round(H * s);
    g.setTransform(s, 0, 0, s, 0, 0);
    if (W >= 960 && H <= 960) { k = Math.min((H * 0.97) / h, (W * 0.62) / w); ox = W * 0.4 - (w * k) / 2; oy = H - h * k; } // the words stand beside him
    else { const room = Math.max(150, box.querySelector<HTMLElement>('.end')!.offsetHeight + 12); k = Math.min(W / w, (H - room) / h); ox = (W - w * k) / 2; oy = Math.max(0, (H - room - h * k) * 0.6); }
  };
  const night = (a: number) => { g.globalAlpha = 1; g.clearRect(0, 0, W, H); g.globalAlpha = a; g.fillStyle = picture.background; g.fillRect(0, 0, W, H); g.globalAlpha = 1; };
  const every = (share: number, a = 1) => { // the exact picture, in one path for each colour
    g.globalAlpha = a;
    colors.forEach((color, c) => { g.beginPath(); dots.forEach(([x, y, r, tone], i) => { if (tone !== c || (share < 1 && i % flies === 0)) return; const X = ox + x * k, Y = oy + y * k; g.moveTo(X + r * k, Y); g.arc(X, Y, r * k, 0, 6.2832); }); g.fillStyle = color; g.fill(); });
    g.globalAlpha = 1;
  };
  const light = (t: number) => { g.globalAlpha = line.opacity; g.fillStyle = line.color; g.beginPath(); line.points.slice(0, Math.round(line.points.length * t)).forEach(([x, y]) => { g.moveTo(ox + (x + line.r) * k, oy + y * k); g.arc(ox + x * k, oy + y * k, line.r * k, 0, 6.2832); }); g.fill(); g.globalAlpha = 1; };
  const whole = () => { night(1); every(1); light(1); };

  box.classList.remove('done'); words.textContent = '';
  box.showModal();
  let open = true, ready = false;
  const closed = new Promise<void>((done) => box.addEventListener('close', () => { open = false; done(); }, { once: true }));
  const resize = () => { fit(); if (ready) whole(); };
  addEventListener('resize', resize);
  fit();

  if (still) await animate(700, (t) => { if (!open) return false; night(t); every(1, t); });
  else {
    await animate(small ? 3400 : 4000, (t) => {
      if (!open) return false;
      night(clamp(t * 2.2));
      for (let i = 0; i < dots.length; i += flies) {
        const [x, y, r, tone] = dots[i]!, e = easeInOut(clamp((t - late[i]! * 0.3) / 0.7)), a = from[i]!, arc = Math.sin(Math.PI * e) * bend[i]!;
        const X = a[0] + (ox + x * k - a[0]) * e + arc, Y = a[1] + (oy + y * k - a[1]) * e - Math.abs(arc) * 0.6, R = Math.max(0.5, r * k * (1 + (1 - e) * 1.2)) * clamp(t * 12);
        g.drawImage(stamps[tone]!, X - R, Y - R, R * 2, R * 2);
      }
    });
    if (flies > 1) await animate(700, (t) => { if (!open) return false; night(1); for (let i = 0; i < dots.length; i += flies) { const [x, y, r, tone] = dots[i]!; g.drawImage(stamps[tone]!, ox + (x - r) * k, oy + (y - r) * k, r * 2 * k, r * 2 * k); } every(0, t); });
    await animate(1100, (t) => { if (!open) return false; if (t < 1) light(t); });
  }
  if (open) { ready = true; whole(); box.classList.add('done'); fade(words, 'whole-1'); }
  await closed;
  removeEventListener('resize', resize);
  canvas.width = canvas.height = 0;
}
