# Lune du logo : mers tracées d'après la vraie carte (moon.png), grands cratères à leur vraie place
import math,random,base64,re
import numpy as np
from PIL import Image,ImageFilter
T=np.asarray(Image.open('public/tex/moon.png').convert('L').filter(ImageFilter.GaussianBlur(2)),float)
H,W=T.shape
N=180; R=122; C=256
g=np.linspace(-1.12,1.12,N); X,Y=np.meshgrid(g,-g); r=np.hypot(X,Y); k=np.where(r>.985,.985/np.maximum(r,1e-6),1); x,y=X*k,Y*k; z=np.sqrt(np.maximum(0,1-x*x-y*y))
lat=np.arcsin(y); lon=np.arctan2(x,z)
img=T[np.clip(((.5-lat/math.pi)*H).astype(int),0,H-1),(((.5+lon/2/math.pi)*W).astype(int))%W]
def blur(a,s):
    q=np.arange(-int(3*s),int(3*s)+1); w=np.exp(-q*q/2/s/s); w/=w.sum()
    f=lambda v:np.convolve(np.pad(v,len(q)//2,mode='edge'),w,'valid')
    return np.apply_along_axis(f,0,np.apply_along_axis(f,1,a))
print('min/max',img.min(),img.max(),'pcts',np.percentile(img[r<.97],[5,20,35,50,80]))
def contours(a,t):
    b=np.pad(a,1,constant_values=1e3)>t; a=np.pad(a,1,constant_values=t+30); seg={}
    def ip(p,q): va,vb=a[p],a[q]; f=(t-va)/(vb-va) if vb!=va else .5; f=min(.98,max(.02,f)); return (p[1]+f*(q[1]-p[1])-1,p[0]+f*(q[0]-p[0])-1)
    adj={}
    for i in range(a.shape[0]-1):
        for j in range(a.shape[1]-1):
            c=[(i,j),(i,j+1),(i+1,j+1),(i+1,j)]; e=[]
            for u in range(4):
                p,q=c[u],c[(u+1)%4]
                if (a[p]>t)!=(a[q]>t): e.append((min(p,q),max(p,q)))
            for u in range(0,len(e)-1,2):
                adj.setdefault(e[u],[]).append(e[u+1]); adj.setdefault(e[u+1],[]).append(e[u])
    out=[];seen=set()
    for s in adj:
        if s in seen: continue
        P=[s];seen.add(s);cur=s
        while True:
            nx=[n for n in adj[cur] if n not in seen]
            if not nx: break
            cur=nx[0];seen.add(cur);P.append(cur)
        out.append([ip(*e) for e in P])
    return out
def path(P):
    P=P[::3]
    if len(P)<5: return ''
    q=[(C+(-1.12+2.24*px/(N-1))*R,C+(-1.12+2.24*py/(N-1))*R) for px,py in P]
    ar=abs(sum(q[i-1][0]*q[i][1]-q[i][0]*q[i-1][1] for i in range(len(q))))/2
    if ar<55: return ''
    m=[((q[i-1][0]+q[i][0])/2,(q[i-1][1]+q[i][1])/2) for i in range(len(q))]
    return f'M{m[0][0]:.1f} {m[0][1]:.1f}'+''.join(f'Q{q[i][0]:.1f} {q[i][1]:.1f} {m[(i+1)%len(q)][0]:.1f} {m[(i+1)%len(q)][1]:.1f}' for i in range(len(q)))+'Z'
b=blur(img,2.0)
p1,p2=np.percentile(b[r<.97],[37,17])
mare=''.join(path(c) for c in contours(b,p1)); deep=''.join(path(c) for c in contours(b,p2))
rd=random.Random(4)
def pos(la,lo): la,lo=map(math.radians,(la,lo)); return C+R*math.cos(la)*math.sin(lo),C-R*math.sin(la),math.cos(la)*math.cos(lo)
def blob(la,lo,s,n=11,w=.13):  # contour irrégulier, écrasé près du bord
    X0,Y0,zc=pos(la,lo); a=math.atan2(Y0-C,X0-C); q=[]
    for i in range(n):
        t=2*math.pi*i/n; rr=s*(1+rd.uniform(-w,w)); u,v=rr*math.cos(t)*max(.35,zc),rr*math.sin(t); q.append((X0+u*math.cos(a)-v*math.sin(a),Y0+u*math.sin(a)+v*math.cos(a)))
    m=[((q[i-1][0]+q[i][0])/2,(q[i-1][1]+q[i][1])/2) for i in range(n)]
    return f'M{m[0][0]:.1f} {m[0][1]:.1f}'+''.join(f'Q{q[i][0]:.1f} {q[i][1]:.1f} {m[(i+1)%n][0]:.1f} {m[(i+1)%n][1]:.1f}' for i in range(n))+'Z'
def crater(la,lo,s,fill='#a9a8ab'):
    d=blob(la,lo,s); return f'<path d="{d}" transform="translate(1.1 1.3)" fill="#fffdf5"/><path d="{d}" fill="{fill}"/>'
def rays(la,lo,L,n,s):
    X0,Y0,_=pos(la,lo); o=''
    for i in range(n):
        t=2*math.pi*(i+rd.uniform(-.32,.32))/n; l=L*rd.uniform(.45,1); w=s*rd.uniform(.25,.5)
        o+=f'M{X0+w*math.cos(t+1.57):.1f} {Y0+w*math.sin(t+1.57):.1f}L{X0+l*math.cos(t):.1f} {Y0+l*math.sin(t):.1f}L{X0-w*math.cos(t+1.57):.1f} {Y0-w*math.sin(t+1.57):.1f}Z'
    return f'<path d="{o}" fill="#fffdf5" opacity=".6"/>'
body=f'<path d="{mare}" fill="#a3a4ae" fill-rule="evenodd"/><path d="{deep}" fill="#878a99" fill-rule="evenodd" opacity=".75"/>'
body+=rays(-43.3,-11.2,74,13,6)+rays(9.6,-20.1,24,11,4)+rays(8.1,-38,15,9,3)+rays(23.7,-47.4,13,8,3)
body+=''.join(f'<path d="{blob(a,b_,s)}" fill="#fffdf5"/>' for a,b_,s in ((-43.3,-11.2,8.5),(9.6,-20.1,7),(8.1,-38,4.6),(23.7,-47.4,4.2)))
body+=''.join(crater(*c) for c in ((-43.3,-11.2,5,'#b9b7b6'),(9.6,-20.1,4,'#a5a4a8'),(-58.4,-14.4,8.5),(-9.2,-1.8,5.6),(-13.4,-2.8,4.2),(-11.4,26.4,4.4),(-13.2,24,4),(-29.5,42,4),(-41,14,5.4),(-49.8,-46,5),(-33,1.5,5.2),(-44.6,41,6),(-55,30,4.2),(-25,-1.9,4.6),(-17.5,-39.9,4.2,'#8f919e'),(-28,20,3.6),(-66,12,4.4),(44.3,16.3,3),(51.6,-9.3,4,'#777b8c')))
s=open('docs/logos/base-orbite.svg').read()
i=s.index('fill="url(#mg)"/>')+len('fill="url(#mg)"/>'); j=s.index('<g transform="rotate(-24',i)
s=s[:i]+'<g clip-path="url(#disc)">'+body+'</g><circle cx="256" cy="256" r="122" fill="url(#lim)"/>'+s[j:]
s=s.replace('</defs>','<clipPath id="disc"><circle cx="256" cy="256" r="122"/></clipPath><radialGradient id="lim" cx="38%" cy="34%" r="76%"><stop offset=".55" stop-color="#1a2050" stop-opacity="0"/><stop offset="1" stop-color="#1a2050" stop-opacity=".42"/></radialGradient></defs>',1)
s=s.replace('<stop offset="1" stop-color="#a7a9b8"/>','<stop offset="1" stop-color="#d2d0cf"/>')
open('public/icons/icon.svg','w').write(s); print(len(s))
