// The moving pictures of the project pages. Like the scenes of the wheel: drawn finished, and moved for a moment t in seconds.
import { customers, ROW } from './customers';
import { chance } from './dots';
import { all, during, kit, out, pop, put, type Scene } from './scenes';
import { CASES, spot, STUDENTS } from './sharing';
import { clamp, easeInOut, here, lerp, onSight, still } from './util';

function agent(root: SVGSVGElement): Scene {
  const get = kit(root), starts = [0.5, 1.7, 3.9, 6.9];
  const typing = [0, 1, 2, 3].map((i) => all(get(`typing${i}`), '[data-type]'));
  return { length: 11, phone: { wide: 400, x: (t) => 320 * (easeInOut(during(t, 4.1, 0.7)) - easeInOut(during(t, 8.3, 0.7))) }, draw(t) {
    put(get('chat'), { s: 0.94 + 0.06 * pop(during(t, 0, 0.5)), o: during(t, 0, 0.25) });
    put(get('head'), { o: during(t, 0.15, 0.4) });
    starts.forEach((start, i) => {
      const e = during(t, start, 0.4), agentSpeaks = i % 2 === 1, think = agentSpeaks ? 0.9 : 0, w = during(t, start + 0.15 + think, agentSpeaks ? 0.7 : 0.3);
      put(get(`say${i}`), { y: 24 * (1 - out(e)), s: 0.9 + 0.1 * pop(e), o: e * 2 });
      put(get(`typing${i}`), { o: agentSpeaks && t > start && t < start + 0.15 + think ? 1 : 0 });
      typing[i]!.forEach((d, k) => put(d, { y: -6 * Math.max(0, Math.sin(t * 11 - k * 0.9)) }));
      get(`words${i}`)!.style.clipPath = `inset(-20% 0 -20% ${(1 - w) * 100}%)`; // Arabic appears from the right
    });
    const p = during(t, 4.5, 0.5);
    put(get('panel'), { x: 50 * (1 - out(p)), o: p * 2 });
    for (let i = 0; i < 4; i++) { const e = during(t, 4.8 + i * 0.5, 0.35); put(get(`check${i}`), { x: 18 * (1 - out(e)), o: e }); put(get(`tick${i}`), { s: pop(during(t, 5.05 + i * 0.5, 0.35)), o: during(t, 5.05 + i * 0.5, 0.1) }); }
    put(get('done'), { s: pop(during(t, 6.9, 0.45)), o: during(t, 6.9, 0.1) });
  } };
}

function retention(root: SVGSVGElement): Scene {
  const get = kit(root), rows = all(root, '[data-row]'), people = all(root, '[data-person]'), count = get('count')!;
  const order = [...customers].sort((a, b) => b.chance - a.chance), end = customers.map((c) => order.indexOf(c));
  return { length: 9.5, phone: { wide: 460, x: (t) => 260 * easeInOut(during(t, 4.9, 0.8)) }, draw(t) {
    put(get('card'), { s: 0.96 + 0.04 * pop(during(t, 0, 0.5)), o: during(t, 0, 0.25) });
    rows.forEach((row, i) => {
      const come = during(t, 0.25 + i * 0.07, 0.4), sort = easeInOut(during(t, 2.5 + end[i]! * 0.09, 1)), best = end[i]! < 3, lit = best ? during(t, 4.4 + end[i]! * 0.2, 0.35) : 0;
      // While they sort, the ones that rise come forward and the others step back.
      const lift = Math.sin(Math.PI * sort) * Math.sign(i - end[i]!);
      row.style.transform = `translate(${lift * 12 + 30 * (1 - out(come))}px, ${74 + lerp(i, end[i]!, sort) * ROW}px)`;
      row.style.opacity = String(come);
      put(row.querySelector('[data-back]'), { o: lit });
      row.querySelector('circle')!.setAttribute('class', lit > 0.3 ? 'c1' : 'c0');
      const bar = row.querySelector<SVGElement>('[data-bar]')!;
      bar.style.transformOrigin = 'left';
      bar.style.transform = `scaleX(${out(during(t, 1.1 + i * 0.09, 0.8))})`;
    });
    const p = during(t, 4.6, 0.5), n = Math.round(50 * easeInOut(during(t, 5.1, 1.7)));
    put(get('panel'), { x: 50 * (1 - out(p)), o: p * 2 });
    count.textContent = String(n);
    people.forEach((c, i) => put(c, { s: i < n ? 1 : 0.55, o: i < n ? 1 : 0.25 }));
    const q = during(t, 7, 0.45);
    put(get('note'), { y: 20 * (1 - pop(q)), o: q * 2 });
  } };
}

