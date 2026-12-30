"""Split voices from everything else (UVR MDX-Net "Voc FT" model, runs on the CPU).

    pip install onnxruntime numpy scipy soundfile
    python tools/separate_voice.py recording.mp4 vocals.wav
"""
import os, subprocess, sys, tempfile, urllib.request
import numpy as np, onnxruntime as ort, soundfile as sf
from scipy.signal import get_window
URL = 'https://github.com/TRvlvr/model_repo/releases/download/all_public_uvr_models/UVR-MDX-NET-Voc_FT.onnx'
src, out = sys.argv[1:3]; model = os.environ.get('MODEL', os.path.join(tempfile.gettempdir(), 'UVR-MDX-NET-Voc_FT.onnx'))
if not os.path.exists(model): print('downloading model (67 MB)'); urllib.request.urlretrieve(URL, model)
SR, N, H, F, T = 44100, 7680, 1024, 3072, 256; W = get_window('hann', N).astype(np.float32); L = H*(T-1); TRIM = N//2; GEN = L-2*TRIM
raw = tempfile.mktemp('.wav'); subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', src, '-vn', '-ac', '2', '-ar', str(SR), '-c:a', 'pcm_f32le', raw], check=True)
x = sf.read(raw, dtype='float32')[0].T; n = x.shape[1]; os.remove(raw)
opt = ort.SessionOptions(); opt.intra_op_num_threads = int(os.environ.get('THREADS', 0)); net = ort.InferenceSession(model, opt, providers=['CPUExecutionProvider'])
IX = np.arange(N)[None]+H*np.arange(T)[:, None]; norm = np.zeros(L+N); np.add.at(norm, IX, (W**2)[None].repeat(T, 0))
def fwd(c): p = np.pad(c, ((0, 0), (N//2, N//2)), 'reflect'); return np.fft.rfft(p[:, IX]*W, axis=-1).transpose(0, 2, 1)
def inv(Z): f = np.fft.irfft(Z.transpose(0, 2, 1), n=N, axis=-1)*W; y = np.zeros((2, L+N)); [np.add.at(y[c], IX, f[c]) for c in (0, 1)]; return (y/np.maximum(norm, 1e-8))[:, N//2:N//2+L]
def run(c):
    Z = fwd(c)[:, :F]; Z[:, :3] = 0; q = np.stack([Z[0].real, Z[0].imag, Z[1].real, Z[1].imag])[None].astype(np.float32)
    o = (net.run(None, {'input': q})[0][0]-net.run(None, {'input': -q})[0][0])/2   # average with the inverted signal: less model noise
    R = np.zeros((2, N//2+1, T), complex); R[0, :F] = o[0]+1j*o[1]; R[1, :F] = o[2]+1j*o[3]; return inv(R)*1.021
acc = np.zeros((2, n+2*L)); wt = np.zeros(n+2*L); hop = GEN//2; p = np.pad(x, ((0, 0), (L, L))); fade = np.hanning(GEN+2)[1:-1]; st = list(range(L-GEN, n+L, hop))
for i, s in enumerate(st):   # half-overlapped blocks, cross-faded
    y = run(p[:, s-TRIM:s-TRIM+L] if s-TRIM+L <= p.shape[1] else np.pad(p[:, s-TRIM:], ((0, 0), (0, s-TRIM+L-p.shape[1]))))[:, TRIM:TRIM+GEN]
    e = min(s+GEN, acc.shape[1]); acc[:, s:e] += (y*fade)[:, :e-s]; wt[s:e] += fade[:e-s]; print(f'\r{i+1}/{len(st)}', end='', flush=True)
sf.write(out, (acc/np.maximum(wt, 1e-6))[:, L:L+n].T, SR, subtype='FLOAT'); print('\nsaved', out)
