// Builds the reel page: node reel/build.mjs   (needs the portfolio's own files and its running site)
// Takes the scenes, dot pictures, colours and Dot from the portfolio, so the reel always matches the site.
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const SITE = process.env.SITE_DIR ?? new globalThis.URL('../..', import.meta.url).pathname.replace(/\/$/, ''), URL = process.env.SITE ?? 'http://localhost:4322';
const { build } = createRequire(`${SITE}/package.json`)('esbuild');
const here = new globalThis.URL('.', import.meta.url).pathname, out = `${here}dist`;
mkdirSync(out, { recursive: true });
cpSync(`${SITE}/src/assets/shapes`, `${out}/shapes`, { recursive: true });
for (const [name, file] of Object.entries({ archivo: '@fontsource-variable/archivo/files/archivo-latin-wght-normal.woff2', mono: '@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-400-normal.woff2' })) cpSync(`${SITE}/node_modules/${file}`, `${out}/${name}.woff2`);
const svg = async (path, pick) => pick(await (await fetch(URL + path)).text());
const scene = (html) => html.slice(html.indexOf('<svg', html.indexOf('class="panel"')), html.indexOf('</svg>', html.indexOf('class="panel"')) + 6);
const parts = { retention: await svg('/projects/customer-retention/', scene), noshow: await svg('/projects/no-show-prediction/', scene) };
parts.build = await svg('/', (h) => { const a = h.indexOf('<svg', h.indexOf('class="picture"', h.indexOf('id="at-work"'))); return h.slice(a, h.indexOf('</svg>', a) + 6); });
parts.clinic = readFileSync(`${SITE}/src/assets/clinic.svg`, 'utf8');
const css = readFileSync(`${SITE}/src/styles/global.css`, 'utf8');
writeFileSync(`${out}/index.html`, `<!doctype html><meta charset="utf-8"><title>Reel</title><style>${css}
@font-face{font-family:'Archivo Variable';font-weight:100 900;src:url(archivo.woff2)}@font-face{font-family:'IBM Plex Mono';src:url(mono.woff2)}
.clinic .card{fill:#fff;stroke:#e9e0d8}.clinic .t{fill:#231a16;font-weight:700}.clinic .m{fill:#6f625a}.clinic .s{fill:#231a16;font-weight:600}.clinic .mono{font-family:var(--mono)}.clinic .fig path{fill:none;stroke-linecap:round}.clinic [font-size='16']{display:none}
</style><style>${readFileSync(`${here}src/reel.css`, 'utf8')}</style><div id="stage"><canvas id="beads"></canvas><canvas id="dot"></canvas>${Object.entries(parts).map(([k, v]) => `<div class="sheet" id="${k}"><div class="plate">${v}</div></div>`).join('')}<div id="flash"></div></div><script type="application/json" id="dot-lines">{}</script><script src="reel.js"></script>`);
await build({ entryPoints: [`${here}src/reel.js`], bundle: true, outfile: `${out}/reel.js`, format: 'iife', nodePaths: [`${SITE}/node_modules`], alias: { site: `${SITE}/src`, kit: `${here}kit.js` }, define: { 'import.meta.env': '{}' }, treeShaking: true });
console.log('reel page ready in', out);