function noShow(root: SVGSVGElement): Scene {
  const get = kit(root), slots = all(root, '[data-slot]');
  return { length: 9, phone: { wide: 468, x: (t) => 252 * easeInOut(during(t, 4.5, 0.8)) }, draw(t) {
    put(get('card'), { s: 0.96 + 0.04 * pop(during(t, 0, 0.5)), o: during(t, 0, 0.25) });
    slots.forEach((slot, i) => { const e = during(t, 0.4 + chance(i, 31) * 1.9, 0.4); put(slot, { y: -26 * (1 - out(e)), s: 0.6 + 0.4 * pop(e), o: e * 2 }); });
    const lit = during(t, 3, 0.6);
    slots.forEach((slot) => { slot.style.opacity = String(Math.min(Number(slot.style.opacity), 1 - 0.45 * lit)); });
    for (let i = 0; i < 3; i++) {
      const at = 3 + i * 0.45, e = during(t, at, 0.4), p = during(t, at + 1.5, 0.45);
      put(get(`risk${i}`), { s: pop(e) * (1 + 0.05 * Math.sin(t * 4 + i)), o: e * 3 });
      put(get(`person${i}`), { x: -70 * (1 - out(p)), s: 0.9 + 0.1 * pop(p), o: p * 2 });
      get(`bar${i}`)!.style.clipPath = `inset(0 ${(1 - out(during(t, at + 1.8, 0.7))) * 100}% 0 0)`;
    }
    const p = during(t, 4, 0.5);
    put(get('panel'), { x: 40 * (1 - out(p)), o: p * 2 });
    put(get('done'), { s: pop(during(t, 6.6, 0.45)), o: during(t, 6.6, 0.1) });
  } };
}

function sharing(root: SVGSVGElement): Scene {
  const get = kit(root), patients = all(root, '[data-patient]'), total = STUDENTS * CASES;
  return { length: 11.5, draw(t) {
    put(get('queue'), { x: -30 * (1 - out(during(t, 0, 0.5))), o: during(t, 0, 0.3) });
    for (let s = 0; s < STUDENTS; s++) {
      const e = during(t, 0.2 + s * 0.1, 0.45), full = during(t, 1.9 + (total - STUDENTS + s) * 0.24 + 0.95, 0.5);
      put(get(`student${s}`), { x: 40 * (1 - out(e)), s: 1 + 0.025 * Math.sin(Math.PI * full), o: e * 2 });
    }
    patients.forEach((p, i) => {
      const s = i % STUDENTS, home = spot(s, Math.floor(i / STUDENTS));
      // Waiting: a restless crowd. Then one after the other they go to the student with the fewest cases.
      const wx = 44 + (i % 5) * 32 + (chance(i, 41) - 0.5) * 14 + Math.sin(t * 1.5 + i) * 4, wy = 104 + Math.floor(i / 5) * 52 + (chance(i, 42) - 0.5) * 18 + Math.cos(t * 1.3 + i * 2) * 4;
      const e = easeInOut(during(t, 1.9 + i * 0.24, 0.95)), land = during(t, 1.9 + i * 0.24 + 0.85, 0.35);
      const x = lerp(wx, home.x, e), y = lerp(wy, home.y, e) - Math.sin(Math.PI * e) * 34;
      put(p, { x: x - home.x, y: y - home.y, s: 1 + 0.35 * Math.sin(Math.PI * land), o: during(t, 0.4 + chance(i, 43) * 0.7, 0.3) });
    });
  } };
}

