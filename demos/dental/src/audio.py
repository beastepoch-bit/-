"""Музыка и звуковые эффекты: полностью синтезированы (numpy). 120 bpm, доля = 0,5 с. python audio.py OUT.wav"""
import numpy as np, sys, wave
SR = 48000; DUR = 15.0; N = int(SR*DUR); rng = np.random.default_rng(5)
dry = np.zeros((N+SR*3, 2)); wet = np.zeros_like(dry); mus = np.zeros_like(dry); mwet = np.zeros_like(dry)
def tt(d): return np.arange(int(SR*d))/SR
def hz(m): return 440*2**((m-69)/12)
def add(sig, t, g=1., pan=0., rev=.15, bus='sfx'):
    i = int(round(t*SR)); D, W = (dry, wet) if bus == 'sfx' else (mus, mwet)
    if i < 0: sig = sig[-i:]; i = 0
    sig = sig[:len(D)-i]; a = (pan+1)*np.pi/4; st = sig[:, None]*np.array([np.cos(a), np.sin(a)])*1.414*g if sig.ndim == 1 else sig*g
    D[i:i+len(sig)] += st; W[i:i+len(sig)] += st*rev
def filt(x, lo=0, hi=SR/2, soft=.25):
    X = np.fft.rfft(x); f = np.fft.rfftfreq(len(x), 1/SR)+1e-6
    X *= 1/(1+(f/hi)**(2/soft/2))*(1/(1+(lo/f)**(2/soft/2)) if lo else 1); return np.fft.irfft(X, len(x))
def fade(x, a=.002, r=.02):
    n, m = int(a*SR), int(r*SR); x = x.copy(); x[:n] *= np.linspace(0, 1, n); x[-m:] *= np.linspace(1, 0, m); return x
def marimba(m, d=.9, br=1.):
    t = tt(d); f = hz(m); return fade(np.sin(2*np.pi*f*t)*np.exp(-t*5.5)+.35*br*np.sin(2*np.pi*f*3.93*t)*np.exp(-t*16)+.10*br*np.sin(2*np.pi*f*9.2*t)*np.exp(-t*40), .001)
def pad(ms, d, cut=1800, att=.35, rel=.6):
    t = tt(d); L = np.zeros(len(t)); R = np.zeros(len(t))
    for m in ms:
        for k, dt in enumerate((-.09, 0, .08)):
            f = hz(m+dt); ph = rng.random()*6.28; s = sum(np.sin(2*np.pi*f*h*t+ph*h)/h**1.5 for h in range(1, 9)); L += s*(1-.35*k); R += s*(.3+.35*k)
    e = np.minimum(1, t/att)*np.minimum(1, (d-t)/rel); return np.stack([filt(L, 120, cut)*e, filt(R, 120, cut)*e], 1)/len(ms)
def bass(m, d=.45):
    t = tt(d); f = hz(m); return fade((np.sin(2*np.pi*f*t)+.3*np.sin(4*np.pi*f*t)+.12*np.sin(6*np.pi*f*t))*np.exp(-t*3.2), .006, .05)
def kick(): t = tt(.32); return fade(np.sin(2*np.pi*(48*t+ 5.5*(1-np.exp(-t*32))))*np.exp(-t*11), .001)
def shaker(): t = tt(.07); return fade(filt(rng.standard_normal(len(t)), 5500, 12000)*np.exp(-t*55), .004)
def snap():
    t = tt(.16); return fade(filt(rng.standard_normal(len(t)), 1300, 4200)*(np.exp(-t*60)+.5*np.exp(-np.maximum(0, t-.012)*70)*(t > .012)), .001)
def thud(f0, d=.5, wood=1.):  # тяжёлый мягкий блок
    t = tt(d); low = np.sin(2*np.pi*(f0*t+f0*.045*(1-np.exp(-t*28))))*np.exp(-t*12)
    kn = wood*.5*np.sin(2*np.pi*f0*4.1*t)*np.exp(-t*38)+wood*.28*np.sin(2*np.pi*f0*7.3*t)*np.exp(-t*60)
    return fade(low+kn+.4*filt(rng.standard_normal(len(t)), 300, 2500)*np.exp(-t*70), .0008)
def whoosh(d, peak=.6, lo=300, hi=3000, p0=-.8, p1=.8):
    t = tt(d); x = rng.standard_normal(len(t)); u = t/d; out = np.zeros(len(t)); e = np.where(u < peak, (u/peak)**2.2, ((1-u)/(1-peak))**1.6)
    for k, c in enumerate(np.geomspace(lo, hi, 6)):   # плывущий по частоте шум
        out += filt(x, c*.7, c*1.4)*np.exp(-((e-(k+.5)/6)/.22)**2)*2.2
    out *= e; a = (np.clip(p0+(p1-p0)*u, -1, 1)+1)*np.pi/4; return np.stack([out*np.cos(a), out*np.sin(a)], 1)
