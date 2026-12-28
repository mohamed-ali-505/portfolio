// Browser checks. Start the site first, then: npm test   (or: npm test -- webkit 390, or ONLY=carousel npm test)
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

process.env.PLAYWRIGHT_BROWSERS_PATH ??= `${process.env.HOME}/.claude/tools/browsers`; // WebKit: see README.md
const { chromium, webkit } = await import('playwright');

const URL = process.env.SITE ?? 'http://127.0.0.1:4321/';
const only = process.argv.slice(2);
const engines = { chromium: () => chromium.launch({ channel: 'chrome' }), webkit: () => webkit.launch() };
const sizes = [[360, 640], [390, 844], [768, 1024], [1440, 900]];

// What the content files say, to compare with the pages.
const files = readdirSync('src/content/projects').filter((f) => f.endsWith('.md')).map((f) => ({ id: f.slice(0, -3), text: readFileSync(`src/content/projects/${f}`, 'utf8') })).filter((p) => /^published: true/m.test(p.text));
const has = (p, field) => new RegExp(`^${field}:`, 'm').test(p.text);

// The temporary switches of the new ideas (site.yaml).
const yaml = readFileSync('src/content/site.yaml', 'utf8'), on = (idea) => new RegExp(`^  ${idea}: true`, 'm').test(yaml);
const needs = { 'never stuck': 'speech', 'radio:': 'radio', 'missing points': 'missingPoints', 'play with Dot': 'playWithDot', 'shapes: ': 'shapes', 'a link for one company': 'companyLink', 'pages change without': 'softPages', 'the dots draw every fact': 'dotsThatDraw', 'ask Dot,': 'askDot', '30 seconds, a card': 'thirtySeconds', 'you against the model': 'beatTheModel', 'draw your guess': 'drawTheGuess', 'your visit as data': 'visitAsData', 'everything Dot does': 'showroom', 'data view': 'dataView' };
const skipped = (name) => Object.entries(needs).some(([part, idea]) => name.includes(part) && !on(idea));

const seatOf = (page) => page.evaluate(() => {
  const c = document.querySelector('.dot-canvas').getBoundingClientRect();
  return [...document.querySelectorAll('.dot-seat')].find((s) => { const r = s.querySelector('.dot-place').getBoundingClientRect(); return Math.hypot(r.left - c.left, r.top - c.top) < 2 && Math.abs(r.width - c.width) < 2; })?.dataset.dot;
});

// Watches every frame: his words may never be under his picture or under the header while they can be seen.
const watch = (page) => page.evaluate(() => {
  window.bad = new Set();
  let before = new Set();
  const cross = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;
  const look = () => {
    const now = new Set();
    const canvas = document.querySelector('.dot-canvas')?.getBoundingClientRect(), header = document.querySelector('body > header').getBoundingClientRect();
    if (canvas) for (const p of document.querySelectorAll('.dot-seat p')) {
      if (!p.textContent || +getComputedStyle(p).opacity < 0.35) continue;
      const settled = [...p.children].filter((w) => !w.getAnimations().length); // a word on its way comes out of his mouth
      for (const line of settled.flatMap((w) => [...w.getClientRects()])) {
        if (cross(line, canvas)) now.add(`words under Dot: ${p.textContent}`);
        if (cross(line, header) && !p.closest('#menu')) now.add(`words under the header: ${p.textContent}`);
      }
    }
    // Scroll events arrive one frame late, so only what lasts two frames counts.
    for (const x of now) if (before.has(x)) window.bad.add(x);
    before = now;
  };
  const next = () => requestAnimationFrame(() => { setTimeout(look); next(); }); // after the frame is painted
  next();
});
const arrived = (page) => page.waitForFunction(() => !document.querySelector('#at-work.live [data-away]'), null, { timeout: 12000 });
const bad = (page) => page.evaluate(() => [...window.bad]);

