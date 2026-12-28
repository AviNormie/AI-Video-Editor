"""An original 32 second track, synthesized. python music.py out.wav [--wild] -> out.wav + out.beats.json
--wild adds reel-style effects from 4.8 s on, at fixed times."""
import json, sys, os
import numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt, sosfiltfilt, lfilter, fftconvolve, resample_poly
from scipy.ndimage import minimum_filter1d, uniform_filter1d

SR = 48000
BPM = 150
BEAT = 19200          # samples, 0.4 s = 12 frames
BAR = 4 * BEAT        # 1.6 s
STEP = BEAT // 4      # 1/16
N = 20 * BAR          # 32.0 s
rng = np.random.default_rng(7)

def at(bar, step=0): return bar * BAR + int(round(step * STEP))
def T(n): return np.arange(n) / SR
def hz(m): return 440.0 * 2 ** ((m - 69) / 12)
def noise(n): return rng.standard_normal(n)
def filt(x, kind, f, order=2, zero=False):
    sos = butter(order, f, kind, fs=SR, output='sos')
    return (sosfiltfilt if zero else sosfilt)(sos, x, axis=0)
def lp(x, f, o=2): return filt(x, 'lowpass', f, o)
def hp(x, f, o=2): return filt(x, 'highpass', f, o)
def bp(x, a, b, o=2): return filt(x, 'bandpass', [a, b], o)
def env(n, a=0.002, d=None, r=0.005):
    """attack / exp decay (time constant d) / release"""
    e = np.ones(n) if d is None else np.exp(-T(n) / d)
    na, nr = min(n, max(1, int(a * SR))), min(n, max(1, int(r * SR)))
    e[:na] *= np.linspace(0, 1, na)
    e[-nr:] *= np.linspace(1, 0, nr)
    return e
def sweep(f): return np.sin(2 * np.pi * np.cumsum(f) / SR)

def bus(): return np.zeros((N, 2))
def put(b, x, n0, g=1.0, pan=0.0):
    if x.ndim == 1:
        a = (pan + 1) * np.pi / 4
        x = np.stack([x * np.cos(a), x * np.sin(a)], 1) * np.sqrt(2)
    if n0 < 0: x, n0 = x[-n0:], 0
    m = min(len(x), N - n0)
    if m > 0: b[n0:n0 + m] += g * x[:m]

# ---------------- instruments ----------------
def kick(soft=False):
    n = int(0.32 * SR); t = T(n)
    body = sweep(48 + 120 * np.exp(-t / 0.028) + 60 * np.exp(-t / 0.006)) * env(n, 0.0008, 0.11, 0.03)
    click = bp(noise(n), 1500, 5000) * env(n, 0.0002, 0.0025)
    x = np.tanh(2.2 * body) + (0.12 if soft else 0.45) * click
    return lp(x, 300 if soft else 8000)

def snare():
    n = int(0.3 * SR); t = T(n)
    clap = np.zeros(n)
    for d in (0, 0.009, 0.019):
        k = int(d * SR); clap[k:] += env(n - k, 0.0005, 0.006 if d < 0.019 else 0.07)
    x = bp(noise(n), 900, 6500) * clap * 0.8
    x += sweep(180 + 90 * np.exp(-t / 0.01)) * env(n, 0.001, 0.05) * 0.7
    return np.tanh(1.6 * x)

def hat(open_=False):
    n = int((0.18 if open_ else 0.05) * SR)
    return bp(noise(n), 6000, 9000, 3) * env(n, 0.0005, 0.06 if open_ else 0.012)

def tom(m):
    n = int(0.25 * SR); t = T(n)
    return np.tanh(1.8 * sweep(hz(m) * (1 + 0.8 * np.exp(-t / 0.02))) * env(n, 0.001, 0.09, 0.02))

def piano(m, dur, bright=2500):
    n = int(dur * SR); t = T(n); f = hz(m); x = np.zeros(n)
    for det in (0.997, 1.004):
        for h, a in ((1, 1), (2, .45), (3, .2), (4, .09), (5, .05)):
            x += a * np.sin(2 * np.pi * f * det * h * t + rng.random() * 6) * np.exp(-t * (1 + h * 0.7))
    return lp(x * env(n, 0.006, None, 0.08), bright) * 0.4

