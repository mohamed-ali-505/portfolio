"""Step 1: three voices of one character, each described in words. Several samples of each; the best one becomes the reference."""
import sys, pathlib, time, numpy as np, soundfile as sf, mlx.core as mx
from mlx_audio.tts.utils import load_model
HERE = pathlib.Path(__file__).parent; OUT = HERE/'work/design'; OUT.mkdir(parents=True, exist_ok=True)
TEXT = "Hi. I'm Dot. He built the model, the app around it, and me. I mostly wear sunglasses, and look round. It's a living."
SAME = "Close to the microphone in a quiet room, like talking to one friend. Natural pauses. Conversational, never an announcer, never a cartoon, not a child. American English."
VOICES = {
  'easy': "A young man in his late twenties with a warm, relaxed, slightly low voice. Dry, understated humour, a small smile in the voice. Unhurried and at ease. " + SAME,
  'deep': "A young man around thirty with a low, soft, velvety baritone voice. Deadpan and calm, a little amused, speaks quietly and slowly, a slight smile. " + SAME,
  'bright': "A young man in his mid twenties with a clear, friendly, medium-low voice, slightly husky. Playful dry wit, light and lively, a grin he tries to hide. Quick but relaxed. " + SAME,
}
if __name__ == '__main__':
    m = load_model('mlx-community/Qwen3-TTS-12Hz-1.7B-VoiceDesign-8bit')
    for name, how in VOICES.items():
        for k in range(int(sys.argv[1])):
            mx.random.seed(100*k + 7); t = time.time()
            x = np.concatenate([np.array(r.audio) for r in m.generate(TEXT, instruct=how, lang_code='english')])
            sf.write(OUT/f'{name}-{k}.wav', x, m.sample_rate); print(name, k, f'{len(x)/m.sample_rate:.1f}s in {time.time()-t:.0f}s', flush=True)