const checks = {
  async 'terminal plays, Dot lands in the hero, shown once'(page, { width }) {
    await page.goto(URL);
    await page.locator('.waiting .run').waitFor();
    await page.waitForTimeout(3500);
    assert.equal(await page.locator('.printed').count(), 0, 'the terminal started by itself');
    assert.equal(await page.locator('main').evaluate((m) => m.inert), true);
    // Three ways to start: Enter, the Run button, a tap on the window.
    if (width === 1440) await page.keyboard.press('Enter');
    else { // real clicks at a point: the button pulses, so Playwright would wait forever for it to stand still
      const b = await page.locator(width === 768 ? '.run' : '#intro .window').boundingBox();
      await page.mouse.click(b.x + (width === 768 ? b.width / 2 : 90), b.y + (width === 768 ? b.height / 2 : 60));
    }
    await page.waitForFunction(() => !document.documentElement.classList.contains('intro'), null, { timeout: 25000 });
    assert.equal(await seatOf(page), 'hero-1');
    assert.equal(await page.locator('main').evaluate((m) => m.inert), false);
    await page.reload();
    assert.equal(await page.locator('#intro').isVisible(), false);
  },
  async 'skip works at any moment'(page) {
    for (const delay of [0, 1500, 4000]) {
      await page.goto(`${URL}?intro`);
      await page.waitForFunction(() => document.documentElement.classList.contains('intro-on'));
      await page.waitForTimeout(delay);
      if (delay === 1500) await page.keyboard.press('Escape'); else await page.locator('.skip-intro').click();
      assert.equal(await page.locator('#intro').isVisible(), false);
      assert.equal(await page.locator('.hero .line').evaluate((e) => getComputedStyle(e).opacity), '1');
      await page.waitForFunction(() => document.documentElement.classList.contains('dot-live'));
      assert.equal(await seatOf(page), 'hero-1');
    }
  },
  async 'Dot visits every seat, covers no text, no sideways scroll'(page, { width, height }) {
    await page.goto(`${URL}#top`);
    await page.waitForFunction(() => document.documentElement.classList.contains('dot-live'));
    const first = await page.evaluate(() => ({ over: document.documentElement.scrollWidth - innerWidth, numbers: document.querySelector('.hero dl').getBoundingClientRect().bottom }));
    assert.ok(first.over <= 0, `sideways ${first.over}`);
    assert.ok(first.numbers <= height || height < 700, 'numbers need scrolling'); // a very low phone shows Dot and his questions first
    await watch(page);
    const lines = await page.locator('main .dot-seat:not([data-away]):not([hidden] *)').evaluateAll((all) => all.map((s) => s.dataset.dot));
    for (const line of lines) {
      await page.locator(`main [data-dot="${line}"]`).evaluate((e) => e.scrollIntoView({ block: 'center' }));
      if (line === 'mountain-1') await arrived(page); // the wheel rolls in first
      await page.waitForTimeout(1400);
      assert.equal(await seatOf(page), line);
      const hit = await page.evaluate(() => {
        const c = document.querySelector('.dot-canvas').getBoundingClientRect(), x = c.left + c.width / 2, y = c.top + c.height * 0.58, r = c.width * 0.33;
        return [...document.querySelectorAll('main :is(p, h1, h2, h3, h4, dt, dd, a, button)')].filter((e) => { const b = e.getBoundingClientRect(); return b.width && Math.hypot(Math.max(b.left - x, x - b.right, 0), Math.max(b.top - y, y - b.bottom, 0)) < r; }).map((e) => e.textContent);
      });
      assert.deepEqual(hit, [], `${line} covers text at ${width}`);
    }
    // Down and up again like a reader, a click on the way.
    await page.evaluate(async () => {
      const end = document.documentElement.scrollHeight - innerHeight, step = innerHeight * 0.09;
      for (let y = 0; y < end; y += step) { scrollTo({ top: y, behavior: 'instant' }); await new Promise(requestAnimationFrame); await new Promise(requestAnimationFrame); }
      for (let y = end; y > 0; y -= step * 3) { scrollTo({ top: y, behavior: 'instant' }); await new Promise(requestAnimationFrame); await new Promise(requestAnimationFrame); }
    });
    assert.deepEqual(await bad(page), []);
  },
  async 'steady: Dot and every settled word stay on the same pixel'(page) {
    await page.addInitScript(() => { try { sessionStorage.clear(); } catch {} }); // his remarks come once in a visit: every seat is a new visit here
    const start = async (path, id) => {
      await page.goto('about:blank');
      await page.goto(`${URL}${path}`);
      await page.waitForFunction(() => document.documentElement.classList.contains('dot-live'));
      if (id) await page.locator(`main [data-dot="${id}"]`).evaluate((e) => e.scrollIntoView({ block: 'center', behavior: 'instant' }));
      if (id === 'mountain-1') { await page.waitForTimeout(300); await arrived(page); }
    };
    // Looks at every frame. Positions are kept in page coordinates, so scrolling does not count.
    const follow = (selector) => page.evaluate((sel) => {
      const seat = document.querySelector(sel), p = seat.querySelector('p'), first = new Map(), log = (window.steady = { moved: [], lines: new Set(), frames: 0 });
      const at = (e) => { const b = e.getBoundingClientRect(), s = seat.getBoundingClientRect(); return [b.left - s.left, b.top - s.top, b.width, b.height, s.height]; };
      const same = (key, name, now) => { const was = first.get(key); if (!was) first.set(key, now); else if (was.some((v, i) => Math.abs(v - now[i]) > 0.4)) log.moved.push(`${name} at ${Math.round(performance.now())}: ${was.map((v) => v.toFixed(2))} then ${now.map((v) => v.toFixed(2))}`); };
      (function look() {
        const canvas = document.querySelector('.dot-canvas');
        if (canvas && !canvas.classList.contains('flying')) {
          log.frames++;
          same(canvas, 'Dot', at(canvas)); same('area', 'the text area', at(p.parentElement));
          for (const w of p.children) if (!w.getAnimations().length) { same(w, w.textContent, at(w)); if (w === p.firstElementChild) { same('start', 'the start of the line', at(w).slice(0, 2)); log.lines.add(p.textContent); } }
        }
        requestAnimationFrame(look);
      })();
    }, selector);
    const says = (sel, text) => page.waitForFunction(([q, t]) => { const p = document.querySelector(`${q} p`); return p.textContent.startsWith(t) && p.children.length && [...p.children].every((w) => !w.getAnimations().length); }, [sel, text], { timeout: 16000 }).catch(async () => assert.fail(`${sel} never said "${text}", but "${await page.locator(`${sel} p`).first().textContent()}"`));
    const check = async (where, lines) => {
      const s = await page.evaluate(() => ({ moved: window.steady.moved.slice(0, 3), lines: window.steady.lines.size, frames: window.steady.frames }));
      assert.deepEqual(s.moved, [], where); assert.ok(s.lines >= lines && s.frames > 60, `${where}: ${s.lines} lines, ${s.frames} frames`);
    };
    // The hero: he speaks without being touched, then the second line in a quiet moment.
    await start('#top');
    await follow('.hero-dot');
    await says('.hero-dot', 'Welcome');
    await says('.hero-dot', 'You can scroll');
    await check('hero', 2);
    // Every other seat: his own line, a remark after a click, and his own line again.
    for (const id of await page.locator('main .dot-seat:not(.hero-dot, [data-away])').evaluateAll((all) => all.map((s) => s.dataset.dot))) {
      const sel = `main [data-dot="${id}"]`;
      await start('#top', id);
      await page.waitForTimeout(1300);
      await follow(sel);
      const own = await page.locator(`${sel} p`).textContent();
      await says(sel, own);
      await page.locator('.dot-canvas').click();
      await page.waitForTimeout(400);
      if (id === 'work-1') await page.waitForFunction(() => window.steady.lines.size > 2, null, { timeout: 16000 }); // here the comments on the projects follow
      else await says(sel, own);
      await check(id, 2);
    }
    await page.getByRole('button', { name: 'Menu' }).click();
    await page.waitForFunction(() => document.querySelector('#menu .dot-canvas'));
    await follow('#menu .dot-seat');
    await says('#menu .dot-seat', 'Pick');
    await page.locator('.dot-canvas').click();
    await page.waitForTimeout(400);
    await says('#menu .dot-seat', 'Pick');
    await check('menu', 2);
  },
  async 'words stay clear of Dot after a click, a resize and a zoom'(page, { width, height }) {
    await page.goto(`${URL}#top`);
    await page.waitForFunction(() => document.documentElement.classList.contains('dot-live'));
    await watch(page);
    // Browser zoom changes the number of CSS pixels; that is what a new viewport size does too.
    for (const zoom of [0.8, 1.1, 1.25, 1]) {
      await page.setViewportSize({ width: Math.round(width / zoom), height: Math.round(height / zoom) });
      for (const line of ['hero-1', 'work-1', 'results-1']) {
        await page.locator(`main [data-dot="${line}"]`).evaluate((e) => e.scrollIntoView({ block: 'center', behavior: 'instant' }));
        await page.waitForTimeout(500); // resize in the middle of the flight
        await page.setViewportSize({ width: Math.round(width / zoom) - 7, height: Math.round(height / zoom) });
        await page.waitForTimeout(900);
        await page.locator('.dot-canvas').click();
        await page.waitForTimeout(250);
        const r = await page.evaluate((id) => {
          const seat = document.querySelector(`main [data-dot="${id}"]`), a = seat.querySelector('p').getBoundingClientRect(), c = document.querySelector('.dot-canvas').getBoundingClientRect(), b = seat.querySelector('.dot-place').getBoundingClientRect();
          return { apart: a.left >= c.right || a.right <= c.left || a.top >= c.bottom || a.bottom <= c.top, onSeat: Math.hypot(b.left - c.left, b.top - c.top) < 2 };
        }, line);
        assert.deepEqual(r, { apart: true, onSeat: true }, `${line} at zoom ${zoom}`);
      }
    }
    assert.deepEqual(await bad(page), []);
  },
  async 'carousel turns by itself, waits for the visitor, arrows, keys, drag'(page, { width }) {
    await page.goto(`${URL}#work`);
    const at = () => page.locator('#work [data-now]').textContent().then(Number), count = await page.locator('#work li').count();
    let step = 0;
    const wants = (n, most = 7500) => (step++, page.waitForFunction((v) => document.querySelector('#work [data-now]').textContent === String(v), n, { timeout: most }).catch(async () => assert.fail(`step ${step}: wanted ${n}, got ${await at()}`)));
    await page.locator('#work .track').evaluate((e) => e.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await page.mouse.move(2, 2);
    assert.equal(await at(), 1);
    // It glides: every quarter of a second it has moved a little. A busy machine may need a moment before the first frame.
    await page.evaluate(() => { const li = document.querySelector('#work li'), x = () => new DOMMatrix(getComputedStyle(li).transform).e; window.moved = ((a) => () => Math.abs(x() - a) > 1)(x()); });
    await page.waitForFunction(() => window.moved(), null, { timeout: 6000 }).catch(() => assert.fail('it never started'));
    const moves = await page.evaluate(async () => { const li = document.querySelector('#work li'), x = () => new DOMMatrix(getComputedStyle(li).transform).e, out = []; await new Promise((d) => setTimeout(d, 700)); for (let i = 0; i < 10; i++) { const a = x(); await new Promise((d) => setTimeout(d, 250)); out.push(Math.abs(x() - a)); } return out; });
    assert.ok(moves.every((m) => m > 0.4), `it stood still: ${moves.map((m) => m.toFixed(1))}`);
    await wants(2, 16000); // the first time Dot greets and comments, and it waits for him
    await page.locator('#work [data-step="-1"]').click(); await wants(1);
    await page.locator('#work [data-step="-1"]').click(); await wants(count); // endless
    await page.locator('#work .track').focus(); await page.keyboard.press('ArrowRight'); await wants(1);
    const b = await page.locator('#work .track').boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 3;
    await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x - width * 0.3, y, { steps: 6 }); await page.mouse.up(); await wants(2);
    assert.ok(page.url().endsWith('#work'), 'a drag opened a page');
    await page.waitForTimeout(5000);
    assert.equal(await at(), 2, 'it moved while the pointer was on it');
    assert.equal(await page.locator('#work li:not([inert])').count(), 1);
    await page.locator('#work [data-pause]').click();
    assert.equal(await page.locator('#work [data-pause]').getAttribute('aria-label'), 'Play');
    // A click at the side brings the neighbour, a click in the centre opens its page.
    await page.mouse.click(b.x + b.width - 12, y); await wants(3);
    assert.ok(page.url().endsWith('#work'), 'a click on a neighbour opened a page');
    await page.waitForTimeout(900);
    const href = await page.locator('#work li:not([inert]) > a').getAttribute('href');
    await page.mouse.click(x, y);
    await page.waitForURL(`**${href}`);
  },
  async 'comments: a line for each project and stop, once, readable, then only looks'(page, { width }) {
    const line = (p) => p.text.match(/^dot: "(.*)"$/m)?.[1];
    const ai = files.filter((p) => /^group: ai/m.test(p.text)).sort((a, b) => a.text.match(/^order: (\d+)/m)[1] - b.text.match(/^order: (\d+)/m)[1]);
    const stops = [...readFileSync('src/content/site.yaml', 'utf8').matchAll(/^ +- \{ title: .*dot: "(.*)" \}$/gm)].map((m) => m[1]);
    assert.ok(ai.every(line) && stops.length === 4);
    const has = (where, text, timeout = 9000) => page.waitForFunction(([q, t]) => { const p = document.querySelector(`${q} .dot-seat p`); return p.textContent === t && [...p.children].every((w) => !w.getAnimations().length); }, [where, text], { timeout }).catch(async () => assert.fail(`wanted "${text}", got "${await page.locator(`${where} .dot-seat p`).textContent()}"`));
    await page.goto(`${URL}#top`);
    await page.waitForFunction(() => document.documentElement.classList.contains('dot-live'));
    await page.locator('#work .track').evaluate((e) => e.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await page.mouse.move(2, 2);
    // By itself: greeting, first project, second project. Each full line stays at least a second before the next project is in the middle.
    const now = page.locator('#work [data-now]');
    await has('#work', line(ai[0]), 14000);
    assert.equal(await now.textContent(), '1');
    await page.waitForTimeout(1000); assert.equal(await now.textContent(), '1', 'gone before it can be read');
    await has('#work', line(ai[1]), 14000);
    assert.equal(await now.textContent(), '2');
    await page.waitForTimeout(1000); assert.equal(await now.textContent(), '2', 'gone before it can be read');
    const next = page.locator('#work [data-step="1"]');
    for (const p of ai.slice(2)) { await next.click(); await has('#work', line(p)); }
    // He looks towards the picture, and the second time he says nothing.
    for (let i = 0; i < 2; i++) { await next.click(); await page.waitForTimeout(1500); assert.equal(await page.locator('#work .dot-seat p').textContent(), ''); }
    const go = (p) => page.evaluate((v) => { const s = document.getElementById('at-work'); const roll = s.classList.contains('whole') ? innerHeight * 0.6 : 0; scrollTo({ top: s.offsetTop + roll + (s.offsetHeight - innerHeight - roll) * v / 5, behavior: 'instant' }); }, p);
    for (const [i, text] of stops.entries()) { await go(i + 1.2); await has('#at-work', text); }
    await go(2.2); await page.waitForTimeout(2000);
    assert.equal(await page.locator('#at-work .dot-seat p').textContent(), '');
    assert.ok(stops[1].startsWith('Two hundred bugs') && !readFileSync('src/content/dot.yaml', 'utf8').match(/^mountain-1: .*bugs/m), 'the bugs belong to Test');
    // The same visit, after a project page: still quiet about them.
    if (width === 1440) {
      await page.goto(`${URL}projects/sd-arch/`); await page.goto(`${URL}#at-work`);
      await page.waitForFunction(() => document.documentElement.classList.contains('dot-live'));
      await go(1.2); await page.waitForTimeout(3000);
      assert.notEqual(await page.locator('#at-work .dot-seat p').textContent(), stops[0]);
    }
  },
  async 'home: the four facts, sections in order'(page) {
    await page.goto(`${URL}#top`);
    assert.deepEqual(await page.locator('.hero dl > div').evaluateAll((all) => all.map((d) => [d.children[0].textContent, d.children[1].textContent])), [['Now', on('dotsThatDraw') ? 'Mountain' : 'Software Developer at Mountain'], ['Experience', '1+ year'], ['Projects built', '15+'], ['Open to', 'Data and AI roles']]);
    assert.deepEqual(await page.locator('main > section').evaluateAll((all) => all.map((s) => s.id)), ['top', 'work', 'belief', 'reel', 'at-work', 'tools', 'results', 'learning', 'data-analysis', 'contact']);
    assert.deepEqual(await page.locator('#menu li a').evaluateAll((all) => all.map((a) => a.hash)), ['#work', '#at-work', '#results', '#learning', '#data-analysis', '#contact', '']); // the last one starts the opening again
    assert.equal(await page.locator('#menu .projects a').count(), files.length);
  },
  async 'dashboards: whole pictures, pages turn, markers, pause, click opens the page'(page, { width }) {
    await page.goto(`${URL}#top`);
    const box = page.locator('#data-analysis .showcase').first();
    await box.evaluate((e) => e.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await page.mouse.move(2, 2);
    const at = () => box.locator('[aria-current]').getAttribute('data-page').then(Number);
    const wants = (n) => page.waitForFunction((v) => document.querySelector('#data-analysis [aria-current]').dataset.page === String(v), n, { timeout: 7000 });
    await wants(1);
    await page.waitForTimeout(900);
    const fit = await box.evaluate((e) => { const img = e.querySelector('img.on'), r = img.getBoundingClientRect(), w = e.querySelector('.pages').getBoundingClientRect(); return { sharp: img.naturalWidth >= r.width - 2, ratio: Math.abs(img.naturalWidth / img.naturalHeight - w.width / w.height), inside: r.width <= w.width + 1 && r.height <= w.height + 1, shown: getComputedStyle(img).opacity }; });
    assert.ok(fit.sharp && fit.ratio < 0.05 && fit.inside && fit.shown === '1', JSON.stringify(fit));
    await box.locator('[data-page="3"]').click(); await wants(3);
    await page.waitForTimeout(500); // the marker is still growing, and Playwright scrolls the page when a button moves
    await box.locator('[data-pause]').click();
    await page.mouse.move(2, 2);
    await page.waitForTimeout(5000);
    assert.equal(await at(), 3, 'pause does not work');
    await box.evaluate((e) => e.scrollIntoView({ block: 'center', behavior: 'instant' }));
    const r = await box.locator('.pages').boundingBox(), x = r.x + r.width / 2, y = r.y + r.height / 2;
    await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 80, y, { steps: 5 }); await page.mouse.up(); await wants(2);
    assert.ok(page.url().endsWith('#top'), 'a swipe opened a page');
    await page.mouse.click(x, y);
    await page.waitForURL('**/projects/layoffs-analysis/');
  },
  async 'tools drift, numbers fill, the wave becomes a chart'(page) {
    await page.goto(`${URL}#top`);
    const x = () => page.locator('#tools .line').evaluate((e) => new DOMMatrix(getComputedStyle(e).transform).e);
    await page.locator('#tools').evaluate((e) => e.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await page.mouse.move(2, 2);
    await page.waitForTimeout(1500);
    const a = await x(); await page.waitForTimeout(700);
    assert.ok(Math.abs((await x()) - a) > 8, 'the tools stand still');
    await page.locator('#tools button').click(); await page.mouse.move(2, 2); await page.waitForTimeout(2500);
    const c = await x(); await page.waitForTimeout(500);
    assert.ok(Math.abs((await x()) - c) < 1, 'the tools do not pause');
    // Counts grey pixels against coloured ones: 72.6% is grey first and mostly coloured in the end.
    await page.locator('#results').evaluate((e) => e.scrollIntoView({ behavior: 'instant' }));
    await page.waitForTimeout(900);
    await page.locator('#results [data-step="1"]').click();
    const colour = () => page.evaluate(() => { const c = document.querySelector('#results .pictures'), w = c.width, d = c.getContext('2d').getImageData(w * 0.32, 0, w * 0.36, c.height).data; let on = 0, off = 0; for (let i = 0; i < d.length; i += 16) if (d[i + 3] > 200) d[i] - d[i + 2] > 60 ? on++ : off++; return on / (on + off); });
    await page.waitForTimeout(500); const early = await colour();
    await page.waitForTimeout(3000); const late = await colour();
    assert.ok(late > early + 0.2 && late > 0.55, `${early.toFixed(2)} then ${late.toFixed(2)}`);
    const go = (p) => page.evaluate((v) => { const s = document.querySelector('#learning .pin'); scrollTo({ top: s.getBoundingClientRect().top + scrollY + (s.offsetHeight - innerHeight) * v, behavior: 'instant' }); }, p);
    const top = () => page.evaluate(() => Math.round(document.querySelector('#learning .stage').getBoundingClientRect().top));
    await page.waitForFunction(() => document.querySelector('#learning .pin.live canvas'));
    await go(0.5); await page.waitForTimeout(300); assert.ok(Math.abs(await top()) <= 1);
    await go(1); await page.waitForTimeout(300); assert.ok(Math.abs(await top()) <= 1);
  },
  async 'learning: the path is drawn by the scroll, milestones light up, cards spread, languages end it'(page, { width }) {
    await page.goto(`${URL}#top`);
    await page.waitForFunction(() => document.querySelector('.journey.moving svg.path circle'));
    // v: screens scrolled since the chart let go.
    const go = async (v) => { await page.evaluate((n) => { const j = document.querySelector('.journey').getBoundingClientRect().top + scrollY - innerHeight; scrollTo({ top: j + n * innerHeight, behavior: 'instant' }); }, v); await page.waitForTimeout(1800); };
    const state = () => page.evaluate(() => ({ drawn: [...document.querySelectorAll('svg.path circle')].filter((c) => c.style.display !== 'none').length, all: document.querySelectorAll('svg.path circle').length, lit: document.querySelectorAll('.journey ol > li.on').length, over: document.documentElement.scrollWidth - innerWidth }));
    await go(-0.2);
    assert.deepEqual([(await state()).drawn, (await state()).lit], [0, 0], 'the path starts too early');
    // He leaves exactly at the last point of the chart.
    await go(0.03);
    const gap = await page.evaluate(() => { const c = document.querySelector('svg.path circle').getBoundingClientRect(), b = document.querySelector('#learning .picture').getBoundingClientRect(); return c.top > b.top && c.top < b.top + b.height * 0.4 && c.left > b.left + b.width * 0.7; });
    assert.ok(gap, 'the path does not start at the end of the chart');
    await page.locator('.journey ol > li').nth(0).evaluate((e) => e.scrollIntoView({ block: 'center', behavior: 'instant' })); await page.waitForTimeout(1800);
    const one = await state();
    assert.equal(one.lit, 1); assert.ok(one.drawn > 10 && one.drawn < one.all, `${one.drawn} of ${one.all}`); assert.ok(one.over <= 0);
    await page.locator('.certificates ul').evaluate((e) => e.scrollIntoView({ block: 'center', behavior: 'instant' })); await page.waitForTimeout(1800);
    const cards = await page.locator('.certificates .card').evaluateAll((all) => all.map((c) => { const r = c.getBoundingClientRect(); return { x: r.left + r.width / 2, link: c.href, tab: c.target, words: c.textContent }; }));
    assert.equal(cards.length, 4);
    cards.forEach((c, i) => { assert.ok(c.link.startsWith('https://drive.google.com/') && c.tab === '_blank'); if (i) assert.ok(c.x - cards[i - 1].x > 180, 'the cards are not spread'); });
    if (width < 900) assert.ok(await page.locator('.certificates ul').evaluate((e) => e.scrollWidth > e.clientWidth), 'the row cannot be swiped');
    else { // a card lifts when the pointer is on it
      const card = page.locator('.certificates .card').nth(1), before = (await card.boundingBox()).y; await card.hover(); await page.waitForTimeout(600); assert.ok((await card.boundingBox()).y < before - 8, 'the card does not lift');
    }
    await page.locator('.languages').evaluate((e) => e.scrollIntoView({ block: 'center', behavior: 'instant' })); await page.waitForTimeout(2600);
    const end = await state();
    assert.equal(end.lit, 2); assert.ok(end.drawn >= end.all - 1, `the path stops at ${end.drawn} of ${end.all}`);
    assert.match(await page.locator('.languages').innerText(), /Arabic\s+Native\s+English\s+B2, verified by the British Council/);
    assert.equal(await page.locator('.languages li').first().evaluate((e) => getComputedStyle(e).opacity), '1');
    await go(0.1); // and back again
    assert.equal((await state()).lit, 0);
  },
  async 'project pages: complete, clear buttons, moving picture, no sideways scroll'(page) {
    for (const p of files) {
      await page.goto(`${URL}projects/${p.id}/`);
      await page.waitForFunction(() => document.documentElement.classList.contains('dot-live'));
      const s = await page.evaluate(() => ({ over: document.documentElement.scrollWidth - innerWidth, h1: document.querySelectorAll('h1').length, web: [...document.querySelectorAll('.big a')].filter((a) => a.textContent.includes('website')).length, code: [...document.querySelectorAll('.big a')].filter((a) => a.textContent.includes('GitHub')).length, safe: [...document.querySelectorAll('.big a')].every((a) => a.target === '_blank' && a.rel.includes('noopener')), closed: [...document.querySelectorAll('.big')].filter((b) => b.textContent.includes('Private project')).length, picture: document.querySelectorAll('.show .showcase, .show .project-scene').length, text: [...document.querySelectorAll('article')].map((a) => a.textContent).join('').length }));
      assert.deepEqual({ ...s, over: Math.max(0, s.over), text: s.text > 200 }, { over: 0, h1: 1, web: has(p, 'website') ? 2 : 0, code: has(p, 'link') ? 2 : 0, safe: true, closed: has(p, 'website') || has(p, 'link') ? 0 : 2, picture: 1, text: true }, p.id);
      const scene = page.locator('.project-scene svg').first();
      if (await scene.count()) {
        await scene.evaluate((e) => e.scrollIntoView({ block: 'center', behavior: 'instant' }));
        const shot = () => scene.evaluate((e) => e.innerHTML);
        await page.waitForTimeout(600); const a = await shot(); await page.waitForTimeout(600);
        assert.notEqual(await shot(), a, `${p.id}: the picture stands still`);
      }
    }
    await page.locator('.back a').click();
    await page.waitForURL(/#(work|data-analysis)$/);
  },
  async 'project pages: Dot comes along, says his own words, covers nothing, and does not repeat'(page, { width }) {
    const all = new Set(), pages = width === 1440 || width === 390 ? files : files.slice(0, 2);
    const at = (i) => page.evaluate((i) => { const s = document.querySelectorAll('main .dot-seat:not([data-away])')[i], r = (s.closest('[data-area]') ?? s).getBoundingClientRect(); scrollTo({ top: scrollY + r.top + r.height / 2 - innerHeight / 2, behavior: 'instant' }); return s.dataset.dot; }, i);
    const text = (i) => page.evaluate((i) => document.querySelectorAll('main .dot-seat:not([data-away])')[i].querySelector('p').textContent, i);
    for (const p of pages) {
      const says = [...p.text.match(/^comments:[^\n]*\n((?:  - ".*"\n)+)/m)[1].matchAll(/- "(.*)"/g)].map((m) => m[1]);
      await page.goto(`${URL}projects/${p.id}/`); await page.waitForFunction(() => document.documentElement.classList.contains('dot-live')); await watch(page);
      for (let i = 0; i < 4; i++) {
        const id = await at(i); await page.waitForFunction(([i, t]) => { const p = document.querySelectorAll('main .dot-seat:not([data-away])')[i].querySelector('p'); return p.textContent === t && p.classList.contains('said') && !document.querySelector('.dot-canvas.flying'); }, [i, says[i]], { timeout: 6000 }).catch(async () => assert.fail(`${id}: "${await text(i)}"`));
        assert.equal(await seatOf(page), id); assert.ok(!all.has(says[i]), `said twice: ${says[i]}`); all.add(says[i]);
        const hit = await page.evaluate(() => { const c = document.querySelector('.dot-canvas').getBoundingClientRect(), x = c.left + c.width / 2, y = c.top + c.height * 0.58, r = c.width * 0.33; return [...document.querySelectorAll('main :is(p, h1, h2, li, td, th, dt, dd, a, button, .panel, .window)')].filter((e) => { const b = e.getBoundingClientRect(); return b.width && Math.hypot(Math.max(b.left - x, x - b.right, 0), Math.max(b.top - y, y - b.bottom, 0)) < r; }).map((e) => e.textContent.trim().slice(0, 40)); });
        assert.deepEqual(hit, [], `${id} covers something at ${width}`);
      }
      assert.deepEqual(await bad(page), [], p.id);
    }
    // The same page again soon: silent. After some time: he says it again.
    const p = pages.at(-1); await page.waitForTimeout(2300); await at(0); await page.waitForTimeout(1500); await page.reload(); await page.waitForFunction(() => document.documentElement.classList.contains('dot-live')); await page.waitForTimeout(1800);
    assert.equal(await page.locator('main .dot-seat p.said').count(), 0, 'he repeats himself');
    await page.evaluate(() => sessionStorage.setItem('told', JSON.stringify(Object.fromEntries(Object.keys(JSON.parse(sessionStorage.told)).map((id) => [id, Date.now() - 200_000])))));
    await page.reload(); await page.waitForFunction((id) => document.querySelector(`[data-dot="say-${id}-0"] p`).classList.contains('said'), p.id);
  },
  async 'data view: comes while D is held, goes with it, and leaves the page as it was'(page, { width }) {
    await page.goto(`${URL}#top`);
    await page.waitForFunction(() => document.documentElement.classList.contains('dot-live'));
    const open = () => page.evaluate(() => document.getElementById('data-view').matches(':popover-open'));
    const full = () => page.waitForFunction(() => document.querySelector('#data-view canvas').style.opacity === '1');
    const gone = () => page.waitForFunction(() => !document.querySelector('#data-view:popover-open') && !document.querySelector('#data-view canvas').width, null, { timeout: 5000 });
    // The key, and the view follows a page that scrolls.
    const code = page.waitForRequest(/data-view/);
    await page.keyboard.down('d'); await code; await full();
    const picture = () => page.locator('#data-view canvas').evaluate((c) => c.toDataURL().length);
    const first = await picture(), top = await page.evaluate(() => scrollY);
    if (width === 1440) await page.mouse.wheel(0, 500); else await page.evaluate(() => scrollBy(0, 500));
    await page.waitForFunction((y) => scrollY > y + 200, top); await page.waitForTimeout(200);
    assert.ok(Math.abs((await picture()) - first) > 100, 'the view does not follow the page');
    await page.keyboard.up('d'); await gone();
    // Quick presses, another window, Escape: it never stays.
    for (let i = 0; i < 8; i++) { await page.keyboard.down('d'); await page.waitForTimeout(i * 15); await page.keyboard.up('d'); }
    await gone();
    await page.keyboard.down('d'); await full(); await page.evaluate(() => dispatchEvent(new Event('blur'))); await gone(); await page.keyboard.up('d');
    await page.keyboard.down('d'); await full(); await page.keyboard.press('Escape'); await gone(); await page.keyboard.up('d');
    // An Arabic keyboard has the same key. Shortcuts and words in a field are not for it.
    const press = (more, where = 'body') => page.evaluate(([m, w]) => { for (const type of ['keydown', 'keyup']) if (type === 'keydown' || m.release) document.querySelector(w).dispatchEvent(new KeyboardEvent(type, { code: 'KeyD', key: '\u064a', bubbles: true, ...m })); }, [more, where]);
    await press({}); await full(); await press({ release: true }); await gone();
    await page.evaluate(() => document.querySelector('main').append(Object.assign(document.createElement('input'), { id: 'field' })));
    await press({ metaKey: true }); await press({ ctrlKey: true }); await press({}, '#field'); await page.waitForTimeout(300);
    assert.equal(await open(), false, 'it came for a shortcut or for a field');
    // The button in the menu: it stays until the visitor goes back.
    const menu = async () => { await page.getByRole('button', { name: 'Menu', exact: true }).click(); await page.locator('[data-view]').click(); await full(); };
    await menu();
    assert.equal(await page.evaluate(() => !!document.querySelector('#menu:popover-open')), false);
    assert.ok(await page.evaluate(() => { const r = document.querySelector('#data-view button').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight; }));
    assert.match(await page.locator('[data-view-status]').textContent(), /raw data/);
    await page.locator('#data-view button').click(); await gone();
    await menu(); await page.keyboard.press('d'); await gone();
    if (on('softPages')) { // another page while it is on
      await menu();
      await page.evaluate(() => document.querySelector('main a[href^="/projects/"]').click());
      await page.waitForFunction(() => document.querySelector('main.project')); assert.equal(await open(), false);
      await page.keyboard.down('d'); await full(); await page.keyboard.up('d'); await gone();
    }
  },
  async 'draw your guess: by hand and by keys, the real year is real, the result is right'(page, { width }) {
    const real = JSON.parse(readFileSync('src/content/play/sales-2017.json', 'utf8')).revenue.map((v) => v / 1e6), mean = (all) => all.reduce((a, b) => a + b) / all.length, names = ['May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    await page.goto(`${URL}projects/sales-analysis/`);
    const open = async () => { await page.locator('.guess .plot').evaluate((e) => e.scrollIntoView({ block: 'center', behavior: 'instant' })); await page.waitForFunction(() => document.querySelector('.guess [data-left]').textContent); await page.waitForTimeout(500); };
    const values = () => page.locator('.guess input').evaluateAll((all) => all.map((s) => (/\d/.test(s.getAttribute('aria-valuetext')) ? +s.value : null)));
    const size = () => page.evaluate(() => [document.documentElement.scrollHeight, Math.max(0, document.documentElement.scrollWidth - innerWidth)]);
    const draw = async (line) => { const b = await page.locator('.guess .plot').boundingBox(), at = (i, v) => [b.x + (b.width * (i + 4.5)) / 12, b.y + b.height * (1 - (v - 18) / 12)]; await page.mouse.move(...at(...line[0])); await page.mouse.down(); for (const p of line.slice(1)) await page.mouse.move(...at(...p)); await page.mouse.up(); };
    const finish = async (dot) => {
      const line = await values(), off = mean(line.map((v, i) => Math.abs(v - real[i + 4]))), simple = mean(real.slice(4).map((v) => Math.abs(v - mean(real.slice(0, 4)))));
      const right = names.filter((_, i) => Math.sign(line[i] - (i ? line[i - 1] : real[3])) === Math.sign(real[i + 4] - real[i + 3]));
      await page.locator('[data-show]').press('Enter'); await page.waitForFunction(() => document.querySelector('.guess.done'));
      assert.ok(await page.locator('[data-again]').evaluate((e) => e === document.activeElement), 'the focus is lost');
      assert.equal(await page.locator('p[data-off]').textContent(), `${off.toFixed(1)} million dollars off`);
      assert.match(await page.locator('[data-simple]').textContent(), new RegExp(` ${simple.toFixed(1)} million off`));
      const said = await page.locator('[data-direction]').textContent();
      assert.equal(said, right.length ? `Up or down was right in ${right.length} of 8 months: ${right.join(', ')}.` : 'Up or down was right in none of the 8 months.');
      assert.ok((await page.locator('.guess [role=status]').textContent()).includes(said));
      assert.deepEqual(await page.locator('.guess tr:has(td)').evaluateAll((all) => all.map((r) => [...r.children].map((c) => c.textContent))), names.map((n, i) => [n, `${real[i + 4].toFixed(1)} million`, `${line[i].toFixed(1)} million`]));
      // The dots of the picture stand at the real values.
      await page.waitForTimeout(150);
      assert.deepEqual(await page.locator('.guess canvas').evaluate((c, real) => { const k = c.width / c.clientWidth, w = c.clientWidth - 32, h = c.clientHeight - 32; return real.map((v, i) => [...c.getContext('2d').getImageData(Math.round((16 + (w * (i + 0.5)) / 12) * k), Math.round((16 + h * (1 - (v - 18) / 12)) * k), 1, 1).data].slice(0, 3).join()); }, real), real.map(() => '238,106,67'));
      await page.waitForFunction((id) => { const s = document.querySelector('.guess .dot-seat'), p = s.querySelector('p'); return s.dataset.dot === id && p.classList.contains('said') && p.textContent === JSON.parse(document.getElementById('dot-lines').textContent)[id]; }, dot);
    };
    await open();
    const before = await size();
    assert.equal(before[1], 0, 'sideways'); assert.deepEqual(await values(), Array(8).fill(null)); assert.ok(await page.locator('[data-show]').isDisabled());
    assert.equal(await page.locator('.guess tr').count(), 0, 'the answer is there too early');
    // One very fast stroke from the end to the start: no month is left out. Then one month is corrected.
    await draw([[7, 29], [0, 19]]);
    assert.ok((await values()).every((v, i) => Math.abs(v - (19 + (i * 10) / 7)) < 0.25), String(await values()));
    await draw([[3, 27]]); assert.ok(Math.abs((await values())[3] - 27) < 0.15);
    await finish('guess-far');
    assert.deepEqual(await size(), before, 'the page jumps');
    // Again, only with the keyboard.
    await page.locator('[data-again]').press('Enter'); await page.waitForTimeout(600);
    assert.deepEqual(await values(), Array(8).fill(null)); assert.equal(await page.locator('.guess tr').count(), 0);
    assert.equal(await page.locator('.guess .dot-seat p').textContent(), '', 'his old sentence stays');
    assert.equal(await page.evaluate(() => document.activeElement.dataset.month), 'May');
    for (let i = 0; i < 8; i++) { for (let k = 0; k < (i ? 1 : 6); k++) await page.keyboard.press(i % 2 ? 'ArrowDown' : 'ArrowUp'); if (i < 7) await page.keyboard.press('ArrowRight'); }
    assert.equal(await page.locator('.guess input').last().getAttribute('aria-valuetext'), `December, ${(await values())[7].toFixed(1)} million dollars`);
    await finish('guess-near');
    // Away in the middle of a line and back: a new game.
    if (width === 1440 && on('softPages')) {
      await page.locator('[data-again]').click(); await draw([[0, 24], [3, 25]]);
      await page.evaluate(() => document.querySelector('.end a[href^="/projects/"]').click()); await page.waitForFunction(() => !document.querySelector('.guess')); await page.goBack(); await page.waitForFunction(() => document.querySelector('.guess'));
      await open(); assert.deepEqual(await values(), Array(8).fill(null)); await draw([[0, 24], [7, 25]]); await finish('guess-near');
    }
  },
  async 'radio: a slow hand finds the signal, a fast one does not, keys do, the sentence stays'(page) {
    await page.goto(`${URL}#top`);
    const open = async () => { await page.locator('.radio').evaluate((e) => e.scrollIntoView({ block: 'center', behavior: 'instant' })); await page.waitForFunction(() => document.querySelector('.radio .dial canvas').width > 40 && document.querySelector('#learning li.on')); await page.waitForTimeout(1200); };
    // Grey dots are only in the noise.
    const state = () => page.locator('.radio').evaluate((e) => { const c = e.querySelector('.wave'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let grey = 0; for (let i = 0; i < d.length; i += 4) if (d[i] === 227 && d[i + 1] === 211 && d[i + 2] === 199) grey++; return { noisy: grey > 10, words: e.querySelector('input').getAttribute('aria-valuetext'), found: e.classList.contains('found'), said: e.querySelector('[role=status]').textContent }; });
    const size = () => page.evaluate(() => [document.documentElement.scrollHeight, Math.max(0, document.documentElement.scrollWidth - innerWidth)]);
    const turn = async (from, to, steps) => { const b = await page.locator('.radio .dial').boundingBox(), at = (v) => [b.x + b.width / 2 + Math.sin((v - 0.5) * 1.5 * Math.PI) * 40, b.y + b.height / 2 - Math.cos((v - 0.5) * 1.5 * Math.PI) * 40]; await page.mouse.move(...at(from)); await page.mouse.down(); for (let i = 1; i <= steps; i++) { await page.mouse.move(...at(from + ((to - from) * i) / steps)); await page.waitForTimeout(15); } await page.waitForTimeout(120); await page.mouse.up(); };
    const noise = { noisy: true, words: 'only noise', found: false, said: '' }, clear = { noisy: false, words: 'clear', found: true, said: 'Find the signal in the noise. That was the degree.' };
    await open();
    const before = await size();
    assert.equal(before[1], 0, 'sideways'); assert.deepEqual(await state(), noise);
    await turn(0.08, 0.95, 14); await page.waitForTimeout(500);
    assert.deepEqual(await state(), noise, 'a fast hand finds it too');
    await turn(0.95, 0.73, 45); await page.waitForTimeout(2500); // a little beside it: the dial settles into the place
    assert.deepEqual(await state(), clear);
    assert.ok(await page.locator('.radio .signal').isVisible()); assert.deepEqual(await size(), before, 'the page jumps');
    await turn(0.7, 0.05, 45); await page.waitForTimeout(1500);
    assert.deepEqual(await state(), { ...clear, noisy: true, words: 'only noise' }, 'the sentence has to stay');
    // Leave and come back: a new search, only with the keyboard.
    if (on('softPages')) { await page.evaluate(() => document.querySelector('.journey a[href^="/projects/"]').click()); await page.waitForFunction(() => !document.querySelector('.radio')); await page.goBack(); await page.waitForFunction(() => document.querySelector('.radio')); } else await page.reload();
    await open(); assert.deepEqual(await state(), noise);
    await page.locator('.radio input').focus();
    await page.keyboard.press('End'); assert.equal(await page.locator('.radio input').inputValue(), '100');
    for (let i = 0; i < 15; i++) await page.keyboard.press(i % 2 ? 'ArrowLeft' : 'ArrowDown');
    await page.waitForTimeout(2500); assert.deepEqual(await state(), clear);
    await page.keyboard.press('Home'); assert.equal(await page.locator('.radio input').inputValue(), '0');
  },
  async 'your visit as data: the picture, true facts over two pages, nothing leaves the browser'(page, { width }) {
    await page.goto(`${URL}projects/support-agent/`);
    await page.waitForLoadState('networkidle');
    for (let i = 0; i < 8; i++) { await page.mouse.move(i % 2 ? width - 60 : 60, 200 + i * 40, { steps: 6 }); await page.waitForTimeout(450); }
    if (on('softPages')) { await page.evaluate(() => document.querySelector('.back a').click()); await page.waitForFunction(() => document.querySelector('.hero')); } else await page.goto(`${URL}#top`);
    await page.waitForTimeout(1500); // the page has jumped to its section
    const size = () => page.evaluate(() => [document.documentElement.scrollHeight, Math.max(0, document.documentElement.scrollWidth - innerWidth)]);
    const see = page.locator('.see'), lit = () => page.locator('.visit canvas').evaluate((c) => { const { data } = c.getContext('2d').getImageData(0, 0, c.width, c.height); let n = 0; for (let i = 0; i < data.length; i += 4) if (data[i + 3] > 200 && data[i] - data[i + 2] > 80) n++; return n; });
    await see.evaluate((e) => e.scrollIntoView({ block: 'center', behavior: 'instant' })); await page.waitForTimeout(1200);
    const before = await size(), sent = [];
    page.on('request', (r) => { if (r.method() !== 'GET' || !(r.url().startsWith(URL) || r.url().startsWith('blob:')) || r.url().includes('?')) sent.push(r.url()); });
    if (width < 800) await see.tap(); else { await see.focus(); await page.keyboard.press('Enter'); }
    await page.waitForFunction(() => document.activeElement.matches('.visit h2')); await page.waitForTimeout(400);
    const early = await lit();
    await page.waitForFunction(() => document.querySelector('.visit .dot-seat p').textContent === JSON.parse(document.getElementById('dot-lines').textContent)['visit-1']);
    await page.waitForTimeout(3600);
    assert.ok(await lit() > early + 100, 'the path is not drawn');
    assert.equal((await size())[1], 0, 'sideways');
    const fact = (name) => page.locator(`[data-fact=${name}] dd`).textContent();
    if (on('softPages')) assert.deepEqual([await fact('stay'), await fact('looked')], Array(2).fill('Arabic Support Agent'));
    assert.match(await fact('time'), /^\d+ s$/); assert.ok(parseInt(await fact('time')) >= (on('softPages') ? 4 : 0));
    const saved = page.waitForEvent('download'); await page.locator('[data-save]').click();
    const file = readFileSync(await (await saved).path());
    assert.deepEqual([file.toString('latin1', 1, 4), Math.max(file.readUInt32BE(16), file.readUInt32BE(20))], ['PNG', 1600]);
    assert.deepEqual(sent, []);
    assert.ok(!(await page.evaluate(() => Object.keys({ ...localStorage, ...sessionStorage }))).some((k) => /visit|path/.test(k)), 'something is stored');
    await page.locator('[data-save]').press('Escape');
    assert.ok(await see.evaluate((e) => e === document.activeElement && e.getAttribute('aria-expanded') === 'false'), 'the focus is lost');
    await page.waitForTimeout(1500); // Dot has flown back
    assert.deepEqual(await size(), before, 'the page is not as it was');
  },
  async 'sunglasses: up within 15% of the ball, the same in eight directions, in every seat and in a jump'(page, { width }) {
    if (width !== 1440 && width !== 390) return;
    await page.addInitScript(() => { window.ups = 0; addEventListener('sfx', (e) => { if (e.detail.name === 'up') ups++; }); });
    // The ball as it is seen: the box around its orange pixels, not a formula.
    const ball = () => page.evaluate(() => new Promise((done) => requestAnimationFrame(() => {
      const c = document.querySelector('.dot-canvas'), k = Object.assign(document.createElement('canvas'), { width: 400, height: 400 }), g = k.getContext('2d'); g.drawImage(c, 0, 0, 400, 400);
      const { data } = g.getImageData(0, 0, 400, 400), b = c.getBoundingClientRect(); let l = 400, r = 0, t = 400, m = 0;
      for (let y = 0; y < 400; y++) for (let x = 0; x < 400; x++) { const i = (y * 400 + x) * 4; if (data[i + 3] > 200 && data[i] - data[i + 2] > 45) { l = Math.min(l, x); r = Math.max(r, x); t = Math.min(t, y); m = Math.max(m, y); } }
      done({ x: b.left + ((l + r) / 800) * b.width, y: b.top + ((t + m) / 800) * b.height, r: ((r - l + m - t) / 1600) * b.width });
    })));
    const ups = () => page.evaluate(() => ups);
    for (const [path, id] of [['#top', 'hero-1'], ['#results', 'results-1'], ['projects/sales-analysis/', 'say-sales-analysis-2']]) {
      await page.goto('about:blank'); await page.goto(URL + path); await page.waitForFunction(() => document.documentElement.classList.contains('dot-live'));
      await page.locator(`[data-dot="${id}"]`).evaluate((e) => e.scrollIntoView({ block: 'center', behavior: 'instant' })); await page.mouse.move(2, 2); await page.waitForTimeout(2600);
      const b = await ball(), to = (a, far) => page.mouse.move(b.x + Math.cos(a) * b.r * far, b.y + Math.sin(a) * b.r * far); assert.ok(b.r > 8, `${id}: no ball`);
      for (let k = 0; k < 8; k++) {
        const a = (k * Math.PI) / 4, before = await ups();
        await to(a, 1.7); await page.waitForTimeout(70); await to(a, 1.3); await page.waitForTimeout(70); assert.equal(await ups(), before, `${id}, direction ${k}: up too early`);
        await to(a, 1.06); await page.waitForTimeout(70); assert.equal(await ups(), before + 1, `${id}, direction ${k}: not up`);
        await to(a, 1.19); await page.waitForTimeout(50); await to(a, 1.1); await page.waitForTimeout(50); assert.equal(await ups(), before + 1, `${id}, direction ${k}: they tremble`);
      }
      // He jumps up to a pointer that stands above him.
      await to(-Math.PI / 2, 1.7); await page.waitForTimeout(70); await to(-Math.PI / 2, 1.45); await page.waitForTimeout(70); const before = await ups();
      await page.evaluate(() => document.querySelector('.dot-canvas').click()); await page.waitForTimeout(700); assert.ok(await ups() > before, `${id}: his jump is not measured`);
    }
  },
  async 'mouth: opens with the words, also without sound, and closes in the end'(page, { width }) {
    if (width !== 1440) return;
    await page.goto(`${URL}#top`); await page.waitForFunction(() => document.documentElement.classList.contains('dot-live')); await page.mouse.move(2, 2); await page.waitForTimeout(4500);
    const line = JSON.parse(readFileSync('src/assets/voice/deep/lines.json', 'utf8'))['ask-best'], seen = await page.evaluate(async (length) => {
      const c = document.querySelector('.dot-canvas'), k = Object.assign(document.createElement('canvas'), { width: 400, height: 400 }), g = k.getContext('2d', { willReadFrequently: true }), out = [];
      dispatchEvent(new CustomEvent('ask-dot', { detail: 'ask-best' })); const p = document.querySelector('.hero-dot p'); while (!p.textContent.startsWith('The Arabic')) await new Promise(requestAnimationFrame);
      const start = performance.now(); while (performance.now() - start < length * 1000 + 900) { await new Promise(requestAnimationFrame); g.clearRect(0, 0, 400, 400); g.drawImage(c, 0, 0, 400, 400); const { data } = g.getImageData(60, 200, 280, 160); let n = 0; for (let i = 0; i < data.length; i += 4) if (data[i + 3] > 200 && data[i] < 90 && data[i] - data[i + 1] > 18) n++; out.push([(performance.now() - start) / 1000, n]); }
      return out;
    }, line.length);
    const most = Math.max(...seen.map((s) => s[1])), mean = (a, b) => { const x = seen.filter(([t]) => t > a && t < b).map((s) => s[1] / most); return x.reduce((n, v) => n + v, 0) / x.length; };
    assert.ok(most > 60, `his mouth never opens: ${most}`);
    const cues = line.mouth.split(' ').map((c) => [c[0], c.slice(1) / 100]), wide = cues.findIndex(([c, t], i) => c === 'D' && cues[i + 1][1] - t > 0.12), pause = cues.findIndex(([c, t], i) => c === 'X' && i && i < cues.length - 1 && cues[i + 1][1] - t > 0.25);
    if (wide >= 0) assert.ok(mean(cues[wide][1] + 0.05, cues[wide + 1][1] - 0.02) > 0.5, 'closed at an open A'); if (pause > 0) assert.ok(mean(cues[pause][1] + 0.08, cues[pause + 1][1] - 0.08) < 0.15, 'open in a pause');
    assert.ok(mean(line.length + 0.3, line.length + 0.9) < 0.15, `open after the sentence: ${seen.filter((s) => s[0] > line.length - 0.3).map((s) => s[0].toFixed(2) + ':' + s[1]).join(' ')}`);
  },
  async 'films: silent, only while they can be seen, the right size, pause button'(page, { width }) {
    {
      const path = '#top', loaded = [];
      page.on('request', (r) => /\.mp4/.test(r.url()) && loaded.push(r.url()));
      await page.goto(URL + path);
      await page.waitForFunction(() => document.documentElement.classList.contains('dot-live'));
      const video = page.locator('.film video'), state = () => video.evaluate((v) => ({ quiet: v.muted, loop: v.loop, t: v.currentTime, src: v.currentSrc, still: v.paused }));
      assert.deepEqual(loaded, [], 'the film loads before anyone sees it');
      await video.evaluate((e) => e.scrollIntoView({ block: 'center', behavior: 'instant' }));
      await page.waitForFunction(() => document.querySelector('.film video').currentTime > 0.3);
      const s = await state();
      assert.deepEqual([s.quiet, s.loop, /reel-(tall|phone)/.test(s.src)], [true, true, width <= 768]);
      await page.locator('.film button').click();
      assert.ok((await state()).still && await page.getByRole('button', { name: 'Play film' }).isVisible());
      await page.getByRole('button', { name: 'Play film' }).click();
      await page.waitForFunction(() => !document.querySelector('.film video').paused);
      await page.evaluate(() => document.querySelector('.end, #learning').scrollIntoView({ behavior: 'instant' }));
      await page.waitForFunction(() => document.querySelector('.film video').paused);
      page.removeAllListeners('request');
    }
  },
  async 'reel: a card grows over the whole screen, Dot rides inside it'(page, { width, height }) {
    await page.goto(`${URL}#top`);
    await page.waitForFunction(() => document.documentElement.classList.contains('dot-live'));
    const look = (top) => page.evaluate(async (top) => {
      const s = document.querySelector('#reel'), f = s.querySelector('.show');
      scrollTo({ top: scrollY + s.getBoundingClientRect().top - top, behavior: 'instant' });
      await new Promise((go) => setTimeout(go, 400));
      const b = f.getBoundingClientRect(), p = s.querySelector('.pill').getBoundingClientRect();
      return { left: Math.round(b.left), width: Math.round(b.width), round: parseFloat(getComputedStyle(f).borderRadius) || 0, top: Math.round(b.top), height: Math.round(b.height), inside: b.bottom - p.bottom, pillLow: p.bottom, pillSides: Math.min(p.left, innerWidth - p.right), over: document.documentElement.scrollWidth - innerWidth };
    }, top);
    const small = await look(height * 0.7), full = await look(-height * 0.5);
    assert.ok(small.width < width * 0.9 && small.round > 20, `starts at ${small.width} px`);
    assert.deepEqual([full.left, full.top, full.width, full.height, full.round, Math.max(0, full.over)], [0, 0, width, height, 0, 0]);
    for (const s of [small, full]) assert.ok(s.inside > 8 && s.inside < 48, `the pill is ${s.inside} px above the edge`);
    assert.ok(full.pillLow <= height && full.pillSides >= 8, 'the pill does not fit');
    await page.waitForFunction(() => { const s = document.querySelector('#reel'), p = s.querySelector('.say p'); return s.querySelector('.dot-canvas') && p.classList.contains('said') && p.textContent.startsWith('The reel') && !s.querySelector('video').paused; });
  },
  async 'belief: the words darken one by one and the stage stands still'(page) {
    await page.goto(`${URL}#top`);
    await page.waitForFunction(() => document.querySelector('#belief.live canvas'));
    const go = (p) => page.evaluate((v) => { const s = document.getElementById('belief'); scrollTo({ top: s.offsetTop + (s.offsetHeight - innerHeight) * v, behavior: 'instant' }); }, p);
    const state = () => page.evaluate(() => ({ dark: document.querySelectorAll('#belief span.on').length, all: document.querySelectorAll('#belief blockquote span').length, top: Math.round(document.querySelector('#belief .stage').getBoundingClientRect().top) }));
    await go(0.01); await page.waitForTimeout(400);
    assert.equal((await state()).dark, 0);
    await go(0.4); await page.waitForTimeout(2500);
    const half = await state();
    assert.ok(half.dark > 5 && half.dark < half.all, `${half.dark} of ${half.all}`);
    assert.equal(half.top, 0);
    await go(1); await page.waitForTimeout(2500);
    const end = await state();
    assert.equal(end.dark, end.all);
    await go(0.2); await page.waitForTimeout(2500);
    assert.ok((await state()).dark < half.dark, 'it must work backwards too');
  },
  async 'wheel: four stops, everything fits, never rests between two stops'(page, { width, height }) {
    await page.goto(`${URL}#top`);
    await page.waitForFunction(() => document.querySelector('#at-work.live canvas'));
    const go = (p) => page.evaluate((v) => { const s = document.getElementById('at-work'); const roll = s.classList.contains('whole') ? innerHeight * 0.6 : 0; scrollTo({ top: s.offsetTop + roll + (s.offsetHeight - innerHeight - roll) * v / 5, behavior: 'instant' }); }, p);
    for (const [i, title] of ['Build', 'Test', 'Automate', 'Analyze'].entries()) {
      await go(i + (i % 2 ? 1.2 : 0.8)); // also when the scroll stops in the middle of a turn
      await page.waitForTimeout(await page.locator('#at-work.whole').count() ? 4500 : 1900); // the new wheel rolls in first
      const s = await page.evaluate(() => {
        const box = (e) => e.getBoundingClientRect(), stage = document.querySelector('#at-work .stage'), seen = [...stage.querySelectorAll('li')].filter((li) => li.style.opacity === '1' && li.querySelector('.words').style.opacity === '1');
        const li = seen[0], words = box(li.querySelector('.words')), picture = box(li.querySelector('.scene')), centre = box(stage.querySelector('.centre')), seat = box(stage.querySelector('.seat .say')), dot = box(stage.querySelector('.seat .dot-place')), wheel = box(stage.querySelector('.wheel'));
        return { count: seen.length, title: li.querySelector('h4').textContent, now: stage.querySelector('.rotor span.now').textContent, top: Math.round(box(stage).top), wide: picture.width > 200 && picture.height > 120, order: ![seat, dot].some((a) => [...li.querySelectorAll('.scene [data-solid], .scene text'), li.querySelector('h4'), ...stage.querySelectorAll('.centre h3, .section-title')].map(box).some((b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1)) && (innerWidth < 768 && document.querySelector('#at-work.whole') ? picture.bottom <= centre.top + 1 && centre.bottom <= box(li.querySelector('h4')).top + 1 : picture.bottom <= words.top + 1 && words.bottom <= centre.top + 1), bottom: Math.max(centre.bottom, words.bottom), sides: Math.min(words.left, centre.left), wheel: wheel.top };
      });
      assert.equal(s.count, 1); assert.equal(s.title, title); assert.equal(s.now, title); assert.equal(s.top, 0);
      assert.ok(s.wide, 'the scene is too small'); assert.ok(s.order, 'parts overlap');
      assert.ok(s.bottom <= height && s.sides >= 0, 'it does not fit');
    }
  },
  async 'first screen: the dots draw every fact and become Dot again'(page, { width }) {
    await page.goto(`${URL}#top`);
    await page.waitForFunction(() => document.documentElement.classList.contains('dot-live') && document.querySelector('.hero dl [tabindex]'));
    const rows = page.locator('.hero dl > [data-draw]'), whole = () => page.waitForFunction(() => !document.querySelector('.drawn-dots, .hero .drawing') && document.querySelector('.dot-canvas').style.opacity === '1', null, { timeout: 12000 });
    assert.equal(await rows.count(), 4);
    assert.equal(await rows.first().locator('dd').textContent(), 'Mountain');
    const shapes = new Set();
    for (let i = 0; i < 4; i++) {
      if (i) await page.waitForTimeout(100); else await page.waitForFunction(() => { const w = [...document.querySelector('.hero-dot p').children]; return w.length > 3 && w.every((e) => !e.getAnimations().length); }, null, { timeout: 12000 }); // his words have landed
      if (width < 800) await rows.nth(i).tap(); else if (i < 2) await rows.nth(i).hover(); else { if (i === 2) await page.mouse.move(2, 2); await rows.nth(i).evaluate((e) => e.previousElementSibling.focus()); await page.keyboard.press('Tab'); }
      await page.waitForFunction((i) => document.querySelectorAll('.hero dl > [data-draw]')[i].classList.contains('drawing'), i);
      await page.waitForTimeout(1900);
      const s = await page.evaluate(() => { // the drawing, and what it touches
        const c = document.querySelector('.drawn-dots'), g = c.getContext('2d'), { data } = g.getImageData(0, 0, c.width, c.height), b = c.getBoundingClientRect(), k = c.width / b.width; let l = 1e9, r = 0, t = 1e9, m = 0, n = 0;
        for (let y = 0; y < c.height; y += 2) for (let x = 0; x < c.width; x += 2) if (data[(y * c.width + x) * 4 + 3] > 90) { n++; l = Math.min(l, x); r = Math.max(r, x); t = Math.min(t, y); m = Math.max(m, y); }
        const box = { left: b.left + l / k, right: b.left + r / k, top: b.top + t / k, bottom: b.top + m / k };
        const hit = [...document.querySelectorAll('.hero :is(h1, .about p, dt, .ask button), .hero .say p')].filter((e) => { const o = getComputedStyle(e.closest('.say') ?? e).opacity; const rects = [], walk = document.createTreeWalker(e, 4); while (walk.nextNode()) { const range = document.createRange(); range.selectNodeContents(walk.currentNode); rects.push(...range.getClientRects()); } return o > 0.1 && rects.some((q) => Math.min(q.right, box.right) - Math.max(q.left, box.left) > 1 && Math.min(q.bottom, box.bottom) - Math.max(q.top, box.top) > 1); }).map((e) => e.textContent);
        return { n, hit, inside: box.left >= 0 && box.right <= innerWidth, size: [box.right - box.left, box.bottom - box.top].map(Math.round), dot: document.querySelector('.dot-canvas').style.opacity };
      });
      assert.ok(s.n > 250 && s.inside, `fact ${i}: ${JSON.stringify(s)}`); assert.deepEqual([s.hit, s.dot], [[], '0'], `fact ${i}`);
      shapes.add(s.size.join('x'));
    }
    assert.equal(shapes.size, 4, 'the drawings are not different');
    if (width >= 800) { await page.evaluate(() => document.activeElement.blur()); await page.mouse.move(2, 2); }
    // The next wish comes while he only puts his sunglasses on again: the drawing must be seen.
    await page.waitForFunction(() => document.querySelector('.drawn-dots') && document.querySelector('.dot-canvas').style.opacity === '1', null, { timeout: 12000, polling: 'raf' });
    await page.waitForTimeout(250);
    if (width < 800) await rows.nth(1).tap(); else await rows.nth(1).hover();
    await page.waitForTimeout(1900);
    assert.deepEqual(await page.evaluate(() => [getComputedStyle(document.querySelector('.drawn-dots')).opacity, document.querySelector('.dot-canvas').style.opacity]), ['1', '0'], 'an invisible drawing');
    if (width >= 800) await page.mouse.move(2, 2);
    await whole();
    // Leaving the line brings him back at once, and without a visitor he never changes by himself.
    if (width >= 800) { await rows.nth(0).hover(); await page.waitForTimeout(1500); await page.mouse.move(2, 2); await page.waitForTimeout(150); assert.equal(await page.locator('.hero .drawing').count(), 0, 'he waits before he comes back'); await whole(); }
    if (width === 1440) { await page.waitForTimeout(16_000); assert.equal(await page.locator('.drawn-dots').count(), 0, 'he changes by himself'); }
    if (width >= 800) { // a pointer that rushes over the lines leaves no mess
      for (let k = 0; k < 6; k++) { await rows.nth(k % 4).hover(); await page.waitForTimeout(60 + k * 45); }
      await page.mouse.move(2, 2);
      await whole();
    }
    assert.equal(await seatOf(page), 'hero-1');
  },
  async 'first screen: ask Dot, two short sentences and one link'(page) {
    await page.goto(`${URL}#top`);
    await page.waitForFunction(() => document.documentElement.classList.contains('dot-live'));
    await page.waitForTimeout(800);
    const lines = JSON.parse(await page.locator('#dot-lines').textContent()), ask = page.locator('.ask button');
    assert.equal(await ask.count(), 4);
    for (let i = 0; i < 4; i++) {
      const [id, link] = await ask.nth(i).evaluate((b) => [b.dataset.answer, b.dataset.link]);
      assert.equal(lines[id].split(/[.?!](?:\s|$)/).filter(Boolean).length, 2, lines[id]);
      if (i === 1) await ask.nth(0).click(); // a second question in the middle of an answer wins
      await ask.nth(i).click();
      await page.waitForFunction((t) => document.querySelector('.hero-dot p').textContent === t && document.querySelector('.ask .more a'), lines[id], { timeout: 16000 });
      assert.deepEqual([await page.locator('.ask .more a').getAttribute('href'), await page.locator('.ask [aria-live]').textContent(), await ask.nth(i).getAttribute('aria-pressed')], [link, lines[id], 'true']);
      assert.ok(await page.evaluate(() => { const r = (e) => document.querySelector(e).getBoundingClientRect(), a = r('.hero-dot p'), b = r('.ask div'), c = r('.ask .more'), d = r('.hero dl'); return (b.bottom <= a.top + 1 || a.bottom <= b.top + 1) && Math.max(a.bottom, b.bottom) <= c.top + 1 && (c.bottom <= d.top + 1 || d.bottom <= Math.min(a.top, b.top) + 1 || c.right < d.left) && a.right <= innerWidth && document.documentElement.scrollWidth <= innerWidth; }), `${id}: something overlaps`);
    }
  },
  async 'first screen: 30 seconds, a card that closes with Esc'(page, { width, height }) {
    await page.goto(`${URL}#top`);
    const open = page.getByRole('button', { name: 'In a hurry? 30 seconds' });
    await open.focus(); await page.keyboard.press('Enter');
    const card = page.locator('#hurry');
    assert.ok(await card.isVisible());
    assert.deepEqual([await card.locator('li').count(), await card.getByRole('link', { name: 'Download CV' }).getAttribute('href'), /^mailto:/.test(await card.getByRole('link', { name: 'Email' }).getAttribute('href')), /wa\.me|whatsapp/.test(await card.getByRole('link', { name: 'WhatsApp' }).getAttribute('href'))], [3, '/cv.pdf', true, true]);
    const s = await card.evaluate((e) => { const r = e.getBoundingClientRect(); return { in: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight, sideways: e.scrollWidth - e.clientWidth, needs: e.scrollHeight - e.clientHeight, moving: e.getAnimations({ subtree: true }).length }; });
    assert.ok(s.in && s.sideways <= 0 && s.moving === 0 && (height < 700 || s.needs <= 1), JSON.stringify(s));
    await page.keyboard.press('Escape');
    assert.equal(await card.isVisible(), false);
    assert.equal(await open.evaluate((b) => b === document.activeElement), true, 'the focus is lost');
    await open.click(); await page.mouse.click(width / 2, 4);
    assert.equal(await card.isVisible(), false, 'a press beside the card');
  },
  async 'menu, click remark, sound button'(page, { width }) {
    await page.goto(`${URL}#top`);
    await page.waitForFunction(() => document.documentElement.classList.contains('dot-live'));
    await page.locator('.dot-canvas').click();
    await page.waitForFunction(() => document.querySelector('.hero-dot p').textContent.startsWith('Whe') || document.querySelector('.hero-dot p').textContent.startsWith('Oh.'));
    await page.waitForTimeout(700); // clicks add up: he comes down before he jumps again in the menu
    await page.locator('header [data-sound]').click();
    assert.equal(await page.locator('header [data-sound]').getAttribute('aria-pressed'), 'true');
    await page.getByRole('button', { name: 'Menu' }).click();
    await page.waitForTimeout(200);
    assert.equal(await seatOf(page), 'menu-1');
    await page.locator('#menu a[href="#results"]').click();
    for (let i = 0; i < 20 && await seatOf(page) !== 'results-1'; i++) await page.waitForTimeout(200);
    assert.equal(await seatOf(page), 'results-1', `after menu at ${width}`);
    // He is really drawn, not only an empty picture at the right place: after the menu, and after closing it with the key.
    const drawn = async (why) => { await page.waitForTimeout(1500); const box = await page.locator('.dot-canvas').boundingBox(), size = (await page.screenshot({ clip: box })).length; assert.ok(size > box.width * box.height * 0.12, `${why}: Dot is not drawn (${size} bytes for ${Math.round(box.width)} px)`); };
    await drawn('after the menu');
    await page.getByRole('button', { name: 'Menu' }).click(); await page.waitForTimeout(300); await page.keyboard.press('Escape'); await drawn('after Escape');
    // Words stand only where he is.
    const alone = await page.evaluate(() => [...document.querySelectorAll('main .dot-seat')].filter((s) => !('here' in s.dataset) && +getComputedStyle(s.querySelector('p')).opacity > 0.1).map((s) => s.dataset.dot));
    assert.deepEqual(alone, [], 'words without Dot');
  },
  async 'you against the model: real facts, two games, nothing jumps'(page, { width }) {
    const { pairs } = JSON.parse(readFileSync('src/content/play/no-show.json', 'utf8')), used = new Set(), loaded = [];
    page.on('request', (r) => /\/game\.[^/]*\.js/.test(r.url()) && loaded.push(r.url()));
    await page.goto(URL);
    const invitation = await page.locator('#work li[data-project=no-show-prediction] .links a[href$="#game"]').getAttribute('href');
    await page.goto(new globalThis.URL(invitation.split('#')[0], URL).href);
    await page.waitForTimeout(600);
    assert.deepEqual(loaded, [], 'the game loads before the visitor is near');
    await page.locator('#game').scrollIntoViewIfNeeded();
    await page.waitForSelector('#game.ready');
    const press = async (what) => { if (width < 800) await page.locator(what).tap(); else { await page.locator(what).focus(); await page.keyboard.press('Enter'); } };
    const read = () => page.evaluate(() => {
      const card = (side) => { const c = document.querySelector(`#game [data-side=${side}]`), is = (n) => c.querySelector(`[data-is=${n}]`).textContent; return { facts: [is('age'), +is('days'), +is('before'), is('reminder') === 'Yes' ? 1 : 0], score: parseFloat(is('score')), dots: c.querySelectorAll('.days .on').length, model: c.classList.contains('model'), word: [...c.querySelectorAll('.verdict > *')].filter((e) => getComputedStyle(e).visibility === 'visible').map((e) => e.textContent).join(), named: c.innerText }; };
      return { a: card('a'), b: card('b'), says: document.querySelector('#game [role=status]').textContent, height: document.querySelector('#game').offsetHeight, over: document.documentElement.scrollWidth - innerWidth, on: document.activeElement.dataset.side };
    });
    const { height } = await read();
    for (let game = 0; game < 2; game++) {
      const right = { you: 0, model: 0 };
      for (let round = 1; round <= 5; round++) {
        const before = await read(), n = pairs.findIndex((p) => ['a', 'b'].every((s) => p[s].slice(0, 4).join() === before[s].facts.join())), pair = pairs[n], mine = round % 2 ? 'b' : 'a';
        assert.ok(pair && !used.has(n), `round ${round}: not a pair of the file, or one that came before`);
        used.add(n);
        if (round > 1 || game) assert.equal(before.on, 'a', 'the focus is lost between two rounds');
        assert.ok(!/%/.test(before.a.named + before.b.named) && !before.a.word && !before.b.word, 'the answer shows too early');
        await press(`#game [data-side=${mine}]`);
        await page.waitForSelector('#game.shown');
        const after = await read(), model = pair.a[4] > pair.b[4] ? 'a' : 'b';
        for (const s of ['a', 'b']) {
          assert.equal(after[s].dots, pair[s][1], 'one dot for each day');
          assert.ok(Math.abs(after[s].score - pair[s][4]) <= 0.5, `${after[s].score} is not ${pair[s][4]}`);
          assert.equal(after[s].model, s === model, 'the choice of the model');
          assert.equal(after[s].word, s === pair.missed ? 'Missed' : 'Came');
        }
        assert.ok(after.says.startsWith(`${pair.missed.toUpperCase()} was missed.`), after.says);
        assert.deepEqual([after.height, after.over], [height, 0], 'the page jumps');
        right.you += mine === pair.missed; right.model += model === pair.missed;
        await press('#game .next');
      }
      const line = right.you > right.model ? 'You beat' : right.you < right.model ? 'The model wins' : 'A draw', end = await read();
      assert.deepEqual([end.says, end.height, end.over], [`You ${right.you}, model ${right.model}`, height, 0]);
      await page.waitForFunction((l) => document.querySelector('#game .dot-seat p').textContent.startsWith(l), line);
      assert.equal(await page.locator('#game .next').evaluate((b) => b === document.activeElement), true, 'the focus is lost at the end');
      await page.waitForFunction(() => { const c = document.querySelector('.dot-canvas').getBoundingClientRect(), s = document.querySelector('#game .dot-place').getBoundingClientRect(); return Math.hypot(c.x - s.x, c.y - s.y) < 2; });
      await press('#game .next');
      await page.waitForFunction(() => { const c = document.querySelector('.dot-canvas').getBoundingClientRect(), g = document.querySelector('#game').getBoundingClientRect(); return !document.querySelector('#game .dot-seat p').textContent && c.bottom < g.top; });
    }
  },
};
const special = {
  async 'wheel: one huge circle, everything inside it on every screen'(browser) {
    const sizes = [[1280, 720], [1440, 900], [1728, 1117], [1920, 1080], [1024, 768], [768, 1024], [820, 1180], [360, 640], [390, 844], [430, 932]];
    await Promise.all(sizes.map(async ([width, height]) => {
      const page = await browser.newPage({ viewport: { width, height }, hasTouch: width < 1000 });
      await page.goto(`${URL}#top`, { timeout: 30000 });
      await page.waitForFunction(() => document.querySelector('#at-work.live canvas') && document.documentElement.classList.contains('dot-live'));
      for (const stop of [0, 1, 2, 3, 4]) {
        await page.evaluate((v) => { const s = document.getElementById('at-work'); const roll = s.classList.contains('whole') ? innerHeight * 0.6 : 0; scrollTo({ top: s.offsetTop + roll + (s.offsetHeight - innerHeight - roll) * v / 5, behavior: 'instant' }); }, stop + 0.2);
        await page.waitForTimeout(1500);
        await page.waitForFunction(() => !document.querySelector('#at-work [data-away]') && !document.querySelector('#at-work .wheel').style.transform);
        await page.waitForFunction(() => { const p = document.querySelector('#at-work .seat p'); return !document.querySelector('.dot-canvas.flying') && [...p.children].every((w) => !w.getAnimations().length); });
        const wrong = await page.evaluate(() => {
          const stage = document.querySelector('#at-work .stage'), box = (e) => e.getBoundingClientRect(), plate = box(stage.querySelector('.plate')), r = plate.width / 2, cx = plate.left + r, cy = plate.top + r, bad = [];
          const whole = document.querySelector('#at-work.whole'), phone = innerWidth < 768, seen = (innerHeight - plate.top) / plate.height;
          if (whole) { // a complete wheel with a part hidden
            const title = box(stage.querySelector('.section-title')), wide = innerWidth / innerHeight > 1.25, middle = cy / innerHeight;
            if (Math.abs(plate.width - plate.height) > 1 || plate.top < title.bottom || Math.abs(cx - innerWidth / 2) > 1) bad.push(`the circle: ${[plate.left, plate.top, plate.width, plate.height].map(Math.round)}`);
            if (wide ? seen < 0.72 || seen > 0.78 || middle < 0.6 || middle > 0.74 || plate.left < 0 : seen < 0.9 || plate.width < innerWidth || plate.width > innerWidth * 1.3) bad.push(`${Math.round(seen * 100)}% of the wheel shows, its middle at ${Math.round(middle * 100)}%, width ${Math.round(plate.width)}`);
          } else if (Math.abs(plate.width - plate.height) > 1 || plate.left >= 0 || plate.right <= innerWidth || plate.bottom < innerHeight) bad.push(`the circle: ${[plate.left, plate.top, plate.width, plate.height].map(Math.round)}`);
          const lines = (e) => { const range = document.createRange(); range.selectNodeContents(e); return [...range.getClientRects()].filter((b) => b.width > 2); };
          const li = [...stage.querySelectorAll('li')].find((x) => x.style.opacity === '1');
          const things = [['Dot', [box(stage.querySelector('.dot-place'))]], ['his words', lines(stage.querySelector('.seat p'))], ['job', lines(stage.querySelector('.centre h3'))], ['dates', lines(stage.querySelector('.centre p'))]];
          if (li) things.push(['title', lines(li.querySelector('h4'))], ['text', lines(li.querySelector('.words p'))], ['scene', [...li.querySelectorAll('.scene [data-solid], .scene text')].filter((e) => e.checkVisibility({ opacityProperty: true })).map(box)]);
          stage.querySelectorAll('.rotor span').forEach((n) => { if (Number(getComputedStyle(n).opacity) > 0.02) things.push([`name ${n.textContent}`, [box(n)]]); if (Math.hypot(n.offsetWidth / 2, r - 44 + n.offsetHeight / 2) > r - 20) bad.push(`name ${n.textContent} crosses the rim`); });
          for (const [name, all] of things) for (const b of all) {
            if (b.left < 0 || b.right > innerWidth || b.top < 0 || b.bottom > innerHeight) bad.push(`${name} is cut by the screen`);
            if (!name.startsWith('name ') && !(whole && phone && ['title', 'text'].includes(name)) && [[b.left, b.top], [b.right, b.top], [b.left, b.bottom], [b.right, b.bottom]].some(([x, y]) => Math.hypot(x - cx, y - cy) > r - (name === 'Dot' ? 0 : 8))) bad.push(`${name} crosses the rim`);
          }
          if (whole) things.push(['a stop on the rim', [...stage.querySelectorAll('.rotor i')].map(box)]);
          things.forEach(([a, as], i) => things.slice(i + 1).forEach(([b, bs]) => { if (!(a.startsWith('name ') && b.startsWith('a stop')) && as.some((p) => bs.some((q) => Math.min(p.right, q.right) - Math.max(p.left, q.left) > 1 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 1))) bad.push(`${a} over ${b}`); }));
          return [...new Set(bad)];
        });
        assert.deepEqual(wrong, [], `${width}x${height}, stop ${stop}`);
      }
      await page.close();
    }));
  },
  async 'sound: off and not loaded until chosen, remembered, silent in a hidden tab'(browser) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } }), page = await context.newPage(), loaded = [];
    await page.addInitScript(() => { const Real = window.AudioContext; window.made = []; window.AudioContext = class extends Real { constructor(...a) { super(...a); window.made.push(this); } }; window.heard = []; addEventListener('sfx', (e) => window.heard.push(e.detail.name)); });
    page.on('request', (r) => /\/sound\.[^/]*js/.test(r.url()) && loaded.push(r.url()));
    await page.goto(URL);
    const pressed = () => page.evaluate(() => [...document.querySelectorAll('[data-sound-set]')].map((b) => b.getAttribute('aria-pressed')).join()), click = async (what) => { const b = await page.locator(what).boundingBox(); await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2); };
    await page.locator('.waiting .run').waitFor();
    assert.equal(await pressed(), 'false,true');
    assert.deepEqual([loaded.length, await page.evaluate(() => made.length)], [0, 0], 'sound code came before the choice');
    await click('[data-sound-set="on"]');
    await page.waitForFunction(() => made[0]?.state === 'running');
    assert.equal(await pressed(), 'true,false');
    await page.waitForTimeout(1500);
    assert.ok(await page.locator('.waiting .run').isVisible(), 'the choice started the terminal');
    await click('.run');
    await page.waitForFunction((speech) => ['key', 'run', 'patter', 'glasses', 'land', ...(speech ? [] : ['say'])].every((n) => heard.includes(n)), on('speech'), { timeout: 25000 });
    const hide = (on) => page.evaluate((on) => { Object.defineProperty(document, 'hidden', { value: on, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }, on);
    await hide(true); await page.waitForFunction(() => made[0].state === 'suspended');
    await hide(false); await page.waitForFunction(() => made[0].state === 'running');
    await page.reload();
    assert.equal(await page.locator('header [data-sound]').getAttribute('aria-pressed'), 'true', 'the choice is forgotten');
    await page.locator('header [data-sound]').click();
    assert.equal(await page.evaluate(() => localStorage.getItem('sound')), 'off');
    await context.close();
  },
  async 'speech and effects: nothing loads while off; in time, one voice, quiet under his words'(browser) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } }), page = await context.newPage(), audio = [];
    page.on('request', (r) => { if (/\.m4a|speech\.|effects\.|sound\.[^/]*js/.test(r.url())) audio.push(r.url().split('/').pop()); });
    await page.addInitScript(() => {
      window.plays = []; window.cues = []; window.others = 0;
      const beep = OscillatorNode.prototype.start; OscillatorNode.prototype.start = function (...a) { others++; return beep.apply(this, a); };
      const start = AudioBufferSourceNode.prototype.start, stop = AudioBufferSourceNode.prototype.stop;
      AudioBufferSourceNode.prototype.start = function (...a) { if (this.loop) others++; else { this.play = { at: performance.now(), length: this.buffer.duration * 1000, offset: a[1] }; plays.push(this.play); } return start.apply(this, a); };
      AudioBufferSourceNode.prototype.stop = function (...a) { if (this.play) this.play.cut = performance.now(); return stop.apply(this, a); };
      addEventListener('sfx', (e) => cues.push([performance.now(), e.detail.name]));
    });
    await page.goto(`${URL}#top`);
    await page.waitForFunction(() => document.documentElement.classList.contains('dot-live'));
    await page.evaluate(async () => { for (let y = 0; y < document.documentElement.scrollHeight; y += 500) { scrollTo({ top: y, behavior: 'instant' }); await new Promise((d) => setTimeout(d, 60)); } scrollTo({ top: 0, behavior: 'instant' }); });
    await page.waitForTimeout(600);
    assert.deepEqual(audio, [], 'sound files came while the sound is off');
    await page.locator('header [data-sound]').click();
    if (on('speech')) await page.waitForFunction(() => plays.some((p) => p.length > 1500), null, { timeout: 10000 }); // he says his line, aloud
    else { await page.waitForTimeout(1500); assert.ok(!audio.some((f) => /^(speech|lines|hero|ask)/.test(f)), 'speech came while its switch is off'); }
    if (on('speech') && on('askDot')) {
    // The words appear when they are spoken, and his mouth moves.
    await page.locator('.ask button').first().hover(); await page.waitForTimeout(700);
    const said = await page.evaluate(async () => {
      plays.length = 0; document.querySelector('.ask button').click();
      const p = document.querySelector('.hero-dot p'), t = [], end = performance.now() + 11000; let levels = 0;
      while (performance.now() < end) { await new Promise(requestAnimationFrame); if (plays.length && p.children.length > 8) [...p.children].forEach((w, i) => { t[i] ??= +getComputedStyle(w).opacity > 0.05 ? performance.now() - plays[0].at : undefined; }); if (t.length && t.every((x) => x !== undefined)) break; }
      return { t, length: plays[0]?.length, count: plays.length };
    });
    const books = JSON.parse(readFileSync(`src/assets/voice/${readFileSync('src/client/sound-settings.ts', 'utf8').match(/speech: '(\w+)'/)[1]}/lines.json`, 'utf8')), at = books['ask-why'].at;
    assert.equal(said.t.length, at.length);
    said.t.forEach((t, i) => assert.ok(Math.abs(t - at[i] * 1000) < 220, `word ${i} came at ${Math.round(t)} ms, spoken at ${at[i] * 1000}`));
    // A new question stops the old answer.
    await page.evaluate(() => { plays.length = 0; });
    await page.locator('.ask button').nth(1).click(); await page.waitForTimeout(1500); await page.locator('.ask button').nth(2).click(); await page.waitForTimeout(1500);
    const two = await page.evaluate(() => plays.filter((p) => p.length > 1500));
    assert.ok(two.length === 2 && two[0].cut && two[0].cut <= two[1].at + 5 && !two[1].cut, `he talks over himself: ${JSON.stringify(two)}`);
    }
    const silent = async () => { // off is off
      await page.locator('header [data-sound]').click(); await page.waitForTimeout(300);
      await page.evaluate(() => { plays.length = 0; scrollTo({ top: 0, behavior: 'instant' }); }); await page.waitForTimeout(1500);
      await page.locator(on('askDot') ? '.ask button >> nth=3' : '.dot-canvas').click(); await page.waitForTimeout(1500);
      assert.equal(await page.evaluate(() => plays.length), 0, 'sound after it was turned off');
    };
    if (!on('effects')) {
      await page.evaluate(() => document.querySelector('#reel').scrollIntoView({ behavior: 'instant' })); await page.waitForTimeout(2500);
      assert.ok(!audio.some((f) => /^(effects|film|apart)/.test(f)) && !await page.evaluate(() => plays.some((p) => p.length > 43000)), 'effects came while their switch is off');
      // Only his voice is heard: not the film, the wheel, a project, a button or the menu.
      if (/touches: \{(?:(?!\n  \}).)*?: 0\.\d/s.test(readFileSync('src/client/sound-settings.ts', 'utf8')) === false) {
        const voices = Object.values(JSON.parse(readFileSync('src/assets/voice/deep/lines.json', 'utf8'))).map((l) => l.length);
        await page.evaluate(() => { plays.length = 0; document.querySelector('#work .carousel').scrollIntoView({ block: 'center', behavior: 'instant' }); }); await page.waitForTimeout(1500);
        await page.mouse.move(60, 300); await page.mouse.move(720, 420, { steps: 4 }); await page.waitForTimeout(1800);
        await page.evaluate(() => { const s = document.getElementById('at-work'); scrollTo({ top: s.offsetTop + s.offsetHeight * 0.4, behavior: 'instant' }); }); await page.waitForTimeout(3500);
        await page.getByRole('button', { name: 'Menu' }).click(); await page.waitForTimeout(1200); await page.keyboard.press('Escape'); await page.waitForTimeout(500);
        const s = await page.evaluate(() => ({ others, cues: cues.length, lengths: plays.map((p) => p.length / 1000) }));
        assert.ok(s.cues > 3 && s.lengths.length > 1, 'nothing was tried'); assert.equal(s.others, 0, 'a sound that is not his voice');
        for (const l of s.lengths) assert.ok(voices.some((v) => Math.abs(v - l) < 0.16), `an unknown recording of ${l} s`);
      }
      await silent(); await context.close(); return;
    }
    // The film has its sound, exactly under the picture.
    await page.evaluate(() => { plays.length = 0; document.querySelector('#reel').scrollIntoView({ behavior: 'instant' }); });
    await page.waitForFunction(() => plays.some((p) => p.length > 43000), null, { timeout: 15000 });
    const film = await page.evaluate(() => { const p = plays.filter((p) => p.length > 43000).at(-1), v = document.querySelector('#reel video'); return Math.abs(p.offset * 1000 + performance.now() - p.at - v.currentTime * 1000); });
    assert.ok(film < 170, `the film and its sound are ${Math.round(film)} ms apart`);
    // A project comes apart with its own sounds; a pointer that rushes makes no rattle.
    await page.evaluate(() => document.querySelector('#work .carousel').scrollIntoView({ block: 'center', behavior: 'instant' })); await page.waitForTimeout(2200);
    const box = await page.locator('#work .track').boundingBox();
    await page.mouse.move(60, box.y + 100); await page.evaluate(() => { cues.length = 0; });
    await page.mouse.move(720, box.y + 120, { steps: 4 }); await page.waitForTimeout(1500);
    const project = await page.evaluate(() => cues.map((c) => c[1]).filter((n) => /apart|fall-/.test(n)));
    assert.deepEqual([project[0], project.length, new Set(project).size], ['apart', 8, 2], project.join());
    await page.evaluate(() => { cues.length = 0; });
    for (let k = 0; k < 14; k++) { await page.mouse.move(k % 2 ? 720 : 90, box.y + 110); await page.waitForTimeout(40); }
    assert.ok(await page.evaluate(() => cues.filter((c) => c[1] === 'apart').length) <= 1, 'it rattles');
    await silent(); await context.close();
  },
  async 'pages change without a reload: address, back, focus, voice, nothing left behind'(browser) {
    const context = await browser.newContext({ viewport: { width: 1300, height: 800 } }), page = await context.newPage(), errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await context.addInitScript(() => {
      window.lines = []; window.timers = new Set(); const set = setInterval, clear = clearInterval;
      window.setInterval = (...a) => { const i = set(...a); timers.add(i); return i; }; window.clearInterval = (i) => { timers.delete(i); clear(i); };
      addEventListener('dot-line', (e) => lines.push([e.detail.id, e.detail.aloud]));
    });
    const live = () => page.waitForFunction(() => document.documentElement.classList.contains('dot-live')), y = () => page.evaluate(() => Math.round(scrollY)), at = (n, what) => page.waitForFunction((n) => Math.abs(scrollY - n) < 3, n, { timeout: 3000 }).catch(async () => assert.fail(`${what}: wanted ${n}, got ${await y()}`));
    const press = (sel) => page.evaluate((s) => document.querySelector(s).click(), sel), aloud = (id) => page.waitForFunction((id) => lines.some((l) => l[0] === id && l[1]), id, { timeout: 5000 }).catch(() => assert.fail(`silent: ${id}`));
    await page.goto(`${URL}#top`); await live(); await page.locator('header [data-sound]').click();
    await page.evaluate(() => { window.same = true; document.querySelector('.dot-canvas').same = true; document.querySelector('#work').scrollIntoView({ behavior: 'instant' }); }); await page.waitForTimeout(600);
    const left = await y();
    await press('#work a[href*="sd-arch"]'); await page.waitForURL(/projects\/sd-arch/); await aloud('say-sd-arch-0');
    assert.deepEqual(await page.evaluate(() => [window.same, document.querySelector('.dot-canvas').same, document.querySelectorAll('.dot-canvas').length, document.title.startsWith(document.querySelector('h1').textContent), document.activeElement === document.querySelector('h1'), scrollY]), [true, true, 1, true, true, 0]);
    await page.evaluate(() => scrollTo({ top: 900, behavior: 'instant' })); await page.waitForTimeout(300);
    const next = await page.locator('.end a[href^="/projects/"]').getAttribute('href'); await press('.end a[href^="/projects/"]'); await page.waitForURL(`**${next}`); await aloud(`say-${next.split('/')[2]}-0`);
    await page.goBack(); await page.waitForURL(/sd-arch/); await at(900, 'back to the project');
    await page.goBack(); await page.waitForURL(/#top/); await at(left, 'back home');
    await page.goForward(); await page.waitForURL(/sd-arch/); await at(900, 'forward');
    await press('.back a'); await page.waitForURL(/#work/); await page.waitForTimeout(400); assert.ok(Math.abs(await page.evaluate(() => document.querySelector('#work').getBoundingClientRect().top)) < 120, 'not at the section');
    // A quick visitor: three links in a row, only the last one counts.
    await page.evaluate(() => ['support-agent', 'sd-arch', 'customer-retention'].forEach((id) => document.querySelector(`#work a[href*="${id}"]`).click())); await page.waitForURL(/customer-retention/); await page.waitForTimeout(500);
    assert.match(await page.title(), /^Customer/); await page.goBack(); await page.waitForURL(/#work/);
    // Other ways to open stay the browser's own.
    assert.equal(await page.evaluate(() => { const a = document.querySelector('#work a[href*="sd-arch"]'), e = new MouseEvent('click', { bubbles: true, cancelable: true, metaKey: true }); addEventListener('click', (x) => { window.taken = x.defaultPrevented; x.preventDefault(); }, { once: true }); a.dispatchEvent(e); return window.taken; }), false, 'a new tab');
    // Twenty changes leave nothing behind.
    const count = () => page.evaluate(() => [timers.size, document.querySelectorAll('.dot-canvas, .drawn-dots').length, document.querySelectorAll('head *').length]);
    let first; for (let i = 0; i < 20; i++) { await press(i % 2 ? '.back a' : '#work a[href*="sd-arch"]'); await page.waitForURL(i % 2 ? /#work/ : /sd-arch/); await page.waitForTimeout(250); if (i === 1) first = await count(); }
    assert.deepEqual(await count(), first, 'something stays'); assert.equal(await page.evaluate(() => window.same), true); assert.deepEqual(errors, []);
    // Loaded again with the sound on: a quiet hint until the first touch, if the browser is silent.
    await page.reload(); await live(); await page.waitForTimeout(1200);
    if (await page.locator('header .hint').isVisible()) { await page.mouse.click(5, 400); await page.waitForTimeout(200); }
    assert.equal(await page.locator('header .hint').isVisible(), false); await context.close();
  },
  async 'a link for one company or person: greets it, keeps it, refuses strange names'(browser) {
    const context = await browser.newContext(), page = await context.newPage();
    const read = () => page.evaluate(() => ({ typed: document.querySelector('[data-command]').textContent, dot: document.querySelector('.hero-dot').dataset.dot, links: [...document.querySelectorAll('#contact a')].slice(0, 2).map((a) => decodeURIComponent(a.href)).join(' ') }));
    const open = async (name) => { await page.goto(`${URL}?for=${encodeURIComponent(name)}#top`); await page.waitForFunction(() => document.documentElement.classList.contains('dot-live')); return read(); };
    for (const name of ['', '   ', '&&&', 'a'.repeat(31), '<img src=x onerror=alert(1)>', '"><script>x</script>', '%00', '😀']) { const now = await open(name); assert.equal(now.dot, 'hero-1', name); assert.ok(!now.typed.includes('--for'), name); assert.ok(!now.links.includes('This is'), name); }
    assert.equal(await page.locator('img[src=x]').count(), 0);
    for (const name of ['B&B', 'شركة النور', 'a'.repeat(30), 'Valeo']) { const now = await open(name); assert.equal(now.dot, 'hero-team', name); assert.ok(now.typed.includes(name)); assert.equal(now.links.split(name).length, 3, name); }
    await page.waitForFunction(() => document.querySelector('.hero-dot p').textContent.startsWith('Hello Valeo. Good to see you'));
    await page.evaluate(() => document.querySelector('#work a[href*="sd-arch"]').click()); await page.waitForURL(/sd-arch/); await page.evaluate(() => document.querySelector('header a').click()); await page.waitForURL(/#top/); await page.waitForTimeout(300);
    assert.equal((await read()).dot, 'hero-team', 'forgotten on the way'); assert.ok(!(await page.locator('link[rel=canonical]').getAttribute('href')).includes('?'));
    await context.close();
  },
  async 'the opening on a phone: his canvas keeps its size, the missing points run away once'(browser) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true }), page = await context.newPage();
    await page.addInitScript(() => { window.largest = window.points = 0; const look = () => { largest = Math.max(largest, document.querySelector('.dot-canvas')?.width ?? 0); points = Math.max(points, document.querySelectorAll('.point').length); requestAnimationFrame(look); }; look(); });
    await page.goto(URL); await page.locator('.waiting .run').evaluate((b) => b.click()); await page.waitForFunction(() => !document.documentElement.classList.contains('intro'), null, { timeout: 30000 });
    const largest = await page.evaluate(() => window.largest); assert.ok(largest > 100 && largest < 1200, `the canvas of Dot was ${largest} pixels wide`);
    await page.waitForFunction(() => window.points === 5); await page.waitForFunction(() => !document.querySelector('.point'));
    await page.reload(); await page.waitForFunction(() => document.documentElement.classList.contains('dot-live')); await page.waitForTimeout(2000); assert.equal(await page.evaluate(() => window.points), 0, 'they ran away a second time');
    await context.close();
  },
  async 'the opening: once, a new visit after a quarter of an hour, and from the menu'(browser) {
    const context = await browser.newContext(), page = await context.newPage(), plays = async () => { await page.waitForTimeout(500); return page.evaluate(() => document.documentElement.classList.contains('intro')); };
    await page.goto(URL); assert.equal(await plays(), true); await page.locator('.skip-intro').click(); await page.waitForFunction(() => !document.documentElement.classList.contains('intro'));
    await page.reload(); assert.equal(await plays(), false, 'a second time');
    const age = (minutes) => page.evaluate((m) => { localStorage.setItem('began', Date.now() - m * 60_000); localStorage.setItem('points', '{"found":["bug"],"told":true}'); }, minutes), points = () => page.evaluate(() => localStorage.getItem('points'));
    await age(14); await page.reload(); assert.equal(await plays(), false, 'after 14 minutes'); assert.ok((await points()).includes('bug'));
    await page.goto(`${URL}#work`); await age(16); await page.reload(); assert.equal(await plays(), true, 'after 16 minutes'); assert.ok(!(await points())?.includes('bug'), 'the game begins again');
    await page.locator('.skip-intro').click(); await page.waitForFunction(() => !document.documentElement.classList.contains('intro')); await page.reload(); assert.equal(await plays(), false, 'a new visit has begun');
    await page.goto(`${URL}projects/sd-arch/`); await page.evaluate(() => document.querySelector('#menu .again a').click()); await page.waitForURL((u) => u.pathname === '/'); assert.equal(await plays(), true, 'from the menu');
    assert.ok(!page.url().includes('intro'), 'the next load would show it again'); await context.close();
  },
  async 'shapes: clicks lift him higher, held down he changes, he comes back'(browser) {
    const day = async (hour, run, options = {}) => {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...options }), page = await context.newPage(), errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await page.addInitScript((h) => { Date.prototype.getHours = () => h; }, hour);
      await page.goto(`${URL}#top`); await page.waitForFunction(() => document.documentElement.classList.contains('dot-live')); await page.waitForTimeout(700);
      const place = await page.locator('.hero-dot .dot-place').boundingBox(), x = place.x + place.width / 2, y = place.y + place.height * 0.55, click = () => page.mouse.click(x, y);
      const hold = async (ms) => { await page.mouse.move(x, y); await page.mouse.down(); await page.waitForTimeout(ms); await page.mouse.up(); };
      const now = () => page.evaluate(() => { const c = document.querySelector('.dot-canvas'), r = c.getBoundingClientRect(); return { shape: c.dataset.shape ?? '', high: document.documentElement.classList.contains('dot-high'), w: r.width, x: r.x, y: r.y }; });
      const landed = (ms = 5000) => page.waitForFunction(() => !document.documentElement.classList.contains('dot-high'), null, { timeout: ms });
      const same = async (why) => { const n = await now(); assert.ok(!n.high && Math.abs(n.w - place.width) < 1 && Math.abs(n.x - place.x) < 1 && Math.abs(n.y - place.y) < 1, `${why}: he is not on his place`); };
      await run({ page, click, hold, now, same, landed, place }); assert.deepEqual(errors, []); await context.close();
    };
    await day(12, async ({ click, now, same, landed, place, page }) => { // fifteen fast clicks: each one counts and lifts him, none changes him
      const heights = [];
      for (let i = 0; i < 15; i++) { await click(); await page.waitForTimeout(90); heights.push(place.y - (await now()).y); }
      assert.ok(heights[14] > heights[7] + 100 && heights[7] > heights[3] + 60, `he does not climb: ${heights.map(Math.round)}`);
      assert.equal((await now()).shape, ''); await landed(9000); await page.waitForTimeout(2600); await same('after fifteen clicks');
    });
    await day(23, async ({ page, hold, click, now, same, landed }) => {
      await hold(700); await page.waitForTimeout(1200); assert.equal((await now()).shape, '', 'let go too early, and he changed'); await landed(); await same('after a short hold');
      await hold(1900); await page.waitForFunction(() => document.querySelector('.dot-canvas').dataset.shape, null, { timeout: 2500 }); const first = (await now()).shape;
      await landed(); await page.waitForTimeout(1200); await click(); await page.waitForTimeout(400); assert.equal((await now()).shape, first, 'a click changes the shape');
      await page.evaluate(() => scrollTo(0, document.querySelector('#work').offsetTop)); await page.waitForFunction(() => !document.querySelector('.dot-canvas').dataset.shape, null, { timeout: 3000 }); // he flies as Dot
    });
    await day(12, async ({ page, hold, click, now, same, landed, place }) => { // every shape comes once, lands, and in the end he is Dot
      const seen = [];
      for (let i = 0; i < 6; i++) { await hold(1750); await page.waitForTimeout(700); await landed().catch(() => assert.fail(`does not land after ${seen}`)); seen.push((await now()).shape);
        await page.waitForTimeout(1500);
        // Only balls can be picked up. The others stay where they are and lean after the hand.
        const ball = ['football'].includes(seen.at(-1)), px = place.x + place.width / 2, py = place.y + place.height * 0.55;
        await page.mouse.move(px, py); await page.mouse.down(); await page.mouse.move(px - 120, py + 30, { steps: 6 }); await page.waitForTimeout(400);
        const c = await now(), moved = place.x + place.width / 2 - (c.x + c.w / 2); assert.ok(ball ? moved > 60 : Math.abs(moved) < 1, `${seen.at(-1)} moved ${Math.round(moved)} px`);
        await page.mouse.move(px, py, { steps: 6 }); await page.waitForTimeout(250); await page.mouse.up(); await page.waitForTimeout(1300);
        await page.waitForFunction((w) => Math.abs(document.querySelector('.dot-canvas').getBoundingClientRect().width - w) < 1, place.width, { timeout: 9000, polling: 50 }).catch(() => assert.fail(`the act of ${seen.at(-1)} does not end`)); await same(`after a pull at ${seen.at(-1)}`); assert.equal((await now()).shape, seen.at(-1), 'a pull changes the shape');
      }
      assert.deepEqual([...seen].sort(), ['cup', 'disco', 'football', 'pharaoh', 'pie', 'planet']);
      for (let i = 0; i < 12; i++) await click();
      await page.waitForFunction(() => !document.querySelector('.dot-canvas').dataset.shape && !document.documentElement.classList.contains('dot-high'), null, { timeout: 26000 }); await page.waitForTimeout(400); await same('at the end');
    });
    await day(12, async ({ page, hold, now }) => {
      await hold(1200); await page.waitForTimeout(400);
      assert.notEqual((await now()).shape, '', 'reduced motion: no change'); assert.ok(!(await now()).high);
      await page.waitForFunction(() => !document.querySelector('.dot-canvas').dataset.shape, null, { timeout: 17000 });
    }, { reducedMotion: 'reduce' });
    await day(12, async ({ page }) => { // the keyboard
      await page.locator('.dot-canvas').focus();
      await page.keyboard.down('Enter'); await page.waitForTimeout(1900); await page.keyboard.up('Enter');
      await page.waitForFunction(() => document.querySelector('.dot-canvas').dataset.shape, null, { timeout: 2500 });
    });
  },
  async 'play with Dot: thrown he comes home, from high up he falls apart, a finger can hold him'(browser) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } }), page = await context.newPage(), errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`${URL}#top`); await page.waitForFunction(() => document.documentElement.classList.contains('dot-live')); await page.waitForTimeout(700);
    const place = await page.locator('.hero-dot .dot-place').boundingBox(), x = place.x + place.width / 2, y = place.y + place.height * 0.55;
    const at = () => page.evaluate(() => { const r = document.querySelector('.dot-canvas').getBoundingClientRect(); return [r.x, r.y, r.width]; });
    const home = async (why) => { const [a, b, w] = await at(); assert.ok(Math.abs(a - place.x) < 1 && Math.abs(b - place.y) < 1 && Math.abs(w - place.width) < 1, `${why}: he is not at home`); };
    const said = (text) => page.waitForFunction((t) => document.querySelector('.hero-dot p').textContent.startsWith(t), text, { timeout: 9000 });
    await page.mouse.move(x, y, { steps: 3 }); await page.waitForTimeout(500);
    await page.mouse.down(); await page.mouse.move(x - 250, y + 150, { steps: 8 }); await page.waitForTimeout(500);
    const [cx] = await at(); assert.ok(Math.abs(cx - (place.x - 250)) < 12, 'he does not follow the hand');
    await page.mouse.move(x - 600, y, { steps: 3 }); await page.mouse.up(); await page.waitForTimeout(500);
    const [fx, , w] = await at(); assert.ok(fx > -w && fx < 1440, 'he left the window'); assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 1440);
    await said('You throw'); await home('after a throw'); assert.equal(await page.evaluate(() => document.querySelector('.dot-canvas').dataset.shape ?? ''), '');
    await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 40, y + 40, { steps: 12 }); await page.waitForTimeout(500); await page.mouse.up(); await page.waitForTimeout(1600); await home('put down');
    await page.mouse.move(x, y); for (let i = 0; i < 16; i++) { await page.mouse.click(x, y); await page.waitForTimeout(70); }
    await said('I saw the footer'); await page.waitForTimeout(2600); await home('after the fall');
    assert.deepEqual(errors, []); await context.close();
    if (browser.browserType().name() !== 'chromium') return; // only here a test can hold a finger down
    const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }), small = await phone.newPage(), cdp = await phone.newCDPSession(small);
    await small.goto(`${URL}#top`); await small.touchscreen.tap(380, 830); await small.waitForFunction(() => document.documentElement.classList.contains('dot-live')); await small.waitForTimeout(1200);
    const r = await small.locator('.hero-dot .dot-place').boundingBox(), touchPoints = [{ x: r.x + r.width / 2, y: r.y + r.height * 0.55 }];
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints }); await small.waitForTimeout(1900); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await small.waitForFunction(() => document.querySelector('.dot-canvas').dataset.shape, null, { timeout: 3000 }); assert.equal(await small.evaluate(() => document.documentElement.scrollWidth), 390); await phone.close();
  },
  async 'missing points: found by keys and by hand, remembered, the portrait, and again from the start'(browser) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } }), page = await context.newPage(), errors = [], out = [];
    page.on('pageerror', (e) => errors.push(e.message)); page.on('request', (r) => { if (!r.url().startsWith(URL) && !/^(data|blob):/.test(r.url())) out.push(r.url()); });
    await page.addInitScript(() => { if (!localStorage.points) localStorage.points = JSON.stringify({ found: ['bug', 'late', 'nonsense'], told: true }); });
    const found = (n) => page.waitForFunction((k) => JSON.parse(localStorage.points).found.length === k, n, { timeout: 9000 });
    const type = async (text) => { await page.locator('#command').fill(text); await page.keyboard.press('Enter'); };
    await page.goto(`${URL}#data-analysis`); await page.waitForFunction(() => document.documentElement.classList.contains('dot-live') && document.querySelector('.outlier')?.dataset.ready !== undefined);
    const [hx, hy] = (await page.locator('.outlier').getAttribute('data-home')).split(' ').map(Number);
    await page.locator('.outlier button').focus();
    for (let x = 70; x < hx - 6; x += 9) await page.keyboard.press('ArrowRight');
    for (let y = 14; y < hy - 14; y += 9) await page.keyboard.press('ArrowDown');
    await found(3); await page.waitForTimeout(500);
    await page.evaluate(() => { document.querySelector('.morse').open = true; });
    for (const l of 'SIGSIGNAL') await page.locator(`[data-letter=${l}]`).evaluate((b) => b.click()); // a wrong start does not matter
    await found(4);
    await page.locator('#command').focus(); await page.waitForTimeout(500);
    await type('<img src=x onerror=alert(1)>'); assert.equal(await page.locator('.prompt .log img').count(), 0); assert.match(await page.locator('.prompt .log').innerText(), /<img src=x/);
    await type('HELP'); await type('sudo hire mohamed'); assert.match(await page.locator('.prompt .log').innerText(), /Access granted/);
    await type('hint'); assert.match(await page.locator('.prompt .log').innerText(), /still takes commands/);
    await type('clear'); assert.equal(await page.locator('.prompt .log').innerText(), '');
    await type('signal'); await found(5);
    await page.waitForSelector('#portrait.done', { timeout: 25000 });
    assert.match(decodeURIComponent(await page.locator('#portrait a').getAttribute('href')), /wa\.me.*I found all 5 points\./);
    await page.keyboard.press('Escape'); assert.equal(await page.locator('#portrait[open]').count(), 0);
    await page.reload(); await page.waitForFunction(() => !document.querySelector('.prompt .count').hidden);
    await page.locator('.prompt .count button').click(); assert.equal(await page.evaluate(() => JSON.parse(localStorage.points).found.length), 0);
    assert.ok(await page.locator('.prompt .count').isHidden());
    assert.deepEqual(errors, []); assert.deepEqual(out, [], 'something was sent'); await context.close();
  },
  async 'everything Dot does: each button shows it, the arrow keys go through all of them'(browser) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } }), errors = [], shape = () => page.evaluate(() => document.querySelector('.dot-canvas').dataset.shape ?? ''); page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`${URL}dot/`); await page.waitForFunction(() => document.documentElement.classList.contains('dot-live')); await page.waitForTimeout(1200);
    const all = await page.locator('[data-do]').evaluateAll((list) => list.map((b) => b.dataset.do)), dot = page.locator('.dot-canvas'), calm = await dot.boundingBox();
    for (const id of all.filter((x) => x !== 'portrait')) {
      await page.locator(`[data-do=${id}]`).click(); await page.waitForTimeout(700);
      assert.equal(await shape(), ['pie', 'cup', 'pharaoh', 'planet', 'disco', 'football', 'duck'].includes(id) ? id : '', id);
      assert.equal(await page.locator('[aria-pressed=true]').getAttribute('data-do'), id); assert.ok((await page.locator('.about [data-how]').textContent()).length > 5);
    }
    await page.locator('[data-do]').first().focus(); for (let i = 0; i < 2 * all.length; i++) { await page.keyboard.press('ArrowRight'); await page.waitForTimeout(90); if (await page.locator('dialog[open]').count()) await page.keyboard.press('Escape'); }
    await page.keyboard.press('Escape'); await page.locator('[data-do=jump]').click(); await page.waitForTimeout(4000);
    const end = await dot.boundingBox(); assert.ok(Math.abs(end.x - calm.x) < 1 && Math.abs(end.y - calm.y) < 1 && Math.abs(end.width - calm.width) < 1, 'not on his place after fast steps'); assert.equal(await shape(), '');
    assert.deepEqual(errors, []); await page.close();
  },
  async 'play with Dot: a thrown football is kicked back to its place'(browser) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } }), errors = []; page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`${URL}#top`); await page.waitForFunction(() => document.documentElement.classList.contains('dot-live'));
    const dot = page.locator('.dot-canvas'), home = await dot.boundingBox(), x = home.x + home.width / 2, y = home.y + home.height * 0.55, shape = () => dot.getAttribute('data-shape');
    for (let i = 0; i < 7 && await shape() !== 'football'; i++) { await page.mouse.move(x, y); await page.mouse.down(); await page.waitForTimeout(1750); await page.mouse.up(); await page.waitForTimeout(2200); }
    assert.equal(await shape(), 'football'); await page.waitForFunction((w) => Math.abs(document.querySelector('.dot-canvas').getBoundingClientRect().width - w) < 1, home.width);
    await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x - 260, y - 90, { steps: 5 }); await page.mouse.up();
    await page.waitForSelector('.kicker', { state: 'attached', timeout: 5000 }); await page.waitForSelector('.kicker', { state: 'detached', timeout: 8000 });
    const end = await dot.boundingBox(); assert.ok(Math.abs(end.x - home.x) < 1 && Math.abs(end.width - home.width) < 1, 'not at home'); assert.equal(await shape(), 'football'); assert.deepEqual(errors, []); await page.close();
  },
  async 'missing points: a button in the menu completes him and takes them out again'(browser) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } }), page = await context.newPage(), kept = () => page.evaluate(() => JSON.parse(localStorage.points ?? '{}').found?.length ?? 0);
    await page.goto(`${URL}#top`); await page.waitForFunction(() => document.documentElement.classList.contains('dot-live'));
    await page.locator('header [popovertarget]').first().click(); const fill = page.locator('[data-fill]');
    assert.equal(await fill.textContent(), 'Complete Dot'); await fill.click(); assert.equal(await kept(), 5); assert.equal(await fill.textContent(), 'Take 5 points out'); assert.equal(await page.locator('#portrait[open]').count(), 0, 'the portrait is only for the game');
    await page.reload(); await page.waitForFunction(() => document.documentElement.classList.contains('dot-live')); await page.locator('header [popovertarget]').first().click(); await fill.click(); assert.equal(await kept(), 0);
    // Filled and taken out on the same page, then to another page and back: he says it, and the game can be played.
    await fill.click(); await fill.click(); assert.equal(await kept(), 0);
    await page.waitForFunction(() => document.querySelector('#menu .dot-seat p').textContent.startsWith("I'm missing five")); await page.keyboard.press('Escape');
    if (on('softPages')) { await page.evaluate(() => document.querySelector('#work a[href*="sd-arch"]').click()); await page.waitForURL(/sd-arch/); await page.waitForTimeout(400); await page.evaluate(() => document.querySelector('.back a').click()); await page.waitForFunction(() => document.querySelector('.hero')); await page.waitForTimeout(1200); }
    await page.evaluate(() => scrollTo({ top: document.querySelector('#work').offsetTop - 450, behavior: 'instant' }));
    await page.locator('.bug').waitFor({ timeout: 25000 }); await page.locator('.bug').focus(); await page.keyboard.press('Enter');
    await page.waitForFunction(() => JSON.parse(localStorage.points).found.includes('bug'));
    const input = page.locator('.prompt input'); await input.scrollIntoViewIfNeeded(); await input.fill('signal'); await input.press('Enter');
    await page.waitForFunction(() => JSON.parse(localStorage.points).found.length === 2);
    await context.close();
  },
  async 'missing points: the ladybug can be caught, the late patient comes'(browser) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } }), page = await context.newPage(), errors = [];
    page.on('pageerror', (e) => errors.push(e.message)); page.setDefaultTimeout(30000);
    await page.goto(`${URL}#top`); await page.waitForFunction(() => document.documentElement.classList.contains('dot-live'));
    await page.evaluate(() => scrollTo({ top: document.querySelector('#work').offsetTop - 450, behavior: 'instant' }));
    await page.waitForSelector('.bug'); await page.waitForTimeout(1500); assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 1440);
    await page.locator('.bug').focus(); await page.keyboard.press('Enter');
    await page.waitForFunction(() => JSON.parse(localStorage.points ?? '{}').found?.includes('bug'));
    await page.goto(`${URL}projects/no-show-prediction/`); await page.locator('.project-scene').evaluate((e) => e.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await page.waitForFunction(() => JSON.parse(localStorage.points).found.includes('late'));
    assert.equal(await page.locator('[data-late]').getAttribute('opacity'), '1');
    assert.deepEqual(errors, []); await context.close();
  },
  async 'never stuck: sound and hover come back by themselves'(browser) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } }), page = await context.newPage();
    await context.addInitScript(() => {
      window.lines = []; window.bursts = 0; window.made = []; const Real = window.AudioContext; window.AudioContext = class extends Real { constructor(...a) { super(...a); made.push(this); } };
      addEventListener('dot-line', (e) => lines.push([e.detail.id, e.detail.aloud])); addEventListener('burst', () => bursts++);
    });
    const live = () => page.waitForFunction(() => document.documentElement.classList.contains('dot-live')), aloud = (id, what) => page.waitForFunction((id) => lines.some((l) => l[0] === id && l[1]), id, { timeout: 6000 }).catch(() => assert.fail(what));
    const seat = (i) => page.evaluate((i) => { lines.length = 0; document.querySelectorAll('main .dot-seat:not([data-away])')[i].scrollIntoView({ block: 'center', behavior: 'instant' }); }, i);
    const hide = (on) => page.evaluate((on) => { Object.defineProperty(document, 'hidden', { value: on, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }, on);
    await page.goto(`${URL}#top`); await live(); await page.locator('header [data-sound]').click(); await aloud('hero-1', 'silent after the sound was turned on');
    await page.evaluate(() => document.querySelector('a[href*="projects/sd-arch"]').click()); await page.waitForURL(/sd-arch/); await live(); await aloud('say-sd-arch-0', 'silent on the next page');
    await seat(2); await aloud('say-sd-arch-2', 'silent'); await page.waitForTimeout(700); await hide(true); await page.waitForTimeout(300); await page.evaluate(() => { lines.length = 0; }); await hide(false); await aloud('say-sd-arch-2', 'the sentence is lost after another tab');
    await page.evaluate(() => { made[0].resume = () => new Promise(() => {}); made[0].suspend(); }); await seat(3); await page.waitForFunction(() => lines.length); assert.deepEqual(await page.evaluate(() => lines[0]), ['say-sd-arch-3', false]);
    await page.evaluate(() => { delete made[0].resume; }); await page.keyboard.press('Shift'); await aloud('say-sd-arch-3', 'the sentence is lost while the browser refused the sound');
    // The end of a drag that the page never saw.
    await page.goto(`${URL}#top`); await live(); await page.locator('#work .carousel').evaluate((e) => e.scrollIntoView({ block: 'center', behavior: 'instant' })); await page.waitForTimeout(1500);
    const r = await page.locator('#work .track').boundingBox(), x = r.x + r.width / 2, y = r.y + r.height * 0.35, came = (n, what) => page.waitForFunction((n) => bursts >= n, n, { timeout: 4000 }).catch(() => assert.fail(what));
    await page.evaluate(() => addEventListener('pointerup', (e) => e.stopImmediatePropagation(), { capture: true, once: true }));
    await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x - 20, y, { steps: 4 }); await page.mouse.up(); await page.mouse.move(40, y, { steps: 4 }); await page.waitForTimeout(1700);
    assert.equal(await page.locator('.track.held').count(), 0, 'still held'); await page.evaluate(() => { bursts = 0; }); await page.mouse.move(x, y, { steps: 5 }); await came(1, 'no hover after a drag');
    // Out and in again at once, and the next slide under a mouse that rests.
    await page.waitForTimeout(300); await page.mouse.move(40, y, { steps: 2 }); await page.mouse.move(x, y, { steps: 2 }); await came(2, 'no hover when he comes back soon');
    await page.waitForTimeout(1700); await page.evaluate(() => document.querySelector('#work [data-step="1"]').click()); await came(3, 'the next slide does not see the mouse');
    await context.close();
  },
  async 'scrolling: soft on a desktop, exact links and keys, native elsewhere'(browser) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } }), y = () => page.evaluate(() => scrollY);
    await page.goto(`${URL}#top`);
    await page.waitForFunction(() => document.documentElement.classList.contains('lenis'));
    await page.mouse.move(300, 500);
    const started = Date.now(), seen = new Set();
    await page.mouse.wheel(0, 600);
    while (await y() < 387 && Date.now() - started < 4000) { seen.add(await y()); await page.waitForTimeout(16); }
    const took = Date.now() - started;
    assert.ok(seen.size > 12 && took > 350 && took < 1900, `one push of 600 (390 px) in ${took} ms, ${seen.size} steps`);
    // A change of direction answers at once.
    const before = await y(); await page.mouse.wheel(0, -300); await page.waitForTimeout(150);
    assert.ok(await y() < before - 25, 'sticky when the direction changes');
    await page.waitForTimeout(1200);
    const rest = async () => { let a = -1; while (a !== (a = await y())) await page.waitForTimeout(250); return a; };
    const at = await rest(); await page.keyboard.press('PageDown');
    await page.waitForFunction((at) => scrollY > at + 5, at); // a busy computer starts late
    assert.ok(await rest() > at + 500, 'Page Down');
    // Also while a push of the wheel still glides.
    await page.mouse.wheel(0, 300); await page.waitForTimeout(120);
    const gliding = await y(); await page.keyboard.press('PageDown');
    assert.ok(await rest() > gliding + 500, 'Page Down during a glide');
    await page.keyboard.press('End');
    assert.ok(Math.abs(await rest() - await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)) < 3, 'End');
    await page.keyboard.press('Home');
    assert.equal(await rest(), 0, 'Home');
    // A menu link ends exactly where the browser itself would end.
    await page.locator('[popovertarget="menu"]').first().click();
    await page.locator('#menu a[href="#learning"]').click();
    await page.waitForFunction(() => location.hash === '#learning');
    const byLink = await rest();
    await page.evaluate(() => document.getElementById('learning').scrollIntoView({ behavior: 'instant' }));
    assert.ok(Math.abs(byLink - await rest()) < 3, `the link ends ${byLink - await y()} px away`);
    await page.close();
    for (const options of [{ reducedMotion: 'reduce' }, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: browser.browserType().name() === 'chromium' }]) {
      const other = await browser.newPage(options);
      await other.goto(`${URL}#top`);
      await other.waitForFunction(() => document.documentElement.classList.contains('dot-live'));
      assert.equal(await other.evaluate(() => document.documentElement.classList.contains('lenis')), false);
      await other.close();
    }
  },
  async 'reduced motion: final state at once'(browser) {
    const page = await browser.newPage({ reducedMotion: 'reduce' });
    await page.goto(URL);
    assert.equal(await page.locator('#intro').isVisible(), false);
    await page.waitForFunction(() => document.documentElement.classList.contains('dot-live'));
    await page.waitForFunction(() => { const p = document.querySelector('.hero-dot p'); return p.textContent.startsWith('Welcome') && getComputedStyle(p).opacity === '1'; });
    assert.equal(await page.evaluate(() => [...document.querySelectorAll('.hero-dot p span')].flatMap((w) => w.getAnimations()).length), 0, 'words fly with reduced motion');
    if (on('dotsThatDraw')) {
    await page.locator('.hero dl > div').nth(2).hover(); // the shape shows at once, without flying
    await page.waitForFunction(() => document.querySelector('.drawn-dots') && document.querySelector('.dot-canvas').style.opacity === '0', null, { timeout: 1500 });
    await page.mouse.move(2, 2);
    await page.waitForFunction(() => !document.querySelector('.drawn-dots') && document.querySelector('.dot-canvas').style.opacity === '1', null, { timeout: 2000 });
    }
    assert.deepEqual(await page.locator('.journey .words, .certificates li, .languages li').evaluateAll((all) => [...new Set(all.map((e) => getComputedStyle(e).opacity))]), ['1']);
    assert.equal(await page.locator('.journey.moving').count(), 0);
    assert.equal(await page.locator('#tools.live, #learning .live, #belief.live, #at-work.live, .showcase.auto, .showcase.waiting').count(), 0);
    await page.locator('.film').scrollIntoViewIfNeeded();
    await page.waitForTimeout(400);
    assert.deepEqual(await page.locator('.film video').evaluate((v) => [v.paused, v.readyState, v.closest('.film').querySelector('img').naturalWidth > 0]), [true, 0, true], 'the film moves with reduced motion');
    await page.locator('#data-analysis [data-page="2"]').first().click(); // still works by hand
    await page.waitForFunction(() => document.querySelector('#data-analysis [aria-current]').dataset.page === '2');
    await page.close();
  },
  async 'phone on its side: a plain list instead of the pinned wheel'(browser) {
    const page = await browser.newPage({ viewport: { width: 844, height: 390 } });
    await page.goto(`${URL}#at-work`);
    await page.waitForTimeout(800);
    assert.equal(await page.locator('#at-work.live, #belief.live').count(), 0);
    assert.equal(await page.locator('#at-work .scene').evaluateAll((all) => all.filter((e) => e.getBoundingClientRect().height > 100).length), 4);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForFunction(() => document.querySelector('#at-work.live'));
    await page.close();
  },
  async 'no JavaScript: all text, still pictures'(browser) {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto(URL);
    assert.equal(await page.locator('.needs-js:visible, #intro:visible').count(), 0);
    assert.ok(await page.locator('.hero-dot img').isVisible());
    assert.ok(await page.locator('.film img').isVisible());
    assert.deepEqual(await page.locator('.journey').evaluate((j) => [...j.querySelectorAll('h3, h4, b')].map((e) => e.textContent)), ['B.Sc. in Communications and Electronics Engineering', 'Data Analyst Intern', 'Certificates', 'Data Analyst Specialist', 'Data Analyst in Power BI', 'Data Analyst in Python', 'Statistics for Data Science and AI', 'Languages', 'Arabic', 'English']);
    await page.goto(`${URL}projects/sd-arch/`);
    assert.ok(await page.locator('.dot-picture img').isVisible() && await page.locator('.project-scene svg').first().isVisible());
    await context.close();
  },
  async 'every link leads somewhere, no button without a name'(browser) {
    const context = await browser.newContext({ reducedMotion: 'reduce' }), page = await context.newPage(), outside = new Set(), inside = new Map();
    const pages = ['', '404.html', ...(on('showroom') ? ['dot/'] : []), ...files.map((p) => `projects/${p.id}/`)];
    for (const path of pages) {
      const answer = await page.goto(URL + path);
      if (path !== '404.html') assert.equal(answer.status(), 200, path);
      const found = await page.evaluate(() => ({ links: [...document.querySelectorAll('a')].map((a) => [a.getAttribute('href'), a.href, (a.textContent.trim() || a.getAttribute('aria-label') || '')]), buttons: [...document.querySelectorAll('button')].filter((b) => !b.textContent.trim() && !b.getAttribute('aria-label')).length }));
      assert.equal(found.buttons, 0, `${path}: a button without a name`);
      for (const [raw, full, name] of found.links) {
        assert.ok(raw && raw !== '#' && name, `${path}: dead link "${name}" ${raw}`);
        if (full.startsWith(new globalThis.URL(URL).origin)) inside.set(full, path); else outside.add(full);
      }
    }
    for (const [link, from] of inside) {
      const [address, id] = link.split('#');
      const answer = await context.request.get(address);
      assert.equal(answer.status(), 200, `${from} -> ${link}`);
      if (id) assert.ok((await answer.text()).includes(`id="${id}"`), `${from} -> ${link}: no such place`);
    }
    const home = 'https://mohamed-ali.mountain-egy.site', map = await (await context.request.get(`${URL}sitemap.xml`)).text();
    assert.deepEqual([...map.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]).sort(), [`${home}/`, ...files.map((p) => `${home}/projects/${p.id}/`)].sort());
    await page.goto(URL);
    assert.equal(await page.locator('meta[property="og:image"]').getAttribute('content'), `${home}/social.png`);
    if (process.env.OUTSIDE) for (const link of [...outside].filter((l) => l.startsWith('http'))) { // LinkedIn answers 999 to every script
      const status = await context.request.get(link, { timeout: 20000 }).then((r) => r.status(), (e) => e.message);
      console.log('    ', status, link);
    }
    await context.close();
  },
  async 'no WebGL: terminal still ends, still Dot in the hero'(browser) {
    const page = await browser.newPage();
    await page.addInitScript(() => { const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (type, ...rest) { return type.startsWith('webgl') ? null : get.call(this, type, ...rest); }; });
    await page.goto(URL);
    await page.locator('.waiting .run').waitFor();
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => !document.documentElement.classList.contains('intro'), null, { timeout: 25000 });
    assert.ok(await page.locator('.hero-dot img').isVisible());
    assert.equal(await page.locator('.hero-dot p').evaluate((e) => getComputedStyle(e).opacity), '1');
    assert.equal(await page.locator('.dot-canvas').count(), 0);
    await page.close();
  },
};