const D = [['M54.5', 'Low back pain'], ['M17.9', 'Osteoarthritis of knee'], ['M75.5', 'Bursitis of shoulder'], ['M77.1', 'Lateral epicondylitis'], ['M75.0', 'Adhesive capsulitis of shoulder'], ['M75.1', 'Rotator cuff syndrome'], ['M75.3', 'Calcific tendinitis of shoulder'], ['M54.2', 'Neck pain']] as const;
function clinic(root: SVGSVGElement): Scene {
  // On a phone only the part that moves is large enough to read.
  const small = matchMedia('(max-width: 48rem)');
  const choose = () => root.setAttribute('viewBox', small.matches ? '1050 112 510 614' : '0 0 1600 1000');
  choose();
  small.addEventListener('change', choose, { signal: here });
  const get = kit(root), q = get('q') as SVGTextElement, rows = get('rows')!, picks = all(root, '.pick'), pulse = root.querySelector<SVGElement>('.pulse')!;
  const words = 'shoulder calc', make = (name: string, a: Record<string, string | number>, text = '') => { const e = document.createElementNS('http://www.w3.org/2000/svg', name); for (const k in a) e.setAttribute(k, String(a[k])); e.textContent = text; return e; };
  let shown = '?';
  return { length: 8.5, draw(t) {
    const n = t < 0.9 ? 0 : t < 1.9 ? Math.ceil(during(t, 0.9, 0.95) * 8) : Math.max(8, 8 + Math.ceil(during(t, 2.7, 0.7) * 5)), typed = words.slice(0, n), chosen = t > 3.7;
    if (typed + chosen !== shown) {
      shown = typed + chosen;
      q.textContent = typed;
      get('cur')!.setAttribute('x', String(92 + (typed ? q.getComputedTextLength() : 0)));
      const list = n > 9 ? [D[6]] : D.filter((d) => d[1].toLowerCase().includes(typed.trim()));
      rows.replaceChildren(...(list.length ? list : D).slice(0, 5).map((d, i) => {
        const g = make('g', { transform: `translate(30 ${164 + i * 78})` }), hot = chosen && i === 0;
        g.append(make('rect', { width: 410, height: 66, rx: 14, fill: hot ? '#FFE3D3' : '#fff', stroke: hot ? '#B8432A' : '#E9E0D8', 'stroke-width': hot ? 2 : 1 }), make('text', { x: 20, y: 41, class: 'mono', 'font-size': 18, fill: '#B8432A' }, d[0]), make('text', { x: 96, y: 41, class: 's', 'font-size': 19 }, d[1]));
        return g;
      }));
    }
    get('cur')!.style.opacity = chosen || t % 1 < 0.55 ? '1' : '0';
    get('link')!.style.strokeDashoffset = String(1 - easeInOut(during(t, 3.8, 0.8)));
    get('pt')!.style.opacity = String(during(t, 4.5, 0.3));
    picks.forEach((p) => { p.style.opacity = String(during(t, 3.9, 0.4)); });
    const beat = (t % 2.2) / 2.2;
    put(pulse, { s: 0.5 + 2.1 * beat, o: 0.9 * (1 - beat) });
  } };
}

export const scenes: Record<string, (root: SVGSVGElement) => Scene> = { 'support-agent': agent, 'customer-retention': retention, 'no-show-prediction': noShow, 'sd-arch': sharing, 'clinic-platform': clinic };

export function startProjectScene(box: HTMLElement) {
  const svg = box.querySelector('svg')!, scene = scenes[box.dataset.scene!]!(svg), pause = box.querySelector('button')!;
  if (still) return;
  const small = matchMedia('(max-width: 48rem)');
  const draw = (now: number) => {
    scene.draw(now);
    if (scene.phone) svg.setAttribute('viewBox', small.matches ? `${scene.phone.x(now).toFixed(1)} 0 ${scene.phone.wide} 440` : '0 0 720 440');
  };
  let t = 0, seen = false, paused = false, running = false, last = 0;
  draw(0);
  const frame = (now: number) => {
    t += Math.min(0.05, (now - last) / 1000);
    last = now;
    const at = t % (scene.length + 0.5);
    draw(Math.min(at, scene.length));
    svg.style.opacity = String(1 - clamp((at - scene.length + 0.1) / 0.5));
    if (seen && !paused && !document.hidden) requestAnimationFrame(frame); else running = false;
  };
  const wake = () => { if (seen && !paused && !running) { running = true; last = performance.now(); requestAnimationFrame(frame); } };
  onSight(([e]) => { seen = e!.isIntersecting; wake(); }, { rootMargin: '0px 0px -15% 0px' }).observe(svg);
  document.addEventListener('visibilitychange', wake, { signal: here });
  small.addEventListener('change', () => draw(Math.min(t % (scene.length + 0.5), scene.length)), { signal: here });
  pause.addEventListener('click', () => { paused = !paused; pause.setAttribute('aria-label', paused ? 'Play' : 'Pause'); wake(); });
}
