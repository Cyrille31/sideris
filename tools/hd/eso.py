# images de l'ESO ajoutées à hd.json (1.46.0) : [ra, dec, rayon, nom, autres noms, description] ; le cadre est ajusté à la carte de couverture (MOC) du CDS
import sys,json,math,os
W=sys.argv[1];sys.path.insert(0,W+'/pylib')
from mocpy import MOC; import astropy.units as u, numpy as np
m=MOC.from_fits(W+'/Moc.fits');P='/home/user/sideris/public/data/hd.json';D=json.load(open(P))
G,N,PN,SN='Galaxie','Nébuleuse','Nébuleuse planétaire','Reste de supernova'
E=[
(225.72,-41.93,.36,'SN 1006','Supernova de 1006','Reste de la supernova la plus brillante jamais notée, vue en l\'an 1006'),
(127.87,-43.89,1.4,'Rémanent des Voiles','Supernova des Voiles, Vela','Filaments d\'une étoile qui a explosé il y a environ 11 000 ans'),
(64.85,27.36,.6,'Filament du Taureau','Barnard 211, Barnard 213, Nuage du Taureau','Nuage de poussière froide où naissent des étoiles'),
(92.0,-6.39,.48,'Monoceros R2','Mon R2, NGC 2170','Pouponnière d\'étoiles, en infrarouge'),
(167.44,-76.59,.4,'Cederblad 112','Ced 112, Nuage du Caméléon','Nébuleuse par réflexion'),
(166.93,-77.62,.12,'Cederblad 111','Ced 111, HD 97048','Nébuleuse par réflexion'),
(258.1,-38.45,.4,'RCW 120','','Bulle de gaz soufflée par une étoile massive'),
(100.24,9.6,.42,'Nébuleuse du Cône','Cône, NGC 2264, Sapin de Noël','Pilier de gaz et de poussière'),
(110.04,-21.86,.42,'NGC 2367','','Jeune amas d\'étoiles dans son nuage'),
(254.65,-40.25,.42,'IC 4628','Nébuleuse de la Crevette, Crevette, Gum 56','Nuage où naissent des étoiles'),
(131.2,-41.22,.42,'Gum 15','RCW 32','Nuage où naissent des étoiles'),
(171.69,-34.36,.07,'ESO 378-1','Nébuleuse du Hibou du Sud, Hibou du Sud',PN),
(117.91,3.02,.1,'Abell 24','',PN),
(141.11,-51.98,.1,'RCW 42','Gum 26','Nuage où naissent des étoiles'),
(329.9,-39.39,.05,'IC 5148','Nébuleuse du Pneu de rechange',PN),
(172.15,-52.93,.05,'Fleming 1','','Nébuleuse planétaire à jets, autour d\'une étoile double'),
(84.1,-6.72,.12,'NGC 1999','Trou de serrure d\'Orion','Nébuleuse par réflexion, près d\'Orion'),
(84.3,-7.2,.9,'Nuage d\'Orion A','Orion A, L1641','Grand nuage de naissance d\'étoiles, en infrarouge'),
(83.9,-67.58,.042,'NGC 2035','Tête de dragon','Nuage de gaz du Grand Nuage de Magellan'),
(87.2,-70.05,.065,'LHA 120-N 180B','N180','Bulle de gaz du Grand Nuage de Magellan'),
(285.40,-37.0,.06,'NGC 6729','R Coronae Australis, Couronne australe','Jeunes étoiles et leurs jets'),
(168.1,-61.25,.22,'NGC 3582','RCW 57','Arches de gaz géantes'),
(134.86,-43.76,.13,'RCW 36','Gum 20, Hibou cosmique','Nuage où naissent des étoiles'),
(261.25,-34.3,.45,'Nébuleuse du Homard','Homard, NGC 6357','Nuage où naissent des étoiles géantes'),
(174.74,-63.52,.25,'Nébuleuse du Poulet','Poulet courant, IC 2944, Lambda Centauri','Nuage où naissent des étoiles'),
(270.75,-27.87,.12,'Barnard 86','Tache d\'encre, B86','Nuage de poussière sombre devant les étoiles'),
(205.17,-19.88,.12,'Abell 36','',PN),(289.617,6.539,.05,'NGC 6781','Boule de neige',PN),(283.65,-8.83,.06,'IC 1295','',PN),
(237.93,-51.52,.04,'Shapley 1','Anneau fin, Sp 1',PN),(226.78,-57.8,.05,'RCW 88','','Petit nuage où naissent des étoiles'),
(113.54,-46.92,.1,'CG4','Main de Dieu, Globule cométaire','Globule cométaire : nuage en forme de gueule ouverte'),
(112.46,-18.5,.12,'Sh2-301','Sharpless 301','Nuage où naissent des étoiles'),
(112.26,13.247,.12,'Nébuleuse de la Méduse (Abell 21)','Méduse, Abell 21, Sh2-274',PN),
(97.98,4.94,.12,'Cœur de la Rosette','Centre de la Rosette','Centre de la nébuleuse de la Rosette'),
(287.56,9.1,.08,'W49A','','Amas d\'étoiles géantes caché dans un nuage'),
(287.878,16.861,.05,'WR 124','M1-67','Étoile qui expulse ses couches de gaz'),(215.61,-44.15,.03,'IC 4406','Nébuleuse de la Rétine, Rétine',PN),
(13.72,-37.68,.25,'NGC 300','',G),(3.72,-39.2,.4,'NGC 55','',G),(11.79,-20.76,.3,'NGC 247','',G),(.49,-15.46,.2,'WLM','Wolf-Lundmark-Melotte','Galaxie naine, au bord du Groupe local'),
(296.24,-14.8,.35,'NGC 6822','Galaxie de Barnard','Galaxie naine voisine'),(50.67,-37.2,.35,'NGC 1316','Fornax A','Galaxie qui en a avalé d\'autres'),(16.2,2.13,.25,'IC 1613','','Galaxie naine voisine'),
(169.57,-32.81,.2,'NGC 3621','',G),(166.45,-.03,.1,'NGC 3521','',G),(35.77,-21.23,.09,'NGC 908','',G),(188.58,8.2,.1,'NGC 4535','',G),(7.59,-33.25,.09,'NGC 134','',G),
(45.66,-22.87,.08,'NGC 1187','',G),(38.39,-39.05,.08,'NGC 986','',G),(54.72,-26.34,.1,'NGC 1398','',G),(70.37,-2.86,.09,'NGC 1637','',G),(114.1,-69.53,.12,'NGC 2442','Crochet à viande','Galaxie déformée'),
(179.03,-19.9,.12,'NGC 3981','',G),(359.46,-32.59,.12,'NGC 7793','',G),(63.02,-32.87,.2,'NGC 1532','NGC 1531','Deux galaxies en interaction'),(344.33,-41.07,.1,'NGC 7424','',G),(245.45,-2.28,.09,'NGC 6118','',G),
(304.24,-70.77,.09,'NGC 6872','Galaxie du Condor, Condor','Galaxie étirée par sa voisine'),(204.51,-17.88,.1,'NGC 5247','',G),(41.58,-30.27,.12,'NGC 1097','',G),(40.44,.44,.12,'NGC 1055','',G),(76.93,-37.98,.09,'NGC 1792','',G),(56.1,-44.64,.09,'NGC 1448','',G)]
a=np.arange(0,6.283,.3);kk=(.2,.45,.7,.92)
def cov(x,y,r):
    q=np.concatenate([np.stack([x+r*k*np.cos(a)/math.cos(math.radians(y)),y+r*k*np.sin(a)],1) for k in kk]);return m.contains_lonlat((q[:,0]%360)*u.deg,q[:,1]*u.deg).mean()
