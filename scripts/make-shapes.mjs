// Draws each picture on a canvas, samples it on a hex grid and saves it as an SVG made of dots.
// Light areas become big light dots, dark areas small dark ones. Run: npm run shapes
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const OUT = 'src/assets/shapes';
const TONES = ['#FFB083', '#EE6A43', '#A8432F', '#E3D3C7']; // light, mid, dark, not filled
const font = readFileSync('node_modules/@fontsource-variable/archivo/files/archivo-latin-wght-normal.woff2').toString('base64');
const arabic = readFileSync('node_modules/@fontsource/ibm-plex-sans-arabic/files/ibm-plex-sans-arabic-arabic-700-normal.woff2').toString('base64');
const mountain = readFileSync('src/assets/mountain-mark.svg', 'utf8').replaceAll('currentColor', '#999').replace('<svg ', '<svg width="878" height="688" ');

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage();
await page.setContent(`<style>@font-face{font-family:A;font-weight:100 900;src:url(data:font/woff2;base64,${font})}@font-face{font-family:B;font-weight:700;src:url(data:font/woff2;base64,${arabic})}</style>`);

const shapes = await page.evaluate(async (mountainSvg) => {
  await document.fonts.load('800 100px A');
  await document.fonts.load('700 100px B', 'ع');
  const logo = new Image();
  logo.src = 'data:image/svg+xml,' + encodeURIComponent(mountainSvg);
  await logo.decode();

  const lit = (g, x0, y0, x1, y1, from = 235, to = 70) => {
    const f = g.createLinearGradient(x0, y0, x1, y1);
    f.addColorStop(0, `rgb(${from},${from},${from})`);
    f.addColorStop(1, `rgb(${to},${to},${to})`);
    return f;
  };
  const box = (g, x, y, w, h, r, fill) => { g.beginPath(); g.roundRect(x, y, w, h, r); g.fillStyle = fill; g.fill(); };
  const cut = (g, draw) => { g.globalCompositeOperation = 'destination-out'; draw(); g.globalCompositeOperation = 'source-over'; };

  const pictures = {
    chat: { w: 600, h: 600, step: 11, draw(g) {
      g.fillStyle = lit(g, 60, 80, 560, 480);
      g.beginPath(); g.roundRect(40, 70, 520, 370, 110); g.fill();
      g.beginPath(); g.moveTo(130, 400); g.lineTo(110, 555); g.lineTo(290, 430); g.fill();
      cut(g, () => [170, 300, 430].forEach((x) => { g.beginPath(); g.arc(x, 255, 38, 0, 7); g.fill(); }));
    } },
    bag: { w: 600, h: 600, step: 11, draw(g) {
      g.strokeStyle = lit(g, 180, 60, 420, 220, 170, 60); g.lineWidth = 34;
      g.beginPath(); g.moveTo(195, 235); g.bezierCurveTo(195, 10, 405, 10, 405, 235); g.stroke();
      g.fillStyle = lit(g, 80, 180, 540, 520);
      g.beginPath(); g.moveTo(110, 185); g.lineTo(490, 185); g.quadraticCurveTo(512, 185, 515, 207);
      g.lineTo(550, 520); g.quadraticCurveTo(552, 565, 510, 565); g.lineTo(90, 565); g.quadraticCurveTo(48, 565, 50, 520);
      g.lineTo(85, 207); g.quadraticCurveTo(88, 185, 110, 185); g.fill();
      cut(g, () => { g.lineWidth = 26; g.lineCap = 'round'; g.beginPath(); g.moveTo(195, 270); g.bezierCurveTo(205, 430, 395, 430, 405, 270); g.stroke(); });
    } },
    calendar: { w: 600, h: 600, step: 11, draw(g) {
      box(g, 50, 90, 500, 470, 70, lit(g, 60, 120, 560, 560));
      cut(g, () => { g.fillRect(50, 212, 500, 20); });
      cut(g, () => [175, 425].forEach((x) => box(g, x - 34, 30, 68, 130, 34, '#000')));
      [175, 425].forEach((x) => box(g, x - 17, 40, 34, 105, 17, '#555'));
      const risky = ['1,0', '3,1', '0,2'];
      cut(g, () => { for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) if (!risky.includes(`${c},${r}`)) box(g, 108 + c * 102, 268 + r * 90, 62, 54, 12, '#000'); });
      risky.forEach((k) => { const [c, r] = k.split(',').map(Number); box(g, 100 + c * 102, 260 + r * 90, 78, 70, 14, '#404040'); });
    } },
    folder: { w: 600, h: 600, step: 11, draw(g) {
      g.fillStyle = '#5a5a5a';
      g.beginPath(); g.roundRect(60, 95, 230, 120, 34); g.fill();
      box(g, 60, 140, 480, 200, 40, '#5a5a5a');
      cut(g, () => box(g, 20, 208, 560, 40, 20, '#000'));
      box(g, 40, 226, 520, 320, 56, lit(g, 60, 240, 560, 540));
      cut(g, () => { g.fillRect(268, 296, 64, 180); g.fillRect(210, 354, 180, 64); });
    } },
    tooth: { w: 600, h: 600, step: 11, draw(g) {
      g.fillStyle = lit(g, 90, 60, 520, 520);
      g.beginPath(); g.moveTo(300, 112); g.bezierCurveTo(245, 40, 75, 20, 56, 190); g.bezierCurveTo(46, 305, 108, 345, 128, 435);
      g.bezierCurveTo(144, 520, 162, 582, 208, 576); g.bezierCurveTo(258, 568, 226, 402, 300, 402); g.bezierCurveTo(374, 402, 342, 568, 392, 576);
      g.bezierCurveTo(438, 582, 456, 520, 472, 435); g.bezierCurveTo(492, 345, 554, 305, 544, 190); g.bezierCurveTo(525, 20, 355, 40, 300, 112); g.fill();
      cut(g, () => { g.lineWidth = 24; g.lineCap = 'round'; g.beginPath(); g.moveTo(205, 178); g.quadraticCurveTo(300, 262, 395, 178); g.stroke(); });
    } },
    plug: { w: 600, h: 600, step: 11, draw(g) { // a plug inside a recycling arrow
      g.strokeStyle = lit(g, 40, 60, 560, 540); g.lineWidth = 50;
      g.beginPath(); g.arc(300, 300, 246, -0.62, Math.PI * 1.62); g.stroke();
      g.fillStyle = '#d8d8d8'; g.beginPath(); g.moveTo(292, -14); g.lineTo(424, 74); g.lineTo(278, 140); g.fill();
      [236, 332].forEach((x) => box(g, x, 140, 32, 110, 16, '#4a4a4a'));
      g.fillStyle = lit(g, 190, 220, 420, 420);
      g.beginPath(); g.roundRect(188, 236, 224, 62, 22); g.fill();
      g.beginPath(); g.moveTo(204, 296); g.lineTo(396, 296); g.lineTo(396, 330); g.quadraticCurveTo(392, 408, 322, 414); g.lineTo(278, 414); g.quadraticCurveTo(208, 408, 204, 330); g.fill();
      box(g, 283, 404, 34, 88, 16, '#4a4a4a');
    } },
    default: { w: 600, h: 600, step: 11, draw(g) { // a cube: the icon for a project without its own
      const face = (points, shade) => { g.fillStyle = shade; g.beginPath(); points.forEach(([x, y]) => g.lineTo(x, y)); g.fill(); };
      face([[300, 40], [530, 165], [300, 290], [70, 165]], lit(g, 70, 60, 530, 280, 250, 180));
      face([[58, 190], [288, 315], [288, 570], [58, 445]], lit(g, 60, 190, 290, 560, 160, 110));
      face([[542, 190], [312, 315], [312, 570], [542, 445]], lit(g, 310, 200, 540, 560, 90, 50));
    } },
    mountain: { w: 878, h: 688, step: 10, draw(g) {
      g.drawImage(logo, 0, 0);
      g.globalCompositeOperation = 'source-in'; g.fillStyle = lit(g, 100, 0, 800, 600, 225, 60); g.fillRect(0, 0, 878, 688);
    } },
  };
  const number = (text, w, share) => ({ w, h: 420, step: 11, share, draw(g) {
    g.font = '800 440px A'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = lit(g, 0, 0, w, 420, 215, 105); g.fillText(text, w / 2, 235);
  } });
  pictures['number-0'] = number('0', 340, 1);
  pictures['number-72.6-percent'] = number('72.6%', 1330, 0.726);
  pictures['number-27.5-percent'] = number('27.5%', 1330, 0.275);
  pictures['number-96-percent'] = number('96%', 960, 0.96);
  pictures['number-54-percent'] = number('54%', 960, 0.54);
  pictures['number-16.1-percent'] = number('16.1%', 1330, 0.161);

  // The languages in Learning: letter- and the name of the language.
  const letter = (text, font, w, y) => ({ w, h: 560, step: 11, draw(g) {
    g.font = font; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    g.fillStyle = lit(g, 0, 0, w, 560, 235, 80); g.fillText(text, w / 2, y);
  } });
  pictures['letter-arabic'] = letter('ع', '700 560px B', 520, 330);
  pictures['letter-english'] = letter('Aa', '800 500px A', 700, 470);

  pictures['404'] = number('404', 860);

  return Object.entries(pictures).map(([name, { w, h, step, share, draw }]) => {
    const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h });
    const g = canvas.getContext('2d', { willReadFrequently: true });
    draw(g);
    const { data } = g.getImageData(0, 0, w, h);
    const dots = [];
    for (let row = 0, y = step / 2; y < h; row++, y += step * 0.866) {
      for (let x = row % 2 ? step : step / 2; x < w; x += step) {
        const i = (Math.round(y) * w + Math.round(x)) * 4;
        if (data[i + 3] < 128) continue;
        const l = data[i] / 255 + (((x * 73 + y * 179) % 97) / 97 - 0.5) * 0.16; // dither, so tones blend
        dots.push([Math.round(x), Math.round(y), l > 0.66 ? 0 : l > 0.4 ? 1 : 2, Math.round((0.42 + 0.5 * Math.min(1, l * 1.15)) * 5) / 5 * step]);
      }
    }
    if (share !== undefined) {
      dots.sort((a, b) => a[0] - b[0] || b[1] - a[1]);
      dots.forEach((d, i) => { if (i >= Math.round(dots.length * share)) d[2] = 3; });
    }
    return { name, w, h, dots };
  });
}, mountain);
await browser.close();

