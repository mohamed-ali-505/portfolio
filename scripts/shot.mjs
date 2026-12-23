// Screenshots for checking: node scripts/shot.mjs <url> <out.png> [width] [height] [full]
import { chromium } from 'playwright';
const [url, out, width = 1440, height = 900, full] = process.argv.slice(2);
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: +width, height: +height }, deviceScaleFactor: +width < 800 && !full ? 2 : 1 });
page.on('console', (m) => m.type() === 'error' && console.log('console error:', m.text()));
page.on('pageerror', (e) => console.log('page error:', e.message));
await page.goto(url, { waitUntil: 'networkidle' });
if (full) {
  await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 600) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 60)); } scrollTo(0, 0); });
  await page.waitForTimeout(300);
}
await page.screenshot({ path: out, fullPage: !!full });
const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
console.log(out, 'sideways overflow:', over);
await browser.close();
