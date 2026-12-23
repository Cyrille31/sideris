"""Étoiles faibles (magnitude 7,5 à 10,5) pour les vues zoomées : public/data/deep/NNN.bin
Usage : python3 -I tools/build-deepstars.py <dossier des catalogues stars_*.cat de Stellarium (paquet stellarium-data 23.4)>
Une tuile = une des 320 zones triangulaires de la sphère (grille géodésique de niveau 2), étoiles triées par éclat.
Tuile : 9 float32 (centre, axes u et v), 1 float32 (échelle), puis 8 octets par étoile :
u, v (int24, projection sur le plan tangent), magnitude (uint8, 7 + m/60), B-V (uint8, -0,5 + b/50)."""
import sys, os, glob, struct
import numpy as np
SRC = sys.argv[1]; ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); OUT = ROOT + '/public/data/deep'
YEARS = 26.97  # mouvement propre appliqué jusqu'à fin 2026
nrm = lambda v: v / np.linalg.norm(v, axis=-1, keepdims=True)
G = 0.5 * (1 + 5 ** 0.5); b = 1 / (1 + G * G) ** 0.5; a = b * G
C = np.array([(a,-b,0),(a,b,0),(-a,b,0),(-a,-b,0),(0,a,-b),(0,a,b),(0,-a,b),(0,-a,-b),(-b,0,a),(b,0,a),(b,0,-a),(-b,0,-a)])
T = [(1,0,10),(0,1,9),(0,9,6),(9,8,6),(0,7,10),(6,7,0),(7,6,3),(6,8,3),(11,10,7),(7,3,11),(3,2,11),(2,3,8),(10,11,4),(2,4,11),(5,4,2),(2,8,5),(4,1,10),(4,5,1),(5,9,1),(8,9,5)]
def grid(level):
    tri = [[C[i] for i in t] for t in T]
    for _ in range(level):
        n = []
        for c0, c1, c2 in tri:
            e0, e1, e2 = nrm(c1 + c2), nrm(c2 + c0), nrm(c0 + c1)
            n += [[c0, e2, e1], [e2, c1, e0], [e1, e0, c2], [e0, e1, e2]]
        tri = n
    tri = np.array(tri); c = nrm(tri.sum(1)); u = nrm(np.cross([0, 0, 1.0], c)); return tri, c, u, np.cross(c, u)
def scale(tri, c, u, v):
    m0 = np.einsum('nkj,nj->nk', tri - c[:, None], u); m1 = np.einsum('nkj,nj->nk', tri - c[:, None], v)
    f = 1 / np.sqrt(1 - m0 ** 2 - m1 ** 2); return max(abs(m0 * f).max(), abs(m1 * f).max())
def sg(x, n): x = x.astype(np.int64); return np.where(x >= 1 << (n - 1), x - (1 << n), x)
def read(path):
    d = open(path, 'rb').read(); magic, typ, _, _, lev, mmin, mrng, mst = struct.unpack_from('<Iiiiiiii', d); assert magic == 0x835f040a, hex(magic)
    nz = 20 * 4 ** lev; size = {0: 28, 1: 10, 2: 6}[typ]
    for extra in (0, 1):
        cnt = np.frombuffer(d, '<u4', nz + extra, 32)
        if 32 + 4 * (nz + extra) + int(cnt.sum()) * size == len(d): break
    else: raise SystemExit('taille inattendue ' + path)
    q = np.frombuffer(d, 'u1', offset=32 + 4 * (nz + extra)).reshape(-1, size).astype(np.int64); q = q[:int(cnt[:nz].sum())]
    tri, c, u, v = grid(lev); z = np.repeat(np.arange(nz), cnt[:nz]); dx = dy = 0
    if typ == 0:
        i = q.astype('u1').copy(); x = i[:, 4:8].copy().view('<i4')[:, 0]; y = i[:, 8:12].copy().view('<i4')[:, 0]; bv, m = q[:, 12], q[:, 13]
        dx = i[:, 16:20].copy().view('<i4')[:, 0]; dy = i[:, 20:24].copy().view('<i4')[:, 0]; mx = 2 ** 31 - 1
    elif typ == 1:
        x = sg(q[:, 0] | q[:, 1] << 8 | (q[:, 2] & 15) << 16, 20); y = sg(q[:, 2] >> 4 | q[:, 3] << 4 | q[:, 4] << 12, 20)
        dx = sg(q[:, 5] | (q[:, 6] & 63) << 8, 14); dy = sg(q[:, 6] >> 6 | q[:, 7] << 2 | (q[:, 8] & 15) << 10, 14)
        bv, m = q[:, 8] >> 4 | (q[:, 9] & 7) << 4, q[:, 9] >> 3; mx = 2 ** 19 - 1
    else:
        x = sg(q[:, 0] | q[:, 1] << 8 | (q[:, 2] & 3) << 16, 18); y = sg(q[:, 2] >> 2 | q[:, 3] << 6 | (q[:, 4] & 15) << 14, 18)
        bv, m = q[:, 4] >> 4 | (q[:, 5] & 7) << 4, q[:, 5] >> 3; mx = 2 ** 17 - 1
    s = scale(tri, c, u, v) / mx; pm = np.pi / 180 * 1e-4 / 3600
    P = lambda yr: nrm(c[z] + u[z] * (x * s + dx * pm * yr)[:, None] + v[z] * (y * s + dy * pm * yr)[:, None])
    print(os.path.basename(path), 'type', typ, 'niveau', lev, len(x), 'étoiles', 'mag', mmin / 1000, '+', mrng / 1000, '/', mst)
    return P(0), P(YEARS), (mmin + m * mrng / mst) / 1000, -0.5 + 4 * bv / 127
