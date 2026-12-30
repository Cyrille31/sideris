#!/usr/bin/env python3
# Équipage de la base lunaire : assemble deux personnages à partir des données MakeHuman (CC0),
# telles que distribuées dans le paquet npm « ara3d-data » (CC0-1.0).
#   python3 -I tools/people.py <dossier package/assets> public/crew
# Sortie par personnage : <nom>.bin (gzip : en-tête JSON, sommets, squelette, expressions) et ses images.
import sys, json, struct, gzip, io, os
import numpy as np
from PIL import Image, ImageFilter, ImageDraw, ImageEnhance
A, OUT = sys.argv[1].rstrip('/') + '/', sys.argv[2].rstrip('/') + '/'
TY = {'Uint32Array': '<u4', 'Uint16Array': '<u2', 'Uint8Array': 'u1', 'Float32Array': '<f4'}

def pack(f):
    b = gzip.decompress(open(A + f, 'rb').read()); n = struct.unpack('<I', b[4:8])[0]; j = json.loads(b[8:8 + n])
    o = 8 + n; o += -o % 4
    return j['meta'], {a['name']: np.frombuffer(b, TY[a['type']], a['length'], o + a['offset']) for a in j['arrays']}

BM, B = pack('base.pack'); TM, T = pack('targets.pack'); BASE = B['positions'].reshape(-1, 3).astype(float)
def target(P, name, w):
    s, n, k = TM['targets'][name]; sl = slice(s, s + n)
    # valeurs stockées par différences successives, modulo 16 bits
    v = np.stack([np.cumsum(T[a + 'lo'][sl].astype(np.uint32) | (T[a + 'hi'][sl].astype(np.uint32) << 8)).astype(np.uint16).astype(np.int16) for a in 'xyz'], 1)
    P[np.cumsum(T['idx'][sl].astype(np.int64))] += v * (k * w)

# squelette réduit : chaque os écarté est confié à son plus proche parent conservé
KEEP = ['root', 'spine03', 'spine01', 'neck01', 'head', 'eye.L', 'eye.R']
for s in 'LR':
    KEEP += [f'{b}.{s}' for b in ('clavicle', 'upperarm01', 'lowerarm01', 'wrist', 'upperleg01', 'lowerleg01', 'foot')]
    KEEP += [f'finger{i}-{k}.{s}' for i in range(1, 6) for k in (1, 2, 3)]
BONES = BM['bones']; PAR = {b['name']: b['parent'] for b in BONES}; HEAD = {b['name']: b['head'] for b in BONES}; TAIL = {b['name']: b['tail'] for b in BONES}
def kept(n):
    while n and n not in KEEP: n = PAR[n]
    return n or 'root'
ORDER = []
def visit(n):
    if n in ORDER: return
    p = PAR[n] and kept(PAR[n])
    if p and p != n: visit(p)
    ORDER.append(n)
for n in KEEP: visit(n)
IDX = {n: i for i, n in enumerate(ORDER)}
MAP = np.array([IDX[kept(b['name'])] for b in BONES])
W = np.zeros((len(BASE), len(ORDER)))
for v in range(len(BASE)):
    a, b = B['wOff'][v], B['wOff'][v + 1]
    np.add.at(W[v], MAP[B['wBone'][a:b]], B['wVal'][a:b])
W[W.sum(1) == 0, 0] = 1; W /= W.sum(1, keepdims=True)

def body(c, extra=()):
    P = BASE.copy(); g, e, old = c['g'], c['eth'], c['old']
    for age, w in (('young', 1 - old), ('old', old)):
        target(P, f'macrodetails/{e}-{g}-{age}', w)
        for m, wm in c['muscle'].items():
            for q, wq in c['weight'].items():
                target(P, f'macrodetails/universal-{g}-{age}-{m}muscle-{q}weight', w * wm * wq)
                target(P, f'macrodetails/proportions/{g}-{age}-{m}muscle-{q}weight-idealproportions', w * wm * wq * 0.6)
                if c.get('h'): target(P, f'macrodetails/height/{g}-{age}-{m}muscle-{q}weight-{"max" if c["h"] > 0 else "min"}height', w * wm * wq * abs(c['h']))
    for n, w in list(c.get('face', {}).items()) + list(extra): target(P, n, w)
    return P

def fit(P, m, a):
    s = [abs(P[int(v1)][k] - P[int(v2)][k]) / d for k, (v1, v2, d) in enumerate(m['scale'])]
    r = a['refs'].reshape(-1, 3); w = a['weights'].reshape(-1, 3)
    return (P[r] * w[..., None]).sum(1) + a['offsets'].reshape(-1, 3) * s

