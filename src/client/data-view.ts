// The page as raw data: one canvas over the screen shows what stands under it as rows, numbers and dots, each at its own place.
// The page itself is not touched. main.ts listens for the key and the button; everything here lives only while the view is on.
import { chance, fit, stamps } from './dots';
import { clamp, easeInOut, small, still } from './util';

type Rect = { x: number; y: number; w: number; h: number };
type Row = { el: Element; words?: Range; size: number; align: string; name: string; clip: Element[]; line: boolean }; // words: a text, everything else is a picture. line: a row of a table
type Placed = Row & Rect & { n: number; alpha: number; cut: Rect; text: string; whole: boolean; cell?: Rect }; // cut: what can be seen of it. whole: nothing cuts it off. cell: a button

const COLUMNS = ['index', 'type', 'value', 'chars', 'x', 'y'];
const LINE = 24, EDGE = 24, CHAR = 0.6; // the height of an empty row, of the strips at the top and the bottom, and the width of a letter in the mono font
const CELL = small ? 10 : 12, STEP = 16, FRONT = 190; // the dots of a picture, the dots of the wave and its width
const LAYERS = '#menu, dialog', PICTURES = 'img, video, canvas, svg';
const css = getComputedStyle(document.documentElement);
const [BG, RULE, TEXT, MUTED, ACCENT, STRONG] = ['--bg', '--line', '--text', '--text-muted', '--accent', '--dot'].map((name) => css.getPropertyValue(name).trim()) as [string, string, string, string, string, string];
const mono = css.getPropertyValue('--mono');
let gutter = 16;

const openLayer = () => document.querySelector('#menu:popover-open, dialog[open]');
const rectOf = (what: Element | Range): Rect => { const r = what.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; };
const both = (a: Rect, b: Rect): Rect => { const x = Math.max(a.x, b.x), y = Math.max(a.y, b.y); return { x, y, w: Math.min(a.x + a.w, b.x + b.w) - x, h: Math.min(a.y + a.h, b.y + b.h) - y }; };
const touch = (a: Rect, b: Rect) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

// The rows of the page, in its own order. ------------------------------------------------
const PLACES = [['#menu', 'menu'], ['#hurry', 'card'], ['.hero', 'hero'], ['#work', 'project'], ['#belief', 'belief'], ['#at-work', 'job'], ['#tools', 'tool'], ['#results', 'result'], ['#learning', 'learning'], ['#data-analysis', 'dashboard'], ['#contact', 'contact'], ['#game', 'game'], ['.guess', 'guess'], ['.story', 'story'], ['main.project', 'project'], ['footer', 'footer']] as const;
function nameOf(el: Element) {
  if (el.matches('.dot-seat p')) return 'dot.line';
  const tag = el.tagName.toLowerCase(), plain = { a: 'link', button: 'button', input: 'input', img: 'image', video: 'video', canvas: 'canvas', svg: 'drawing' }[tag];
  if (plain) return plain;
  if (el.closest('a, button')) return el.closest('a') ? 'link' : 'button';
  const place = PLACES.find(([where]) => el.closest(where))?.[1], field = { dt: 'key', dd: 'value', p: 'text', span: 'label', figcaption: 'note' }[tag] ?? (/^h\d$/.test(tag) && el.closest('li') ? 'title' : tag);
  return place ? `${place}.${field}` : field;
}
/** The box a text stands in: a link inside a sentence belongs to the sentence. */
function boxOf(el: Element) {
  const own = el.closest('.dot-seat p, svg text');
  if (own) return own;
  while (el.parentElement && (el.matches('a, button') ? /^inline$/ : /^(inline|contents)/).test(getComputedStyle(el).display)) el = el.parentElement;
  return el;
}
function collect() {
  const layer = openLayer(), rows: Row[] = [], known = new Map<Element, Row>();
  const add = (el: Element, words?: Range) => {
    const style = getComputedStyle(el), clip: Element[] = [];
    for (let up = el.parentElement; up && up !== document.body; up = up.parentElement) if (getComputedStyle(up).overflowX !== 'visible') clip.push(up);
    const item = words && el.closest('li, dl > div');
    const row = { el, words, size: parseFloat(style.fontSize), align: style.textAlign, name: nameOf(el), clip, line: !!item?.previousElementSibling && !item.closest('.track') };
    rows.push(row); known.set(el, row);
  };
  const walk = (parent: Element) => {
    for (const node of parent.childNodes) {
      if (node instanceof Text) {
        if (!node.data.trim()) continue;
        const box = boxOf(parent), row = known.get(box);
        if (row?.words) row.words.setEnd(node, node.length);
        else { const words = document.createRange(); words.setStart(node, 0); words.setEnd(node, node.length); add(box, words); }
      } else if (node instanceof Element) {
        if (node.matches('script, style, noscript, .sr, .skip, #intro, #data-view') || (node.matches(LAYERS) && node !== layer)) continue;
        if (node.matches(PICTURES)) add(node);
        if (!node.matches('img, video, canvas')) walk(node);
      }
    }
  };
  walk(document.body);
  return rows;
}

