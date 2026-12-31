"""Everything you hear, synthesised from scratch: voices, music, effects. Also writes captions and lip sync.
    python tools/make_sound.py"""
import json, os, re
import numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt, lfilter, fftconvolve
from scipy.ndimage import uniform_filter1d
SR, END = 44100, 53.0; N = int(SR*END); rs = np.random.RandomState(4); out = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets')
LINES = [('M', 4.5, 6.2, 'My party is|at midnight!'), ('M', 6.45, 8.2, 'Who turned off|the LIGHT?!'), ('P', 8.7, 10.3, "The lamp's dead,|my lord."), ('P', 10.6, 12.4, "But there's one more|light out here..."),
 ('G', 15.0, 16.9, 'Did somebody|say... light?'), ('M', 17.3, 19.1, 'Lend me your lure,|Admiral!'), ('M', 19.4, 20.8, 'Name your price!'), ('G', 21.5, 22.7, 'Ice cream.'), ('G', 23.2, 24.8, 'Taller than ME.'),
 ('P', 26.2, 28.0, 'Twelve scoops.|No problem!'), ('P', 30.6, 32.4, 'Steady...|steady...'), ('O', 34.7, 36.2, 'Hmm. Windy.'), ('M', 38.5, 40.3, 'My beautiful|SUNDAE!'), ('G', 43.3, 44.8, '...Delicious.'), ('M', 46.0, 48.6, 'Best. Party.|EVER!')]
VOICE = dict(M=(225, 1.22, .25), P=(142, 1.0, .12), G=(74, .72, .5), O=(58, .62, .7)); VOW = dict(a=(750, 1250), e=(520, 1850), i=(330, 2250), o=(480, 900), u=(350, 800), y=(330, 2100))
voice = np.zeros(N); wide = np.full(int(END*60)+1, .4); caps = []; mix = np.zeros((N, 2))
def bp(x, f, bw): r = np.exp(-np.pi*bw/SR); th = 2*np.pi*f/SR; return lfilter([1-r], [1, -2*r*np.cos(th), r*r], x)
def syl(f0, f1, d, F, k, rough, bend):
    n = int(d*SR); t = np.arange(n)/SR; f = np.linspace(f0, f1, n)*(1+.012*np.sin(2*np.pi*5.5*t)+rough*.05*uniform_filter1d(rs.randn(n), 300)*17); ph = np.cumsum(f)/SR
    g = 2*(ph % 1)-1; g = np.diff(g, prepend=0)*.0+g; g = lfilter([1], [1, -.9], g*.12)+rs.randn(n)*.03*(1+rough*2)
    if rough > .4: g *= 1+.5*np.sign(np.sin(np.pi*ph*1.0))*rough
    y = bp(g, F[0]*k, 90)*1.0+bp(g, F[1]*k, 130)*.7+bp(g, 2600*k, 220)*.25; e = np.minimum(1, t/.022)*np.minimum(1, (d-t)/.05).clip(0); return y*e
for sp, a, b, text in LINES:
    f0, k, rough = VOICE[sp]; L = [l.split() for l in text.split('|')]; W = [w for l in L for w in l]; sy = [max(1, len(re.findall(r'[aeiouy]+', w.lower().rstrip('e.!?,')))) for w in W]; pause = [.8 if w.endswith(('...', '.')) else .3 if w.endswith((',', '!')) else 0 for w in W]; u = (b-a)/(sum(sy)+sum(pause[:-1])+1e-9); t = a; ts = []; seg = np.zeros(N)
    for i, w in enumerate(W):
        ts.append(round(t, 3)); loud = 1.35 if w.strip('?!.').isupper() and len(w) > 2 else 1; vs = re.findall(r'[aeiouy]+', w.lower()) or ['a']
        for j in range(sy[i]):
            F = VOW[vs[min(j, len(vs)-1)][0]]; up = 1+.12*np.sin(i*1.9+j)+(.25 if w.endswith('?') or loud > 1 else 0)-.10*i/len(W); d = u*.93; x = syl(f0*up*1.06, f0*up*(1.12 if w.endswith('?') else .94), d, F, k, rough, 0); s = int(t*SR); x = x*loud
            c = rs.randn(int(.018*SR))*np.hanning(int(.018*SR)); seg[s:s+len(c)] += .02*c; seg[s:s+len(x)] += x; wide[int(t*60):int((t+d)*60)] = np.clip((F[1]-800)/1450, 0, 1); t += u
        t += pause[i]*u if i < len(W)-1 else 0
    voice += seg*(.17/np.sqrt((seg[int(a*SR):int(b*SR)]**2).mean())); it = iter(ts); caps.append(dict(sp=sp, a=round(a-.05, 3), b=round(b+.15, 3), lines=[[[w, next(it)] for w in l] for l in L]))