O=[o for o in D['objects'] if not (len(o)>8 and o[8]==1)];names={o[4] for o in O if len(o)>4};S=[]
for ra,de,R,n,al,inf in E:
    near=[o for o in O if math.hypot(((o[1]-ra+180)%360-180)*math.cos(math.radians(de)),o[2]-de)<max(.4*R,.3*o[3]) and .4<o[3]/R<3]
    if n in names or near: print('déjà',n,near[:1]);continue
    b=(0,ra,de,0)
    if cov(ra,de,R)>.97:b=(1,ra,de,R)
    else:
        for i in np.linspace(-.6,.6,9):
            for j in np.linspace(-.6,.6,9):
                x=ra+i*R/math.cos(math.radians(de));y=de+j*R
                for f in np.arange(1.0,.2,-.08):
                    sc=f-.35*math.hypot(i,j)
                    if sc<=b[0]:break
                    if cov(x,y,R*f)>.97:b=(sc,x,y,R*f);break
    if not b[3]:print('rien',n);continue
    if b[3]<.75*R:print('réduit',n,round(b[3]/R,2))
    S.append(['eso',round(b[1]%360,4),round(b[2],4),round(b[3],4),n,al,inf,0,1])
json.dump(S,open(W+'/add.json','w'),ensure_ascii=False);print(len(S))
O+=S;D['objects']=O;json.dump(D,open(P,'w'),ensure_ascii=False,separators=(',',':'));print(len(O),'objets')