// The pictures: one dot for each part of the real picture, and its brightness as a number in some of them. ------------------------------------------------
type Sample = { key: string; at: number; canvas: HTMLCanvasElement; cols: number; rows: number; full: Uint8Array; numbers: [c: number, r: number, light: number][] }; // full: where the picture has something
let samples = new WeakMap<Element, Sample>(), sampled = 0; // sampled: the last frame that read a picture again
const tiny = document.createElement('canvas');
/** Draws the shapes of a drawing. Its texts are rows of their own. */
function drawShapes(g: CanvasRenderingContext2D, svg: SVGSVGElement, cols: number, rows: number) {
  const root = svg.getScreenCTM()?.inverse(), box = svg.viewBox.baseVal, w = box?.width || svg.clientWidth, h = box?.height || svg.clientHeight;
  if (!root) return;
  const base = new DOMMatrix().scale(cols / w, rows / h).translate(-(box?.x ?? 0), -(box?.y ?? 0)), faint = new Map<Element, number>([[svg, 1]]);
  const seen = (el: Element): number => { if (!faint.has(el)) { const s = getComputedStyle(el); faint.set(el, s.display === 'none' ? 0 : +s.opacity * seen(el.parentElement!)); } return faint.get(el)!; };
  for (const el of svg.querySelectorAll<SVGGraphicsElement>('path, rect, circle, ellipse, line, polyline, polygon')) {
    const alpha = seen(el), at = el.getScreenCTM();
    if (alpha < 0.05 || !at || el.closest('defs, clipPath, mask')) continue;
    const s = getComputedStyle(el), n = (name: string) => parseFloat(el.getAttribute(name) ?? s.getPropertyValue(name)) || 0;
    if (s.visibility === 'hidden') continue;
    const p = new Path2D(el.tagName === 'path' ? el.getAttribute('d') ?? '' : el.matches('polyline, polygon') ? `M${el.getAttribute('points')}${el.tagName === 'polygon' ? 'z' : ''}` : '');
    if (el.tagName === 'rect') p.roundRect(n('x'), n('y'), n('width'), n('height'), n('rx'));
    if (el.tagName === 'line') { p.moveTo(n('x1'), n('y1')); p.lineTo(n('x2'), n('y2')); }
    if (/circle|ellipse/.test(el.tagName)) p.ellipse(n('cx'), n('cy'), n('r') || n('rx'), n('r') || n('ry'), 0, 0, 7);
    g.setTransform(base.multiply(root.multiply(at)));
    g.globalAlpha = alpha * +s.fillOpacity;
    if (s.fill.startsWith('rgb') && el.tagName !== 'line') { g.fillStyle = s.fill; g.fill(p); }
    if (s.stroke.startsWith('rgb')) { g.globalAlpha = alpha; g.strokeStyle = s.stroke; g.lineWidth = parseFloat(s.strokeWidth) || 1; g.stroke(p); }
  }
}
function sample(el: Element, w: number, h: number, now: number) {
  const cell = Math.max(3, Math.min(CELL, Math.max(w, h) / 7), Math.sqrt((w * h) / 9000)), cols = Math.max(1, Math.round(w / cell)), rows = Math.max(1, Math.round(h / cell));
  const image = el instanceof HTMLImageElement, was = samples.get(el), key = `${cols} ${rows} ${image ? `${el.currentSrc} ${el.complete}` : ''}`;
  if (was?.key === key && (image || now - was.at < 120 || sampled === now)) return was; // one in each frame, so scrolling stays smooth
  sampled = now;
  tiny.width = cols; tiny.height = rows;
  const t = tiny.getContext('2d', { willReadFrequently: true })!;
  let data: Uint8ClampedArray | undefined;
  try {
    if (el instanceof SVGSVGElement) drawShapes(t, el, cols, rows);
    else {
      const from = el as HTMLImageElement | HTMLVideoElement | HTMLCanvasElement;
      const fw = image ? el.naturalWidth : el instanceof HTMLVideoElement ? el.videoWidth : (el as HTMLCanvasElement).width, fh = image ? el.naturalHeight : el instanceof HTMLVideoElement ? el.videoHeight : (el as HTMLCanvasElement).height;
      const fitting = getComputedStyle(el).objectFit, k = fitting === 'cover' ? Math.max(w / fw, h / fh) : fitting === 'contain' ? Math.min(w / fw, h / fh) : 0;
      const dw = k ? (fw * k * cols) / w : cols, dh = k ? (fh * k * rows) / h : rows;
      if (fw && fh) { t.imageSmoothingQuality = 'high'; t.drawImage(from, (cols - dw) / 2, (rows - dh) / 2, dw, dh); }
    }
    data = t.getImageData(0, 0, cols, rows).data;
  } catch { /* cannot be read: a plain grid */ }
  const canvas = was?.canvas ?? document.createElement('canvas'), g = canvas.getContext('2d')!, scale = 2 * cell;
  canvas.width = cols * scale; canvas.height = rows * scale;
  g.setTransform(scale, 0, 0, scale, 0, 0);
  const full = new Uint8Array(cols * rows), numbers: Sample['numbers'] = [];
  const alphaAt = (c: number, r: number) => (data ? data[(r * cols + c) * 4 + 3]! : 255), lightAt = (c: number, r: number) => { if (!data) return 255; const i = (r * cols + c) * 4, a = data[i + 3]! / 255; return (0.3 * data[i]! + 0.59 * data[i + 1]! + 0.11 * data[i + 2]!) * a + 248 * (1 - a); };
  // A dark film has its own range of brightness: its dots show it, its numbers stay the real ones.
  let low = 0, high = 255;
  if (data && el.matches('img, video')) {
    const all = Array.from({ length: cols * rows }, (_, i) => lightAt(i % cols, Math.floor(i / cols))), top = all.reduce((a, b) => Math.max(a, b));
    if (top < 150) { low = all.reduce((a, b) => Math.min(a, b)); high = Math.max(top, low + 50); }
  }
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    if (alphaAt(c, r) < 24) continue;
    const light = lightAt(c, r);
    full[r * cols + c] = 1;
    if (data && cell >= 9 && r % 5 === 2 && c % 8 > 2 && c % 8 < 5 && c - (c % 8) + 4 < cols) { // a number takes the place of two dots
      const mean = (light + lightAt(c + (c % 8 === 3 ? 1 : -1), r)) / 2;
      if (mean < 232) { if (c % 8 === 3) numbers.push([c, r, Math.round(mean)]); continue; } // the empty parts stay quiet
    }
    const dark = 1 - (light - low) / (high - low), size = 0.1 + 0.36 * Math.sqrt(dark), tone = dark < 0.09 ? 3 : dark < 0.36 ? 0 : dark < 0.62 ? 1 : 2;
    g.drawImage(stamps[tone]!, c + 0.5 - size, r + 0.5 - size, size * 2, size * 2);
  }
  const done = { key, at: now, canvas, cols, rows, full, numbers };
  samples.set(el, done);
  return done;
}