hop = SR//60; e = np.sqrt(np.maximum(0, uniform_filter1d(voice**2, int(.03*SR)))[::hop]); e = np.clip(e/np.percentile(e[e > .02], 88), 0, 1)
json.dump(caps, open(f'{out}/captions.json', 'w')); json.dump(dict(fps=60, open=[round(float(x), 2) for x in e], wide=[round(float(x), 2) for x in wide]), open(f'{out}/mouth.json', 'w'))
def put(x, t, g=1, pan=0):
    s = int(t*SR); x = x[:max(0, N-s)]; mix[s:s+len(x), 0] += x*g*np.sqrt((1-pan)/2)*1.41; mix[s:s+len(x), 1] += x*g*np.sqrt((1+pan)/2)*1.41
def note(m, d, kind):
    f = 440*2**((m-69)/12); t = np.arange(int(d*SR))/SR
    if kind == 'box': return (np.sin(2*np.pi*f*t)+.4*np.sin(2*np.pi*f*3.01*t)*np.exp(-t*9)+.2*np.sin(2*np.pi*f*5.4*t)*np.exp(-t*16))*np.exp(-t*3.2)*np.minimum(1, t/.003)
    if kind == 'bass': return (np.sin(2*np.pi*f*t)+.35*np.sin(4*np.pi*f*t))*np.exp(-t*3.5)*np.minimum(1, t/.008)
    return sum(np.sin(2*np.pi*f*h*t+h)/h**1.6 for h in range(1, 7))*np.minimum(1, t/.18)*np.minimum(1, (d-t)/.3).clip(0)
