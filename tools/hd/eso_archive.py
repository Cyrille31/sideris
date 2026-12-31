# construit public/data/eso.json : [id, ra, dec, largeur°, hauteur°, rotation°, pixels, grand format, auto, titre, nom, crédit]
# W : dossier de travail (meta.json : fiches du site ; fix.json, scale.json, blind.json : positions recalées sur les étoiles)
import json,re,sys,os
W=sys.argv[1];L=lambda f:json.load(open(W+f)) if os.path.exists(W+f) else {}
R,P,B=L('meta.json'),L('fix.json'),L('big.json');N=sys.argv[2:] # photos récentes sans contrôle possible, position du site gardée
P={i:o for i,o in P.items() if (o['q']>9 and o['res']<.02) or i in N}
for f in('blind.json','scale.json'):
    for i,o in L(f).items():
        if o and o['q']>10.4 and i not in P and i not in('eso2201c','ann21010d','eso0805b'): P[i]=o
FR={"Cat's Paw Nebula":'Patte de chat','Bug Nebula':'NGC 6302','Carina Nebula':'NGC 3372','Lagoon Nebula':'M8','Trifid Nebula':'M20','Omega Nebula':'M17','Swan Nebula':'M17','Horseshoe Nebula':'M17','Eagle Nebula':'M16','Orion Nebula':'M42','Trapezium Cluster':'M42','Crab Nebula':'M1','Taurus A':'M1','Helix Nebula':'NGC 7293','Tarantula Nebula':'NGC 2070','30 Doradus':'NGC 2070','Horsehead Nebula':'IC 434','Barnard 33':'IC 434','Flame Nebula':'NGC 2024','Dumbbell Nebula':'M27','Pencil Nebula':'NGC 2736','Pipe Nebula':'Nébuleuse de la Pipe','Barnard 59':'Nébuleuse de la Pipe','Running Chicken Nebula':'IC 2944','Seagull Nebula':'IC 2177','Lobster Nebula':'NGC 6357','Saturn Nebula':'NGC 7009','Boomerang Nebula':'Nébuleuse du Boomerang','Cone Nebula':'NGC 2264','Christmas Tree Cluster':'NGC 2264','California Nebula':'NGC 1499','Medusa Nebula':'Nébuleuse de la Méduse (Abell 21)','Sh 2-274':'Nébuleuse de la Méduse (Abell 21)','Rosette Nebula':'NGC 2237','Eta Carinae':'NGC 3372','Pleiades':'M45','Dark Wolf Nebula':'Nébuleuse du Loup noir','Fine Ring Nebula':'Shapley 1',"McNeil's Nebula":'Nébuleuse de McNeil','Serpens Nebula':'Nébuleuse du Serpent','Vela Supernova Remnant':'Rémanent des Voiles','Vela SNR':'Rémanent des Voiles','R Coronae Australis':'NGC 6729','Corona Australis':'NGC 6729','Coronet':'NGC 6729','Large Magellanic Cloud':'','LMC':'','SMC':'','Small Magellanic Cloud':'','Milky Way':'','Nebula':'','Orion':'','Star cluster':'','Superbubble':'','Wide field view':'','Digitized Sky Survey 2 (DSS 2)':'','Milky Way Galactic Centre':'','OMC':'','Orion Molecular Cloud':'',"Herbig–Haro object":'','Coalsack Nebula':'Sac de charbon','Rho Ophiuchi':'Rho Ophiuchi','CG4':'Main de Dieu (CG4)','RCW120':'RCW 120','NGC246':'NGC 246','IC1284':'IC 1284','IC4701':'IC 4701','WR124':'WR 124','NGC 6853':'M27','NGC 6514':'M20','NGC 6523':'M8','NGC 6611':'M16','NGC 1952':'M1','NGC 2068':'M78','Taurus Molecular Cloud':'Filament du Taureau','Barnard 211':'Filament du Taureau','B 68':'Barnard 68','Laser Guide Star':'','Digitized Sky Survey 2':''}
# photos montrées en premier à leur place
TOP=set('eso1537a eso1250a eso1103a eso1403a eso0926a eso0930a eso1003a tarantula eso0907a eso1340a eso1236a eso1238a eso0949a eso1343a wr124 eso1335a eso1125a eso2416a eso0544a eso1309a eso1520a eso1348a eso2012a eso1532a eso1731a eso1503a eso2019a eso1317a eso1105a eso0202a eso1306a eso1207a eso0929c eso2518a potw2415a eso2407a'.split())
WIDE=re.compile(r"wide.?field|grand champ|vue étendue|le ciel autour|sky around|annotated|for comparison|environs de|zooming|wide angle|périphérie",re.I)
NO=set('''etacarinae-ch17-bardon-cc pleiades-ch17-bardon-cc eso9532a toby-jug-nebula-vlti eso8906b eso2209b eso0736b eso0736c eso1828b eso0934a b06 yb_southern_cross_cc eso1145a eso1839b eso1701a eso2209a eso2209c eso0317a eso0137d eso0923b eso0214a ann21010a ann21010b ann21010c ann21010d eso1724ab eso1724cb eso1724ca eso1724aa eso1724h eso1109c eso1525b potw1818a eso2001b eso1208db eso1208dc eso1219d eso9924a eso9934a eso1518e potw1712a eso1504e eso1504a eso1504f eso1427c potw1518a eso1605c pleiades-ch17-bar etacarinae-ch17-b eso2215c eso1205ec eso1205eb eso1005b eso1607b eso1701-compa eso1701-compb eso1809a eso1828a eso1828c ann18006b eso1310a potw1612a eso0805a eso1407d eso2503b eso1304c eso2518d eso2407c eso1607c eso2518b mcneil trapeziumdk15b fors2_ic2944 eso9920b eso0837b'''.split())
out=[]
for i,o in P.items():
    names=[]
    for n in re.split(r' ?, ',R[i]['nom']):
        n=n.strip();n=FR.get(n,re.sub(r'^Messier (\d+)$',r'M\1',re.sub(r'^M (\d+)$',r'M\1',n)))
        if n and n not in names:names.append(n)
    nm=next((n for n in names if re.match(r'(M\d|NGC|IC )',n)),names[0] if names else '')
    if nm=='Patte de chat':nm='NGC 6334'
    t=re.sub(r'\s+',' ',o['t']).strip();fr=bool(re.search(r"[àâéèêîôûçœ]|\b(du|des|la|le|les|une|dans|et|par|vue)\b",t,re.I))
    if not fr and nm: t='Photo'+(f' de {nm}' if nm and not re.match('[AEIOUYH]',nm) else f" d'{nm}" if nm else '')
    c=re.sub(r'\s+',' ',o['cr']).replace('( ','(').replace(' )',')').strip() or 'ESO'
    auto=0 if i in NO or WIDE.search(R[i]['t']) or 'Digitized Sky' in c else 3 if i=='eso1103a' else 2 if i in TOP else 1 # 3 : passe même devant Hubble, tant qu'on n'est pas trop près
    out.append([i,round(o['ra'],5),round(o['dec'],5),round(o['fw'],6),round(o['fh'],6),round(((o.get('rot') or 0)+180)%360-180,2),o['w'],B.get(i,0),auto,t[:140],nm,c[:150]])
out.sort(key=lambda x:-x[3]*x[4]);json.dump(out,open('public/data/eso.json','w'),ensure_ascii=False,separators=(',',':'))
print(len(out),'photos,',sum(x[8]>0 for x in out),'automatiques,',os.path.getsize('public/data/eso.json')//1024,'Ko')
