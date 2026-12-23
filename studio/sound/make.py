"""Makes every sound effect of the site from the Kenney packs (CC0), and the sound track of the film.
   In new-site: ~/.claude/tools/video-studio/.venv-tts/bin/python -I studio/sound/make.py
Trimmed, softened (no sharp highs), and brought to one loudness. The volume of each sound is in src/client/sound-settings.ts."""
import json, pathlib, subprocess, numpy as np
from scipy.signal import butter, sosfilt, resample
HERE = pathlib.Path(__file__).resolve().parent; FF = str(pathlib.Path.home()/'.claude/tools/video-studio'/'.venv/bin/ffmpeg'); PACKS = HERE/'kenney'; SITE = HERE.parent.parent
R = 44100
# name on the site: (pack, file, longest length in seconds, highest sound that stays, in Hz, where it is used)
SOUNDS = {
  'type-1': ('ui-audio', 'click2', .08, 2600, 'wheel, Build: typing'), 'type-2': ('interface-sounds', 'click_005', .06, 2600, 'wheel, Build: typing'), 'type-3': ('interface-sounds', 'back_002', .08, 2600, 'wheel, Build: typing'),
  'click': ('interface-sounds', 'select_002', .06, 2400, 'wheel: the pointer in Build and Test presses a button'),
  'lens': ('rpg-audio', 'cloth2', .3, 2200, 'wheel, Test: the lens comes'), 'catch': ('interface-sounds', 'drop_003', .1, 2400, 'wheel, Test: the bug is caught'),
  'good': ('interface-sounds', 'confirmation_001', .35, 2400, 'wheel: something is finished'),
  'message': ('interface-sounds', 'drop_004', .1, 2000, 'wheel, Automate: a message arrives'), 'link': ('interface-sounds', 'switch_002', .13, 2200, 'wheel, Automate: the parts connect'),
  'bar': ('impact-sounds', 'impactGlass_medium_002', .25, 2000, 'wheel, Analyze: the bars rise, higher and higher'), 'line': ('casino-audio', 'card-slide-8', .3, 2200, 'wheel, Analyze: the line is drawn'),
  'apart': ('rpg-audio', 'cloth1', .45, 1800, 'every project: the pieces come apart'),
  'fall-support-agent': ('interface-sounds', 'drop_002', .1, 2400, 'Arabic Support Agent: the pieces fall into place'),
  'fall-customer-retention': ('casino-audio', 'card-place-1', .14, 2400, 'Customer Retention: the pieces fall into place'),
  'fall-no-show-prediction': ('impact-sounds', 'impactGeneric_light_001', .1, 2400, 'No-Show Prediction: the pieces fall into place'),
  'fall-sd-arch': ('casino-audio', 'die-throw-4', .14, 2400, 'SD-ARCH: the pieces fall into place'),
  'fall-clinic-platform': ('impact-sounds', 'impactGlass_medium_001', .2, 2200, 'Clinic Platform: the pieces fall into place'),
  'fall-re-electro': ('impact-sounds', 'impactMetal_medium_002', .1, 1800, 'Re-Electro: the pieces fall into place'),
  'fall-sales-analysis': ('rpg-audio', 'bookPlace1', .15, 2200, 'Sales Analysis: the pieces fall into place'),
  'fall-hr-analytics': ('impact-sounds', 'footstep_carpet_001', .1, 2200, 'HR Analytics: the pieces fall into place'),
  'fall-layoffs-analysis': ('impact-sounds', 'impactPlate_light_000', .12, 2000, 'Layoffs Analysis: the pieces fall into place'),
}
FILM = {  # only for the film
  'air': ('rpg-audio', 'cloth1', .6, 1500), 'cloth': ('rpg-audio', 'cloth3', .5, 1600), 'card': ('casino-audio', 'card-slide-3', .55, 2200), 'place': ('casino-audio', 'card-place-1', .14, 2200), 'tap': ('impact-sounds', 'footstep_carpet_000', .1, 1800),
  'soft': ('impact-sounds', 'impactSoft_medium_001', .3, 1500), 'wood': ('rpg-audio', 'bookPlace2', .2, 1800), 'flip': ('rpg-audio', 'bookFlip1', .4, 2600), 'pick': ('interface-sounds', 'drop_004', .1, 2000), 'chime': ('impact-sounds', 'impactGlass_medium_002', .3, 1800),
  'dot': ('impact-sounds', 'impactGeneric_light_002', .1, 2600), 'glasses': ('ui-audio', 'click2', .08, 2400), 'slide': ('casino-audio', 'card-slide-8', .35, 2000),
}
def load(pack, name, longest, high, *_):
    f = next(PACKS.glob(f'{pack}/**/{name}.ogg'))
    x = np.frombuffer(subprocess.run([FF, '-v', 'error', '-i', str(f), '-ac', '1', '-ar', str(R), '-f', 'f32le', '-'], capture_output=True, check=True).stdout, np.float32).astype(float)
    x = x[np.nonzero(np.abs(x) > np.abs(x).max()*.03)[0][0]:][:int(longest*R)]
    x = sosfilt(butter(2, [90, high], 'band', fs=R, output='sos'), np.r_[x, np.zeros(R//50)])
    n = min(len(x)//4, int(.06*R)); x[:40] *= np.linspace(0, 1, 40); x[-n:] *= np.cos(np.linspace(0, np.pi/2, n))**2
    return even(x)
def loud(x):  # the loudest 50 ms
    w = min(len(x), R//20); return 10*np.log10(np.convolve(x*x, np.ones(w)/w, 'valid').max() + 1e-12)
def even(x):  # one loudness: -20 dB, and no peak above -5 dB
    x = x*10**((-20 - loud(x))/20); p = np.abs(x).max(); return x*min(1, .56/p)
def save(x, to, rate):
    subprocess.run([FF, '-y', '-v', 'error', '-f', 'f32le', '-ar', str(R), '-ac', '1', '-i', '-', '-c:a', 'aac', '-b:a', rate, '-movflags', '+faststart', '-map_metadata', '-1', str(to)], input=x.astype(np.float32).tobytes(), check=True)
def bright(x): s = np.abs(np.fft.rfft(x))**2; return (s*np.fft.rfftfreq(len(x), 1/R)).sum()/s.sum()

out = SITE/'src/assets/sound'; rows = []
for name, spec in SOUNDS.items():
    x = load(*spec); save(np.r_[x, np.zeros(R//50)], out/f'{name}.m4a', '56k')
    rows.append({'name': name, 'pack': spec[0], 'file': spec[1], 'seconds': round(len(x)/R, 2), 'loudness': round(loud(x), 1), 'brightness': round(bright(x)), 'where': spec[4]})

# --- the film: every sound sits on a movement of film/src/film.js --------------------------------------------
track = np.zeros(int(44.05*R)); kit = {k: load(*v) for k, v in FILM.items()}; rnd = np.random.default_rng(7); cues = []
def at(t, name, db, note=0, why=''):
    x = kit[name]; x = resample(x, int(len(x)/2**(note/12))) if note else x
    i = int(t*R); x = x[:len(track)-i]; track[i:i+len(x)] += x*10**(db/20)
    if why: cues.append((round(t, 2), name, why))
PART, NEAR = 6.4, 2.5
for i in range(6):
    if i: at(i*PART - .28, 'air', -11, -3, 'the light goes down and the next project comes')
    at(i*PART + NEAR - .02, 'soft', -9, -2, 'cut from close to wide')
    at(i*PART + NEAR + .4, 'tap', -14, 3, 'the words appear')
def u(i, s): return i*PART + NEAR + s
at(u(0, .75), 'card', -9, 0, 'Mona rises'); [at(u(0, 1.25 + k*.2), 'place', -15 + k, -k, 'a row makes room' if not k else '') for k in range(5)]; at(u(0, 2.6), 'wood', -6, 0, 'Mona is first')
at(u(1, .95), 'cloth', -8, 2, 'the card lifts'); at(u(1, 1.45), 'flip', -11, -4, 'it turns'); at(u(1, 2.35), 'pick', -8, -3, 'it shows: may not come')
at(u(2, .85), 'slide', -10, 0, 'one card comes out of the wall'); at(u(2, 1.5), 'cloth', -12, 4); at(u(2, 2.45), 'chime', -10, -2, 'it is found')
at(u(3, .8), 'cloth', -11, 0, 'the last block comes down'); at(u(3, 2.33), 'wood', -5, -2, 'it lands'); at(u(3, 2.42), 'tap', -13, -3)
at(u(4, .75), 'card', -8, -3, 'the discount slides out from the phone'); at(u(4, 2.4), 'place', -8, -2, 'it stops')
at(u(5, .7), 'slide', -12, -5, 'the bar rises'); [at(u(5, .95 + k*.21), 'chime', -17 + k*.9, [0, 2, 4, 7, 9, 12, 14][k] - 7, 'higher and higher' if not k else '') for k in range(7)]
at(38.0, 'air', -9, 2, 'the bar falls apart into dots')
for k in range(54):  # denser and higher until they are Dot
    p = (k + rnd.random())/54; at(38.15 + 1.6*p**.75, 'dot', -26 + 9*p + rnd.uniform(-3, 0), [0, 2, 4, 7, 9][k % 5] + 10*p - 5 + rnd.uniform(-.2, .2), 'the dots gather' if not k else '')
at(39.85, 'soft', -8, 3, 'Dot is there'); at(40.35, 'glasses', -8, 0, 'the sunglasses land'); at(40.41, 'glasses', -13, 5); at(40.1, 'tap', -14, 3)
track = np.tanh(track*1.15)/1.15; track[-R//2:] *= np.linspace(1, 0, R//2)
save(track, out/'film.m4a', '64k')
back = np.frombuffer(subprocess.run([FF, '-v', 'error', '-i', str(out/'film.m4a'), '-f', 'f32le', '-ac', '1', '-ar', str(R), '-'], capture_output=True).stdout, np.float32)
quiet = max(np.diff([c[0] for c in sorted(cues)]))
json.dump({'sounds': rows, 'film': sorted(cues), 'film-files': {k: v[:2] for k, v in FILM.items()}}, open(pathlib.Path(__file__).with_name('list.json'), 'w'), indent=1)
print(f'film {len(back)/R:.2f}s, peak {20*np.log10(np.abs(back).max()):.1f} dB, loudest {loud(back):.1f} dB, longest pause {quiet:.1f}s')
for r in rows: print(r['name'], r['seconds'], r['loudness'], r['brightness'], (out/f"{r['name']}.m4a").stat().st_size)
print('all', sum(f.stat().st_size for f in out.glob('*.m4a')), 'film', (out/'film.m4a').stat().st_size)
