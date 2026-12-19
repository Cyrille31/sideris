#!/usr/bin/env python3
"""Rend les figures SVG (fig_*.py) en images WebP pour public/data/cultures/ et écrit art.json (ancres)."""
import json, os, sys, subprocess, importlib.util, tempfile
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from style import svg
L = json.load(open(os.path.join(HERE, 'layout.json')))
OUT = os.path.join(HERE, '..', '..', 'public', 'data', 'cultures')
only = sys.argv[1].split(',') if len(sys.argv) > 1 and sys.argv[1] else None
figs = {}
for f in sorted(os.listdir(HERE)):
    if f.startswith('fig_') and f.endswith('.py'):
        spec = importlib.util.spec_from_file_location(f[:-3], os.path.join(HERE, f)); m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
        figs.update(m.F)
tmp = tempfile.mkdtemp()
jobs = []
for ref, body in figs.items():
    if only and ref not in only: continue
    p = os.path.join(tmp, ref.replace(':', '_') + '.svg'); open(p, 'w').write(svg(body)); jobs.append((ref, p))
# rendu avec Chromium
js = os.path.join(tmp, 'r.cjs')
open(js, 'w').write("""const { chromium } = require('playwright'); const fs = require('fs');
(async () => { const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1024, height: 1024 } });
for (const f of process.argv.slice(2)) { await p.setContent('<html><body style="margin:0;background:#000">' + fs.readFileSync(f, 'utf8') + '</body></html>'); await p.screenshot({ path: f.replace('.svg', '.png') }); }
await b.close(); })();""")
subprocess.run(['node', js] + [p for _, p in jobs], check=True)
from PIL import Image
meta = json.load(open(os.path.join(HERE, 'art.json'))) if os.path.exists(os.path.join(HERE, 'art.json')) else {}
for ref, p in jobs:
    cu, cid = ref.split(':')
    im = Image.open(p.replace('.svg', '.png')).convert('RGB')
    os.makedirs(os.path.join(OUT, cu), exist_ok=True)
    im.resize((768, 768), Image.LANCZOS).save(os.path.join(OUT, cu, f'art_{cid}.webp'), quality=82)
    im.save(os.path.join(tmp, ref.replace(':', '_') + '_full.png'))
    # ancres : trois coins de l'image, avec leur direction exacte dans le ciel (projection gnomonique du gabarit)
    B = L[ref]['basis']; sc = 768 / 1024
    def dirof(x, y):
        v = [B['f'][i] + B['right'][i] * (x - 512) / B['s'] + B['up'][i] * (512 - y) / B['s'] for i in range(3)]
        n = sum(c * c for c in v) ** 0.5
        return [round(c / n, 7) for c in v]
    anc = [[round(x * sc), round(y * sc), None] + dirof(x, y) for x, y in [(0, 0), (1024, 0), (0, 1024)]]
    meta[ref] = {'file': f'{cu}/art_{cid}.webp', 'size': [768, 768], 'anchors': anc}
json.dump(meta, open(os.path.join(HERE, 'art.json'), 'w'), indent=1)
print('tmp', tmp)
