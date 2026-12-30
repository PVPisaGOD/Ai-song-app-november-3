"""Build the video's sound track from the recording, at its original speed.

    python tools/clean_audio.py recording.mp4 --vocals vocals.wav

vocals.wav comes from tools/separate_voice.py. The recording itself is what you hear: the only
change is that the part the separator calls "not voice" is turned down 10 dB while someone speaks.
No time-stretch, EQ, compressor or limiter. Between lines and during the song it is untouched.
"""
import argparse, json, os, subprocess, tempfile
import numpy as np, soundfile as sf
from scipy.signal import stft
from scipy.ndimage import uniform_filter1d

T0, REEL = 0.535, 169.627        # reel start in the recording, reel length
UNDER_SPEECH_DB, HEADROOM_DB = -10, -1
SONG = (105.6, 139.9)            # reel seconds
here = os.path.dirname(os.path.abspath(__file__)); out = os.path.join(here, '..', 'assets')
ap = argparse.ArgumentParser(); ap.add_argument('src'); ap.add_argument('--vocals', required=True); a = ap.parse_args()
raw = tempfile.mktemp('.wav'); subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', a.src, '-vn', '-ac', '2', '-ar', '44100', '-c:a', 'pcm_f32le', raw], check=True)
x, sr = sf.read(raw); os.remove(raw); v, vr = sf.read(a.vocals); assert vr == sr, 'vocals must be 44.1 kHz'
i, n = int(T0*sr), int(REEL*sr); x, v = x[i:i+n], v[i:i+n]; rest = x-v
t = np.arange(len(x)//441+1)/100; talk = np.zeros(len(t), bool)
for c in json.load(open(f'{out}/captions.json')):
    if c['sp'] in 'DVT' and not SONG[0] < c['a'] < SONG[1]: talk |= (t > c['a']-.05) & (t < c['b']+.05)
cut = uniform_filter1d(np.where(talk, 1-10**(UNDER_SPEECH_DB/20), 0.), 12)       # 0.12 s ramps
y = x-rest*np.interp(np.arange(len(x))/sr, t, cut)[:, None]
f = int(.01*sr); y[:f] *= np.linspace(0, 1, f)[:, None]; y[-f:] *= np.linspace(1, 0, f)[:, None]
y *= 10**(HEADROOM_DB/20); sf.write(f'{out}/audio.wav', np.clip(y, -1, 1), sr, subtype='PCM_16')
# mouth envelopes, 60 values per second
m = v.mean(1); hop = sr//60; k = len(m)//hop
spec = np.abs(stft(m, sr, nperseg=1470, noverlap=1470-hop)[2]); fr = np.fft.rfftfreq(1470, 1/sr)
e = uniform_filter1d(spec[(fr > 180) & (fr < 3500)].sum(0)[:k], 3); e = np.clip(e/np.percentile(e, 93), 0, 1)**.8
hi = spec[(fr > 1400) & (fr < 3500)].sum(0)[:k]/(spec[(fr > 180) & (fr < 1400)].sum(0)[:k]+1e-6)
json.dump({'fps': 60, 'open': [round(float(q), 2) for q in e], 'wide': [round(float(min(1, q*1.6)), 2) for q in hi]}, open(f'{out}/mouth.json', 'w'))
g = x*10**(HEADROOM_DB/20); print('match with the untouched recording: %.5f   peak %.2f dBFS' % ((g*y).sum()/np.sqrt((g**2).sum()*(y**2).sum()), 20*np.log10(abs(y).max())))
