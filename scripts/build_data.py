#!/usr/bin/env python3
"""Construit les données compactes du planétarium à partir des sources brutes.

Usage : python3 scripts/build_data.py <dossier_sources>
Le dossier doit contenir :
  hyg.csv               (HYG database v4.1, astronexus — CC BY-SA 4.0)
  modern_index.json     (Stellarium skycultures/modern/index.json — GPL)
  ill/*.png             (Stellarium skycultures/modern/illustrations — Free Art License)
et node_modules/d3-celestial/data (BSD-3) doit être installé.
"""
import csv, json, math, os, struct, sys
from PIL import Image

SRC = sys.argv[1]
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'public', 'data')
D3 = os.path.join(ROOT, 'node_modules', 'd3-celestial', 'data')
os.makedirs(OUT, exist_ok=True)
MAG_LIMIT = 7.5

GREEK = {'Alp':'α','Bet':'β','Gam':'γ','Del':'δ','Eps':'ε','Zet':'ζ','Eta':'η','The':'θ','Iot':'ι','Kap':'κ',
         'Lam':'λ','Mu':'μ','Nu':'ν','Xi':'ξ','Omi':'ο','Pi':'π','Rho':'ρ','Sig':'σ','Tau':'τ','Ups':'υ',
         'Phi':'φ','Chi':'χ','Psi':'ψ','Ome':'ω'}

sky = json.load(open(os.path.join(SRC, 'modern_index.json')))
line_hips = set()
for c in sky['constellations']:
    for l in c['lines']:
        line_hips.update(l)
    for a in c.get('image', {}).get('anchors', []):
        line_hips.add(a['hip'])

rows = []
for r in csv.DictReader(open(os.path.join(SRC, 'hyg.csv'))):
    if r['proper'] == 'Sol' or not r['mag']:
        continue
    mag = float(r['mag'])
    hip = int(r['hip']) if r['hip'] else 0
    if mag > MAG_LIMIT and hip not in line_hips:
        continue
    rows.append(r)
rows.sort(key=lambda r: float(r['mag']))

# Noms courants : Stellarium (plus complet) puis HYG
common = {}
for k, v in sky['common_names'].items():
    if k.startswith('HIP '):
        common[int(k[4:])] = v[0].get('native') or v[0].get('english')

buf = bytearray()
vel = bytearray()
hips = []
names = []
for i, r in enumerate(rows):
    ra = float(r['ra']) * 15 * math.pi / 180
    de = float(r['dec']) * math.pi / 180
    x, y, z = math.cos(de) * math.cos(ra), math.cos(de) * math.sin(ra), math.sin(de)
    mag = float(r['mag'])
    ci = float(r['ci']) if r['ci'] else 0.6
    dist = float(r['dist']) if r['dist'] else 0.0
    if dist >= 99999: dist = 0.0
    buf += struct.pack('<6f', x, y, z, mag, ci, dist)
    # vitesse dans l'espace (pc/an, équatorial) pour le mouvement propre sur des millénaires
    ok = dist > 0 and r['vx'] != ''
    vel += struct.pack('<3f', *( (float(r['vx']), float(r['vy']), float(r['vz'])) if ok else (0.0, 0.0, 0.0) ))
    hip = int(r['hip']) if r['hip'] else 0
    hips.append(hip)
    proper = common.get(hip) or r['proper']
    bayer = GREEK.get(r['bayer'], '')
    if bayer and r['comp'] and False: pass
    label = None
    if proper:
        label = proper
    elif bayer and mag <= 4.8:
        label = bayer + ' ' + r['con']
    elif r['flam'] and mag <= 4.0:
        label = r['flam'] + ' ' + r['con']
    if label:
        names.append([i, label, round(mag, 2), (bayer + ' ' + r['con']) if bayer else ''])