if __name__ == '__main__':
    R = [read(glob.glob(f'{SRC}/stars_{i}_*.cat')[0]) for i in range(4)]
    P0, P, M, B = (np.concatenate(k) for k in zip(*R)); lvl = np.concatenate([np.full(len(r[2]), i) for i, r in enumerate(R)])
    main = np.fromfile(ROOT + '/public/data/stars.bin', '<f4').reshape(-1, 6); X = nrm(main[:, :3].astype(float))
    # plus proche étoile du catalogue principal : tri en cellules
    from collections import defaultdict
    H = defaultdict(list); k = 400
    for i, p in enumerate(np.floor(X * k).astype(int)): H[tuple(p)].append(i)
    near = np.full(len(P0), 1e9); dm = np.zeros(len(P0)); cell = np.floor(P0 * k).astype(int); hit = np.zeros(len(X), bool); FR = P0 * k - cell; tol = 15 / 206265 * k
    for i, (p, w) in enumerate(zip(cell, FR)):
        rs = [[0] + ([-1] if f < tol else []) + ([1] if f > 1 - tol else []) for f in w]
        for ax in rs[0]:
            for ay in rs[1]:
                for az in rs[2]:
                    for j in H.get((p[0] + ax, p[1] + ay, p[2] + az), ()):
                        e = np.linalg.norm(X[j] - P0[i]) * 206265
                        if e < 15 and lvl[i] < 2: hit[j] = True
                        if e < near[i]: near[i] = e; dm[i] = M[i] - main[j, 3]
    ok = near < 15
    print('étoiles principales retrouvées', hit.sum(), '/', len(X), '| écart médian', np.median(near[ok & (lvl < 2)]).round(3), '" | écart mag médian', np.median(abs(dm[ok & (lvl < 2)])).round(3))
    drop = (near < 3) | ((near < 15) & (abs(dm) < 0.6))
    for l in range(4): print('niveau', l, 'total', (lvl == l).sum(), 'déjà connues', (drop & (lvl == l)).sum())
    keep = ~drop & (lvl >= 1) & (M > 6.9)
    print('gardées', keep.sum(), 'dont mag < 7,5 :', (keep & (M < 7.5)).sum())
    tri, c, u, v = grid(2); sc = scale(tri, c, u, v) * 1.02; os.makedirs(OUT, exist_ok=True)
    Pk, Mk, Bk = P[keep], M[keep], B[keep]
    # zone : triangle qui contient l'étoile
    N = np.stack([np.cross(tri[:, i], tri[:, (i + 1) % 3]) for i in range(3)], 1); zone = np.empty(len(Pk), int)
    for s in range(0, len(Pk), 20000): zone[s:s + 20000] = np.einsum('zkj,nj->nzk', N, Pk[s:s + 20000]).min(2).argmax(1)
    tot = 0
    for z in range(320):
        w = np.where(zone == z)[0]; w = w[np.argsort(Mk[w], kind='stable')]; p = Pk[w] / (Pk[w] @ c[z])[:, None]
        q = lambda ax: np.clip(np.round(p @ ax / sc * 8388607), -8388607, 8388607).astype('<i4').view('u1').reshape(-1, 4)[:, :3]
        rec = np.concatenate([q(u[z]), q(v[z]), np.clip(np.round((Mk[w] - 7) * 60), 0, 255).astype('u1')[:, None], np.clip(np.round((Bk[w] + 0.5) * 50), 0, 255).astype('u1')[:, None]], 1)
        d = np.concatenate([c[z], u[z], v[z], [sc]]).astype('<f4').tobytes() + rec.astype('u1').tobytes(); open(f'{OUT}/{z}.bin', 'wb').write(d); tot += len(d)
    cz = np.bincount(zone, minlength=320); print('tuiles 320, étoiles par tuile', cz.min(), 'à', cz.max(), '| total', round(tot / 1e6, 2), 'Mo')
    c.astype('<f4').tofile(OUT + '/index.bin')
