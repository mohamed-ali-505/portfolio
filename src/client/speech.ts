// Dot's spoken sentences: audio files made once with `npm run voice`, one folder for each voice. Loads only when the sound is on.
import { sound } from './sound-settings';
import { lineOf } from './mouth';
import { here, onPage, voice } from './util';

const files = import.meta.glob<string>('../assets/voice/*/*.m4a', { query: '?url', import: 'default', eager: true });
const PATIENCE = 2500; // ms: after that the line comes without sound, so the visitor never waits for a slow network

export async function startSpeech(ctx: AudioContext, out: AudioNode, spoken: (until: number) => void) {
  const buffers = new Map<string, Promise<AudioBuffer | null>>();
  // Only when the audio says exactly what is written: after a change in dot.yaml he stays silent until `npm run voice`.
  const load = async (id: string) => {
    if (!(await lineOf(id))) return null;
    if (!buffers.has(id)) buffers.set(id, fetch(files[`../assets/voice/${sound.speech}/${id}.m4a`]!).then((r) => r.arrayBuffer()).then((b) => ctx.decodeAudioData(b)).catch(() => { buffers.delete(id); return null; }));
    return buffers.get(id)!;
  };
  let playing: { s: AudioBufferSourceNode; g: GainNode; id: string; until: number } | null = null;
  const ready = () => { if (ctx.state === 'running') dispatchEvent(new Event('speech-ready')); };
  function hush() { // a new sentence fades the old one out
    if (!playing) return;
    playing.g.gain.setTargetAtTime(0, ctx.currentTime, 0.045);
    playing.s.stop(ctx.currentTime + 0.3);
    playing = null;
    spoken(0);
  }
  addEventListener('sfx', (e) => { if ((e as CustomEvent<{ name: string }>).detail.name === 'hush') hush(); });
  // Cut off in the middle: he says it again when the sound comes back.
  const cut = () => { if (playing && ctx.currentTime < playing.until - 0.3) voice.missed = playing.id; hush(); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) cut(); });
  ctx.addEventListener('statechange', () => { if (ctx.state === 'running') ready(); else cut(); });

  voice.line = async (id) => {
    if (ctx.state !== 'running' && !document.hidden) await Promise.race([ctx.resume(), new Promise((done) => setTimeout(done, 150))]);
    if (ctx.state !== 'running') return null;
    const loading = load(id), buffer = await Promise.race([loading, new Promise<null>((done) => setTimeout(done, PATIENCE, null))]);
    if (!buffer) loading.then((late) => { if (late && voice.missed === id) ready(); });
    if (!buffer || ctx.state !== 'running') return null;
    return { play() {
      hush();
      const start = ctx.currentTime + 0.01, since = performance.now(), late = ctx.outputLatency || ctx.baseLatency || 0; // from here to the ear
      const s = Object.assign(ctx.createBufferSource(), { buffer }), g = ctx.createGain();
      g.gain.value = sound.speechVolume;
      s.connect(g).connect(out);
      s.start(start);
      playing = { s, g, id, until: start + buffer.duration };
      spoken(start + buffer.duration);
      return () => (ctx.state === 'running' ? ctx.currentTime - start - late : (performance.now() - since) / 1000);
    } };
  };

  // The sentences of a place load when the visitor comes near it: his own line and what stands in the middle there.
  const warm = (seat: HTMLElement) => [seat.dataset.dot, seat.dataset.topic, seat.classList.contains('hero-dot') ? 'hero-idle' : ''].forEach((id) => { if (id) load(id); });
  if (document.documentElement.classList.contains('intro')) ['intro-1', 'intro-2', 'hero-1'].forEach(load);
  onPage(() => {
    const near = new IntersectionObserver((all) => all.forEach((e) => { if (e.isIntersecting) warm(e.target as HTMLElement); }), { rootMargin: '70% 0px' });
    const seats = [...document.querySelectorAll<HTMLElement>('.dot-seat')];
    seats.forEach((s) => near.observe(s));
    const topics = new MutationObserver((all) => all.forEach((m) => warm(m.target as HTMLElement)));
    topics.observe(document.body, { subtree: true, attributeFilter: ['data-topic'] });
    here.addEventListener('abort', () => { near.disconnect(); topics.disconnect(); });
    // A question is loaded when the pointer or the focus comes to its button.
    for (const e of ['pointerover', 'focusin', 'pointerdown']) document.querySelector('.ask')?.addEventListener(e, (x) => { const id = (x.target as HTMLElement).dataset.answer; if (id) load(id); });
  });
  ready();
}