def normals(P, Q):
    N = np.zeros_like(P); t = np.concatenate([Q[:, [0, 1, 2]], Q[:, [0, 2, 3]]])
    f = np.cross(P[t[:, 1]] - P[t[:, 0]], P[t[:, 2]] - P[t[:, 0]])
    for k in range(3): np.add.at(N, t[:, k], f)
    return N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)

def build(c):
    P = body(c); eth = c['eth']; U = f'expression/units/{eth}/'
    ex = {'blink': [(U + 'eye-left-closure', 1), (U + 'eye-right-closure', 1)],
          'smile': [(U + 'mouth-corner-puller', 0.75), (U + 'eye-left-slit', 0.25), (U + 'eye-right-slit', 0.25)],
          'talk': [(U + 'mouth-open', 0.42)]}
    X = {k: body(c, v) for k, v in ex.items()}
    Q = B['faceVerts'].reshape(-1, 4); QU = B['faceUVs'].reshape(-1, 4)
    parts, hidden = [], np.zeros(len(P), bool)
    for kind, name, tex, mor in c['wear']:
        m, a = pack(f'proxies/{kind}_{name}.pack'); fs = a['faceSizes']
        q, qu = a['faceVerts'].reshape(-1, 4), a['faceUVs'].reshape(-1, 4)
        if kind == 'shoes':  # sans la tige, qui traverserait le pantalon
            y = fit(P, m, a)[:, 1]; ok = (y[q] < y.min() + 1.15).all(1); q, qu = q[ok], qu[ok]
        if kind in ('outfit', 'shoes'): hidden[a['deleteVerts']] = True
        r = a['refs'].reshape(-1, 3); w = np.clip(a['weights'].reshape(-1, 3), 0, None); w = w / np.maximum(w.sum(1, keepdims=True), 1e-9)
        parts.append((kind, tex, fit(P, m, a), q, qu, a['uvs'].reshape(-1, 2), (W[r] * w[..., None]).sum(1), {k: fit(v, m, a) for k, v in X.items()} if mor else {}, fs))
    keepf = ~hidden[Q].all(1)
    parts.insert(0, ('skin', 'skin', P, Q[keepf], QU[keepf], B['uvs'].reshape(-1, 2), W, X, None))
    y0 = min(p[2][np.unique(p[3])][:, 1].min() for p in parts)
    fix = lambda V: (V - [0, y0, 0]) / 10
    joint = lambda n: fix(P[BM['joints'][n]].mean(0))
    head = {'bones': [{'n': n, 'p': IDX[kept(PAR[n])] if PAR[n] else -1, 'h': [round(float(x), 5) for x in joint(HEAD[n])], 't': [round(float(x), 5) for x in joint(TAIL[n])]} for n in ORDER], 'parts': []}
    blob = io.BytesIO()
    def put(arr):
        o = blob.tell(); b = arr.tobytes(); blob.write(b + b'\0' * (-len(b) % 4)); return o
    for kind, tex, V, q, qu, uv, w, mo, fs in parts:
        N = normals(V, q); key = np.stack([q.ravel(), qu.ravel()], 1)
        u, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.reshape(-1, 4)
        tri = np.concatenate([inv[:, [0, 1, 2]], inv[:, [0, 2, 3]]])
        tri = tri[(tri[:, 0] != tri[:, 1]) & (tri[:, 1] != tri[:, 2]) & (tri[:, 0] != tri[:, 2])]
        top = np.argsort(-w[u[:, 0]], 1)[:, :4]; tw = np.take_along_axis(w[u[:, 0]], top, 1); tw /= tw.sum(1, keepdims=True)
        tb = np.round(tw * 255).astype(int); tb[:, 0] += 255 - tb.sum(1)
        p = {'k': kind, 'tex': tex, 'nv': len(u), 'ni': tri.size,
             'pos': put(np.round(fix(V)[u[:, 0]] * 15000).astype('<i2')), 'nor': put(np.round(np.c_[N[u[:, 0]], np.zeros(len(u))] * 127).astype('i1')),
             'uv': put(np.round(np.clip(uv[u[:, 1]], 0, 1) * 65535).astype('<u2')), 'si': put(top.astype('u1')), 'sw': put(tb.astype('u1')), 'idx': put(tri.astype('<u2')), 'mo': {}}
        for k, M in mo.items():
            d = (M - V)[u[:, 0]] / 10
            if np.abs(d).max() > 1e-4: p['mo'][k] = put(np.round(d * 200000).clip(-32767, 32767).astype('<i2'))
        head['parts'].append(p); print(c['name'], kind, tex, p['nv'], 'sommets', tri.shape[0], 'triangles', list(p['mo']))
    j = json.dumps(head, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
    raw = struct.pack('<I', len(j)) + j + blob.getvalue()
    open(OUT + c['name'] + '.bin', 'wb').write(gzip.compress(raw, 9, mtime=0)); print(c['name'], 'taille', max(V[:, 1].max() for _, _, V, *_ in parts) / 10 - y0 / 10, 'm')

def im(f, s=1024):
    i = Image.open(A + 'textures/' + f).convert('RGBA' if f.endswith('png') else 'RGB').resize((s, s), Image.LANCZOS)
    if i.mode == 'RGB': return i
    # la couleur est prolongée sous les zones transparentes : pas de liseré clair au bord des mèches
    a = np.asarray(i).astype(float); al = a[..., 3:] / 255; rgb = a[..., :3].copy()
    pm = Image.fromarray((rgb * al).astype('u1')); am = Image.fromarray(a[..., 3].astype('u1'))
    for q in (2, 8, 40):
        c = np.asarray(pm.filter(ImageFilter.GaussianBlur(q))).astype(float); w = np.asarray(am.filter(ImageFilter.GaussianBlur(q))).astype(float)[..., None] / 255
        bg = c / np.maximum(w, 1e-3); sel = (al < 0.35) & (w > 0.02); rgb = np.where(sel, bg, rgb)
        if q == 2: done = sel
        else: rgb = np.where(done, prev, rgb); done |= sel
        prev = rgb.copy()
    return Image.fromarray(np.concatenate([rgb.clip(0, 255), a[..., 3:]], 2).astype('u1'))

def scalp(img, proxy, col):
    # cheveux ras : zone du crâne (celle que couvre une coiffure du catalogue) peinte sur la peau, avec du grain
    m, a = pack(f'proxies/hair_{proxy}.pack'); on = np.zeros(len(BASE), bool); on[a['refs'].reshape(-1, 3)[:, 0]] = True
    Q, QU, uv = B['faceVerts'].reshape(-1, 4), B['faceUVs'].reshape(-1, 4), B['uvs'].reshape(-1, 2); n = img.size[0]
    nb = np.zeros(len(BASE))
    for _ in range(2):
        t = on.astype(float); c = np.zeros(len(BASE)); k = np.zeros(len(BASE))
        for j in range(4):
            np.add.at(c, Q[:, j], t[Q].mean(1)); np.add.at(k, Q[:, j], 1)
        nb = c / np.maximum(k, 1); on = nb > 0.45
    M = Image.new('L', (n, n)); d = ImageDraw.Draw(M)
    for f in np.where(on[Q].all(1))[0]: d.polygon([(uv[u][0] * n, (1 - uv[u][1]) * n) for u in QU[f]], fill=255, outline=255)
    M = np.asarray(M.filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.GaussianBlur(n / 170))).astype(float)[..., None] / 255
    g = np.random.default_rng(5).random((n, n, 1)); g = np.asarray(Image.fromarray((g[..., 0] * 255).astype('u1')).filter(ImageFilter.GaussianBlur(0.7))).astype(float)[..., None] / 255
    k = np.clip(M * 1.1 - (g - 0.5) * 3.2 * M * (1 - M), 0, 1) * 0.94
    a = np.asarray(img).astype(float); return Image.fromarray((a * (1 - k) + np.array(col) * (0.55 + 0.9 * g) * k).clip(0, 255).astype('u1')), on