// Learning picture: a signal wave (engineering) loosens into data points, then settles into a chart.
{
  const w = 1600, h = 520, dots = [];
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let x = 20; x < 1000; x += 9) {
    const loose = Math.max(0, (x - 470) / 530) ** 1.3;
    for (let k = 0; k < 4; k++) {
      if (random() < loose * 0.62) continue;
      const wave = Math.sin(x / 46 + k * 0.42) * (150 - k * 26) * (1 - loose * 0.6);
      dots.push([x + (random() - 0.5) * loose * 60, 270 + wave + (random() - 0.5) * loose * 330, k === 0 ? 1 : k === 3 ? 2 : 0, 8 - k + loose * 2]);
    }
  }
  [90, 150, 130, 215, 260, 340, 420].forEach((height, i) => {
    for (let x = 0; x < 4; x++) for (let y = 0; y < height; y += 13) dots.push([1062 + i * 76 + x * 13, 480 - y, x === 0 ? 0 : x === 3 ? 2 : 1, x === 3 ? 7 : 10]);
  });
  shapes.push({ name: 'signal', w, h, dots });
}

for (const { name, w, h, dots } of shapes) {
  const groups = new Map();
  for (const [x, y, tone, size] of dots) {
    const key = `${tone}|${size.toFixed(1)}`;
    groups.set(key, (groups.get(key) ?? '') + `M${Math.round(x)} ${Math.round(y)}h0`);
  }
  const paths = [...groups].map(([key, d]) => { const [tone, size] = key.split('|'); return `<path stroke="${TONES[tone]}" stroke-width="${size}" d="${d}"/>`; });
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" fill="none" stroke-linecap="round">${paths.join('')}</svg>`;
  writeFileSync(`${OUT}/${name}.svg`, svg);
  console.log(name, dots.length, 'dots', (svg.length / 1024).toFixed(1), 'KB');
}
