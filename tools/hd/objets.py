# ajoute à hd.json les objets nommés (disques, jets, objets étranges…) : [source, ra, dec, rayon, nom, autres noms, description]
import json,sys,math,urllib.request
sys.path.insert(0,'pylib'); from mocpy import MOC; import astropy.units as u, numpy as np
p='/home/user/sideris/public/data/hd.json'; d=json.load(open(p)); d['objects']=[o[:4] for o in d['objects'] if (len(o)==4 or not o[4]) and not (o[0]=='hst' and abs(o[1]-274.713)<.001) and abs(o[1]-159.22)>.05 and abs(o[1]-269.64)>.06]
E=[
('hst',258.435,-37.103,.0165,'NGC 6302','Papillon','Nébuleuse planétaire'),
('hst',112.295,20.9115,.0085,'NGC 2392','Nébuleuse du Clown, Clown, Nébuleuse de l\'Esquimau','Nébuleuse planétaire'),
('hst',67.910,18.2327,.01,'HL Tauri','HL Tau','Très jeune étoile dans son cocon'),
('hst',67.9060,18.2067,.005,'HH 30','Disque de HH 30','Disque vu par la tranche, et ses jets'),
('jwst',69.974,26.0528,.017,'L1527','Protoétoile du Sablier, Protoétoile L1527','Étoile en train de naître'),
('jwst',55.985,32.0125,.018,'HH 211','Jet HH 211','Jets d\'une étoile naissante'),
('jwst',126.43,-51.01,.025,'HH 46/47','Jets HH 46 47','Jets de deux étoiles naissantes'),
('eso',85.963,-1.048,.022,'HH 212','Jet HH 212','Jets d\'une étoile naissante'),
('eso',165.46628,-34.70474,.0003,'TW Hydrae','Disque de TW Hydrae','Disque où naissent des planètes'),
('hst',86.821,-51.0665,.0045,'Disque de Bêta Pictoris','Disque de Beta Pictoris','Disque de poussière vu par la tranche'),
('eso',344.4110,-29.6242,.0041,'Anneau de Fomalhaut','Disque de Fomalhaut','Anneau de poussière autour de Fomalhaut'),
('eso',252.31373,-14.36918,.0005,'AS 209','Disque AS 209','Disque où naissent des planètes'),
('eso',239.0382,-37.9350,.0011,'IM Lupi','Disque IM Lupi, IM Lup','Disque où naissent des planètes'),
('eso',269.08896,-21.95667,.0006,'HD 163296','Disque HD 163296','Disque où naissent des planètes'),
('hst',161.02,-59.49,.025,'HH 901','Montagne mystique, Mystic Mountain','Pilier de la nébuleuse de la Carène'),
('hst',159.238,-58.637,.036,'Falaises cosmiques','Falaises de la Carène, Cosmic Cliffs','Bord d\'une bulle creusée par de jeunes étoiles'),
('hst',274.7205,-13.8405,.045,'Piliers de la création','Piliers de la nébuleuse de l\'Aigle, Pillars of creation','Colonnes de gaz et de poussière dans M16'),
('hst',161.265,-59.6845,.0042,'Homoncule d\'Êta Carinae','Homoncule, Eta Carinae','Nuage éjecté par une étoile géante'),
('hst',106.0212,-3.8508,.019,'V838 Monocerotis','V838 Mon, Écho de lumière','Écho de lumière d\'une étoile'),
('hst',94.9927,-10.6374,.0055,'Rectangle rouge','HD 44179, Nébuleuse du Rectangle rouge, Red Rectangle','Étoile mourante'),
('dessin',275.3155,-13.0258,.0032,'Carré rouge (MWC 922)','MWC 922, Étoile carrée, Nébuleuse du Carré rouge, Red Square','Étoile chaude (dessin, pas une photo)'),
('hst',191.1917,-54.5186,.01,'Nébuleuse du Boomerang','Boomerang','Le lieu le plus froid connu'),
('hst',315.5783,36.6938,.009,'Nébuleuse de l\'Œuf','Œuf, Egg nebula','Étoile mourante'),
('hst',269.639,66.633,.0044,'NGC 6543','Œil de Chat, Nébuleuse de l\'Œil de Chat','Nébuleuse planétaire'),
('jwst',246.6,-24.4,.045,'Rho Ophiuchi','Nuage de Rho Ophiuchi','Pouponnière d\'étoiles la plus proche'),
('hst',350.170,61.1805,.038,'NGC 7635','Nébuleuse de la Bulle','Bulle soufflée par une étoile massive'),
('hst',191.54,30.727,.028,'NGC 4676','Galaxies des Souris, Les Souris','Deux galaxies en collision'),
('hst',229.3117,21.5853,.0072,'Objet de Hoag','Galaxie de Hoag, Hoag','Galaxie en anneau'),
('jwst',9.4213,-33.716,.0145,'Galaxie de la Roue de Chariot','Roue de charrette, Cartwheel, Roue de Chariot','Galaxie en anneau'),
('hst',35.377,39.366,.024,'Arp 273','Galaxies de la Rose, La Rose','Deux galaxies en interaction'),
('hst',241.516,55.425,.026,'Galaxie du Têtard','Têtard, Arp 188, Tadpole','Galaxie déformée par une rencontre'),
('hst',204.896,-67.38,.0042,'Nébuleuse du Sablier','MyCn 18, Sablier','Nébuleuse planétaire'),
('hst',81.867,-12.697,.0032,'Nébuleuse du Spirographe','IC 418, Spirographe','Nébuleuse planétaire'),
('hst',156.02,-57.757,.045,'Westerlund 2','Amas Westerlund 2','Amas de jeunes étoiles géantes'),
('hst',306.86,37.38,.024,'Sharpless 2-106','S106, Ange des neiges','Jeune étoile massive dans son nuage'),
('hst',22.38,-73.56,.026,'NGC 602','','Jeune amas du Petit Nuage de Magellan'),
('jwst',14.77,-72.17,.036,'NGC 346','','Jeune amas du Petit Nuage de Magellan'),
('jwst',350.86,58.815,.055,'Cassiopée A','Cas A, Cassiopeia A','Reste d\'une étoile explosée'),
('jwst',110.83,-73.454,.016,'SMACS 0723','Champ profond de Webb, Champ profond James Webb','Amas de galaxies et galaxies très lointaines'),
('hst',53.16,-27.79,.026,'Champ ultra-profond de Hubble','Hubble Ultra Deep Field, HUDF','Près de dix mille galaxies'),
('hst',39.97,-1.58,.024,'Abell 370','Le Dragon','Amas de galaxies et mirages gravitationnels'),
('jwst',287.88,16.861,.015,'WR 124','Étoile Wolf-Rayet WR 124','Étoile géante qui perd ses couches'),
('hst',84.676,-69.1,.09,'Cœur de la Tarentule','R136, 30 Doradus','Pouponnière d\'étoiles géantes'),
]
a=np.arange(0,6.283,.35)
for s,ra,de,r,n,al,inf in E:
    if s!='dessin':
        M=MOC.from_fits(s+'.fits'); q=np.concatenate([np.stack([ra+r*k*np.cos(a)/math.cos(math.radians(de)),de+r*k*np.sin(a)],1) for k in (.3,.6,.9)])
        c=M.contains_lonlat((q[:,0]%360)*u.deg,q[:,1]*u.deg).mean()
        if c<.93: print(n,round(c,2))
    d['objects'].append([s,ra,de,r,n,al,inf])
# M51 : fond du ciel retiré et mélange « éclaircir », sinon le cadre se voit
for o in d['objects']:
    if o[0]=='hst' and abs(o[1]-202.47)<.05 and abs(o[2]-47.2)<.06: o+=['','','',.17]; print('M51')
    for a,b in ((49.92,-19.41),(180.47,-18.88)):
        if o[0]=='hst' and len(o)==4 and abs(o[1]-a)<.06 and abs(o[2]-b)<.06: o+=['','','',.04]; print(a)
d['sources']['dessin']={'draw':1,'credit':'Dessin, pas une photo (d\'après P. Tuthill et J. Lloyd)','z':6}
json.dump(d,open(p,'w'),ensure_ascii=False,separators=(',',':')); print(len(d['objects']))