def boing(f0, f1, d=.38): t = tt(d); f = f0+(f1-f0)*(1-np.exp(-t*9)); return fade(np.sin(2*np.pi*np.cumsum(f)/SR+.6*np.sin(2*np.pi*13*t)*np.exp(-t*9))*np.exp(-t*8), .004)
def bell(m, d=1.8, dec=3.): t = tt(d); f = hz(m); return fade(sum(a*np.sin(2*np.pi*f*r*t)*np.exp(-t*dec*(1+.5*i)) for i, (r, a) in enumerate([(1, 1), (2.76, .35), (5.4, .16)])), .002)

# ---- МУЗЫКА ----
B = .5
# вступление: нерешительное пиццикато, минорный оттенок
for t, m in [(0, 57), (.25, 60), (.75, 64), (1., 57), (1.25, 62), (1.75, 65), (2., 56), (2.25, 59), (2.5, 62), (2.625, 63), (2.75, 64), (2.875, 65)]: add(marimba(m, .4, .6), t, .30, -.2, .2, 'm')
for t, m in [(0, 45), (.5, 45), (1, 41), (1.5, 41), (2, 40), (2.5, 40)]: add(bass(m, .3), t, .34, 0, 0, 'm')
add(pad([45, 52, 60], 2.0, 900, .3, .4), 0, .10, rev=.3, bus='m'); add(pad([44, 52, 59, 62], 1.05, 1400, .5, .06), 2., .15, rev=.3, bus='m')
# перелом: простор
add(pad([53, 60, 64, 67, 72], 2.1, 2600, .02, .5), 3.0, .26, rev=.55, bus='m'); add(bass(41, 1.8), 3.0, .55, 0, .05, 'm')
for i, m in enumerate([77, 79, 84, 88, 91]): add(marimba(m, 1.2), 3.25+i*.25, .16, -.5+i*.25, .6, 'm')
# F  - G/F - Am7 - C ; тёплый ход
prog = [(5.0, 1.0, [55, 59, 62, 65], 43), (6.0, 2, [57, 60, 64, 67], 41), (8.0, 2, [55, 60, 64, 71], 48), (10.0, 1, [57, 60, 64, 69], 45), (11.0, 1, [55, 60, 62, 65], 43)]
for t, d, ch, b in prog:
    add(pad(ch, d+.4, 1900, .12, .45), t, .17, rev=.4, bus='m')
    for k in range(int(d/B)): add(bass(b+(12 if k % 4 == 3 else 0), .42), t+k*B, .46 if k % 2 == 0 else .30, 0, 0, 'm')
add(pad([48, 55, 60, 64, 67, 74], 3.0, 2300, .03, 1.6), 12.0, .24, rev=.5, bus='m'); add(bass(36, 2.2), 12.0, .7, 0, .05, 'm'); add(bass(48, .5), 13.0, .3, bus='m'); add(bass(43, .5), 13.5, .3, bus='m'); add(bass(36, 1.), 14.0, .5, bus='m')
mel = [(6.5, 72), (6.75, 76), (7.0, 79), (7.5, 77), (7.75, 76), (8.0, 79), (8.5, 76), (8.75, 74), (9.0, 72), (9.5, 76), (9.75, 77), (10.0, 79), (10.5, 81), (10.75, 79), (11.0, 77), (11.25, 79), (11.5, 83),
       (12.0, 84), (12.5, 79), (12.75, 81), (13.0, 84), (13.5, 88), (14.0, 91)]
for t, m in mel: add(marimba(m, 1.1), t, .30, .15, .35, 'm'); add(marimba(m-12, .8, .4), t, .12, -.2, .2, 'm')
for t in np.arange(5.0, 13.99, .5):
    if not 11.4 < t < 11.9: add(kick(), t, .42 if (t*2) % 2 == 0 else .18, bus='m', rev=.02)
for t in np.arange(5.25, 14, .25): add(shaker(), t+(.012 if (t*4) % 2 else 0), .10 if (t*4) % 2 else .06, .4, .1, 'm')
for t in np.arange(6.5, 13.6, 1.): add(snap(), t, .16, -.25, .35, 'm')

# ---- ЭФФЕКТЫ (времена совпадают с константами scene.py) ----
for i, h in enumerate([.25, 1.0, 1.5, 2.0]):          # отговорки падают на голову
    s = -1 if i % 2 == 0 else 1; add(whoosh(.34, .85, 300, 2200, s*.9, 0), h-.33, .20, rev=.1)
    add(thud(92-9*i, .5), h, .95+.08*i, s*.12, .16); add(boing(300-25*i, 190-18*i, .25), h+.015, .13, 0, .1)
