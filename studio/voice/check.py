"""Checks spoken takes without ears: the words (Whisper) and numbers for pitch, melody, speed, noise, clicks and silence."""
import pathlib, re, sys, glob, difflib, numpy as np, soundfile as sf, mlx_whisper
from scipy.signal import resample_poly, butter, sosfilt
MODEL = str(pathlib.Path.home()/'.claude/tools/video-studio'/'whisper')
NUM = {'0': 'zero', '15': 'fifteen', '77': 'seventy seven', '80': 'eighty', '100': 'hundred', '200': 'two hundred', '1500': 'fifteen hundred', '17000': 'seventeen thousand', '2022': 'twenty twenty two', '3': 'three', '5': 'five', '7': 'seven', '8': 'eight', '30': 'thirty', '50': 'fifty', '60000': 'sixty thousand', '1700': 'seventeen hundred'}
SAME = {'real': 'reel', 'oh': 'o', 'wee': 'wheee', 'whee': 'wheee', 'we': 'wheee'}  # words that sound the same
def plain(s):
    s = re.sub(r'(?<=\d),(?=\d)', '', s.lower().replace('’', "'")).replace('%', ' percent').replace('+', '')
    s = re.sub(r'\d+', lambda m: ' ' + NUM.get(m[0], m[0]) + ' ', s)
    return [SAME.get(w, w) if w != 'we' or len(s.split()) == 1 else w for w in re.sub(r"[^a-z' ]", ' ', s.replace('-', ' ')).replace("'", '').split()]
def hear(x, r, prompt=None):
    y = resample_poly(x, 16000, r).astype(np.float32)
    o = mlx_whisper.transcribe(y, path_or_hf_repo=MODEL, language='en', word_timestamps=True, condition_on_previous_text=False, temperature=0.0, initial_prompt=prompt)
    return o['text'].strip(), [(w['word'].strip(), float(w['start']), float(w['end'])) for s in o['segments'] for w in s['words']]
def right(said, wanted): return difflib.SequenceMatcher(None, ''.join(plain(wanted)), ''.join(plain(said)), autojunk=False).ratio()
def frames(x, n, hop): return np.lib.stride_tricks.sliding_window_view(x, n)[::hop]
def numbers(x, r):
    f = frames(x, int(.04*r), int(.01*r)); e = 10*np.log10((f**2).mean(1) + 1e-10); top = np.percentile(e, 95); on = e > top - 32
    idx = np.nonzero(on)[0]; a, b = idx[0], idx[-1]
    gaps, run = [], 0
    for v in on[a:b+1]:
        if v: gaps.append(run); run = 0
        else: run += 1
    p = []
    for w in frames(sosfilt(butter(4, 900, fs=r, output='sos'), x), int(.05*r), int(.02*r)):
        if 10*np.log10((w**2).mean() + 1e-10) < top - 18: continue
        w = w - w.mean(); c = np.fft.irfft(np.abs(np.fft.rfft(w, 2*len(w)))**2)[:len(w)]; lo, hi = int(r/320), int(r/65); k = lo + c[lo:hi].argmax()
        if c[k] > .55*c[0]: p.append(r/k)
    p = np.array(p); med = np.median(p); st = 12*np.log2(p/med); st = st[np.abs(st) < 9]
    s = np.abs(np.fft.rfft(x))**2; hz = np.fft.rfftfreq(len(x), 1/r)
    d = np.abs(np.diff(x, 2)); loc = np.sqrt(np.convolve(d*d, np.ones(480)/480, 'same')) + 1e-4
    return dict(pitch=round(float(med)), melody=round(float(np.percentile(st, 90) - np.percentile(st, 10)), 1), start=round(a/100, 2), end=round(len(x)/r - b/100, 2), speech=round((b-a)/100, 2), pause=max(gaps)/100, talk=round((b - a - sum(g for g in gaps if g > 8))/100, 2), floor=round(float(np.percentile(e, 3) - top)), clicks=int((d/loc > 11).sum()), hiss=round(float(10*np.log10(s[hz > 6500].sum()/s.sum()))), peak=round(float(np.abs(x).max()), 2))
if __name__ == '__main__':
    want = sys.argv[1]
    for f in sorted(g for a in sys.argv[2:] for g in glob.glob(a)):
        x, r = sf.read(f); t, _ = hear(x, r); n = numbers(x, r); print(f.split('/')[-1], f'{right(t, want):.2f}', *(f'{k}={v}' for k, v in n.items()), '' if right(t, want) > .985 else t)
