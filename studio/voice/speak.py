"""Dot's spoken sentences. Reads every sentence of the site, speaks the new and changed ones in the voice of the site, checks them, finds the shapes of the mouth, and puts them into the site.
   npm run voice              in new-site: only what is new or changed
   npm run voice -- hero-1    these sentences once more, with fresh takes
Local only: Qwen3-TTS (Base, with one designed sample for each voice) and Whisper for the check."""
import difflib, json, pathlib, re, subprocess, sys, time, yaml, numpy as np, soundfile as sf, mlx.core as mx
from scipy.signal import butter, sosfiltfilt
from check import hear, numbers, plain, right
from design import TEXT
from shapes import shapes
HERE = pathlib.Path(__file__).parent; SITE = HERE.resolve().parent.parent; FF = str(pathlib.Path.home()/'.claude/tools/video-studio'/'.venv/bin/ffmpeg')
VOICES = ['deep']; TAKES, MOST = 4, 12
# How a word is spoken when the letters are not enough.
SAY = {'1,500': 'fifteen hundred', '17,000': 'Seventeen thousand', '2022': 'Twenty twenty-two', '77': 'seventy-seven', '80': 'eighty', '200': 'Two hundred', 'Wheee.': 'Wheee!', 'tips in data.': 'tips, in data.'}

def lines():
    out = {k: v for k, v in yaml.safe_load((SITE/'src/content/dot.yaml').read_text()).items()}
    for f in sorted((SITE/'src/content/projects').glob('*.md')):
        head = yaml.safe_load(f.read_text().split('---')[1])
        if head.get('dot'): out[f'project-{f.stem}'] = head['dot']
        for i, t in enumerate(head.get('comments', [])): out[f'say-{f.stem}-{i}'] = t
    for i, s in enumerate(yaml.safe_load((SITE/'src/content/site.yaml').read_text())['atWork']['stops']):
        if s.get('dot'): out[f'stop-{i}'] = s['dot']
    return out
def spoken(t):
    for a, b in SAY.items(): t = re.sub(rf'(?<![\w,]){re.escape(a)}(?![\w])' if a[-1] != '.' else re.escape(a), b, t)
    return t
def clean(x, r):  # no rumble, one loudness, soft edges
    n = numbers(x, r); a = max(0, int((n['start'] - .05)*r)); b = min(len(x), int(len(x) - (n['end'] - .14)*r)); x = sosfiltfilt(butter(2, 65, 'high', fs=r, output='sos'), x)[a:b]
    f = np.lib.stride_tricks.sliding_window_view(x, int(.05*r))[::int(.025*r)]; e = (f**2).mean(1); e = e[e > e.max()*.01]
    x = x*(10**(-21/20)/np.sqrt(e.mean())); x = np.where(np.abs(x) > .7, np.sign(x)*(.7 + .25*np.tanh((np.abs(x) - .7)/.25)), x)
    k = int(.03*r); x[:k] *= np.linspace(0, 1, k); x[-3*k:] *= np.linspace(1, 0, 3*k); return x
