# Piano doux synthétisé à partir d'accords (sans échantillon externe).
# Usage : python3 -I piano.py sortie.wav duree_s "D:Bm:G:A" tempo
import sys, numpy as np, wave
out, duree, grille, tempo = sys.argv[1], float(sys.argv[2]), sys.argv[3], float(sys.argv[4])
SR = 48000
N = int(SR * (duree + 4))
L = np.zeros(N); R = np.zeros(N)
NOTES = {"C":0,"C#":1,"Db":1,"D":2,"D#":3,"Eb":3,"E":4,"F":5,"F#":6,"Gb":6,"G":7,"G#":8,"Ab":8,"A":9,"A#":10,"Bb":10,"B":11}
def freq(midi): return 440.0 * 2 ** ((midi - 69) / 12)
def chord(name):
    m = name.endswith("m"); root = NOTES[name[:-1] if m else name]
    return root, [0, 3 if m else 4, 7]
def note(t0, midi, vel, dur, pan):
    n = int(SR * min(dur + 2.5, 6)); t = np.arange(n) / SR
    f = freq(midi); s = np.zeros(n)
    for h in range(1, 9):
        fh = f * h * np.sqrt(1 + 0.0004 * h * h)          # légère inharmonicité
        if fh > 12000: break
        amp = (1 / h ** 1.6) * (1 if h == 1 else 0.9)
        dec = 0.9 + 0.55 * h + f / 600                      # aigus et harmoniques s'éteignent plus vite
        s += amp * np.sin(2 * np.pi * fh * t) * np.exp(-dec * t)
    att = np.minimum(1, t / 0.006)
    rel = np.where(t > dur, np.exp(-(t - dur) * 3.0), 1.0)  # « pédale » relâchée doucement
    s *= att * rel * vel
    i0 = int(t0 * SR); i1 = min(N, i0 + n); s = s[: i1 - i0]
    L[i0:i1] += s * (1 - pan) ; R[i0:i1] += s * (1 + pan)
beat = 60 / tempo
chords = grille.split(":")
bar = 4 * beat
t = 0.6; k = 0
while t < duree - 1:
    root, iv = chord(chords[k % len(chords)])
    base = 38 + root if root <= 5 else 26 + root           # basse autour de ré2
    note(t, base, 0.55, bar, 0.0); note(t, base + 12, 0.35, bar, -0.1)
    # arpège montant puis redescendant, croches lentes
    up = [base + 12 + iv[1], base + 12 + iv[2], base + 24, base + 24 + iv[1], base + 24 + iv[2], base + 24, base + 12 + iv[2], base + 12 + iv[1]]
    for j, m in enumerate(up):
        v = 0.30 + 0.06 * np.sin(j / 7 * np.pi)
        note(t + j * beat / 2, m, v * (0.85 if j % 2 else 1), beat * 1.6, 0.25 if j % 2 else -0.25)
    if k % 2 == 1:   # petite mélodie aiguë toutes les deux mesures
        note(t + beat * 2, base + 36 + iv[2] - 12, 0.22, beat * 2, 0.15)
    t += bar; k += 1
# réverbération : réponse impulsionnelle synthétique (bruit qui décroît)
rng = np.random.default_rng(7)
ir_n = int(SR * 2.8); tt = np.arange(ir_n) / SR
def ir(seed):
    r = np.random.default_rng(seed).standard_normal(ir_n) * np.exp(-tt * 2.6)
    r[: int(SR * 0.02)] *= np.linspace(0, 1, int(SR * 0.02)); return r / np.sqrt((r ** 2).sum())
def conv(x, h):
    m = len(x) + len(h); nfft = 1 << (m - 1).bit_length()
    return np.fft.irfft(np.fft.rfft(x, nfft) * np.fft.rfft(h, nfft), nfft)[: len(x)]
wetL = conv(L, ir(1)); wetR = conv(R, ir(2))
L2 = 0.7 * L + 0.55 * wetL; R2 = 0.7 * R + 0.55 * wetR
n_out = int(SR * duree)
st = np.stack([L2[:n_out], R2[:n_out]], 1)
fade = np.ones(n_out); fo = int(SR * 3); fade[-fo:] = np.linspace(1, 0, fo); fi = int(SR * 0.3); fade[:fi] = np.linspace(0, 1, fi)
st *= fade[:, None]
st /= np.abs(st).max() / 0.8
with wave.open(out, "wb") as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes((st * 32767).astype("<i2").tobytes())
print("ok", out)
