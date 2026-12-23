"""Length, loudness, brightness and attack of every Kenney sound, one line each."""
import subprocess, sys, pathlib, numpy as np
from concurrent.futures import ThreadPoolExecutor
FF = str(pathlib.Path.home()/'.claude/tools/video-studio/.venv/bin/ffmpeg')
def one(f):
    x = np.frombuffer(subprocess.run([FF,'-v','error','-i',str(f),'-ac','1','-ar','44100','-f','f32le','-'],capture_output=True).stdout,np.float32)
    if len(x) < 100: return None
    pk = np.abs(x).max() or 1; on = np.nonzero(np.abs(x) > pk*.03)[0]; y = x[on[0]:on[-1]+1]
    s = np.abs(np.fft.rfft(y))**2; fr = np.fft.rfftfreq(len(y),1/44100)
    return f"{f.parent.parent.name if f.parent.name=='Audio' else f.parent.name}/{f.stem} {len(y)/44100:.2f}s {20*np.log10(pk):.0f}pk {20*np.log10(np.sqrt((y**2).mean())):.0f}rms {(s*fr).sum()/s.sum():.0f}Hz atk{np.abs(y).argmax()/44.1:.0f}ms"
if __name__ == '__main__':
    fs = sorted(pathlib.Path(sys.argv[1]).rglob('*.ogg'))
    with ThreadPoolExecutor(6) as p: print('\n'.join(r for r in p.map(one, fs) if r))
