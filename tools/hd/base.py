import sys,json,math; sys.path.insert(0,'pylib')
from mocpy import MOC; import astropy.units as u, numpy as np
from pick import P
M={k:MOC.from_fits(k+'.fits') for k in ['hst','eso','jwst','euc','rub','desi']}
sel=json.load(open('sel.json'));ds=json.load(open('dsel.json'))
D=[12,25,26,29,31,34,35,36,38,40,41,44,46,51,53,69,78,80,81,88,96,102,108,109,110,112,118,119,123,127,132,134,138,146,147,150,153,154,161,167,174]
J=[(k,x['n'],x['ra'],x['de'],x['r']) for k,v in P.items() for x in (sel[i] for i in v)]+[('desi',ds[i]['n'],ds[i]['ra'],ds[i]['de'],ds[i]['r']) for i in D]
J+=[('euc','Tête de Cheval',85.25,-2.46,.35),('hst','M42',83.82,-5.39,.33),('hst','Piliers M16',274.70,-13.84,.05),('jwst','Falaises Carène',159.22,-58.62,.05)]
a=np.arange(0,6.283,.35);out=[]
def test(m,ra,de,r):
    q=np.concatenate([np.stack([ra+r*k*np.cos(a)/math.cos(math.radians(de)),de+r*k*np.sin(a)],1) for k in (.25,.5,.75,.95)])
    return m.contains_lonlat((q[:,0]%360)*u.deg,q[:,1]*u.deg).mean()
for k,n,ra,de,R in J:
    m=M[k];best=(0,ra,de,0)
    if k=='hst' and any(q in n for q in ('M51','NGC 1300','NGC 4244','NGC 7814','NGC 6621','NGC 520','NGC 2371','NGC 6503','NGC 1566')) or test(m,ra,de,R)>.9: best=(1,ra,de,R)
    else:
        for i in np.linspace(-.5,.5,9):
            for j in np.linspace(-.5,.5,9):
                x=ra+i*R/math.cos(math.radians(de));y=de+j*R
                for f in np.arange(1,.1,-.08):
                    sc=f-.35*math.hypot(i,j)
                    if sc<=best[0]: break
                    if test(m,x,y,R*f)>.9: best=(sc,x,y,R*f);break
    if best[3]: out.append([k,round(best[1]%360,5),round(best[2],5),round(best[3],5)]);n!='x' and best[3]<.3*R and print('petit',k,n,best[3]/R)
    else: print('rien',k,n)
C={'hst':('HST-outreach/CDS_P_HST_EPO','png',14,'NASA, ESA, STScI (Hubble)',3),'eso':('ESO-outreach/CDS_P_ESO_EPO','png',12,'ESO',2),'jwst':('JWST-outreach/CDS_P_JWST_EPO','png',14,'NASA, ESA, CSA, STScI (James Webb)',4),'euc':('Euclid/ERO/FirstImages','png',11,'ESA/Euclid, J.-C. Cuillandre, G. Anselmi',5),'rub':('Rubin/CDS_P_Rubin_FirstLook','png',12,'RubinObs/NOIRLab/SLAC/NSF/DOE/AURA',2),'desi':('DESI-legacy-surveys/DR10/CDS_P_DESI-Legacy-Surveys_DR10_color','png',11,'DESI Legacy Surveys',1)}
print(len(out))
json.dump({'sources':{k:dict(path=v[0],ext=v[1],order=v[2],credit=v[3],z=v[4]) for k,v in C.items()},'objects':out},open('/home/user/sideris/public/data/hd.json','w'),ensure_ascii=False,separators=(',',':'))