// The texts: in the mono font, as large as their box allows. ------------------------------------------------
function linesOf(r: Placed) {
  if (r.name === 'dot.line') return 9; // his words still fly
  let lines = 0, last = -Infinity;
  for (const y of [...r.words!.getClientRects()].map((b) => b.top + b.height / 2).sort((a, b) => a - b)) if (y - last > r.size * 0.6) { lines++; last = y; }
  return lines || 1;
}
const NUMBER = /^[~+$]?\d[\d.,]*\s?[%+kKM]?$/;
let fitted = new Map<string, { size: number; lines: string[] }>();
/** real: how many lines it has on the page. */
function fitText(text: string, w: number, h: number, full: number, real: () => number) {
  const key = `${Math.round(w)} ${Math.round(h)} ${full} ${text}`, was = fitted.get(key);
  if (was) return was;
  if (fitted.size > 2000) fitted.clear();
  const least = Math.min(9, full), limit = real();
  for (let size = full; ; size = Math.max(least, size * 0.94)) {
    const most = Math.max(1, Math.floor((w * 1.06 + 5) / (size * CHAR))), room = Math.max(1, Math.min(limit, Math.floor((h + size * 0.5) / (size * 1.32)))), lines: string[] = [];
    let wide = false;
    for (const word of text.split(' ')) {
      wide ||= word.length > most;
      const last = lines[lines.length - 1];
      if (last !== undefined && last.length + word.length < most) lines[lines.length - 1] = `${last} ${word}`; else lines.push(word);
    }
    if ((!wide && lines.length <= room) || size <= least) {
      const cut = lines.length > room;
      const done = { size, lines: lines.slice(0, room).map((l, i) => (l.length > most || (cut && i === room - 1) ? `${l.slice(0, most - 1)}…` : l)) };
      fitted.set(key, done);
      return done;
    }
  }
}

