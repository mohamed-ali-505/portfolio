// Photographs the real 3D Dot in a few poses. Used without JavaScript, without WebGL and before Three.js loads.
// Run: npm run stills
import { build } from 'esbuild';
import { chromium } from 'playwright';
import sharp from 'sharp';

const { outputFiles } = await build({ entryPoints: ['src/dot/dot.js'], bundle: true, write: false, format: 'iife', globalName: 'D', minify: true });
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 400, height: 400 }, deviceScaleFactor: 2 });
const poses = { front: [false, 170, 190], left: [false, -20, 210], right: [false, 420, 210], smile: [true, 260, 180] };
for (const [name, [lift, x, y]] of Object.entries(poses)) {
  await page.setContent('<style>body{margin:0;background:transparent}canvas{width:400px;height:400px;display:block}</style><canvas></canvas>');
  await page.addScriptTag({ content: outputFiles[0].text });
  await page.evaluate(([lift, x, y]) => {
    const dot = D.createDot(document.querySelector('canvas'), { interactive: false });
    dot.gather(1); dot.lift(lift); dot.lookAt(x, y);
  }, [lift, x, y]);
  await page.waitForTimeout(3300);
  const png = await page.screenshot({ omitBackground: true });
  if (name === 'front') await sharp(png).trim().resize(96, 96, { fit: 'contain', background: '#0000' }).png().toFile('public/favicon.png');
  await sharp(png).resize(640).webp({ quality: 86 }).toFile(`src/assets/dot-${name}.webp`);
}
await browser.close();