def bell(m, dur=0.3, det=1.0):
    """cowbell-ish pluck"""
    n = int(dur * SR); t = T(n); f = hz(m) * det
    sq = lambda f: np.tanh(4 * np.sin(2 * np.pi * f * t))
    x = bp(sq(f) + 0.45 * sq(f * 1.504), max(350, f * 0.8), 4800)
    x += 0.5 * np.sin(2 * np.pi * f * t)
    return np.tanh(1.3 * x * (0.7 * np.exp(-t / 0.045) + 0.3 * np.exp(-t / 0.2))) * env(n, 0.001, None, 0.02)

def pad(ms, dur, cut=1800, a=0.05):
    n = int(dur * SR); t = T(n); out = np.zeros((n, 2))
    for m in ms:
        for ch, det in ((0, (0.996, 1.002)), (1, (0.998, 1.005))):
            for d in det:
                p = (hz(m) * d * t + rng.random()) % 1
                out[:, ch] += 2 * p - 1
    return lp(out, cut, 3) * env(n, a, None, 0.15)[:, None] * 0.12

def bass808(notes):
    """notes: (start, length, midi, glide_from_midi|None). monophonic, gliding."""
    out = np.zeros(N)
    for n0, ln, m, gl in notes:
        ln = min(ln, N - n0); t = T(ln)
        f = hz(m) * np.ones(ln)
        if gl is not None: f = hz(m) * (hz(gl) / hz(m)) ** np.exp(-t / 0.045)
        f *= 1 + 0.6 * np.exp(-t / 0.008)
        ph = 2 * np.pi * np.cumsum(f) / SR
        e = env(ln, 0.003, 1.1 if ln < BAR * 1.5 else 1.3, 0.012)
        sub = np.tanh(1.8 * np.sin(ph))
        # parallel dirt: asymmetric clip -> 150-600 Hz harmonics for phone speakers
        dirt = bp(np.tanh(7 * np.sin(ph) + 2.2) - np.tanh(2.2), 150, 600)
        out[n0:n0 + ln] = (0.8 * sub + 0.75 * dirt) * e
    return lp(out, 2500)

def whoosh(dur, lo=500, hi=6000):
    n = int(dur * SR); x = noise(n); w = np.linspace(0, 1, n)
    y = sum(bp(x, f * 0.7, f * 1.3) * np.clip(1 - abs(w * 3 - i), 0, 1)
            for i, f in enumerate(np.geomspace(lo, hi, 4)))
    return y * w ** 2.5 * env(n, 0.001, None, 0.008)

def shutter(big=False):
    def tick(d):
        n = int(0.05 * SR)
        return bp(noise(n), 1800, 8000) * env(n, 0.0003, d) + 0.5 * np.sin(2 * np.pi * 1150 * T(n)) * env(n, 0.0003, 0.004)
    x = np.zeros(int(0.16 * SR))
    for off, g, d in ((0, 1, 0.004), (0.065 if big else 0.038, 0.75, 0.009)):
        k = int(off * SR); y = tick(d); x[k:k + len(y)] += g * y
    return x

def impact(size=1.0):
    n = int(2.2 * SR); t = T(n)
    boom = np.tanh(2 * sweep(36 + 70 * np.exp(-t / 0.09))) * env(n, 0.001, 0.45, 0.2)
    thud = lp(noise(n), 900) * env(n, 0.001, 0.12) * 0.8
    crash = np.stack([bp(noise(n), 2500, 8500) for _ in (0, 1)], 1) * env(n, 0.001, 0.5, 0.2)[:, None] * 0.28
    return ((boom + thud)[:, None] + crash) * size

# ---------------- arrangement ----------------
kicks, snares, impacts, fills = [], [], [], []
drums, hats_b, bassb, music, fx, verb = bus(), bus(), None, bus(), bus(), bus()
dead = bus()                      # bypasses ducking / reverb send handled separately
bass_notes = []

def K(n, g=1.0, soft=False):
    kicks.append(n / SR); put(drums, kick(soft), n, g)
def S(n, g=1.0):
    snares.append(n / SR); x = snare(); put(drums, x, n, 0.62 * g); put(verb, x, n, 0.22 * g)
def H(n, g, pan=0.0, open_=False): put(hats_b, hat(open_), n, g, pan)
def bel(n, m, g, dur=0.3, pan=0.0, det=1.0, send=0.25):
    x = bell(m, dur, det); put(music, x, n, g, pan); put(verb, x, n, g * send, pan)