// One picture of the screen. ------------------------------------------------
let rows: Row[] = [];
function paint(g: CanvasRenderingContext2D, W: number, H: number, now: number) {
  g.fillStyle = BG; g.fillRect(0, 0, W, H);
  g.textBaseline = 'alphabetic';
  gutter = Math.max(16, parseFloat(getComputedStyle(document.querySelector('.wrap') ?? document.body).paddingRight)) - 8; // the quotation marks hang over the edge
  const screen = { x: 0, y: 0, w: W, h: H }, layer = openLayer(), header = document.querySelector('body > header');
  const hair = (x: number, y: number, w: number, h: number, color: string) => { g.fillStyle = color; g.fillRect(Math.round(x), Math.round(y), w, h); };
  // The empty table. Its lines belong to the page and move with it.
  g.globalAlpha = 0.5;
  for (let y = LINE - (((scrollY % LINE) + LINE) % LINE); y < H; y += LINE) hair(0, y, W, 1, RULE);
  const columns = small ? 4 : 12;
  for (let i = 1; i < columns; i++) hair((W * i) / columns, 0, 1, H, RULE);
  g.globalAlpha = 1;

  // What can be seen now.
  const faint = new Map<Element | null, number>([[null, 1]]), clips = new Map<Element, Rect>();
  const alphaOf = (el: Element | null): number => { if (!faint.has(el)) { const s = getComputedStyle(el!); faint.set(el, s.display === 'none' ? 0 : +s.opacity * alphaOf(el!.parentElement)); } return faint.get(el)!; };
  const seen: Placed[] = [], roofs = [header, layer].flatMap((el) => (el ? [rectOf(el)] : []));
  rows.forEach((row, n) => {
    const r = rectOf(row.name === 'dot.line' || !row.words ? row.el : row.words); // his words still fly: the row stands where they land
    if (r.w < 3 || r.h < 3 || !touch(r, screen)) return;
    let cut = r;
    for (const c of row.clip) { if (!clips.has(c)) clips.set(c, rectOf(c)); cut = both(cut, clips.get(c)!); }
    const whole = cut.w > r.w - 1 && cut.h > r.h - 1;
    cut = both(cut, screen);
    if (cut.w < 3 || cut.h < 3 || getComputedStyle(row.el).visibility !== 'visible') return;
    const alpha = alphaOf(row.el);
    const under = layer?.contains(row.el) || header?.contains(row.el) ? null : roofs.find((b) => r.x >= b.x && r.x + r.w <= b.x + b.w && r.y >= b.y && r.y + r.h <= b.y + b.h); // nothing of it can be seen
    if (alpha > 0.04 && !under) seen.push({ ...row, ...r, n, alpha, cut, whole, text: row.words?.toString().replace(/[\u200b\u2060]/g, '').replace(/\s+/g, ' ').trim() ?? '' });
  });

  let count = 0;
  const type = (text: string, x: number, y: number, color: string) => { g.fillStyle = color; g.fillText(text, x, y); };
  /** The page, its header, and an open card lie over each other like the real ones. */
  const part = (all: Placed[], edge: Rect, over: Rect[], dim = 1) => {
    const taken: Rect[] = [...over], pictures = all.filter((r) => !r.words), texts = all.filter((r) => r.words && r.text), shown: { r: Placed; s: Sample }[] = [], corner = new Map<Placed, Rect>(), solid = (r: Placed) => r.el.matches('img, video');
    for (const r of pictures) {
      if (r.el.matches('.dot-canvas')) { // he stays himself: see show()
        const at = { x: r.x + r.w * 0.14, y: r.y + r.h * 0.12, w: r.w * 0.72, h: r.h * 0.82 };
        taken.push(at); corner.set(r, at);
        continue;
      }
      const s = sample(r.el, r.w, r.h, now);
      g.save();
      g.beginPath(); g.rect(r.cut.x, r.cut.y, r.cut.w, r.cut.h); g.clip();
      g.globalAlpha = r.alpha * dim;
      if (solid(r)) { g.fillStyle = BG; g.fillRect(r.x, r.y, r.w, r.h); }
      g.drawImage(s.canvas, r.x, r.y, r.w, r.h);
      g.restore();
      if (r.w < 40) continue;
      shown.push({ r, s });
      const cells = [...s.full.keys()].filter((i) => s.full[i]), left = Math.min(...cells.map((i) => i % s.cols)), top = Math.floor((cells[0] ?? 0) / s.cols);
      if (cells.length) corner.set(r, both({ x: Math.max(16, r.x + (left * r.w) / s.cols), y: r.y + (top * r.h) / s.rows, w: r.w, h: r.h }, r.cut));
    }
    const covered = (spot: Rect) => shown.some(({ r, s }) => {
      if (!touch(spot, r.cut)) return false;
      const c = (x: number) => clamp(Math.floor(((x - r.x) / r.w) * s.cols), 0, s.cols - 1), l = (y: number) => clamp(Math.floor(((y - r.y) / r.h) * s.rows), 0, s.rows - 1);
      for (let y = l(spot.y); y <= l(spot.y + spot.h); y++) for (let x = c(spot.x); x <= c(spot.x + spot.w); x++) if (s.full[y * s.cols + x]) return true;
      return false;
    });
    // The cells of the buttons.
    for (const r of texts) if (r.el.matches('button, .button')) { const b = rectOf(r.el); if (getComputedStyle(r.el).borderTopWidth === '0px') continue; g.globalAlpha = r.alpha * dim; g.fillStyle = BG; g.fillRect(b.x, b.y, b.w, b.h); g.strokeStyle = MUTED; g.lineWidth = 1; g.strokeRect(Math.round(b.x) + 0.5, Math.round(b.y) + 0.5, Math.round(b.w) - 1, Math.round(b.h) - 1); taken.push((r.cell = b)); }
    const words = taken.length;
    const values = texts.map((r) => {
      const value = NUMBER.test(r.text), drawing = !!r.el.closest('svg'), { size, lines } = fitText(r.text, r.w, r.h, drawing ? r.h * 0.72 : value ? r.size * 0.95 : r.size * 0.84, () => linesOf(r)), wide = Math.max(...lines.map((l) => l.length)) * size * CHAR;
      const step = Math.min(size * 1.6, r.h / lines.length), top = r.y + (r.h - step * lines.length) / 2;
      const left = r.align === 'center' || drawing ? r.x + (r.w - wide) / 2 : /right|end/.test(r.align) ? r.x + r.w - wide : r.x;
      taken.push({ x: left - size * CHAR, y: top, w: wide + 2 * size * CHAR, h: step * lines.length });
      return { r, value, drawing, size, lines, wide, step, top, left };
    });
    // First the ground of all texts, then the texts: a quotation mark may stand on the ground of the next one.
    for (const ground of [true, false]) for (const { r, value, drawing, size, lines, wide, step, top, left } of values) {
      g.save();
      if (!r.whole) { g.beginPath(); g.rect(r.cut.x, r.cut.y, r.cut.w, r.cut.h); g.clip(); }
      g.globalAlpha = r.alpha * dim;
      if (ground) { g.fillStyle = BG; g.fillRect(left - size * CHAR, top + 1, wide + size * CHAR * 2, step * lines.length - 1); g.restore(); continue; }
      g.font = `${size}px ${mono}`;
      const quote = !value && !drawing;
      lines.forEach((line, i) => {
        const y = top + step * (i + 0.5) + size * 0.34, x = r.align === 'center' || drawing ? left + (wide - line.length * size * CHAR) / 2 : left;
        type(line, x, y, value ? (size < 20 ? ACCENT : STRONG) : TEXT);
        if (quote && !i) type('"', x - size * CHAR, y, STRONG);
        if (quote && i === lines.length - 1) type('"', x + line.length * size * CHAR, y, STRONG);
      });
      g.restore();
    }
    // The numbers of the pictures, where no text stands.
    g.textAlign = 'center'; g.font = `9px ${mono}`;
    shown.forEach(({ r, s }, i) => { for (const [c, l, light] of s.numbers) {
      const w = r.w / s.cols, h = r.h / s.rows, spot = { x: r.x + c * w, y: r.y + l * h, w: 2 * w, h };
      if (w < 9 || !touch(spot, r.cut) || taken.some((t, k) => k >= words && touch(t, spot)) || shown.some((over, k) => k > i && solid(over.r) && touch(over.r.cut, spot))) continue;
      g.globalAlpha = r.alpha * dim;
      type(String(light), spot.x + w, spot.y + h / 2 + 3, MUTED);
    } });
    g.textAlign = 'left';
    // The other cells of each row: above it when there is room, or beside it, or shorter.
    g.font = `10px ${mono}`;
    const tag = (r: Placed, name: string, at: Rect, value: string) => {
      const index = String(r.n).padStart(3, '0'), first = `${index} ${name}`, rest = [value, Math.round(at.x), Math.round(at.y + scrollY)].filter((v) => v !== '').join(' '), wide = at.w >= (first.length + rest.length + 2) * 6;
      const places: [string, string, number, number][] = [
        [first, rest, at.x, at.y - 13], [first, '', at.x, at.y - 13], [index, '', at.x, at.y - 13],
        [first, rest, at.x + at.w + 16, at.y + at.h / 2 - 6], [index, '', at.x - 26, at.y + at.h / 2 - 6], [index, '', at.x + at.w + 14, at.y + at.h / 2 - 6],
      ];
      for (const [a, b, left, y] of places) {
        const stretch = wide && b && left === at.x, w = stretch ? at.w : (a.length + (b ? b.length + 2 : 0)) * 6, x = y < at.y && left + w > W - gutter ? Math.min(left, W - gutter - w) : left, spot = { x, y, w, h: 12 };
        if (x < edge.x + 4 || x + w > edge.x + edge.w - 4 || y < edge.y || y > edge.y + edge.h - 12 || taken.some((t) => touch(t, { ...spot, x: x - 4, w: w + 8 })) || covered(spot)) continue;
        taken.push(spot);
        g.globalAlpha = r.alpha * dim;
        g.fillStyle = BG; g.fillRect(x - 2, y, w + 4, 12);
        type(a.slice(0, 3), x, y + 9, ACCENT); type(a.slice(3), x + 18, y + 9, TEXT);
        if (b) type(b, stretch ? x + w - b.length * 6 : x + (a.length + 2) * 6, y + 9, MUTED);
        if (stretch) hair(x, y - 1, w, 1, r.line ? MUTED : RULE);
        return;
      }
    };
    for (const [r, at] of corner) { const el = r.el; tag(r, el.matches('.dot-canvas') ? 'dot' : r.name, at, el.matches('.dot-canvas') ? '1500 points' : el instanceof HTMLImageElement ? `${el.naturalWidth}x${el.naturalHeight}` : el instanceof HTMLVideoElement ? `${el.videoWidth}x${el.videoHeight}` : `${shown.find((x) => x.r === r)!.s.full.reduce((sum, v) => sum + v, 0)} cells`); }
    for (const { r, left, top, wide, step, lines } of values) if (!r.el.closest('svg')) tag(r, r.name, r.cell ?? { x: left, y: top, w: Math.max(wide, r.align === 'center' ? 0 : r.w), h: step * lines.length }, String(r.text.length));
    g.globalAlpha = 1;
    count += texts.length + pictures.length;
  };
  const inHeader = (r: Placed) => !!header?.contains(r.el), inLayer = (r: Placed) => !!layer?.contains(r.el), sheet = (el: Element, color: string) => { const b = rectOf(el); g.fillStyle = BG; g.fillRect(b.x, b.y, b.w, b.h); g.strokeStyle = color; g.lineWidth = 1; g.strokeRect(Math.round(b.x) + 0.5, Math.round(b.y) + 0.5, Math.round(b.w) - 1, Math.round(b.h) - 1); };
  const inside = { x: 0, y: EDGE, w: W, h: H - 2 * EDGE }, dim = layer ? 0.3 : 1;
  /** The names of the columns at the top, and at the bottom what the whole table is. */
  const strip = (y: number, line: number, base: number, left: string, right: string) => {
    g.font = `10px ${mono}`;
    g.fillStyle = BG; g.fillRect(0, y, W, EDGE - 1); hair(0, line, W, 1, MUTED);
    type(left, 16, base, TEXT); type(right, W - 16 - right.length * 6, base, MUTED);
  };
  part(seen.filter((r) => !inHeader(r) && !inLayer(r)), inside, roofs, dim);
  if (!layer || rectOf(layer).y > EDGE) strip(0, EDGE, small ? 12 : 16, COLUMNS.join('  '), small ? '' : `${location.pathname}   ${rows.length} rows in all`);
  if (header) { sheet(header, RULE); part(seen.filter(inHeader), rectOf(header), [], dim); }
  if (layer) { sheet(layer, MUTED); part(seen.filter(inLayer), both(rectOf(layer), inside), []); }
  strip(H - EDGE + 1, H - EDGE, H - 8, `${count} rows x ${COLUMNS.length} columns`, `${small ? '' : `y ${Math.round(scrollY)} of ${document.documentElement.scrollHeight - H}   `}${W} x ${H}`);
}