open(os.path.join(OUT, 'stars.bin'), 'wb').write(bytes(buf))
open(os.path.join(OUT, 'stars_vel.bin'), 'wb').write(bytes(vel))
open(os.path.join(OUT, 'stars_hip.bin'), 'wb').write(struct.pack('<%di' % len(hips), *hips))
json.dump(names, open(os.path.join(OUT, 'starnames.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
print('étoiles', len(rows), 'noms', len(names))

# Constellations + atlas des illustrations
d3c = {f['id']: f for f in json.load(open(os.path.join(D3, 'constellations.json')))['features']}
TILE = 256
arts = [c for c in sky['constellations'] if 'image' in c]
cols = 10
rows_n = math.ceil(len(arts) / cols)
atlas = Image.new('L', (cols * TILE, rows_n * TILE), 0)
cons = []
ai = 0
for c in sky['constellations']:
    abbr = c['id'].split()[-1]
    f = d3c.get(abbr)
    name_fr = (f['properties'].get('fr') if f else None) or c['common_name']['native']
    name_fr = name_fr.replace(' ', ' ')
    entry = {'abbr': abbr, 'fr': name_fr, 'la': c['common_name']['native'], 'lines': c['lines']}
    if f:
        entry['center'] = f['geometry']['coordinates']
    if 'image' in c:
        im = Image.open(os.path.join(SRC, 'ill', os.path.basename(c['image']['file']))).convert('L')
        w, h = c['image']['size']
        im = im.resize((TILE, TILE), Image.LANCZOS)
        cx, cy = (ai % cols) * TILE, (ai // cols) * TILE
        atlas.paste(im, (cx, cy))
        entry['art'] = {
            'tile': [cx, cy, TILE, TILE],
            'size': [w, h],
            'anchors': [[a['pos'][0], a['pos'][1], a['hip']] for a in c['image']['anchors']],
        }
        ai += 1
    cons.append(entry)
atlas.save(os.path.join(OUT, 'art_atlas.jpg'), quality=88)
json.dump({'atlas': [atlas.size[0], atlas.size[1]], 'constellations': cons},
          open(os.path.join(OUT, 'constellations.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
print('constellations', len(cons), 'illustrations', ai)

# Objets du ciel profond (Messier)
FR = {'M1':'Nébuleuse du Crabe','M8':'Nébuleuse de la Lagune','M13':'Amas d\'Hercule','M16':'Nébuleuse de l\'Aigle',
      'M17':'Nébuleuse Oméga','M20':'Nébuleuse Trifide','M27':'Nébuleuse de l\'Haltère','M31':'Galaxie d\'Andromède',
      'M33':'Galaxie du Triangle','M42':'Nébuleuse d\'Orion','M44':'La Crèche','M45':'Les Pléiades','M51':'Galaxie du Tourbillon',
      'M57':'Nébuleuse de la Lyre','M63':'Galaxie du Tournesol','M64':'Galaxie de l\'Œil Noir','M81':'Galaxie de Bode',
      'M82':'Galaxie du Cigare','M83':'Galaxie du Moulinet austral','M97':'Nébuleuse du Hibou','M101':'Galaxie du Moulinet',
      'M104':'Galaxie du Sombrero','M6':'Amas du Papillon','M7':'Amas de Ptolémée','M11':'Amas du Canard sauvage',
      'M24':'Nuage stellaire du Sagittaire','M43':'Nébuleuse de De Mairan','M78':'Nébuleuse M78','M76':'Petite Haltère',
      'M87':'Virgo A','M22':'Amas du Sagittaire','M4':'Amas M4','M5':'Amas M5','M3':'Amas M3','M92':'Amas M92'}
dsos = []
for f in json.load(open(os.path.join(D3, 'messier.json')))['features']:
    p = f['properties']
    dim = [float(x) for x in str(p.get('dim') or '1').split('x') if x]
    if len(dim) == 1: dim.append(dim[0])
    lon, lat = f['geometry']['coordinates']
    dsos.append({'id': f['id'], 'ngc': p.get('desig', ''), 'name': FR.get(f['id'], p.get('alt') or ''),
                 'type': p['type'], 'mag': p.get('mag') or 9, 'dim': dim, 'ra': lon % 360, 'dec': lat})
# quelques objets hors Messier très connus
extra = [
    {'id': 'NGC 869/884', 'ngc': 'NGC 869', 'name': 'Double amas de Persée', 'type': 'oc', 'mag': 3.7, 'dim': [60, 30], 'ra': 35.0, 'dec': 57.13},
    {'id': 'LMC', 'ngc': '', 'name': 'Grand Nuage de Magellan', 'type': 'i', 'mag': 0.9, 'dim': [645, 550], 'ra': 80.89, 'dec': -69.76},
    {'id': 'SMC', 'ngc': 'NGC 292', 'name': 'Petit Nuage de Magellan', 'type': 'i', 'mag': 2.7, 'dim': [320, 185], 'ra': 13.19, 'dec': -72.83},
    {'id': 'NGC 5139', 'ngc': 'NGC 5139', 'name': 'Omega du Centaure', 'type': 'gc', 'mag': 3.9, 'dim': [36, 36], 'ra': 201.7, 'dec': -47.48},
    {'id': 'NGC 7000', 'ngc': 'NGC 7000', 'name': 'Nébuleuse de l\'Amérique du Nord', 'type': 'en', 'mag': 4, 'dim': [120, 100], 'ra': 314.7, 'dec': 44.33},
    {'id': 'NGC 253', 'ngc': 'NGC 253', 'name': 'Galaxie du Sculpteur', 'type': 's', 'mag': 7.1, 'dim': [27, 7], 'ra': 11.89, 'dec': -25.29},
    {'id': 'NGC 3372', 'ngc': 'NGC 3372', 'name': 'Nébuleuse de la Carène', 'type': 'en', 'mag': 1, 'dim': [120, 120], 'ra': 161.27, 'dec': -59.87},
]
dsos += extra
json.dump(dsos, open(os.path.join(OUT, 'dso.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
print('dso', len(dsos))

# Voie lactée : on arrondit les coordonnées
def rnd(o):
    if isinstance(o, float): return round(o, 2)
    if isinstance(o, list): return [rnd(x) for x in o]
    return o
mw = json.load(open(os.path.join(D3, 'mw.json')))
out = [rnd(f['geometry']['coordinates']) for f in mw['features']]
json.dump(out, open(os.path.join(OUT, 'milkyway.json'), 'w'), separators=(',', ':'))
print('voie lactée ok')
