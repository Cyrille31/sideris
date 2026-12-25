#!/usr/bin/env python3
"""Construit public/data/cultures/<culture>.json (+ illustrations) à partir d'une copie du dépôt
Stellarium « stellarium-skycultures ».  Usage : python3 tools/build-cultures.py <chemin du dépôt>"""
import json, os, re, shutil, sys

SRC = sys.argv[1]
OUT = os.path.join(os.path.dirname(__file__), '..', 'public', 'data', 'cultures')
CULTURES = {
    'chinese': ('Chine', 'Stellarium « chinese » (Sun Xiaochun, Kistemaker…)', 'GPL v2'),
    'norse': ('Scandinavie (Vikings)', 'Stellarium « norse » (Jonas Persson, S. M. Hoffmann)', 'CC BY-SA'),
    'navajo': ('Navajos', 'Stellarium « navajo » (Karrie Berglund, Digitalis)', 'GPL v2'),
    'blackfoot': ('Pieds-Noirs', 'Stellarium « blackfoot » (d\'après D. S. Miller)', 'CC BY-SA'),
    'egyptian': ('Égypte ancienne', 'Stellarium « egyptian » (Karrie Berglund, d\'après J. A. Belmonte)', 'GPL v2'),
    'inuit': ('Inuits', 'Stellarium « inuit » (K. Berglund ; dessins Johan Meuris)', 'GPL v2 ; dessins Licence Art Libre'),
    'aztec': ('Aztèques', 'Stellarium « aztec »', 'GPL v2'),
    'boorong': ('Aborigènes Boorong (Australie)', 'Stellarium « boorong » (John Morieson, Alex Cherney)', 'CC BY-SA'),
}

# noms français choisis pour les balades (les traductions de Stellarium sont parfois approximatives)
NAMES = {
    'chinese:039': 'Běidǒu, le Boisseau du Nord', 'chinese:032': 'Muraille ouest de la Cité pourpre', 'chinese:033': 'Muraille est de la Cité pourpre',
    'chinese:304': 'Zhīnǚ, la Tisserande', 'chinese:093': 'Hégǔ, le Tambour de la rivière', 'chinese:003': 'Shēn, les Trois Étoiles',
    'chinese:026': 'Xīn, le Cœur', 'chinese:097': 'Húshǐ, l\'Arc et la Flèche', 'chinese:234': 'Tiānláng, le Loup céleste',
    'norse:001': 'Orteil d\'Aurvandil', 'norse:002': 'Gueule du Loup', 'norse:003': 'Les Pêcheurs', 'norse:004': 'Chariot de la Femme',
    'norse:005': 'Chariot de l\'Homme', 'norse:006': 'Champ de bataille des Ases',
    'blackfoot:001': 'Les Sept Frères et leur Sœur', 'blackfoot:002': 'Chef-des-Cendres et Resté-Derrière',
    'blackfoot:003': 'Doigts de l\'Homme-Araignée', 'blackfoot:004': 'Hutte de l\'Homme-Araignée',
    'navajo:001': 'L\'Homme qui tourne', 'navajo:002': 'La Femme qui tourne', 'navajo:005': 'Dilyéhé',
    'egyptian:001': 'Meskhetiu, la Patte du taureau', 'egyptian:005': 'Sah (Osiris)', 'egyptian:008': 'Sopdet (Sirius)',
    'inuit:001': 'Aagjuuk, les Deux Rayons de soleil', 'inuit:003': 'Qimmiit, les Chiens', 'inuit:004': 'Quturjuuk, les Clavicules',
    'inuit:006': 'Tukturjuit, les Caribous', 'inuit:008': 'Sakiattiak, le Sternum', 'inuit:009': 'Ullaktut, les Coureurs',
    'aztec:001': 'Mamalhuaztli, les Bâtons à feu', 'aztec:002': 'Tianquiztli, le Marché', 'aztec:003': 'Citlaltlachtli, le Jeu de balle',
    'aztec:004': 'Xonecuilli', 'aztec:005': 'Colotlixayac, la Face du scorpion',
    'boorong:Nln': 'Neilloan, le Leipoa', 'boorong:Pur': 'Purra, le Kangourou roux', 'boorong:Yur': 'Yurree, le Cacatoès',
    'boorong:Wjl': 'Wanjel, la Tortue', 'boorong:Wpl': 'Warepil, l\'Aigle', 'boorong:War': 'War, le Corbeau', 'boorong:Tch': 'Tchingal, l\'Émeu',
}

def po(path):
    d, cur = {}, None
    if not os.path.exists(path): return d
    txt = open(path, encoding='utf-8').read()
    for m in re.finditer(r'msgid "((?:[^"\\]|\\.)*)"\s*\nmsgstr "((?:[^"\\]|\\.)*)"', txt):
        if m.group(2): d[m.group(1)] = m.group(2)
    return d

ART = json.load(open(os.path.join(os.path.dirname(__file__), 'art', 'art.json'), encoding='utf-8')) if os.path.exists(os.path.join(os.path.dirname(__file__), 'art', 'art.json')) else {}
os.makedirs(OUT, exist_ok=True)
for key, (title, credit, lic) in CULTURES.items():
    base = os.path.join(SRC, key)
    data = json.load(open(os.path.join(base, 'index.json'), encoding='utf-8'))
    fr = po(os.path.join(base, 'po', 'fr.po'))
    cons = []
    for c in data.get('constellations', []):
        cn = c.get('common_name', {})
        en = cn.get('english') or cn.get('native') or c['id']
        cid = c['id'].split()[-1]
        e = {'id': cid, 'fr': NAMES.get(f'{key}:{cid}', fr.get(en, en)), 'en': en,
             'native': cn.get('native') or cn.get('pronounce') or '',
             'lines': [l for l in c.get('lines', []) if isinstance(l, list) and all(isinstance(h, int) for h in l)]}
        im = c.get('image')
        if im and os.path.exists(os.path.join(base, im['file'])):
            fn = os.path.basename(im['file'])
            os.makedirs(os.path.join(OUT, key), exist_ok=True)
            shutil.copy(os.path.join(base, im['file']), os.path.join(OUT, key, fn))
            e['img'] = {'file': f'{key}/{fn}', 'size': im['size'], 'anchors': [[a['pos'][0], a['pos'][1], a['hip']] for a in im['anchors']]}
        if not e.get('img') and f'{key}:{cid}' in ART: e['img'] = ART[f'{key}:{cid}']   # figures dessinées pour Astrolune (tools/art)
        if e['lines'] or e.get('img'): cons.append(e)
    json.dump({'id': key, 'title': title, 'credit': credit, 'license': lic, 'cons': cons},
              open(os.path.join(OUT, key + '.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print(key, len(cons), sum(1 for c in cons if c.get('img')))
