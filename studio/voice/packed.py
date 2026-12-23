"""Listen to the files that go in the site: does each one say its own sentence?
   python packed.py deep            all
   ONLY=say-s python packed.py deep   only the names that begin like this"""
import json, os, pathlib, subprocess, sys
import numpy as np
from check import hear, plain
FF = str(pathlib.Path.home()/'.claude/tools/video-studio'/'.venv/bin/ffmpeg'); V = pathlib.Path(__file__).resolve().parents[2]/'src/assets/voice'; bad = 0
for v in sys.argv[1:]:
    for i, l in json.loads((V/v/'lines.json').read_text()).items():
        if not i.startswith(tuple(os.environ.get('ONLY', '').split(','))): continue
        x = np.frombuffer(subprocess.run([FF, '-v', 'error', '-i', str(V/v/f'{i}.m4a'), '-ac', '1', '-ar', '24000', '-f', 'f32le', '-'], capture_output=True, check=True).stdout, np.float32)
        said = hear(x, 24000)[0]
        if plain(said) != plain(l['text']) or np.abs(x).max() > 1 or abs(len(x)/24000 - l['length']) > .15: bad += 1; print(v, i, repr(said), '| wanted', repr(l['text']), round(len(x)/24000, 2), l['length'])
print('checked', sys.argv[1:], 'different', bad)