let failed = 0;
const attempt = async (name, run) => {
  try { await run(); console.log('ok  ', name); } catch (e) { failed++; console.log('FAIL', name, '\n    ', String(e.message).split('\n').slice(0, 6).join('\n     ')); }
};
await Promise.all(Object.entries(engines).filter(([e]) => !only.some((o) => o in engines) || only.includes(e)).map(async ([engine, launch]) => {
  const browser = await launch();
  const wanted = sizes.filter(([w]) => !only.some((o) => /^\d+$/.test(o)) || only.includes(String(w)));
  await Promise.all(wanted.map(async ([width, height]) => {
    for (const [name, run] of Object.entries(checks)) {
      if ((process.env.ONLY && !name.includes(process.env.ONLY)) || skipped(name)) continue;
      const context = await browser.newContext({ viewport: { width, height }, hasTouch: width < 800 });
      const page = await context.newPage();
      page.setDefaultTimeout(8000);
      const errors = [];
      page.on('pageerror', (e) => !/^Transition was (aborted|skipped)/.test(e.message) && errors.push(e.message)); // the browser says so when a test leaves a page during its transition
      page.on('console', (m) => m.type() === 'error' && !/WebGL/.test(m.text()) && errors.push(m.text()));
      await attempt(`${engine} ${width} ${name}`, async () => { await run(page, { width, height }); assert.deepEqual(errors, []); });
      await context.close();
    }
  }));
  if (wanted.some(([w]) => w === 1440)) for (const [name, run] of Object.entries(special)) if (!skipped(name) && (!process.env.ONLY || name.includes(process.env.ONLY))) await attempt(`${engine} ${name}`, () => run(browser));
  await browser.close();
}));
process.exit(failed ? 1 : 0);
