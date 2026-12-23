// All sound of the site, made here with Web Audio: no recordings. One family: warm, wooden, rounded, short.
// The numbers to play with are in sound-settings.ts.
import { sound } from './sound-settings';
import { idea } from './util';

export type Word = { text: string; at: number }; // at: seconds from the start of the line
type Out = { ctx: BaseAudioContext; to: AudioNode };
const semis = (n: number) => 2 ** (n / 12), any = (a: number, b: number) => a + Math.random() * (b - a);

// --- the two materials: a soft knock and a breath -------------------------
function level({ ctx, to }: Out, t: number, peak: number, attack: number, length: number) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(peak, t + attack);
  g.gain.setTargetAtTime(0, t + attack, length / 4.5);
  g.connect(to);
  return g;
}
function tone(o: Out, t: number, from: number, to: number, peak: number, length: number, { attack = 0.004, type = 'sine' as OscillatorType, glide = length * 0.6 } = {}) {
  const osc = o.ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(from, t);
  osc.frequency.exponentialRampToValueAtTime(to, t + glide);
  osc.connect(level(o, t, peak, attack, length));
  osc.start(t); osc.stop(t + attack + length * 1.6);
}
const noises = new WeakMap<BaseAudioContext, AudioBuffer>();
function breath(o: Out, t: number, from: number, to: number, peak: number, length: number, attack = 0.002, q = 0.9) {
  let b = noises.get(o.ctx);
  if (!b) { b = o.ctx.createBuffer(1, o.ctx.sampleRate, o.ctx.sampleRate); const d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = any(-1, 1); noises.set(o.ctx, b); }
  const s = Object.assign(o.ctx.createBufferSource(), { buffer: b, loop: true }), f = Object.assign(o.ctx.createBiquadFilter(), { type: 'bandpass' as const });
  f.Q.value = q; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + attack + length);
  s.connect(f).connect(level(o, t, peak, attack, length));
  s.start(t, any(0, 0.8)); s.stop(t + attack + length * 1.6);
}
/** A finger on a small piece of wood. */
function knock(o: Out, t: number, pitch: number, peak: number, length: number) {
  tone(o, t, pitch * 1.25, pitch, peak, length, { glide: 0.02 });
  tone(o, t, pitch * 2.76, pitch * 2.7, peak * 0.22, length * 0.4);
  breath(o, t, 1500, 700, peak * 0.3, 0.012);
}

// --- small touches: each draws itself at time t -----------------------------
const touches = {
  key: (o, t, v) => knock(o, t, any(330, 440), v * any(0.7, 1), 0.035),
  run: (o, t, v) => { knock(o, t, 147, v, 0.14); knock(o, t + 0.085, 220, v * 0.45, 0.1); },
  patter: (o, t, v) => { // 1.6 s: the dots knock on each other, more and more of them, higher and higher
    for (let i = 0; i < 46; i++) { const p = (i + any(0, 1)) / 46, e = p ** 0.72; knock(o, t + e * 1.6, 262 * semis([0, 2, 4, 7, 9][i % 5]! + 12 * p + any(-0.2, 0.2)), v * (0.35 + 0.65 * p) * any(0.6, 1), 0.05); }
  },
  glasses: (o, t, v) => { knock(o, t, 392, v, 0.05); knock(o, t + 0.045, 523, v * 0.5, 0.06); },
  up: (o, t, v) => { knock(o, t, 392, v * 0.5, 0.04); tone(o, t + 0.02, 330, 494, v * 0.4, 0.12, { attack: 0.02 }); },
  land: (o, t, v) => { knock(o, t, 165, v, 0.13); knock(o, t + 0.13, 196, v * 0.42, 0.09); knock(o, t + 0.215, 220, v * 0.18, 0.07); },
  hover: (o, t, v) => knock(o, t, any(494, 554), v, 0.03),
  press: (o, t, v) => knock(o, t, any(247, 262), v, 0.06),
  stop: (o, t, v) => { knock(o, t, 294, v, 0.07); knock(o, t + 0.05, 440, v * 0.4, 0.05); },
  open: (o, t, v) => breath(o, t, 420, 1300, v * 1.7, 0.2, 0.09, 1.1),
  close: (o, t, v) => breath(o, t, 1000, 380, v * 1.4, 0.15, 0.06, 1.1),
} satisfies Record<string, (o: Out, t: number, v: number) => void>;
type Touch = keyof typeof touches;
const loud = sound.touches, volumes: Record<Touch, number> = { ...loud, up: loud.glasses, open: loud.menu, close: loud.menu };
export function touch(o: Out, name: string, t: number) { if (name in touches && volumes[name as Touch] > 0) touches[name as Touch](o, t, volumes[name as Touch]); }