// On and off. ------------------------------------------------
let view: HTMLElement | null = null, target = 0, stop = () => {};
/** by: the key is held, or the button was pressed. from: where the wave starts. say: Dot's sentence, true when he could say it. */
export function show(by: 'key' | 'button', from: { x: number; y: number }, say: () => boolean) {
  if (view) { if (!target) { view.dataset.by = by; target = 1; } return; } // pressed again on its way back
  const box = (view = document.getElementById('data-view'))!;
  if (!box) return;
  const canvas = box.querySelector('canvas')!, back = box.querySelector('button')!, status = document.querySelector('[data-view-status]')!, g = canvas.getContext('2d')!;
  const page = document.createElement('canvas'), p = page.getContext('2d')!, listening = new AbortController(), before = document.activeElement as HTMLElement | null;
  const layer = openLayer();
  let part = 0, last = performance.now(), dirty = true, collected = 0, on = 0, asked = 0;
  box.dataset.by = by;
  target = 1;
  box.showPopover();
  if (by === 'button') back.focus({ preventScroll: true });
  status.textContent = box.dataset.on!;
  const changes = new MutationObserver((all) => { if (all.some((m) => !box.contains(m.target))) dirty = true; });
  changes.observe(document.body, { childList: true, subtree: true });

  const end = () => {
    if (view !== box) return;
    view = null; target = 0;
    listening.abort(); changes.disconnect();
    const mine = box.contains(document.activeElement);
    if (box.matches(':popover-open')) box.hidePopover();
    canvas.removeAttribute('style'); delete box.dataset.by;
    if (mine) before?.focus({ preventScroll: true });
    canvas.width = canvas.height = page.width = page.height = 0; // the memory of a large screen
    rows = []; samples = new WeakMap(); fitted = new Map();
  };
  stop = () => { if (!target) return; target = 0; status.textContent = box.dataset.off!; if (document.hidden) end(); };

  const listen = { signal: listening.signal, capture: true };
  const isD = (e: KeyboardEvent) => e.code === 'KeyD' || /^d$/i.test(e.key);
  addEventListener('keyup', (e) => { if (isD(e) && box.dataset.by === 'key') stop(); }, listen);
  addEventListener('keydown', (e) => {
    if (target && (e.key === 'Escape' || (isD(e) && !e.repeat && box.dataset.by === 'button'))) { e.preventDefault(); e.stopPropagation(); stop(); } // the open card stays
    else if (box.dataset.by === 'key' && (e.metaKey || e.ctrlKey || e.altKey)) stop(); // a Mac does not tell that D came up while Command is down
  }, listen);
  addEventListener('blur', (e) => { if (e.target === window && box.dataset.by === 'key') stop(); }, listen);
  document.addEventListener('visibilitychange', () => { if (document.hidden) { stop(); end(); } }, listen);
  addEventListener('page-leave', end, listen);
  back.addEventListener('click', stop, listen);

  const frame = (now: number) => {
    if (view !== box) return;
    if (!box.isConnected) { end(); return; }
    const step = Math.min(200, now - last) / (still ? 220 : 700);
    last = now;
    part = clamp(part + (target ? step : -step));
    if (!part && !target) { end(); return; }
    if (openLayer() !== layer) stop(); // a card opens or closes: that is what the visitor wants to see
    if (dirty && now - collected > 150) { dirty = false; collected = now; rows = collect(); }
    const { w, h } = fit(canvas, g), scale = canvas.width / w;
    if (part === 1 || still) { paint(g, w, h, now); canvas.style.opacity = String(part); }
    else {
      if (page.width !== canvas.width || page.height !== canvas.height) { page.width = canvas.width; page.height = canvas.height; }
      p.setTransform(scale, 0, 0, scale, 0, 0);
      paint(p, w, h, now);
      // The front: dots that grow until they close, the data shows through them, and loose dots run ahead.
      const far = Math.max(...[[0, 0], [w, 0], [0, h], [w, h]].map(([x, y]) => Math.hypot(x! - from.x, y! - from.y))), reach = easeInOut(part) * (far + FRONT + 60) - 60, loose: [number, number, number, number][] = [];
      g.fillStyle = BG; g.beginPath(); g.arc(from.x, from.y, Math.max(0, reach - FRONT), 0, 7); g.fill();
      for (let j = 0, i = 0; j * STEP < h + STEP; j++) for (let k = 0; k * STEP < w + STEP; k++) {
        const x = (k + (j % 2) / 2) * STEP, y = j * STEP, behind = reach - Math.hypot(x - from.x, y - from.y) + (chance(i, 5) - 0.5) * 40;
        i++;
        if (behind < -60 || behind > FRONT + 60) continue;
        const size = clamp(behind / FRONT) * STEP * 0.8, bell = Math.sin(Math.PI * clamp((behind + 60) / (FRONT + 60)));
        if (size > 0.3) g.drawImage(stamps[1]!, x - size, y - size, size * 2, size * 2);
        if (bell > 0.04) loose.push([x, y - bell * 3, bell * (1.2 + 3 * chance(i, 6)), Math.floor(chance(i, 7) * 3)]);
      }
      g.globalCompositeOperation = 'source-in'; g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(page, 0, 0);
      g.globalCompositeOperation = 'source-over'; g.setTransform(scale, 0, 0, scale, 0, 0);
      for (const [x, y, r, tone] of loose) g.drawImage(stamps[tone]!, x - r, y - r, r * 2, r * 2);
    }
    // Dot stays himself: he looks through the table.
    const dot = document.querySelector<HTMLElement>('.dot-canvas');
    if (dot && +getComputedStyle(dot).opacity > 0.5 && (!layer || layer.contains(dot))) {
      const r = rectOf(dot), x = r.x + r.w / 2, y = r.y + r.h * 0.55, wide = document.documentElement.classList.contains('dot-high') ? 0.5 : 0.35, hole = g.createRadialGradient(x, y, r.w * wide, x, y, r.w * (wide + 0.03));
      hole.addColorStop(0, '#000'); hole.addColorStop(1, '#0000');
      g.globalCompositeOperation = 'destination-out'; g.fillStyle = hole; g.fillRect(r.x, r.y, r.w, r.h); g.globalCompositeOperation = 'source-over';
      on = part === 1 && y > 0 && y < h ? on || now : 0;
      if (on && now - on > 600 && now - asked > 500) { asked = now; if (say()) asked = Infinity; }
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
