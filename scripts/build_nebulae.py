#!/usr/bin/env python3
"""Index des photos de galaxies et nébuleuses de Stellarium (nebulae/default/textures.json).

Usage : python3 scripts/build_nebulae.py <textures.json> <commit>
Les images ne sont pas copiées : l'application les télécharge au besoin depuis le dépôt
public de Stellarium, à la version (commit) indiquée. Crédits : voir le champ « cr ».
"""
import json, os, re, sys

src, commit = sys.argv[1], sys.argv[2]
d = json.loads(open(src, encoding='utf-8').read(), strict=False)
out = []
for t in d['subTiles']:
    u = t['imageUrl']
    cr = t.get('imageCredits') or {}
    credit = cr.get('short') or cr.get('Short') or ''
    # identifiant de l'objet correspondant dans notre catalogue (M…, NGC…)
    key = ''
    m = re.match(r'm(\d+)', u)
    n = re.match(r'n(\d+)', u)
    if m: key = 'M' + m.group(1)
    elif u == 'pleiades.png': key = 'M45'
    elif u == 'virgo_cluster.png': key = 'M84'
    elif n: key = 'NGC ' + n.group(1)
    elif u.startswith('lmc_'): key = 'LMC'
    elif u.startswith('smc'): key = 'SMC'
    elif u.startswith('etaCarinae'): key = 'NGC 3372'
    out.append({
        'u': u, 'k': key,
        'c': [[round(a, 4), round(b, 4)] for a, b in t['worldCoords'][0]],
        'mr': round(t.get('minResolution', 0.2), 4),
        'mb': t.get('maxBrightness', 13),
        'cr': credit,
    })
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
json.dump({'base': f'https://raw.githubusercontent.com/Stellarium/stellarium/{commit}/nebulae/default/', 'tiles': out},
          open(os.path.join(root, 'public', 'data', 'nebulae.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
print(len(out), 'photos indexées')