def save(i, f, q=82): i.save(OUT + f, quality=q, method=6)
def tone(i, col, mix=1.0, gain=1.0):
    # recolore un tissu en gardant ses plis et ses coutures
    a = np.asarray(i.convert('RGB')).astype(float) / 255; l = a.mean(2, keepdims=True); m = np.median(l[l > 0.04]); k = np.clip(l / m, 0, 2) ** gain
    return Image.fromarray((np.clip(a * (1 - mix) + np.array(col) / 255 * k * mix, 0, 1) * 255).astype('u1'))

def patch(i, x, y, r, rot=0):
    # écusson de la base : la Lune et son orbite
    k = 8; R = r * k; e = Image.new('RGBA', (2 * R, 2 * R)); d = ImageDraw.Draw(e)
    d.ellipse([0, 0, 2 * R - 1, 2 * R - 1], fill=(206, 160, 70)); d.ellipse([R * .09] * 2 + [R * 1.91] * 2, fill=(18, 26, 52))
    d.ellipse([R * .5] * 2 + [R * 1.5] * 2, fill=(214, 212, 204))
    for a, b, c in ((.8, .8, .16), (1.15, .95, .1), (.95, 1.2, .13)): d.ellipse([R * (a - c), R * (b - c), R * (a + c), R * (b + c)], fill=(165, 163, 158))
    o = Image.new('RGBA', e.size); ImageDraw.Draw(o).arc([R * .15, R * .72, R * 1.85, R * 1.28], 0, 360, fill=(235, 180, 80), width=int(R * .07)); e.alpha_composite(o.rotate(20))
    e = e.rotate(rot).resize((2 * r, 2 * r), Image.LANCZOS); i = i.convert('RGB'); i.paste(e, (x - r, y - r), e); return i

