# Terre d'Apollo 8 : Blue Marble (NASA, domaine public) éclaircie + nuages générés -> public/tex/earth_hi.jpg
# usage : python3 tools/earth-clouds.py earth-blue-marble.jpg
import sys, numpy as np
from PIL import Image
W, H = 4096, 2048
rng = np.random.default_rng(8)
lon = (np.arange(W) + .5) / W * 2 * np.pi; lat = np.pi / 2 - (np.arange(H) + .5) / H * np.pi
lo, la = np.meshgrid(lon.astype('f4'), lat.astype('f4'))
P = np.stack([np.cos(la) * np.cos(lo), np.sin(la), np.cos(la) * np.sin(lo)])
G = rng.random((64, 64, 64), dtype='f4')
def noise(p):
    i = np.floor(p).astype('i4'); f = p - i; f = f * f * (3 - 2 * f); o = 0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1):
                o = o + G[(i[0] + a) & 63, (i[1] + b) & 63, (i[2] + c) & 63] * (f[0] if a else 1 - f[0]) * (f[1] if b else 1 - f[1]) * (f[2] if c else 1 - f[2])
    return o
def fbm(p, n):
    s, a, t = 0, .5, 0
    for k in range(n): s = s + a * noise(p * 2 ** k + 7.3 * k); t += a; a *= .55
    return s / t
w = np.stack([fbm(P * 2.2 + 11, 4), fbm(P * 2.2 + 23, 4), fbm(P * 2.2 + 37, 4)]) - .5
q = P * np.array([2.6, 4.2, 2.6], 'f4')[:, None, None] + w * 3.2 + 40
n = fbm(q, 8)
d = np.degrees(la)
band = .05 * np.exp(-((d - 5) / 8) ** 2) + .06 * np.exp(-((np.abs(d) - 52) / 14) ** 2) - .05 * np.exp(-((np.abs(d) - 23) / 9) ** 2)
c = np.clip((n + band - .50) / .17, 0, 1) ** 1.3 * .95
e = np.asarray(Image.open(sys.argv[1]).convert('RGB').resize((W, H)), 'f4') / 255
e = np.clip(e ** .8 * 1.1 + np.array([.01, .03, .07], 'f4'), 0, 1)
o = e * (1 - c[..., None]) + c[..., None] * np.array([.97, .98, 1], 'f4')
Image.fromarray((o * 255).astype('u1')).save('public/tex/earth_hi.jpg', quality=80)