def times(text, heard, x, r):
    """When each word of the sentence on the screen starts. Found with the letters Whisper heard, then moved out of the silence before it."""
    letters, at = [], []
    for w, a, b in heard:
        c = ''.join(plain(w)); letters += c; at += [a + (b - a)*i/max(1, len(c)) for i in range(len(c))]
    words = text.split(); mine, first = [], []
    for w in words: first.append(len(mine)); mine += ''.join(plain(w))
    where = {}
    for a, b, n in difflib.SequenceMatcher(None, mine, letters, autojunk=False).get_matching_blocks():
        for i in range(n): where[a + i] = at[b + i]
    known = sorted(where); t = np.interp(first, known, [where[k] for k in known]) if known else np.linspace(0, len(x)/r, len(words))
    e = np.array([np.sqrt((x[i:i + r//50]**2).mean()) for i in range(0, len(x) - r//50, r//100)]); on = e > np.percentile(e, 95)*.06; out = []
    for v in t:
        i = min(len(on) - 1, int(v*100)); j = i
        while j < len(on) - 1 and not on[j] and j < i + 80: j += 1
        out.append(round(max(j/100, out[-1] + .05 if out else 0), 2))
    return out

def main():
    from mlx_audio.tts.utils import load_model
    wanted = lines(); again = [a for a in sys.argv[1:] if a in wanted]; model = None
    for v in VOICES:
        folder = SITE/f'src/assets/voice/{v}'; folder.mkdir(parents=True, exist_ok=True); book = folder/'lines.json'
        have = json.loads(book.read_text()) if book.exists() else {}
        for gone in set(have) - set(wanted): have.pop(gone); (folder/f'{gone}.m4a').unlink(missing_ok=True)
        todo = [i for i in wanted if i in again or have.get(i, {}).get('text') != wanted[i]]
        if not todo: print(v, 'nothing new'); continue
        ref, rr = sf.read(HERE/f'refs/{v}.wav'); base = numbers(ref, rr); pace = len(''.join(plain(TEXT)))/base['talk']
        for i in todo:
            if not model: # the end of the sample is enough to decode the new sentence behind it: twice as fast
                model = load_model('mlx-community/Qwen3-TTS-12Hz-1.7B-Base-8bit'); decode = model._decode_icl_generated_codes; model._decode_icl_generated_codes = lambda codes, ref: decode(codes, ref[:, :, -24:])
            text, good, k, t0 = spoken(wanted[i]), [], 0, time.time(); fresh = int(t0) if i in again else 0
            while k < TAKES or (not good and k < MOST):
              mx.random.seed(1000*k + len(text) + fresh); r = model.sample_rate
              for p in model.batch_generate([text]*TAKES, ref_audio=str(HERE/f'refs/{v}.wav'), ref_text=TEXT, lang_code='english', max_tokens=int(40 + len(text)*2.4)):
                k += 1; x = np.array(p.audio).astype(float)
                if len(x) < r*.3: continue
                try: x = clean(x, r); n = numbers(x, r)
                except (ValueError, IndexError): continue
                said, heard = hear(x, r, 'Dot.' if 'Dot' in text else None); ok = right(said, text); speed = len(''.join(plain(text)))/n['talk']; off = abs(12*np.log2(n['pitch']/base['pitch']))
                short = len(plain(text)) < 3
                bad = [w for w, b in {'words': ok < (.5 if short else .985), 'noise': n['floor'] > -38, 'clicks': n['clicks'] > 1, 'pause': n['pause'] > 1.3, 'speed': not short and not .62 < speed/pace < 1.5, 'pitch': off > (6 if short else 3.5)}.items() if b]
                cost = 20*(1 - ok) + off*.5 + 3*abs(np.log(speed/pace))*(not short) + n['clicks']*.8 + max(0, n['pause'] - .8)*2 + max(0, 5 - n['melody'])*.4
                if not bad: good.append((cost, k, x, heard, n))
                else: print(f'   {v} {i} take {k} thrown away: {", ".join(bad)} "{said}"', flush=True)
            mx.clear_cache()  # the Mac needs its memory
            if not good: print(f'!! {v} {i}: no good take', flush=True); continue
            cost, best, x, heard, n = min(good, key=lambda g: g[0])
            subprocess.run([FF, '-y', '-v', 'error', '-f', 'f32le', '-ar', str(r), '-ac', '1', '-i', '-', '-c:a', 'aac', '-b:a', '48k', '-movflags', '+faststart', '-map_metadata', '-1', str(folder/f'{i}.m4a')], input=x.astype(np.float32).tobytes(), check=True)
            have[i] = {'text': wanted[i], 'at': times(wanted[i], heard, x, r), 'length': round(len(x)/r, 2), 'mouth': shapes(folder/f'{i}.m4a', text)}
            book.write_text(json.dumps(dict(sorted(have.items())), indent=1, ensure_ascii=False) + '\n')
            print(f'{v} {i} take {best} of {len(good)} good, {n["speech"]:.1f}s, pitch {n["pitch"]}, melody {n["melody"]}, {time.time() - t0:.0f}s', flush=True)
if __name__ == '__main__': main()
