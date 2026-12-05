#!/usr/bin/env python3
"""Ajoute le nom (champ « n ») de chaque photo de public/data/nebulae.json, affiché quand on touche la photo.

Usage : python3 scripts/name_photos.py <OpenNGC/database_files>
Le nom vient du nom de fichier (catalogues IC, Sh2, RCW, Barnard, LDN, LBN, vdB, Abell, UGC, PGC…),
complété par le nom usuel d'OpenNGC (github.com/mattiaverga/OpenNGC) ou par un nom français connu.
"""
import csv, json, os, re, sys

root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ongc = {}
for f in ('NGC.csv', 'addendum.csv'):
    p = os.path.join(sys.argv[1], f)
    if os.path.exists(p):
        for r in csv.DictReader(open(p, encoding='utf-8'), delimiter=';'):
            ongc[r['Name']] = r

FR = {  # noms usuels français
    'IC 59': 'Nébuleuses de Gamma Cassiopeiae', 'IC 405': 'Nébuleuse de l\'Étoile flamboyante', 'IC 410': 'Nébuleuse des Têtards',
    'IC 418': 'Nébuleuse du Spirographe', 'IC 434': 'Nébuleuse de la Tête de Cheval', 'IC 443': 'Nébuleuse de la Méduse (IC 443)',
    'IC 1318': 'Région de Gamma Cygni', 'IC 1396': 'Nébuleuse de la Trompe d\'éléphant', 'IC 1805': 'Nébuleuse du Cœur', 'IC 1848': 'Nébuleuse de l\'Âme',
    'IC 2118': 'Nébuleuse de la Tête de sorcière', 'IC 2177': 'Nébuleuse de la Mouette', 'IC 2944': 'Nébuleuse du Poulet courant',
    'IC 4628': 'Nébuleuse de la Crevette', 'IC 5146': 'Nébuleuse du Cocon', 'IC 5076': 'Nébuleuse par réflexion du Cygne',
    'IC 1613': 'Galaxie naine IC 1613', 'IC 10': 'Galaxie naine IC 10', 'IC 342': 'Galaxie cachée', 'IC 348': 'Amas de Persée',
    'IC 2395': 'Amas des Voiles', 'IC 4592': 'Nébuleuse de la Tête de cheval bleue', 'IC 4601': 'Nébuleuse par réflexion du Scorpion',
    'Sh2-101': 'Nébuleuse de la Tulipe', 'Sh2-155': 'Nébuleuse de la Grotte', 'Sh2-129': 'Nébuleuse du Calmar volant (Sh2-129)',
    'Sh2-240': 'Simeis 147 (Nébuleuse du Spaghetti)', 'Sh2-106': 'Nébuleuse de l\'Ange de neige', 'Sh2-1': 'Sh2-1',
    'Sh2-188': 'Nébuleuse de la Crevette de Cassiopée', 'Sh2-264': 'Anneau de Lambda Orionis', 'Sh2-308': 'Nébuleuse de la Bulle du Chien',
    'Sh2-136': 'Nébuleuse du Fantôme', 'Sh2-170': 'Petit Cocon', 'Sh2-54': 'Sh2-54', 'Sh2-261': 'Nébuleuse de Lower',
    'Barnard 33': 'Tête de Cheval', 'Barnard 72': 'Nébuleuse du Serpent', 'Barnard 142': 'Nébuleuse obscure E de Barnard',
    'Barnard 150': 'Nébuleuse de l\'Hippocampe', 'Barnard 22': 'Nébuleuse obscure Barnard 22', 'LDN 1622': 'Nébuleuse du Croque-mitaine',
    'LDN 673': 'Nébuleuse obscure de l\'Aigle', 'RCW 86': 'Rémanent de la supernova SN 185', 'RCW 49': 'Région de Westerlund 2',
    'NGC 6543': 'Nébuleuse de l\'Œil de chat', 'NGC 3242': 'Nébuleuse du Fantôme de Jupiter', 'NGC 6334': 'Nébuleuse de la Patte de chat',
    'NGC 6357': 'Nébuleuse Guerre et Paix', 'NGC 4631': 'Galaxie de la Baleine', 'NGC 4676': 'Galaxies des Souris', 'NGC 7293': 'Nébuleuse de l\'Hélice',
    'NGC 2392': 'Nébuleuse de l\'Esquimau', 'NGC 2237': 'Nébuleuse de la Rosette', 'NGC 2244': 'Amas de la Rosette', 'NGC 6960': 'Dentelles du Cygne (ouest)',
    'NGC 6992': 'Dentelles du Cygne (est)', 'NGC 6995': 'Dentelles du Cygne (est)', 'NGC 281': 'Nébuleuse Pacman', 'NGC 7635': 'Nébuleuse de la Bulle',
    'NGC 6888': 'Nébuleuse du Croissant', 'NGC 2264': 'Nébuleuse du Cône et amas de l\'Arbre de Noël', 'NGC 1499': 'Nébuleuse Californie',
    'NGC 7000': 'Nébuleuse de l\'Amérique du Nord', 'NGC 5128': 'Centaurus A', 'NGC 4565': 'Galaxie de l\'Aiguille', 'NGC 891': 'Galaxie NGC 891 (vue par la tranche)',
    'NGC 7331': 'Galaxie NGC 7331', 'NGC 2359': 'Casque de Thor', 'NGC 1977': 'Nébuleuse de l\'Homme qui court', 'NGC 2024': 'Nébuleuse de la Flamme',
    'NGC 1333': 'Nébuleuse NGC 1333', 'NGC 7023': 'Nébuleuse de l\'Iris', 'NGC 6826': 'Nébuleuse clignotante', 'NGC 7662': 'Boule de neige bleue',
    'NGC 7009': 'Nébuleuse Saturne', 'NGC 6302': 'Nébuleuse du Papillon', 'NGC 2070': 'Nébuleuse de la Tarentule', 'NGC 4038': 'Galaxies des Antennes',
    'NGC 1300': 'Galaxie spirale barrée NGC 1300', 'NGC 6939': 'Amas NGC 6939', 'NGC 6946': 'Galaxie du Feu d\'artifice', 'NGC 2403': 'Galaxie NGC 2403',
    'NGC 7789': 'Rose de Caroline', 'NGC 457': 'Amas de la Chouette', 'NGC 3628': 'Galaxie du Hamburger', 'NGC 4449': 'Galaxie de la Boîte',
    'vdB 152': 'Nébuleuse du Fantôme de Céphée', 'Abell 39': 'Nébuleuse planétaire Abell 39', 'Abell 31': 'Nébuleuse planétaire Abell 31',
}
SPECIAL = {
    'rho': 'Nuages de Rho Ophiuchi', 'barnard_loop': 'Boucle de Barnard', 'calabash': 'Nébuleuse de la Calebasse',
    'cassiopeia_a': 'Cassiopée A (rémanent de supernova)', 'frosty_leo': 'Nébuleuse Frosty Leo', 'GammaCygni': 'IC 1318 — Région de Gamma Cygni',
    'Jones-Emberson1': 'Jones-Emberson 1 (nébuleuse planétaire)', 'Medusa': 'Nébuleuse de la Méduse (Abell 21)', 'necklace': 'Nébuleuse du Collier',
    'red_rectangle': 'Nébuleuse du Rectangle rouge', 'darkshark': 'Nébuleuse du Requin noir (LDN 1235)', 'jones1': 'Jones 1 (nébuleuse planétaire)',
    'velasnr': 'Rémanent de supernova des Voiles', 'westerlund': 'Westerlund 1 (amas d\'étoiles)', 'wilds': 'Triplet de Wild',
    'wr134': 'WR 134 (étoile de Wolf-Rayet)', 'cas': 'IC 59 / IC 63 — Nébuleuses de Gamma Cassiopeiae', 'coma_cluster': 'Amas de galaxies de la Chevelure',
    'fornax_cluster': 'Amas de galaxies du Fourneau', 'hercules_cluster': 'Amas de galaxies d\'Hercule', 'hydra_cluster': 'Amas de galaxies de l\'Hydre',
    'leo_cluster': 'Amas de galaxies du Lion', 'perseus_cluster': 'Amas de galaxies de Persée', 'virgo_cluster': 'Amas de galaxies de la Vierge',
    'pleiades': 'M45 — Pléiades', 'lmc': 'Grand Nuage de Magellan', 'smc': 'Petit Nuage de Magellan', 'etaCarinae': 'NGC 3372 — Nébuleuse de la Carène',
}
CATS = [(r'ic(\d+)', 'IC {}'), (r'sh2-(\d+)', 'Sh2-{}'), (r'rcw(\d+)', 'RCW {}'), (r'barnard(\d+)', 'Barnard {}'), (r'ldn(\d+)', 'LDN {}'),
        (r'lbn(\d+)', 'LBN {}'), (r'vdb(\d+)', 'vdB {}'), (r'abell(\d+)', 'Abell {}'), (r'ced(\d+)', 'Ced {}'), (r'dwb(\d+)', 'DWB {}'),
        (r'u(\d+)', 'UGC {}'), (r'p(\d+)', 'PGC {}'), (r'n(\d+)', 'NGC {}'), (r'm(\d+)', 'M{}')]


