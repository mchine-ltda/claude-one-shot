"""Sound toolkit for one-shot films. Everything is synthesised, so there is nothing to license.

    from sound import *
    s = Score(12, bpm=76, seed=1)          # seconds
    s.chords([('D3', 'A3 C4 E4 F4'), ...])  # one per bar: bass note, then the chord
    s.cue(whoosh(1.2, 240, 1500), 1.6, .2, 'through the glass')
    s.voice('voice.wav')                    # optional: music ducks under it
    s.write('audio/mix.wav')                # mixed to -14 LUFS, peaks under -1.5 dB

Needs numpy, scipy and ffmpeg.
"""
import json, re, subprocess
from pathlib import Path
import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, sosfilt, fftconvolve

SR = 48000
_rng = np.random.default_rng(1)

def seconds(d): return np.arange(int(d * SR)) / SR
def stereo(x, pan=0.):
    if x.ndim == 2: return x
    a = (pan + 1) * np.pi / 4; return np.stack([x * np.cos(a), x * np.sin(a)], 1) * 1.2
def filt(x, f, kind='low', order=2): return sosfilt(butter(order, np.array(f) / (SR / 2), kind, output='sos'), x, axis=0)
def envelope(n, attack, release):
    e = np.ones(n); a = min(int(attack * SR), n // 2); r = min(int(release * SR), n - a)
    e[:a] = .5 - .5 * np.cos(np.linspace(0, np.pi, a)); e[n - r:] = .5 + .5 * np.cos(np.linspace(0, np.pi, r)); return e
def midi(name):
    m = re.fullmatch(r'([A-G])([#b]?)(-?\d)', name)
    if not m: raise ValueError(f'not a note: {name}')
    return 'C D EF G A B'.index(m[1]) + {'#': 1, 'b': -1, '': 0}[m[2]] + 12 * (int(m[3]) + 1)
def hz(note): return 440 * 2 ** (((midi(note) if isinstance(note, str) else note) - 69) / 12)

# ── effects: each returns mono or stereo samples peaking near 1
def _peak(x): return x / (np.abs(x).max() + 1e-9)
def whoosh(d=1., f0=240, f1=1500, peak=.6, pan0=-.6, pan1=.6):
    """Air moving. Low to high = coming, high to low = settling. `peak` is where it is loudest, 0 to 1."""
    n = int(d * SR); x = _rng.standard_normal(n); u = np.linspace(0, 1, n); out = np.zeros(n); f = f0 * (f1 / f0) ** u
    for c in np.geomspace(min(f0, f1) * .6, max(f0, f1) * 1.7, 14): out += filt(x, [c * .8, min(.49 * SR, c * 1.25)], 'band', 1) * np.exp(-(np.log2(f / c) / .55) ** 2)
    out *= np.where(u < peak, (u / peak) ** 2.2, ((1 - u) / (1 - peak)) ** 1.6); a = (pan0 + (pan1 - pan0) * u + 1) * np.pi / 4
    return _peak(np.stack([out * np.cos(a), out * np.sin(a)], 1))
def thump(f=52, d=.9):
    """Weight: something heavy starts, stops or lands."""
    t = seconds(d); return _peak(np.sin(2 * np.pi * np.cumsum(f * (1 + 2.2 * np.exp(-t * 38))) / SR) * np.exp(-t * 4 / d) * np.minimum(1, t / .002))
def tick(f=2400, d=.04):
    """Something small locks into place."""
    t = seconds(d); return _peak(np.sin(2 * np.pi * f * t) * np.exp(-t * 220) + .5 * _rng.standard_normal(len(t)) * np.exp(-t * 420))
def ping(note='D6', d=1.8):
    """The accent appears, or changes role."""
    t = seconds(d); f = hz(note); return _peak((np.sin(2 * np.pi * f * t) + .3 * np.sin(4.02 * np.pi * f * t) * np.exp(-t * 4)) * np.exp(-t * 3.2) * np.minimum(1, t / .004))
def metal(f=180, d=1.2):
    """A solid thing touches another solid thing."""
    t = seconds(d); return _peak(sum(a * np.sin(2 * np.pi * f * r * t + i) * np.exp(-t * 5 * (1 + .35 * i)) for i, (r, a) in enumerate(((1, 1), (2.76, .6), (5.4, .35), (8.93, .2)))) * np.minimum(1, t / .001))
def grains(d=1.2, low=1800, high=5200, density=90, rise=True):
    """Many small pieces moving."""
    out = np.zeros((int((d + .1) * SR), 2)); u = np.sort(_rng.random(int(density * d)))
    for v in (u if rise else 1 - u):
        x = tick(low + (high - low) * _rng.random(), .025) * _rng.random() * np.sin(np.pi * v) ** .8; i = int(v * d * SR); out[i:i + len(x)] += stereo(x, _rng.uniform(-.8, .8))
    return _peak(out)

def _room(d, dark):
    n = int(d * SR); x = np.random.default_rng(7).standard_normal((n, 2)) * np.exp(-np.arange(n) / SR * 6.2 / d)[:, None]; x = filt(filt(x, dark), 180, 'high'); return x / np.sqrt((x ** 2).sum(0))
def reverb(x, amount=.4, size=3.4, dark=4200):
    ir = _room(size, dark); x = stereo(x); y = np.concatenate([x, np.zeros((int(size * .6 * SR), 2))]); return y + np.stack([fftconvolve(y[:, c], ir[:, c])[:len(y)] for c in (0, 1)], 1) * amount

def loudness(path):
    e = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', str(path), '-af', 'ebur128=peak=true:framelog=quiet', '-f', 'null', '-'], capture_output=True, text=True, check=True).stderr
    return float(re.findall(r'I:\s+(-?[\d.]+|-inf) LUFS', e)[-1]), float(re.findall(r'Peak:\s+(-?[\d.]+|-inf) dBFS', e)[-1])

class Score:
    def __init__(self, duration, bpm=76, seed=1):
        global _rng
        _rng = np.random.default_rng(seed); self.n = int(duration * SR); self.d = duration; self.bpm = bpm
        self.music = np.zeros((self.n, 2)); self.fx = np.zeros((self.n, 2)); self.vo = np.zeros((self.n, 2)); self.cues = []
    def _put(self, bus, x, at, gain):
        x = stereo(x); i = int(at * SR)
        if i < 0: x = x[-i:]; i = 0
        n = min(len(x), len(bus) - i)
        if n > 0: bus[i:i + n] += x[:n] * gain
    def curve(self, keys): return np.interp(np.arange(self.n) / SR, [k[0] for k in keys], [k[1] for k in keys])[:, None]
    def chords(self, chords, pad=1., piano=1., bass=1., shape=((0, 1), (1, 1))):
        """Warm pad, soft piano and a sub, looping through `chords`. `shape` is loudness over time: [(seconds, level), ...]"""
        beat = 60 / self.bpm; bar = 4 * beat; bed = np.zeros((self.n + SR * 8, 2))
        for b in range(int(self.d / bar) + 1):
            root, notes = chords[b % len(chords)]; notes = [midi(x) for x in notes.split()]; at = b * bar
            for m in notes:
                t = seconds(bar + 1.7); w = np.zeros((len(t), 2))
                for k, detune in enumerate((-.07, -.03, 0, .04, .08)):
                    ph = 2 * np.pi * hz(m) * 2 ** (detune / 12) * t + _rng.random() * 6.28; w += stereo(np.sin(ph) + .32 * np.sin(2 * ph) + .14 * np.sin(3 * ph), (k - 2) * .4)
                self._put(bed, filt(w, 2600) * envelope(len(t), 1.6, 1.9)[:, None], at - .5, .045 * pad)
            t = seconds(bar + .4); self._put(bed, np.sin(2 * np.pi * hz(root) * t) * envelope(len(t), .25, .7), at, .2 * bass)
            for step, i, v in ((0, 2, .9), (1.5, 1, .5), (2, 3, .75), (3, 0, .5), (3.5, 2, .35)):
                t = seconds(3.2); f = hz(notes[i % len(notes)] + 12); x = sum(a * np.sin(2 * np.pi * f * h * t + h) * np.exp(-t * (1.1 + .75 * h)) for h, a in ((1, 1), (2, .42), (3, .16), (4, .09)))
                self._put(bed, stereo(x * np.minimum(1, t / .006), (i - 1.5) * .22), at + step * beat, .15 * v * piano)
        self.music += reverb(bed, .5)[:self.n] * self.curve(shape)
    def cue(self, x, at, gain, why, space=.4):
        """Place an effect. `at` is when it starts; `why` says what on screen makes the sound."""
        self._put(self.fx, reverb(x, space) if space else x, at, gain); self.cues.append(dict(at=at, gain=gain, why=why))
    def voice(self, path, at=0.):
        r = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(path), '-f', 'f32le', '-ac', '1', '-ar', str(SR), '-'], capture_output=True, check=True).stdout
        x = filt(np.frombuffer(r, np.float32).astype(float), 75, 'high'); self._put(self.vo, _peak(x) / 1.2 * np.sqrt(2) * .8, at, 1.)
    def write(self, path='audio/mix.wav', music=.5, fx=1., target=-14., ceiling=-1.5):
        level = np.abs(self.vo).max(1); step = SR // 100
        blocks = np.array([level[i:i + step].max() for i in range(0, self.n, step)]); held = np.array([blocks[max(0, i - 25):i + 12].max() for i in range(len(blocks))])
        duck = np.convolve(np.pad((held > .03).astype(float), 10, 'edge'), np.ones(21) / 21, 'valid'); duck = np.interp(np.arange(self.n), np.arange(len(duck)) * step, duck)[:, None]
        mix = self.vo + self.music * music * (1 - .55 * duck) + self.fx * fx * (1 - .25 * duck); path = Path(path); path.parent.mkdir(parents=True, exist_ok=True)
        gain, top = 1. / (np.abs(mix).max() + 1e-9) * .5, 10 ** ((ceiling - .4) / 20)
        for _ in range(8):
            y = mix * gain; need = np.minimum(1, top / (np.abs(y).max(1) + 1e-9)); w = int(.004 * SR); # look-ahead limiter
            from scipy.ndimage import minimum_filter1d, uniform_filter1d
            y = y * uniform_filter1d(minimum_filter1d(need, 2 * w + 1), 2 * w + 1)[:, None]
            wavfile.write(path, SR, (np.clip(y, -1, 1) * 2147483000).astype(np.int32)); i, p = loudness(path)
            if abs(i - target) < .15: break
            gain *= 10 ** ((target - i) / 20)
        (path.parent / 'cues.json').write_text(json.dumps(self.cues, indent=1)); print(f'{path}: {i} LUFS, peak {p} dBFS, {len(self.cues)} cues')