# DEAD bars 0-2
n = int(1.3 * SR); t = T(n)
pdown = sweep(40 + 520 * np.exp(-t / 0.3)) * env(n, 0.002, 0.45, 0.2) * 0.7 + lp(noise(n), 2500) * env(n, 0.002, 0.18, 0.1) * 0.5
put(dead, pdown, 0, 0.2)
n = at(3); t = T(n)
flat = np.sin(2 * np.pi * 440 * t) * np.clip((t - 0.5) / 1.0, 0, 1) * env(n, 0.001, None, 0.03)
put(dead, flat, 0, 0.012)
rumble = np.stack([bp(noise(n), 35, 160), bp(noise(n), 35, 160)], 1) * env(n, 0.3, None, 0.1)[:, None]
put(dead, rumble, 0, 0.045)
# the lonely motif: E C B A, through a wall
MOTIF = [64, 60, 59, 57]
wall = bus()
for when, m in zip((0.8, 1.6, 2.8, 3.6), MOTIF):
    put(wall, piano(m, 1.5), int(when * SR), 1, 0.0)
put(dead, lp(wall, 750, 3), 0, 0.17)
put(verb, lp(wall, 750, 3), 0, 0.06)

# REBOOT bar 3
for beat, g in ((0, .55), (2, .7)):
    K(at(3, beat * 4), g, soft=True); K(at(3, beat * 4 + 1.5), g * .6, soft=True)
gap = at(3, 14)                    # 6.2 s
n = gap - at(3); w = np.linspace(0, 1, n)
riser = sweep(150 * 9 ** w) * 0.25 + hp(noise(n), 700) * 0.35
put(fx, lp(riser, 8000) * w ** 2 * env(n, 0.01, None, 0.004), at(3), 0.3)
rs = impact()[: int(1.0 * SR)][::-1] * env(int(1.0 * SR), 0.2, None, 0.004)[:, None]
put(fx, rs, gap - len(rs), 0.35)
steps = [6, 7, 8, 9, 10, 10.5, 11, 11.5] + [12 + i / 4 for i in range(8)]
for i, s in enumerate(steps):
    ln = int((at(3, steps[i + 1]) if i + 1 < len(steps) else gap) - at(3, s))
    g = int(ln * 0.6); m = [57, 69, 64, 76][i % 4] + i // 4
    x = np.round(np.tanh(3 * np.sin(2 * np.pi * hz(m) * T(g))) * 4) / 4 + 0.4 * noise(g)
    put(fx, lp(x, 7000) * env(g, 0.001, None, 0.002), at(3, s), 0.1 + 0.008 * i, (-1) ** i * 0.6)

# DROPS
CH = {'A': (33, [57, 61, 64]), 'F': (29, [53, 57, 60]), 'G': (31, [55, 59, 62]), 'E': (28, [52, 56, 59])}
def hook(chord, odd):
    """(step, midi, len_steps). Motif E-C-B-A woken up: E-C#-B-A, double time."""
    if chord == 'A': return [(0,76,2),(3,73,2),(6,71,2),(8,69,3),(11,73,1),(12,76,2),(14,81,2)] if odd else [(0,76,2),(3,73,2),(6,71,2),(8,69,4),(14,71,2)]
    if chord == 'F': return [(0,76,2),(3,72,2),(6,69,2),(8,72,3),(11,76,2),(14,77,2)]
    if chord == 'G': return [(0,74,2),(3,71,2),(6,67,2),(8,71,3),(11,74,2),(14,79,2)]
    return [(0,76,2),(3,71,2),(6,68,2),(8,71,3),(11,76,2),(14,80,2)]

