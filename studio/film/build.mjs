// Builds the film page: node film/build.mjs. Fonts and Dot come from the portfolio.
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const SITE = process.env.SITE_DIR ?? new globalThis.URL('../..', import.meta.url).pathname.replace(/\/$/, '');
const { build } = createRequire(`${SITE}/package.json`)('esbuild');
const here = new URL('.', import.meta.url).pathname, out = process.env.OUT ?? `${here}dist`;
mkdirSync(out, { recursive: true });
copyFileSync(`${SITE}/node_modules/@fontsource-variable/archivo/files/archivo-latin-wght-normal.woff2`, `${out}/archivo.woff2`);
writeFileSync(`${out}/index.html`, `<!doctype html><meta charset="utf-8"><title>Film</title><style>
@font-face{font-family:Archivo;font-weight:100 900;src:url(archivo.woff2)}
*{margin:0}body{background:#000;overflow:hidden}#stage{position:relative;width:1920px;height:1080px;overflow:hidden}canvas{position:absolute;display:block}#gl{width:1920px;height:1080px}
#dot{left:610px;top:56px;width:700px;height:700px;opacity:0}
#words{position:absolute;font:600 96px/1.05 Archivo;letter-spacing:-.035em;white-space:pre-line;opacity:0}
/* ?tall: the upright version for phones and tablets */
.tall #stage{width:1080px;height:2160px}.tall #gl{width:1080px;height:2160px}.tall #dot{left:190px;top:626px}.tall #words{font-size:112px}
</style><script>if(/[?&]tall/.test(location.search))document.documentElement.className='tall'</script><div id="stage"><canvas id="gl" width="1920" height="1080"></canvas><canvas id="dot"></canvas><div id="words"></div></div><script src="film.js"></script>`);
await build({ entryPoints: [`${here}src/film.js`], bundle: true, outfile: `${out}/film.js`, format: 'iife', nodePaths: [`${SITE}/node_modules`], alias: { site: `${SITE}/src` }, define: { 'import.meta.env.DEV': 'false' } });