def ongc_name(cid):
    m = re.match(r'(NGC|IC) (\d+)$', cid)
    key = f'{m.group(1)}{int(m.group(2)):04d}' if m else cid.replace(' ', '')
    r = ongc.get(key)
    return (r or {}).get('Common names', '').split(',')[0].strip()


def name_of(u, dso):
    stem = re.sub(r'\.png$', '', u)
    for k, v in SPECIAL.items():
        if stem == k or stem.startswith(k + '-') or stem.startswith(k + '_') or (k in ('lmc', 'smc', 'rho', 'etaCarinae') and stem.startswith(k)):
            return v
    for rx, fmt in CATS:
        m = re.match(rx, stem)
        if m:
            cid = fmt.format(int(m.group(1)))
            if cid in dso:
                return dso[cid]
            nm = FR.get(cid) or ongc_name(cid)
            return f'{cid} — {nm}' if nm and nm != cid else cid
    return ''


cat = json.load(open(os.path.join(root, 'public', 'data', 'dso.json'), encoding='utf-8'))
dso = {}
for o in cat:
    full = f"{o['id']} — {o['name']}" if o.get('name') else o['id']
    dso[o['id']] = full
    if o.get('ngc'):
        dso[o['ngc'].split('/')[0].strip()] = full
p = os.path.join(root, 'public', 'data', 'nebulae.json')
d = json.load(open(p, encoding='utf-8'))
for t in d['tiles']:
    t['n'] = name_of(t['u'], dso)
json.dump(d, open(p, 'w'), ensure_ascii=False, separators=(',', ':'))
print(sum(1 for t in d['tiles'] if t['n']), '/', len(d['tiles']), 'photos nommées')