def drop(first, chords, big, fill_bars):
    prev = None
    for i, c in enumerate(chords):
        b = first + i; root, tri = CH[c]; fill = b in fill_bars; odd = i % 2
        pat = [0, 3, 10] if odd else [0, 7, 10]
        if big: pat += [14] if odd else [5]
        pat = sorted(p for p in pat if not (fill and p >= 12))
        for p in pat: K(at(b, p))
        S(at(b, 8))
        # 808: retrigger with the kick, slide into the last hit
        for j, p in enumerate(pat):
            end = pat[j + 1] if j + 1 < len(pat) else (12 if fill else 16)
            m = root + 12 if (p == pat[-1] and odd) else root
            bass_notes.append((at(b, p), at(b, end) - at(b, p), m, prev if prev != m else None))
            prev = m
        # hats: 16ths (8ths in drop 1 first half), triplet roll on beat 4
        roll = odd or (big and i % 4 == 2)
        for s in range(16):
            if (fill and s >= 12) or (roll and s >= 12): continue
            if not big and s % 2 and s not in (5, 13, 15): continue
            H(at(b, s), (0.2 if s % 4 == 0 else 0.13), 0.25 * (-1) ** s if big else 0.12)
        if roll and not fill:
            for k in range(6): H(at(b, 12) + k * BEAT // 6, 0.08 + 0.025 * k, -0.5 + 0.2 * k if big else 0.1)
        if big:
            H(at(b, 2), 0.13, -0.7, True); H(at(b, 10), 0.13, 0.7, True)
        # lead
        for s, m, ln in hook(c, odd):
            if fill and s >= 12: continue
            d = max(0.22, ln * STEP / SR * 1.2)
            if big:
                bel(at(b, s), m, 0.26, d, -0.45, 0.996); bel(at(b, s), m, 0.26, d, 0.45, 1.004)
                bel(at(b, s), m + 12, 0.12, d, -0.75 if s % 2 else 0.75, 1.002, 0.5)
            else:
                bel(at(b, s), m, 0.4, d, 0.0)
                bel(at(b, s) + 3 * STEP, m, 0.09, d, 0.6 if odd else -0.6, 1.0, 0.4)
        p = pad(tri + ([tri[0] + 12, tri[1] + 12] if big else []), 1.6, 2600 if big else 1400, 0.01)
        put(music, p, at(b), 0.5 if big else 0.32); put(verb, p, at(b), 0.1)
        if b not in (4, 13):
            x = whoosh(0.4); put(fx, x, at(b) - len(x), 0.13, -0.4 if odd else 0.4)
        if i % 2 == 0: put(fx, shutter(), at(b), 0.11, 0.3)
        if fill:
            fills.append([at(b, 8 if b == 17 else 12) / SR, at(b + 1) / SR])
            if b == 17:
                for s, m in zip((9, 10, 11, 12, 13), (52, 52, 48, 48, 43)):
                    put(drums, tom(m), at(b, s), 0.5, (s - 11) * 0.25)
                for s in (12, 13, 14, 14.5, 15, 15.5): S(at(b, s), 0.4 + 0.04 * (s - 12) * 3)
            else:
                for s in (12, 13, 14, 15, 15.5): S(at(b, s), 0.35 + 0.12 * (s - 12))

drop(4, ['A', 'A', 'F', 'G', 'A', 'F', 'G'], False, {7, 10})
for b, size in ((4, 1.0), (13, 1.1)):
    impacts.append(at(b) / SR); x = impact(size); put(fx, x, at(b), 0.55); put(verb, x, at(b), 0.08)

# BREAK bars 11-12
for b, ms, root in ((11, [53, 57, 60, 64, 67], 41), (12, [52, 57, 59, 62, 66], 40)):
    p = pad(ms, 1.7, 1300, 0.03); put(music, p, at(b), 0.8); put(verb, p, at(b), 0.3)
    for i, m in enumerate(ms):
        put(music, piano(m + 12, 1.4, 3000), at(b) + i * 1100, 0.13, (i - 2) * 0.25)
    n = BAR; put(music, np.sin(2 * np.pi * hz(root) * T(n)) * env(n, 0.02, 1.5, 0.05), at(b), 0.2)
for b, s, m, d in ((11,0,76,1.0),(11,6,72,0.8),(11,10,71,0.8),(12,0,69,1.4),(12,8,71,0.5),(12,11,73,0.6)):
    x = piano(m, d, 4000); put(music, x, at(b, s), 0.3); put(verb, x, at(b, s), 0.2)
n = 2 * BAR
crackle = lp(hp((rng.random((n, 2)) < 0.0004) * rng.standard_normal((n, 2)), 1000), 7000) * 0.5 + bp(rng.standard_normal((n, 2)), 300, 5000) * 0.012
put(fx, crackle * env(n, 0.05, None, 0.05)[:, None], at(11), 0.35)
n = int(0.7 * SR)                                                    # breath
put(fx, bp(noise(n), 500, 2200) * np.sin(np.pi * np.linspace(0, 1, n)) ** 2, at(11, 8), 0.045, -0.2)
gap2 = at(12, 15)                  # 20.7 s
n = gap2 - at(12); w = np.linspace(0, 1, n)
put(fx, lp(sweep(200 * 6 ** w) * 0.3 + hp(noise(n), 900) * 0.35, 8500) * w ** 2.5 * env(n, 0.01, None, 0.004), at(12), 0.3)

drop(13, ['A', 'A', 'F', 'G', 'E'], True, {17})

# END bars 18-19
END = at(18)
impacts.append(END / SR); x = impact(1.1); put(fx, x, END, 0.55); put(verb, x, END, 0.12)
K(END)
x = whoosh(0.4); put(fx, x, END - len(x), 0.16)
bass_notes.append((END, N - END, 33, 40))
p = pad([57, 61, 64, 71, 73], 3.2, 2200, 0.01); put(music, p, END, 0.8); put(verb, p, END, 0.35)
for i, m in enumerate((69, 73, 76, 81)):
    bel(END + i * STEP // 2, m, 0.16, 1.2, (i - 1.5) * 0.4, 1.0, 0.6)
    x = piano(m, 3.0, 4500); put(music, x, END, 0.2, (i - 1.5) * 0.3); put(verb, x, END, 0.12)
CLICK = at(19)                     # 30.4 s
x = shutter(True); put(fx, x, CLICK, 0.8); put(verb, x, CLICK, 0.1)

# ---------------- wild effects (all synthesized) ----------------
WILD = '--wild' in sys.argv
wild, wverb = bus(), bus()        # not trimmed or ducked by the drums

def saw(f, n): return 2 * ((np.cumsum(np.broadcast_to(f, n)) / SR + rng.random()) % 1) - 1

def big_boom():
    """meme-style boom: a slack drum in a huge dark hall"""
    n = int(2.4 * SR); t = T(n)
    body = np.tanh(5 * sweep(44 + 95 * np.exp(-t / 0.045)) * np.exp(-t / 0.34) + 0.25) - np.tanh(0.25)
    dry = body + 1.2 * lp(noise(n), 500) * np.exp(-t / 0.05)
    m = int(1.8 * SR); hall = np.stack([lp(noise(m), 700), lp(noise(m), 700)], 1) * np.exp(-T(m) / 0.42)[:, None]
    hall /= np.sqrt((hall ** 2).sum(0))
    tail = np.stack([fftconvolve(dry, hall[:, c])[:n] for c in (0, 1)], 1)
    x = dry[:, None] + 0.55 * tail
    x = np.tanh(1.5 * x / np.abs(x).max()) + 0.7 * bp(np.tanh(6 * x / np.abs(x).max()), 110, 700)   # audible on a phone
    return x * env(n, 0.0008, None, 0.4)[:, None]

def bass_drop(dur=1.5):
    n = int(dur * SR); t = T(n); x = sweep(30 + 170 * np.exp(-t / 0.42))
    return (0.8 * np.tanh(2 * x) + 0.6 * bp(np.tanh(8 * x + 1.5), 140, 900)) * env(n, 0.004, None, 0.35)

def airhorn(dur):
    n = int(dur * SR); t = T(n); bend = 1 + 0.07 * np.exp(-t / 0.018) - 0.10 * np.clip((t - dur + 0.09) / 0.09, 0, 1)
    out = np.zeros((n, 2))
    for f in (440, 554.4, 659.3):
        for ch in (0, 1):
            for d in (0.994, 1.0, 1.007): out[:, ch] += saw(f * d * (1.002 if ch else 0.998) * bend, n)
    return bp(np.tanh(0.9 * out), 380, 5200) * env(n, 0.004, None, 0.03)[:, None]

def hey():
    n = int(0.26 * SR); t = T(n); out = np.zeros((n, 2))
    for i in range(10):
        f = rng.uniform(130, 290) * (1.12 - 0.22 * t / t[-1]); v = saw(f, n) + 0.5 * noise(n)
        y = sum(a * bp(v, c * 0.86, c * 1.16) for c, a in ((560, 1), (1850, .8), (2600, .5)))
        k = int(rng.uniform(0, 0.018) * SR); p = rng.uniform(0.15, 0.85)
        out[k:, 0] += y[:n - k] * (1 - p); out[k:, 1] += y[:n - k] * p
    return np.tanh(1.5 * out) * env(n, 0.012, 0.13, 0.05)[:, None]

def stab(m, dur):
    n = int(dur * SR); out = np.zeros((n, 2))
    for i, d in enumerate((0.985, 0.993, 1, 1.008, 1.016)):
        for k in (m, m + 12, m + 19): out[:, i % 2] += saw(hz(k) * d, n); out[:, 1 - i % 2] += 0.4 * saw(hz(k) * d, n)
    t = T(n)[:, None]; bright, dark = lp(out, 5200), lp(out, 900)
    return np.tanh(0.5 * (bright * np.exp(-t / 0.07) + dark)) * env(n, 0.002, 0.2, 0.02)[:, None]

def scratch(dur=0.36):
    n = int(dur * SR); m = int(0.5 * SR); src = bp(np.tanh(saw(210, m) + 0.8 * noise(m)), 500, 4500)
    pos = (0.5 - 0.5 * np.cos(2 * np.pi * np.linspace(0, 2.5, n) ** 1.1)) * (0.13 * SR) + 100
    return np.interp(pos, np.arange(m), src) * np.clip(np.abs(np.gradient(pos)) * 1.4, 0, 1) * env(n, 0.002, None, 0.01)

def laser():
    n = int(0.3 * SR); t = T(n); return np.tanh(2 * sweep(250 + 3200 * np.exp(-t / 0.06))) * env(n, 0.001, 0.09, 0.03)

def W(x, sec, g, pan=0.0, send=0.0):
    k = int(round(sec * SR)); put(wild, x, k, g, pan)
    if send: put(wverb, x, k, g * send, pan)

if WILD:
    # 4.8 reboot: alarm that climbs and speeds up, then the silence, then everything
    n = gap - at(3); w = np.linspace(0, 1, n); trem = 0.55 + 0.45 * np.sign(np.sin(2 * np.pi * np.cumsum(5 + 26 * w ** 2) / SR))
    alarm = np.stack([sum(saw(110 * 2 ** (3.6 * w ** 1.4) * d, n) for d in ds) for ds in ((0.99, 1.004, 1.5), (0.996, 1.01, 1.503))], 1)
    W(lp(np.tanh(alarm), 6500) * (trem * w ** 1.3 * env(n, 0.02, None, 0.004))[:, None], 4.8, 0.32)
    s = 0.0
    while s < 13.9:
        W(snare(), at(3, s) / SR, 0.12 + 0.03 * s); s += 2 if s < 4 else 1 if s < 8 else 0.5 if s < 12 else 0.25
    boom, horn_s, horn_l, H1 = big_boom(), airhorn(0.13), airhorn(0.62), hey()
    for sec, g in ((6.4, 1.15), (11.2, 1.1), (11.6, 1.15), (12.0, 1.1), (16.8, 1.0), (20.8, 1.25), (24.0, .85), (25.6, .95), (28.8, 1.2)): W(boom, sec, g)
    for sec in (6.4, 20.8, 28.8): W(bass_drop(), sec, 0.6)
    for sec in (11.2, 11.6, 12.0, 24.0, 25.6): W(snare(), sec, 0.85, 0, 0.5); W(stab(57, 0.3), sec, 0.5)   # one crack per word
    def horns(sec, g):
        for d in (0, 0.2, 0.4): W(horn_s, sec + d, g, 0, 0.35)
        W(horn_l, sec + 0.6, g, 0, 0.35)
    horns(6.8, 0.28); horns(27.2, 0.28); W(horn_l, 22.4, 0.22, 0, 0.35)
    # stabs under the hook, crowd on the off-beats
    for b, c in list(zip(range(4, 11), 'AAFGAFG')) + list(zip(range(13, 18), 'AAFGE')):
        big = b > 12
        for st in ((0, 3, 6, 10) if big else (0, 3, 10)):
            if b in (7, 10, 17) and st > 8: continue
            W(stab(CH[c][0] + 24, 0.24), at(b, st) / SR, 0.30 if big else 0.22)
        for st in ((4, 12) if big else (12,)):
            if b not in (4, 7, 10, 17): W(H1, at(b, st) / SR, 0.8 if big else 0.7, 0, 0.3)
    # picture hits: whips, fills, the counter of the wall
    for sec in (8.8, 9.6, 10.8, 13.6, 16.0, 16.4, 24.4, 25.2, 26.4): x = whoosh(0.32, 700, 7500); W(x, sec - 0.3, 0.42, 0.5 * (-1) ** int(sec * 10))
    for i, sec in enumerate((16.0, 16.2, 16.4, 16.6)): W(laser(), sec, 0.16, (-1) ** i * 0.6, 0.3)
    W(scratch(), 12.42, 0.5)
    for i in range(16): W(shutter(), 21.4 + 1.0 * (i / 16) ** 0.75, 0.2, (-1) ** i * 0.5)
    for i, m in enumerate((81, 85, 88, 93)): W(bell(m, 0.5), 22.4 + i * 0.05, 0.16, 0, 0.6)
    room = np.ones(N); room[at(4):at(11)] = room[at(13):at(18)] = 0.7   # the tune steps back for the effects
    for a, b in ((6.75, 8.05), (22.35, 23.05), (27.15, 28.45)): room[int(a * SR):int(b * SR)] = 0.6
    music *= uniform_filter1d(room, 1440)[:, None]

# ---------------- mix ----------------
def duck(depth):
    g = np.ones(N)
    n = int(0.3 * SR); t = T(n)
    shape = np.exp(-t / 0.09) * np.clip((0.3 - t) / 0.05, 0, 1)
    a = int(0.003 * SR)
    for k in kicks:
        k = int(round(k * SR))
        s = np.concatenate([np.linspace(0, 1, a), shape]); n0 = k - a
        m = min(len(s), N - n0)
        g[n0:n0 + m] = np.minimum(g[n0:n0 + m], 1 - depth * s[:m])
    return g[:, None]

bassb = np.repeat(bass808(bass_notes)[:, None], 2, 1)
ir_n = int(1.1 * SR)
ir = np.stack([noise(ir_n), noise(ir_n)], 1) * np.exp(-T(ir_n) / 0.24)[:, None]
ir = lp(hp(ir, 400), 6500); ir[:480] = 0; ir /= np.sqrt((ir ** 2).sum(0))
wet = hp(np.stack([fftconvolve(verb[:, c], ir[:, c])[:N] for c in (0, 1)], 1), 250)

# section trim on the musical buses, so drop 2 is clearly the biggest
trim = np.ones(N); trim[at(4):at(11)] = 0.8; trim[at(11):at(13)] = 0.5
a, b = CLICK - 480, CLICK + int(0.25 * SR)          # make room for the final shutter
trim[a:CLICK] = np.linspace(1, 0.3, 480); trim[CLICK:b] = np.linspace(0.3, 1, b - CLICK) ** 1
trim = trim[:, None]
mix = (drums * trim * 0.85
       + bassb * trim * duck(0.7) * 0.5
       + hp(music, 170) * trim * duck(0.45) * 1.15
       + hp(hats_b, 4000) * trim * duck(0.2)
       + hp(fx, 120) * duck(0.3)
       + wet * duck(0.4) * trim * 0.8
       + dead)
if WILD:
    wwet = hp(np.stack([fftconvolve(wverb[:, c], ir[:, c])[:N] for c in (0, 1)], 1), 300)
    mix += hp(np.tanh(1.6 * hp(music, 250)) * trim * duck(0.45), 250) * 0.35 * (np.arange(N) >= at(4))[:, None]   # grit on the hook
    mix += 0.8 * wild + 0.7 * wwet
    a, q = at(7, 12), STEP                                            # "REPEAT": the beat gets stuck
    cut = mix[a:a + q].copy()
    for i in range(1, 4): mix[a + i * q:a + (i + 1) * q] = 0.45 * mix[a + i * q:a + (i + 1) * q] + 0.8 * cut
    a, b = at(10, 11), at(11)                                          # tape stop into the quiet part
    pos = a + np.cumsum(np.linspace(1, 0, b - a) ** 0.8)
    mix[a:b] = np.stack([np.interp(pos, np.arange(N), mix[:, c]) for c in (0, 1)], 1) * np.linspace(1, 0.5, b - a)[:, None]

# mono below 120 Hz
mid, side = mix.mean(1), (mix[:, 0] - mix[:, 1]) / 2
side = filt(side, 'highpass', 130, 4, zero=True)
side[at(13):at(18)] *= 1.6                                           # drop 2 opens up
side[at(11):at(13)] *= 0.75
mix = np.stack([mid + side, mid - side], 1)
mix = filt(mix, 'highpass', 28, 2, zero=True)
mix = filt(mix, 'lowpass', 9500, 6, zero=True)

def compress(x, thr=-14, ratio=2.0):
    p = uniform_filter1d((x ** 2).mean(1), 480)
    db = 10 * np.log10(p + 1e-12)
    want = np.maximum(db - thr, 0) * (1 - 1 / ratio)
    aa, ar = np.exp(-1 / (0.012 * SR)), np.exp(-1 / (0.16 * SR))
    g = np.empty(N); y = 0.0
    for i, v in enumerate(want.tolist()):
        c = aa if v > y else ar
        y = c * y + (1 - c) * v
        g[i] = y
    return x * (10 ** (-g / 20))[:, None]

def lufs(x):
    """BS.1770 integrated loudness, 48 kHz coefficients."""
    y = lfilter([1.53512485958697, -2.69169618940638, 1.19839281085285], [1, -1.69065929318241, 0.73248077421585], x, axis=0)
    y = lfilter([1, -2, 1], [1, -1.99004745483398, 0.99007225036621], y, axis=0)
    p = np.array([(y[i:i + 19200] ** 2).mean(0).sum() for i in range(0, N - 19199, 4800)])
    l = -0.691 + 10 * np.log10(p + 1e-12)
    p = p[l > -70]
    p = p[-0.691 + 10 * np.log10(p) > -0.691 + 10 * np.log10(p.mean()) - 10]
    return -0.691 + 10 * np.log10(p.mean())

def limit(x, ceil=10 ** (-1.7 / 20)):
    pk = np.abs(resample_poly(x, 4, 1, axis=0)).max(1)[:4 * N].reshape(N, 4).max(1)
    g = np.minimum(1, ceil / np.maximum(pk, 1e-9))
    g = uniform_filter1d(minimum_filter1d(g, 241), 121)    # 2.5 ms lookahead
    return x * g[:, None]

# hard silences and clean end
gate = np.ones(N); f = int(0.004 * SR)
for a, b in ((gap, at(4)), (gap2, at(13))):
    gate[a - f:a] = np.linspace(1, 0, f); gate[a:b] = 0
a = int(30.8 * SR)
gate[a:] *= np.cos(np.linspace(0, np.pi / 2, N - a)) ** 2
gate[-480:] = 0
gate[:48] *= np.linspace(0, 1, 48)

mix = compress(mix / np.abs(mix).max() * 0.9)

def master(g):
    y = mix * g
    a = np.abs(y); k = 0.6
    y = np.sign(y) * np.where(a < k, a, k + (1 - k) * np.tanh((a - k) / (1 - k)))   # soft knee clip
    return limit(y * gate[:, None])

g = 1.0
for _ in range(4):
    out = master(g)
    g *= 10 ** ((-13.0 - lufs(out)) / 20)
out = master(g)
out[-480:] = 0

path = sys.argv[1]
sf.write(path, out, SR, subtype='PCM_16')
sec = lambda name, a, b: {'name': name, 'from': round(a * 1.6, 4), 'to': round(b * 1.6, 4)}
with open(os.path.splitext(path)[0] + '.beats.json', 'w') as fh:
    r = lambda l: sorted({round(v, 6) for v in l})
    json.dump({'bpm': BPM,
               'sections': [sec('dead', 0, 3), sec('reboot', 3, 4), sec('drop1', 4, 11), sec('break', 11, 13), sec('drop2', 13, 18), sec('end', 18, 20)],
               'kicks': r(kicks), 'snares': r(snares), 'impacts': r(impacts),
               'fills': [[round(a, 4), round(b, 4)] for a, b in fills]}, fh, indent=1)

assert len(out) == 32 * SR and np.abs(out).max() < 1 and not out[at(3, 14):at(4)].any()
print(f'{path}: {lufs(out):.2f} LUFS, peak {20*np.log10(np.abs(out).max()):.2f} dBFS')