// --- Dot's voice --------------------------------------------------------------
/** One round sound. bend: half tones up or down while it lasts. */
function syllable(o: Out, t: number, pitch: number, bend: number, soft: number, v = sound.voices[sound.voice]) {
  const peak = v.level * soft, length = v.length * any(0.88, 1.12), end = pitch * semis(bend);
  if (v.kind === 'bar') { tone(o, t, pitch * 1.06, end, peak, length, { attack: 0.006 }); tone(o, t, pitch * 3.9, end * 3.9, peak * 0.1, length * 0.35); tone(o, t, pitch * 2, end * 2, peak * 0.16, length * 0.7); return; }
  if (v.kind === 'drop') { tone(o, t, pitch * semis(-4), end * semis(3), peak, length, { attack: 0.01, glide: length * 0.7 }); tone(o, t, pitch * 2 * semis(-4), end * 2 * semis(3), peak * 0.14, length * 0.6, { attack: 0.01 }); return; }
  // hum: a buzz too soft to hear as one, behind a mouth that opens and closes
  const mouth = Object.assign(o.ctx.createBiquadFilter(), { type: 'lowpass' as const }), open = any(620, 1150);
  mouth.Q.value = 2.2;
  mouth.frequency.setValueAtTime(280, t); mouth.frequency.linearRampToValueAtTime(open, t + length * 0.4); mouth.frequency.linearRampToValueAtTime(300, t + length * 1.3);
  mouth.connect(o.to);
  const inside = { ctx: o.ctx, to: mouth };
  tone(inside, t, pitch, end, peak * 0.62, length, { attack: 0.018, type: 'triangle' });
  tone(inside, t, pitch * 1.004, end * 1.004, peak * 0.2, length, { attack: 0.022, type: 'sawtooth' });
}
/** A whole line: one sound for a word, up to three for a long one. Up for a question, a little drop at the end. */
export function say(o: Out, t0: number, id: string, words: Word[], v = sound.voices[sound.voice]) {
  let start = 0, end = t0;
  words.forEach((w, i) => {
    const last = /[.?!]$/.test(w.text) || i === words.length - 1;
    if (!last) return;
    const sentence = words.slice(start, i + 1), asks = w.text.endsWith('?'), mood = any(-0.8, 0.8);
    start = i + 1;
    sentence.forEach((word, k) => {
      const p = k / Math.max(1, sentence.length - 1), final = k === sentence.length - 1;
      const parts = Math.min(3, Math.max(1, (word.text.toLowerCase().match(/[aeiouy]+/g) ?? []).length - (/[^aeiou]e[.,?!]?$/i.test(word.text) ? 1 : 0)));
      const note = 2.4 - 3.6 * p + mood + any(-v.wander, v.wander), room = (0.09 + word.text.length * 0.024) / parts;
      for (let n = 0; n < parts; n++) {
        const close = final && n === parts - 1, t = t0 + word.at + n * Math.min(0.115, Math.max(0.075, room));
        syllable(o, t, v.pitch * semis(note + (n % 2 ? any(-2, 1) : 0) + (close ? (asks ? 3 : -1.5) : 0)), close ? (asks ? 4 : -3) : any(-1, 1), (n ? 0.75 : 1) * any(0.82, 1), v);
        end = Math.max(end, t + v.length);
      }
    });
  });
  if (sound.laughs.includes(id)) for (let n = 0; n < 3; n++) syllable(o, end + 0.13 + n * 0.1, v.pitch * semis(5 - n * 1.6 + any(-0.4, 0.4)), -2.5, 0.55 - n * 0.1, v);
  return end;
}
/** The way out: warm, and never a hard peak. */
export function room(ctx: BaseAudioContext) {
  const warm = Object.assign(ctx.createBiquadFilter(), { type: 'lowpass' as const }), limit = ctx.createDynamicsCompressor(), volume = ctx.createGain();
  warm.frequency.value = 3600; warm.Q.value = 0.4;
  Object.assign(limit.threshold, { value: -14 }); limit.ratio.value = 6; limit.attack.value = 0.004; limit.release.value = 0.12;
  volume.gain.value = sound.volume;
  warm.connect(limit).connect(volume).connect(ctx.destination);
  return warm;
}

export function start(ctx: AudioContext) {
  const out = room(ctx), small = { ctx, to: out };
  let line: GainNode | null = null, spokenUntil = 0, lastHover = 0, lastTouch = 0;
  if (idea('effects')) import('./effects').then((m) => m.startEffects(ctx, out, () => ctx.currentTime < spokenUntil + 0.1));
  const speech = idea('speech') ? import('./speech').then((m) => m.startSpeech(ctx, out, (until) => { spokenUntil = until; })) : undefined;
  addEventListener('sfx', (e) => {
    const { name, id, words } = (e as CustomEvent<{ name: string; id?: string; words?: Word[] }>).detail, now = ctx.currentTime;
    if (ctx.state !== 'running') return; // off, a hidden tab, or not allowed yet: nothing waits in a queue
    if (name === 'hush' || name === 'say') { line?.gain.setTargetAtTime(0, now, 0.02); line = null; spokenUntil = Math.min(spokenUntil, now); }
    if (name === 'say' && !idea('speech')) {
      line = ctx.createGain(); line.connect(out);
      spokenUntil = say({ ctx, to: line }, now + 0.02, id!, words!);
    } else if (name in touches) {
      if (name === 'hover' && (now - lastHover < sound.hoverPause || now - lastTouch < 0.1 || now < spokenUntil)) return; // never over a word or another touch
      if (name === 'hover') lastHover = now; else lastTouch = now;
      touch(small, name, now + 0.005);
    }
  });
  return speech; // he can speak from now on
}
