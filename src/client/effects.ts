// The recorded sound effects and the sound track of the film. Loads only when the sound is on. The numbers are in sound-settings.ts.
import { sound } from './sound-settings';
import { onPage, onSight } from './util';

const files = import.meta.glob<string>('../assets/sound/*.m4a', { query: '?url', import: 'default', eager: true });
const GAP = 0.06; // seconds between two effects: never two at once

export function startEffects(ctx: AudioContext, out: AudioNode, speaks: () => boolean) {
  const all = ctx.createGain(); // goes down while Dot speaks
  all.connect(out);
  const buffers = new Map<string, Promise<AudioBuffer | null>>();
  const load = (file: string) => {
    if (!buffers.has(file)) buffers.set(file, fetch(files[`../assets/sound/${file}.m4a`]!).then((r) => r.arrayBuffer()).then((b) => ctx.decodeAudioData(b)).catch(() => null));
    return buffers.get(file)!;
  };
  for (const [name, [file, volume]] of Object.entries(sound.effects)) if (name !== 'film' && volume > 0) load(file);

  let last = 0;
  addEventListener('sfx', async (e) => {
    const { name, note = 0, soft = 1, tune } = (e as CustomEvent<{ name: string; note?: number; soft?: number; tune?: number }>).detail, [file, volume] = sound.effects[name] ?? [];
    if (!file || !volume || ctx.state !== 'running' || ctx.currentTime - last < GAP) return;
    last = ctx.currentTime;
    const buffer = await load(file);
    if (!buffer || ctx.currentTime - last > 0.15) return; // too late for its movement
    const s = Object.assign(ctx.createBufferSource(), { buffer }), g = ctx.createGain();
    s.playbackRate.value = 2 ** ((tune === undefined ? note : sound.tunes[name.slice(5)]?.[tune] ?? 0) / 12);
    g.gain.value = volume * soft;
    s.connect(g).connect(all);
    s.start();
  });

  // --- the film: the track follows the picture ------------------------------
  let video: HTMLVideoElement | null = null, near = false, seen = 0, playing: { s: AudioBufferSourceNode; g: GainNode; start: number } | null = null;
  onPage(() => {
    video = document.querySelector<HTMLVideoElement>('#reel video'); near = false; seen = 0;
    if (!video || !sound.effects.film![1]) return;
    onSight(([e]) => { near = e!.isIntersecting; if (near) load(sound.effects.film![0]); }, { rootMargin: '60%' }).observe(video);
    onSight(([e]) => { seen = e!.intersectionRatio; follow(); }, { threshold: [0, 0.2, 0.4, 0.6, 0.8, 1] }).observe(video);
    for (const e of ['playing', 'pause', 'seeked', 'waiting']) video.addEventListener(e, follow);
  });
  function stop() {
    if (!playing) return;
    playing.g.gain.setTargetAtTime(0, ctx.currentTime, 0.06);
    playing.s.stop(ctx.currentTime + 0.4);
    playing = null;
  }
  async function follow() {
    if (!video || !near) return stop();
    if (video.paused || video.readyState < 3 || seen < 0.2 || ctx.state !== 'running') return stop();
    const buffer = await load(sound.effects.film![0]);
    if (!buffer || video.paused) return;
    const at = video.currentTime, volume = sound.effects.film![1] * Math.min(1, seen * 1.3);
    if (playing && Math.abs(ctx.currentTime - playing.start - at) < 0.09) { playing.g.gain.setTargetAtTime(volume, ctx.currentTime, 0.15); return; }
    stop();
    if (at >= buffer.duration - 0.1) return;
    const s = Object.assign(ctx.createBufferSource(), { buffer }), g = ctx.createGain();
    g.gain.setValueAtTime(0, ctx.currentTime);
    g.gain.setTargetAtTime(volume, ctx.currentTime, 0.05);
    s.connect(g).connect(all);
    s.start(0, at);
    playing = { s, g, start: ctx.currentTime - at };
  }
  setInterval(() => {
    all.gain.setTargetAtTime(speaks() ? sound.whileHeSpeaks : 1, ctx.currentTime, 0.12);
    follow();
  }, 200);
}
