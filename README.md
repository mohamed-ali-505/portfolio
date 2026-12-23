# Mohamed Ali, portfolio

To change text, projects, photo or CV, read [HOW_TO_EDIT.md](HOW_TO_EDIT.md). To publish, read [DEPLOY.md](DEPLOY.md).

Static site built with Astro. Needs Node 22.23 or newer for `npm install`; after that `npm run` uses the copy in `node_modules`.

- `npm run dev`: local site
- `npm run build`: type check, then static files in `dist/`
- `npm run shapes`: redraw the dot pictures in `src/assets/shapes/`
- `npm run social`: redraw the social preview picture `public/social.png`
- `npm run stills`: photograph Dot again after a change in `src/dot/dot.js`
- `node scripts/shot.mjs <url> <out.png> [width] [height] [full]`: screenshot
- `npm run voice`: speak new or changed sentences of Dot, on this Mac (`studio/voice`)
- `node scripts/check-sound.mjs`: length, level and peak of every sound, needs the dev server on port 4322
- `npm test`: browser checks against the running site, in Chrome and WebKit

The scripts use the installed Google Chrome. WebKit lives with the tools: `PLAYWRIGHT_BROWSERS_PATH=~/.claude/tools/browsers npx playwright install webkit`.
Site switches are at the top of `src/content/site.yaml`.

The version before the speech and first-screen ideas is the tag `v1`. The ideas have temporary switches under `ideas` in `site.yaml`.
