# The old packs ended at 22.42 N: joins their south edge to the new land. usage: python3 seam.py oldpacks ; writes packs/
import more,sys,os,json,shutil
from more import *
O=sys.argv[1];L=more.L=Land('S');N=8;x0,z0=L.x0,L.z0;cut=int((HALF-z0)/40)
old=np.minimum(nd.distance_transform_edt(L.sea[:cut])*40,20000);tint=lambda o:np.clip((o-300)/1500,0,1)
dk=np.abs(tint(old)-tint(L.off[:cut]));dec=lambda b:(lambda q:(q[...,0]*256+q[...,1])/16-10)(np.asarray(Image.open(io.BytesIO(b))).astype('float32'))
def fix(name,T,blocks):
    n=[0,0,0]
    for t in list(T):
        l,x,y=map(int,t.split('/'))
        if y!=2**l-1:continue
        s=2*HALF/2**l;a=-HALF+x*s;h=dec(T[t]['h']).copy();st=int(s/40)//256;m=max(1,40//st+1) if l>2 else 1;rows=L.h[cut-(m-1)*st:cut+1:st]
        cols=np.arange(257)*st+int(round((a-x0)/40));ok=(cols>=0)&(cols<L.h.shape[1]);h[257-m:,ok]=rows[:,cols[ok]];T[t]['h']=hpng(h);n[0]+=1
    for X,Y in blocks:
        a,b=-HALF+X*B,-HALF+Y*B;c,r=L.at(a,b);ims=None
        for l in(3,4,5):
            k=2**(l-3);s=B/k;m=int(s/40)
            for j in range(k):
                for i in range(k):
                    cc,rr=c+i*m,r+j*m;t=f'{l}/{X*k+i}/{Y*k+j}';new=t not in T and L.off[rr:rr+m,cc:cc+m].min()<=1000
                    if not new and not(t in T and dk[rr:rr+m,cc:cc+m].max()>.02):continue
                    if ims is None:im=L.sheet(image(a,b,B,4096),a,b,B);ims={5:im,4:down(im)};ims[3]=down(ims[4])
                    q=ims[l][j*1024:j*1024+1024,i*1024:i*1024+1024]
                    if new:T[t]=tile(l,X*k+i,Y*k+j,q);n[2]+=1
                    else:T[t]['c']=webp(q,74);n[1]+=1
    print(name,'edges, recoloured, new:',n,round(pack(name,T)/1e6,2),'MB',flush=True)
for X in range(1,8):
    f=f'{O}/{X}-7.bin'
    if os.path.exists(f):fix(f'{X}-7',rd(f),[(X,7)])
    elif L.land(-HALF+X*B,-HALF+7*B,B):fix(f'{X}-7',{},[(X,7)])
T=rd(f'{O}/base.bin')
fix('base',T,[])