CREW = [
    {'name': 'malik', 'g': 'male', 'eth': 'african', 'old': 0.16, 'h': -0.1, 'muscle': {'average': 0.6, 'max': 0.4}, 'weight': {'average': 0.9, 'max': 0.1},
     'face': {'head/head-rectangular': 0.35, 'chin/chin-width-incr': 0.3, 'nose/nose-scale-horiz-decr': 0.25, 'mouth/mouth-scale-vert-decr': 0.2},
     'wear': [('eyes', 'high-poly', 'eyes', 0), ('eyebrows', 'eyebrow001', 'brows', 1), ('eyelashes', 'eyelashes01', 'lashes', 1), ('teeth', 'teeth_base', 'teeth', 1), ('outfit', 'male_worksuit01', 'outfit', 0), ('shoes', 'shoes06', 'shoes', 0)]},
    {'name': 'lea', 'g': 'female', 'eth': 'caucasian', 'old': 0.13, 'h': 0, 'muscle': {'average': 1}, 'weight': {'average': 1},
     'face': {'head/head-oval': 0.4, 'nose/nose-scale-horiz-decr': 0.2, 'eyes/l-eye-scale-incr': 0.1, 'eyes/r-eye-scale-incr': 0.1},
     'wear': [('eyes', 'high-poly', 'eyes', 0), ('eyebrows', 'eyebrow009', 'brows', 1), ('eyelashes', 'eyelashes02', 'lashes', 1), ('teeth', 'teeth_base', 'teeth', 1), ('hair', 'ponytail01', 'hair', 0), ('outfit', 'female_casualsuit01', 'outfit', 0), ('shoes', 'shoes02', 'shoes', 0)]},
]
if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    for c in CREW: build(c)
    save(scalp(im('skin_young_african_male.jpg'), 'short01', (20, 16, 14))[0], 'malik_skin.webp', 88); save(im('skin_young_caucasian_female.jpg'), 'lea_skin.webp', 88)
    save(im('eyes_darkbrown.png', 256), 'malik_eyes.webp'); save(im('eyes_green.png', 256), 'lea_eyes.webp')
    for n, br, la, ha in (('malik', 'eyebrow001', 'eyelashes01', None), ('lea', 'eyebrow009', 'eyelashes02', 'ponytail01')):
        save(im(f'eyebrows_{br}.png', 256), n + '_brows.webp'); save(im(f'eyelashes_{la}.png', 256), n + '_lashes.webp'); ha and save(im(f'hair_{ha}.png', 1024), n + '_hair.webp')
    save(im('teeth_teeth_base.png', 256), 'teeth.webp')
    # Malik : salopette bleu nuit ; Léa : haut vert de géologue, liserés orange, pantalon anthracite
    a = np.asarray(im('outfit_male_worksuit01.jpg')).astype(float); blue = np.clip((a[..., 2:3] - a[..., :1]) / 70, 0, 1)
    dk = np.asarray(tone(Image.fromarray(a.astype('u1')), (44, 66, 104), 1, 1.5)).astype(float); a = a * (1 - blue) + dk * blue
    tee = (a.min(2) > 235); rng = np.random.default_rng(3); fab = np.asarray(Image.fromarray((rng.random((1024, 1024)) * 255).astype('u1')).filter(ImageFilter.GaussianBlur(0.8))).astype(float) / 255
    a[tee] = np.array([205, 207, 206]) * (0.94 + 0.12 * fab[tee][:, None]); save(patch(Image.fromarray(a.clip(0, 255).astype('u1')), 192, 292, 30), 'malik_outfit.webp')
    save(im('outfit_male_worksuit01_normal.jpg'), 'malik_outfit_n.webp', 85)
    top = np.asarray(im('outfit_female_sportsuit01.jpg')).astype(float); a = np.asarray(im('outfit_female_casualsuit01.jpg')).astype(float)
    jean = np.asarray(tone(Image.fromarray(a.astype('u1')), (62, 64, 70), 0.95, 0.75)).astype(float); a = top.copy(); a[430:1010, :780] = jean[430:1010, :780]
    blue = np.clip((a[..., 2:3] - a[..., :1] - 20) / 60, 0, 1)
    g = np.asarray(tone(Image.fromarray(a.astype('u1')), (72, 96, 70), 1, 1.4)).astype(float); a = a * (1 - blue) + g * blue
    a = a * (0.9 + 0.2 * fab[..., None]); save(patch(Image.fromarray(a.clip(0, 255).astype('u1')), 862, 152, 30, 90), 'lea_outfit.webp')
    save(im('outfit_female_casualsuit01_normal.jpg'), 'lea_outfit_n.webp', 85)
    save(im('outfit_shoes06.jpg', 512), 'malik_shoes.webp'); save(im('outfit_shoes02.jpg', 512), 'lea_shoes.webp')
