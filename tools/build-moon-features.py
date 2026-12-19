# Noms des formations lunaires (cratères, mers, monts…) pour « zoom sur le cratère Cyrillus ».
# Source : CelestiaContent, data/moon_locs.ssc (GPL-2.0-or-later), tiré du répertoire de nomenclature de l'UAI.
# Usage : python3 tools/build-moon-features.py chemin/vers/moon_locs.ssc
import json, re, sys

src = open(sys.argv[1], encoding='utf-8').read()
out = []
for m in re.finditer(r'Location\s+"([^"]+)"\s+"Sol/Earth/Moon"\s*\{(.*?)\}', src, re.S):
    name, body = m.group(1), m.group(2)
    ll = re.search(r'LongLat\s*\[\s*([-\d.]+)\s+([-\d.]+)', body)
    size = re.search(r'Size\s+([-\d.]+)', body)
    typ = re.search(r'Type\s+"([A-Z]+)"', body)
    if not ll: continue
    lon = float(ll.group(1)); lat = float(ll.group(2))
    if lon > 180: lon -= 360
    out.append([name, round(lon, 2), round(lat, 2), round(float(size.group(1)) if size else 0, 1), typ.group(1) if typ else ''])
json.dump({'source': 'CelestiaContent moon_locs.ssc (UAI), GPL-2.0-or-later', 'f': out}, open('public/data/moon_features.json', 'w'), ensure_ascii=False, separators=(',', ':'))
print(len(out), 'formations')