# an original waltz: minor while the lamp is out, major for the party
def waltz(t0, t1, beat, prog, seed, g, lead=1):
    r = np.random.RandomState(seed); t = t0; i = 0; last = 76
    while t < t1-.1:
        root, q = prog[(i//3) % len(prog)]; ch = [root, root+q, root+7]
        if i % 3 == 0: put(note(root-12, 1.1, 'bass'), t, .30*g); put(note(root+12, beat*3, 'pad'), t, .035*g, -.3); put(note(root+12+q, beat*3, 'pad'), t, .03*g, .3)
        else:
            for c in ch: put(note(c+12, .5, 'box'), t, .035*g, .15)
        if lead and r.rand() < .82: C = [c+o for c in ch+[root+14 if i % 3 else root+12] for o in (12, 24)]; C = [c for c in C if abs(c-last) < 9] or C; last = C[r.randint(len(C))]; put(note(last, 1.4, 'box'), t, .11*g, -.1); 
        if lead and r.rand() < .3: put(note(last+(2 if q == 4 else 3), .8, 'box'), t+beat/2, .06*g, .1)
        t += beat; i += 1
mn = [(57, 3), (53, 4), (50, 3), (52, 4)]; mj = [(60, 4), (57, 3), (53, 4), (55, 4)]
waltz(.2, 3.1, .42, mj, 3, .9); waltz(4.6, 25.0, .46, mn, 11, .62); waltz(25.1, 33.4, .30, mj, 5, .8); waltz(33.7, 38.2, .5, mn, 8, .6, 0); waltz(45.4, 52.4, .2857, mj, 21, 1.15)
# effects
nz = lambda d: rs.randn(int(d*SR)); lp = lambda x, f: sosfilt(butter(2, f, fs=SR, output='sos'), x); hpf = lambda x, f: sosfilt(butter(2, f, 'high', fs=SR, output='sos'), x)
t = np.arange(N)/SR; on = lambda a, b, r=.3: np.clip((t-a)/r+.5, 0, 1)*np.clip((b-t)/r+.5, 0, 1); sw = .55+.45*np.sin(2*np.pi*t/4.3)*np.sin(2*np.pi*t/7.1+1); surf = lp(rs.randn(N), 700)*.13*sw; w = on(0, 4.2)+.7*on(12.6, 25.1)+.6*on(33.6, 45.4)+on(49.6, 53); put(surf*w, 0, 1)
for k in (3.0, 3.13, 3.27, 3.45, 3.62): put(hpf(nz(.05), 2000)*np.exp(-np.arange(int(.05*SR))/SR*90), k, .22)
x = np.arange(int(.9*SR))/SR; put(np.sin(2*np.pi*np.cumsum(190*np.exp(-x*3)+38)/SR)*np.exp(-x*3.2), 3.65, .5)
d = np.arange(int(2.2*SR))/SR; put(lp(nz(2.2), 1500)*np.minimum(1, d/.25)*np.exp(-d*1.5), 12.95, .55)
for i in range(26): f = 300+rs.rand()*700; q = np.arange(int(.09*SR))/SR; put(np.sin(2*np.pi*(f*q+f*4*q*q))*np.exp(-q*40), 12.9+rs.rand()*1.8, .10, rs.rand()-.5)
def plop(at, g=1, f=150): q = np.arange(int(.22*SR))/SR; put(np.sin(2*np.pi*np.cumsum(f*np.exp(-q*16)+55)/SR)*np.exp(-q*19)+lp(nz(.22), 1800)*np.exp(-q*42)*.5, at, .55*g, rs.rand()*.3-.15)
HIT = json.load(open(f'{out}/impacts.json'))      # real landing times, saved by tools/impacts.mjs
for i, (h, y) in enumerate(HIT['drop']): plop(h, .9, 135+i*13)
q = np.arange(int(1.2*SR))/SR; put((np.sin(2*np.pi*2093*q)+.5*np.sin(2*np.pi*3136*q))*np.exp(-q*4.5), 25.1+.7+12*.56+.38, .2)
g_ = lp(hpf(rs.randn(N), 250), 900)*on(37.0, 39.2, .9)*(.7+.3*np.sin(2*np.pi*t*1.3)); put(g_, 0, .55)
for h, y in HIT['fall']: plop(h, 1.05 if y > 1 else .85, 95+rs.rand()*70)
q = np.arange(int(1.6*SR))/SR; put(sum(np.sin(2*np.pi*f*q*(1+.02*q))*np.minimum(1, q/.6) for f in (523, 659, 784, 1047))*np.exp(-np.maximum(0, q-.7)*4), 43.0, .07)
for h in np.arange(45.4, 49.5, .5714): q = np.arange(int(.16*SR))/SR; put(np.sin(2*np.pi*np.cumsum(95*np.exp(-q*22)+48)/SR)*np.exp(-q*17), h, .5); put(hpf(nz(.05), 5000)*np.exp(-np.arange(int(.05*SR))/SR*70), h+.2857, .13)
ir = rs.randn(int(1.1*SR), 2)*np.exp(-np.arange(int(1.1*SR))/SR*5.5)[:, None]; ir /= np.sqrt((ir**2).sum(0)); duck = 1-.45*np.clip(uniform_filter1d((np.abs(voice) > .01).astype(float), int(.2*SR))*1.4, 0, 1); mix *= duck[:, None]; mix += voice[:, None]*.9; mix += .16*np.stack([fftconvolve(mix[:, c], ir[:, c])[:N] for c in (0, 1)], 1)
mix *= np.minimum(1, t/.3)[:, None]*np.clip((END-t)/.8, 0, 1)[:, None]; pk = np.percentile(np.abs(mix), 99.97); mix = np.tanh(mix/pk*.9)*.86; sf.write(f'{out}/audio.wav', mix, SR, subtype='PCM_16'); print('%.2f s, peak %.2f dBFS, %d captions' % (len(mix)/SR, 20*np.log10(np.abs(mix).max()), len(caps)))
