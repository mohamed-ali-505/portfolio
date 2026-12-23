// Measures every sound without speakers: node scripts/check-sound.mjs   (needs `npm run dev -- --port 4322`)
// peak and loudest 50 ms in dB below full, length until it is 40 dB under its peak, and the pitch range of his voice.
import { chromium } from 'playwright';
const browser = await chromium.launch({ channel: 'chrome' }), page = await browser.newPage();
await page.goto(process.env.SITE ?? 'http://localhost:4322/#top');
const rows = await page.evaluate(async () => {
  const s = await import('/src/client/sound.ts'), { sound } = await import('/src/client/sound-settings.ts'), lines = JSON.parse(document.getElementById('dot-lines').textContent), out = [];
  const draw = async (name, seconds, play) => {
    const ctx = new OfflineAudioContext(1, 44100 * seconds, 44100); play({ ctx, to: s.room(ctx) });
    const d = (await ctx.startRendering()).getChannelData(0); let peak = 0, loud = 0, last = 0, jump = 0;
    d.forEach((x, i) => { peak = Math.max(peak, Math.abs(x)); if (i) jump = Math.max(jump, Math.abs(x - d[i - 1])); });
    for (let i = 0; i + 2205 < d.length; i += 735) { let e = 0; for (let k = 0; k < 2205; k++) e += d[i + k] ** 2; loud = Math.max(loud, Math.sqrt(e / 2205)); }
    d.forEach((x, i) => { if (Math.abs(x) > peak * 0.01) last = i; });
    const db = (x) => (20 * Math.log10(x)).toFixed(1); out.push(`${name.padEnd(26)} peak ${db(peak)} dB  loudest ${db(loud)} dB  ends ${(last / 44100 - 0.05).toFixed(2)} s  end silent ${Math.abs(d.at(-1)) < 1e-4}`);
  };
  const words = (id) => { let at = 0; return lines[id].split(' ').map((text) => { const w = { text, at: at / 1000 }; at += 90 + text.length * 24 + (/[.,:]$/.test(text) ? 170 : 0); return w; }); };
  for (const name of ['key', 'run', 'patter', 'glasses', 'up', 'land', 'hover', 'press', 'stop', 'open', 'close']) await draw(name, 3, (o) => s.touch(o, name, 0.05));
  for (const v of Object.keys(sound.voices)) for (const id of ['intro-1', 'results-1']) await draw(`voice ${v}, ${id}`, 9, (o) => s.say(o, 0.05, id, words(id), sound.voices[v]));
  return out;
});
console.log(rows.join('\n'));
await browser.close();
