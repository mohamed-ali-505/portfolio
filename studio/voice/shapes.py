"""The shapes of the mouth for a sentence, found by Rhubarb Lip Sync (MIT) from the finished audio and its text. "X0 F4 B25": a shape and when it starts, in hundredths of a second.
   python voice/shapes.py    adds them to every sentence of the chosen voice that has none"""
import json, pathlib, subprocess, sys, tempfile
from concurrent.futures import ThreadPoolExecutor
HERE = pathlib.Path(__file__).parent; FF = str(pathlib.Path.home()/'.claude/tools/video-studio'/'.venv/bin/ffmpeg'); BIN = str(next((pathlib.Path.home()/'.claude/tools/video-studio'/'rhubarb').glob('*/rhubarb')))
def shapes(audio, text):
    with tempfile.TemporaryDirectory() as d:
        wav, words = f'{d}/a.wav', f'{d}/t.txt'; pathlib.Path(words).write_text(text)
        subprocess.run([FF, '-v', 'error', '-i', str(audio), '-ac', '1', '-c:a', 'pcm_s16le', wav], check=True)
        out = subprocess.run([BIN, '-q', '-f', 'json', '-d', words, '--extendedShapes', 'GHX', wav], capture_output=True, check=True, text=True).stdout
    return ' '.join(f"{c['value']}{round(c['start']*100)}" for c in json.loads(out)['mouthCues'])
if __name__ == '__main__':
    from speak import SITE, spoken
    folder = SITE/'src/assets/voice/deep'; book = json.loads((folder/'lines.json').read_text()); todo = [i for i in book if 'mouth' not in book[i]]
    with ThreadPoolExecutor(4) as pool:
        for i, m in zip(todo, pool.map(lambda i: shapes(folder/f'{i}.m4a', spoken(book[i]['text'])), todo)): book[i]['mouth'] = m
    (folder/'lines.json').write_text(json.dumps(book, indent=1, ensure_ascii=False) + '\n'); print(len(todo), 'sentences have their shapes')