t = tt(.62)                                             # натужный скрип
f = 210+150*(t/.62)**2; saw = 2*((np.cumsum(f)/SR) % 1)-1; am = .5+.5*np.sign(np.sin(2*np.pi*(17*t+16*t*t)))
add(fade(filt(saw*filt(am, 0, 300), 380, 2200)*(t/.62)**1.4, .02, .02), 2.36, .085, 0, .15)
t = tt(.55); add(fade(filt(rng.standard_normal(len(t)), 1500, 7000)*(t/.55)**3, .01, .004), 2.45, .11, 0, .1)
add(thud(58, .9, .4), 3.0, 1.15, 0, .4); add(whoosh(1.1, .10, 300, 5000, -.2, .2), 2.97, .55, rev=.5); add(boing(260, 720, .5), 3.0, .22, 0, .3)
for i in range(4): add(thud(150+37*i, .25), 3.02+.028*i, .30, [-.7, .7, -.4, .4][i], .5)
add(whoosh(1.5, .5, 200, 900, -.7, .7), 3.3, .16, rev=.5)
add(thud(120, .3, .5), 4.5, .55, 0, .15); add(boing(330, 620, .28), 5.0, .20, 0, .2)
for i, (h, m) in enumerate([(5.25, 60), (5.75, 67), (6.0, 72), (6.25, 76)]):   # части кресла защёлкиваются
    p = [0, -.3, .25, .3][i]; add(whoosh(.5, .86, 300, 2800, p+.6 if i % 2 else p-.6, p), h-.45, .20, rev=.1); add(thud(150+22*i, .28, 1.2), h, .55, p, .15); add(marimba(m, .8, 1.5), h, .34, p, .3)
add(thud(88, .4, .3), 5.5, .75, 0, .12); t = tt(.4); add(fade(filt(rng.standard_normal(len(t)), 200, 900)*np.exp(-t*9), .01), 5.51, .22, 0, .1)
t = tt(.8); add(fade(filt(rng.standard_normal(len(t)), 500, 1800)*np.sin(np.pi*t/.8)**2, .02), 6.5, .055, 0, .2)   # мягкая пневматика
add(whoosh(1.0, .6, 200, 1200, .9, .4), 6.35, .13, rev=.2)
t = tt(.05); add(fade(filt(rng.standard_normal(len(t)), 1800, 6000)*np.exp(-t*160), .0005, .01), 7.5, .5, .35, .2); add(bell(79, 1.6), 7.5, .09, .35, .6)
add(whoosh(1.0, .7, 400, 2600, .95, .4), 8.45, .15, rev=.2)
for i, m in enumerate([91, 96, 98, 103]): add(bell(m, 1.5, 4), 9.5+.055*i, .07, .5-.1*i, .8)      # блик зеркальца
add(whoosh(.75, .55, 300, 4200, .7, -.95), 11.0, .42, rev=.25); add(whoosh(.42, .9, 250, 1800, 0, 0), 11.6, .30, rev=.1)
add(thud(62, .8, .8), 12.0, 1.25, 0, .3); add(bell(84, 2.2), 12.02, .11, 0, .7)
add(marimba(96, .5), 13.95, .10, 0, .5)

# ---- реверберация, баланс, мастеринг ----
ir_t = tt(1.7); ir = np.stack([filt(rng.standard_normal(len(ir_t))*np.exp(-ir_t*3.9), 250, 6000) for _ in range(2)], 1); ir[:int(.012*SR)] = 0; ir /= np.sqrt((ir**2).sum(0))
def conv(x): n = 2**int(np.ceil(np.log2(len(x)+len(ir)))); return np.stack([np.fft.irfft(np.fft.rfft(x[:, k], n)*np.fft.rfft(ir[:, k], n), n)[:len(x)] for k in (0, 1)], 1)
duck = np.ones(len(dry))
for h, a in [(.25, .4), (1., .4), (1.5, .4), (2., .4), (3., .25), (12., .25)]:
    i = int(h*SR); n = int(.3*SR); duck[i:i+n] *= 1-a*np.exp(-np.arange(n)/SR*12)
lvl = np.interp(np.arange(len(dry))/SR, [0, 2.95, 3.0, 4.8, 5.1, 9, 11.9, 12, 15], [.42, .60, .85, .85, .62, .72, .72, .95, .95])[:, None]
mus *= lvl; mwet *= lvl; dry *= 1.45; wet *= 1.45
mix = dry*.62+mus*duck[:, None]+conv(wet*.62+mwet)*.95
mix = mix[:N]; mix[-int(.7*SR):] *= np.linspace(1, 0, int(.7*SR))[:, None]**1.5
mix = np.tanh(mix/np.abs(mix).max()*1.15)
mix *= .8/np.abs(mix).max()
with wave.open(sys.argv[1], 'wb') as w: w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((mix*32767).astype('<i2').tobytes())
if len(sys.argv) > 2:   # диагностика уровней
    db = lambda x: 20*np.log10(np.sqrt((x**2).mean())+1e-9)
    for i in range(0, 60, 2): a, b = int(i*.25*SR), int((i+2)*.25*SR); print(f'{i*.25:5.1f}s sfx {db(dry[a:b]*.62):6.1f} mus {db(mus[a:b]):6.1f} mix {db(mix[a:b]):6.1f}')
