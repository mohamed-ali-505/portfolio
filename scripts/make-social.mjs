// The picture that shows when the site is shared: name, role, Dot and a chart of dots. Run: npm run social
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright';

const yaml = readFileSync('src/content/site.yaml', 'utf8'), hero = yaml.slice(yaml.indexOf('\nhero:'));
const text = (field) => hero.match(new RegExp(`\\n  ${field}: "(.*?)"`))[1];
const data = (file, type) => `data:${type};base64,${readFileSync(file).toString('base64')}`;
const bars = [2, 4, 3, 6, 5, 8, 7, 10, 12], dots = bars.flatMap((n, c) => Array.from({ length: n * 5 }, (_, i) => [650 + c * 58 + (i % 5) * 9.6, 616 - Math.floor(i / 5) * 9.6, ['#FFB083', '#EE6A43', '#EE6A43', '#EE6A43', '#A8432F'][i % 5]]));
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.setContent(`<style>@font-face{font-family:A;font-weight:100 900;src:url(${data('node_modules/@fontsource-variable/archivo/files/archivo-latin-wght-normal.woff2', 'font/woff2')})}
body{margin:0;width:1200px;height:630px;position:relative;overflow:hidden;background:#FBF8F4;color:#231A16;font-family:A}
h1{position:absolute;left:72px;top:64px;margin:0;font:600 40px/1.25 A}h1 small{display:block;font:400 30px A;color:#6F625A}
p{position:absolute;left:72px;top:236px;width:640px;margin:0;font:500 72px/1.04 A;letter-spacing:-.03em}
svg{position:absolute;inset:0}img{position:absolute;right:56px;top:40px;width:330px}</style>
<svg width="1200" height="630">${dots.map(([x, y, c]) => `<circle cx="${x}" cy="${y}" r="4.1" fill="${c}"/>`).join('')}</svg>
<h1>${text('name')}<small>${text('role')}</small></h1><p>${text('line')}</p><img src="${data('src/assets/dot-left.webp', 'image/webp')}">`);
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(300);
await page.screenshot({ path: 'public/social.png' });
await browser.close();
