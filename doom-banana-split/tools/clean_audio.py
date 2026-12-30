"""Clean the reel's audio, then speed it up 1.2x without changing pitch.

    python tools/clean_audio.py recording.mp4 [--vocals vocals.wav]

The voices in the recording are mono (identical in L and R). The ambience and
music under them are stereo. So side = (L-R)/2 contains only background, and its
spectrum says how much background sits under the voice in mid = (L+R)/2. A Wiener
mask subtracts that estimate. Pass --vocals to use the voice track from
tools/separate_voice.py (or Demucs) in place of the mask.
"""
import argparse, json, os, subprocess, tempfile
import numpy as np, soundfile as sf
from scipy.signal import stft, istft
from scipy.ndimage import uniform_filter, maximum_filter1d, uniform_filter1d

T0, REEL, SPEED = 0.535, 169.627, 1.2   # reel start in the recording, reel length, speed-up
SONG = (105.6, 139.9)                    # reel seconds: music is the point here, leave it in
here = os.path.dirname(os.path.abspath(__file__)); out = os.path.join(here, '..', 'assets')
ap = argparse.ArgumentParser(); ap.add_argument('src'); ap.add_argument('--vocals'); a = ap.parse_args()
tmp = tempfile.mkdtemp(); raw = f'{tmp}/raw.wav'
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', a.src, '-vn', '-ac', '2', '-ar', '44100', '-c:a', 'pcm_f32le', raw], check=True)
x, sr = sf.read(raw); x = x[int(T0*sr):int((T0+REEL)*sr)]
caps = json.load(open(f'{out}/captions.json'))
N, H = 2048, 512
S = lambda s: stft(s, sr, nperseg=N, noverlap=N-H)[2]
M, D = S(x.mean(1)), S((x[:, 0]-x[:, 1])/2)
t = np.arange(M.shape[1])*H/sr
talk = np.zeros(len(t), bool)
for c in caps:
    if c['sp'] in 'DVTB': talk |= (t > c['a']-.12) & (t < c['b']+.12)
song = (t > SONG[0]) & (t < SONG[1])
PM, PD = np.abs(M)**2, np.abs(D)**2
gap = ~talk & ~song & (PD.sum(0) > 1e-7)
ratio = uniform_filter1d(np.median(PM[:, gap]/(PD[:, gap]+1e-10), axis=1), 9)   # bed: mid power per unit side power
ratio = np.clip(ratio, .3, 60)[:, None]
if a.vocals:
    v, vr = sf.read(a.vocals); assert vr == sr, 'vocals must be 44.1 kHz'; v = v if v.ndim == 1 else v.mean(1); v = v[int(T0*sr):]   # same trim as the recording
    voice = np.zeros(len(x)); n = min(len(v), len(x)); voice[:n] = v[:n]
else:
    bed = ratio*uniform_filter(PD, (5, 7))
    # stationary floor, tracked with a slow minimum so mono hiss goes as well
    floor = -maximum_filter1d(-uniform_filter1d(PM, 9, axis=1), int(1.6*sr/H), axis=1)*1.6
    G = np.clip(1-1.5*np.maximum(bed, floor)/(uniform_filter(PM, (3, 3))+1e-12), 0, 1)**.7
    G = np.maximum(uniform_filter(G, (3, 3)), .06)
    voice = istft(G*M, sr, nperseg=N, noverlap=N-H)[1][:len(x)]
    voice = np.pad(voice, (0, len(x)-len(voice)))
rest = x-voice[:, None]
# background level under speech / between lines; untouched during the song. A real stem split is clean
# enough to duck harder, and to leave the ape noises (which are not speech, so land in the rest) alone.
under, between = (-20, -5) if a.vocals else (-14, -7)
g = np.where(talk, 10**(under/20), 10**(between/20)); g[song] = 1
if a.vocals:
    for c in caps:
        if c['sp'] == 'B': g[(t > c['a']-.05) & (t < c['b']+.05)] = 1
g = uniform_filter1d(uniform_filter1d(g, 15), 15)
y = voice[:, None]+rest*np.interp(np.arange(len(x))/sr, t, g)[:, None]
f = int(.02*sr); y[:f] *= np.linspace(0, 1, f)[:, None]; y[-f:] *= np.linspace(1, 0, f)[:, None]
sf.write(f'{tmp}/mix.wav', y, sr, subtype='FLOAT')
chain = ('highpass=f=65,equalizer=f=300:t=q:w=1:g=-1.5,equalizer=f=3200:t=q:w=1:g=2,deesser=i=0.25,'
         'acompressor=threshold=-20dB:ratio=2.2:attack=8:release=140:makeup=1.6,'
         f'rubberband=tempo={SPEED}:transients=mixed:pitchq=quality')
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f'{tmp}/mix.wav', '-af', chain, '-ar', '48000', '-c:a', 'pcm_f32le', f'{tmp}/fast.wav'], check=True)
r = subprocess.run(['ffmpeg', '-hide_banner', '-i', f'{tmp}/fast.wav', '-af', 'loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json', '-f', 'null', '-'], capture_output=True, text=True).stderr
j = json.loads(r[r.rindex('{'):])
ln = (f"loudnorm=I=-14:TP=-1.5:LRA=11:linear=true:measured_I={j['input_i']}:measured_TP={j['input_tp']}:"
      f"measured_LRA={j['input_lra']}:measured_thresh={j['input_thresh']}:offset={j['target_offset']}")
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f'{tmp}/fast.wav', '-af', ln, '-ar', '48000', '-c:a', 'pcm_s16le', f'{out}/audio.wav'], check=True)
# mouth envelopes, 60 values per second of reel time
hop = sr//60; k = len(voice)//hop
spec = np.abs(stft(voice, sr, nperseg=1470, noverlap=1470-hop)[2]); fr = np.fft.rfftfreq(1470, 1/sr)
e = spec[(fr > 180) & (fr < 3500)].sum(0)[:k]; e = uniform_filter1d(e, 3); e = np.clip(e/np.percentile(e, 93), 0, 1)**.8
hi = spec[(fr > 1400) & (fr < 3500)].sum(0)[:k]/(spec[(fr > 180) & (fr < 1400)].sum(0)[:k]+1e-6)
json.dump({'fps': 60, 'open': [round(float(v), 2) for v in e], 'wide': [round(float(min(1, v*1.6)), 2) for v in hi]}, open(f'{out}/mouth.json', 'w'))
def B(s, m):
    k = np.repeat(m, H); n = min(len(k), len(s)); return 20*np.log10(np.sqrt(np.mean(s[:n][k[:n]]**2))+1e-9)
quiet = ~talk & ~song
print('gap level  before %.1f dB -> after %.1f dB' % (B(x.mean(1), quiet), B(y.mean(1), quiet)))
print('stereo background under speech: before %.1f dB -> after %.1f dB' % (B((x[:, 0]-x[:, 1])/2, talk), B((y[:, 0]-y[:, 1])/2, talk)))
print('talk level before %.1f dB -> after %.1f dB' % (B(x.mean(1), talk), B(y.mean(1), talk)))
