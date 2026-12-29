# Land outside the first 327 km square: southern Taiwan with Lanyu, Kinmen, Matsu, Pengjia. Same grid and block numbers as tiles.py, which may go below 0 and above 7.
# usage: python3 more.py ground|image NAME ; NAME is S K M P
import numpy as np,json,io,struct,pickle,sys,shapely,rasterio,math,time,os,zlib,urllib.request,concurrent.futures as cf
from PIL import Image
from rasterio.warp import reproject,Resampling
from rasterio.transform import from_origin
from scipy import ndimage as nd
import multiprocessing as mp
from common import *
B=40960
# blocks x0,x1,y0,y1 (end excluded); one block of margin is read around them
WIN=dict(S=(2,8,6,10),K=(-4,0,0,4),M=(0,4,-4,0),P=(6,8,-2,0))
inv=Transformer.from_crs(CRS,'EPSG:4326',always_xy=True)
def win(n):
    a,b,c,d=WIN[n];pad=1;a-=pad;b+=pad;c-=pad;d+=pad;return -HALF+a*B,-HALF+c*B,(b-a)*1024,(d-c)*1024
def corners(x0,z0,w,h):
    e=[inv.transform(x0+w*i/8,-(z0+h*j/8)) for i in range(9) for j in range(9)];return min(p[0] for p in e),min(p[1] for p in e),max(p[0] for p in e),max(p[1] for p in e)
def ground(n):
    x0,z0,W,H=win(n);lo0,la0,lo1,la1=corners(x0,z0,W*40,H*40);t0=time.time();N=4096
    t=lambda la,lo:(int((lo+180)/360*N),int((1-math.asinh(math.tan(math.radians(la)))/math.pi)/2*N))
    a,b=t(la1,lo0);c,d=t(la0,lo1)
    def g(p):
        f=f'dem/{p[0]}_{p[1]}.png'
        for k in range(6):
            if os.path.exists(f):return
            try:
                q=urllib.request.urlopen(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/12/{p[0]}/{p[1]}.png',timeout=30).read();open(f+n,'wb').write(q);os.rename(f+n,f);return
            except Exception:time.sleep(1+k)
        raise SystemExit(f'no dem {p}')
    L=[(x,y) for x in range(a,c+1) for y in range(b,d+1)];list(cf.ThreadPoolExecutor(24).map(g,L))
    D=np.zeros(((d-b+1)*256,(c-a+1)*256),'float32')
    for x,y in L:
        q=np.asarray(Image.open(f'dem/{x}_{y}.png').convert('RGB')).astype('float32');D[(y-b)*256:(y-b+1)*256,(x-a)*256:(x-a+1)*256]=q[...,0]*256+q[...,1]+q[...,2]/256-32768
    R=20037508.342789244;ps=2*R/N/256;h=np.zeros((H+1,W+1),'float32')
    reproject(D,h,src_transform=from_origin(-R+a*256*ps,R-b*256*ps,ps,ps),src_crs='EPSG:3857',dst_transform=from_origin(x0-20,-z0+20,40,40),dst_crs=CRS,resampling=Resampling.bilinear,num_threads=2);del D
    wc=np.zeros((2*H,2*W),'uint8')
    for la in range(int(la0//3)*3,int(la1)+1,3):
        for lo in range(int(lo0//3)*3,int(lo1)+1,3):
            u=f'/vsicurl/https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_N{la:02}E{lo}_Map.tif';w=np.zeros_like(wc)
            for k in range(4):
                try:
                    with rasterio.open(u) as s:reproject(rasterio.band(s,1),w,dst_transform=from_origin(x0,-z0,20,20),dst_crs=CRS,resampling=Resampling.nearest,num_threads=2)
                    break
                except rasterio.errors.RasterioIOError as e:
                    if '404' in str(e) or 'not exist' in str(e):print('no cover',la,lo);break
                    if k==3:raise
                    time.sleep(2)
            wc=np.maximum(wc,w)
    water=((wc==80)|(wc==0)).reshape(H,2,W,2).mean((1,3)).astype('float32');lab,_=nd.label(water>.5);sz=np.bincount(lab.ravel());big=np.where(sz>40000)[0];big=big[big>0];sea=np.isin(lab,big)
    H1=np.where(h[:H,:W]<-5,0,h[:H,:W]);low=nd.gaussian_filter(nd.median_filter(H1,5),1.6);sm=nd.gaussian_filter(H1,6);rough=nd.gaussian_filter(np.abs(H1-sm),4)
    f=np.clip((14-rough)/8,0,1)*np.clip((400-sm)/200,0,1);H1=H1*(1-f)+low*f;H1=np.where(sea,0,np.maximum(H1,1.5))
    O=np.zeros((H+1,W+1),'float32');O[:H,:W]=H1;off=np.minimum(nd.distance_transform_edt(sea)*40,20000).astype('float32')
    np.savez(f'tmp/{n}.npz',h=O,wc=wc,sea=sea,water=(water*255).astype('uint8'),off=off);print(n,'ground',H1.max(),'land km2',(~sea).sum()*.0016,round(time.time()-t0),'s',flush=True)
S2='/vsicurl/https://esa-worldcover-s2.s3.eu-central-1.amazonaws.com/rgbnir/2021/{0}/ESA_WorldCover_10m_2021_v200_{0}{1}_S2RGBNIR.tif'
def png(a):b=io.BytesIO();Image.fromarray(a).save(b,'PNG',compress_level=9);return b.getvalue()
def webp(a,q):b=io.BytesIO();Image.fromarray(a).save(b,'WEBP',quality=q,method=4);return b.getvalue()
def down(a):return a.reshape(a.shape[0]//2,2,a.shape[1]//2,2,3).astype('float32').mean((1,3)).astype('uint8')
def image(x0,z0,size,px):
    out=np.zeros((3,px,px),'uint16');lo0,la0,lo1,la1=corners(x0,z0,size,size)
    for n in range(int(la0),int(la1)+1):
        for w in range(int(lo0),int(lo1)+1):
            for t in range(5):
                try:
                    with rasterio.open(S2.format(f'N{n}',f'E{w}')) as s:
                        d=np.zeros_like(out);reproject(rasterio.band(s,[1,2,3]),d,dst_transform=from_origin(x0,-z0,size/px,size/px),dst_crs=CRS,resampling=Resampling.cubic if size/px<15 else Resampling.average,src_nodata=0,dst_nodata=0)
                    out=np.where(d>0,d,out);break
                except rasterio.errors.RasterioIOError as err:
                    if '404' in str(err) or 'not exist' in str(err):break
                    if t==4:raise
                    time.sleep(1+t)
    f=(out.transpose(1,2,0)/1e4*3.6).astype('float32')**.8;f=np.where(f>.62,.62+.36*(1-np.exp(-(f-.62)/.36)),f)
    return (np.clip(f,0,1)*255).astype('uint8')
WIN['N']=(-2,0,-2,0)          # only the coast between Kinmen and Matsu, seen from afar
box=lambda *b:(lambda x,z:(float(min(x)),float(max(x)),float(min(z)),float(max(z))))(*xz(np.array([b[0],b[2],b[0],b[2]]),np.array([b[1],b[3],b[3],b[1]])))
# what belongs to Taiwan; the coast across the water is only drawn as finely as it is seen from here
TW=dict(K=[(118.14,24.36,118.52,24.55)],M=[(119.86,26.12,120.10,26.30),(120.45,26.34,120.52,26.40),(119.90,25.93,120.0,25.99)])
OWN={k:[box(*b) for b in v] for k,v in TW.items()}
def far(n,x0,z0,s):
    if n in 'SP':return 0
    if n=='N':return 9e9
    return min(math.hypot(max(a-x0-s,0,x0-b),max(c-z0-s,0,z0-d)) for a,b,c,d in OWN[n])
FINE={2:25e3,3:16e3,4:6e3}    # a tile is cut into four when it is nearer than this
NEW2=[(1,4),(2,4),(3,4),(-2,0),(-1,0),(-2,1),(-1,1),(-1,-1),(0,-1),(1,-1),(0,-2),(1,-2),(3,-1)]
class Land:
    def __init__(s,n):
        s.n=n;s.x0,s.z0,W,H=win(n);G=np.load(f'tmp/{n}.npz');s.h=G['h'];s.wc=G['wc'];s.sea=G['sea'];s.wat=G['water'];s.off=G['off'];s.edge=None
        if n in 'KMN':    # the far coast fades into the sea where the map ends
            u=np.zeros((H+2,W+2),bool);at=lambda v,o:int(round((v-o)/40))+1
            for x,y in [(i,j) for i in range(4) for j in range(4)]+NEW2:
                a,b=at(-HALF+x*2*B,s.x0),at(-HALF+y*2*B,s.z0);u[max(b,0):max(b+2048,0),max(a,0):max(a+2048,0)]=1
            u[0]=u[1];u[-1]=u[-2];u[:,0]=u[:,1];u[:,-1]=u[:,-2]
            if not u.all():
                d=nd.distance_transform_edt(u[::8,::8])*320;k=np.clip((d-1500)/16000,0,1);k=k*k*(3-2*k);s.edge=np.asarray(Image.fromarray(k.astype('float32')).resize((W+2,H+2),Image.BILINEAR))[1:,1:];s.h=s.h*s.edge[:H+1,:W+1]
    def at(s,x0,z0):return int(round((x0-s.x0)/40)),int(round((z0-s.z0)/40))
    def land(s,x0,z0,size):
        c,r=s.at(x0,z0);n=int(size/40);return s.off[r:r+n,c:c+n].min()<=1000
    def sheet(s,im,x0,z0,size):
        px=im.shape[0];n=int(size/40);c,r=s.at(x0,z0);k=np.clip((s.off[r:r+n,c:c+n]-300)/1500,0,1)
        if s.edge is not None:k=np.maximum(k,1-s.edge[r:r+n,c:c+n])
        k=np.asarray(Image.fromarray(k.astype('float32')).resize((px,px),Image.BILINEAR))[...,None];k=np.where(im.max(2,keepdims=True)==0,1,k);return (im*(1-k)+np.array([25,45,62])*k).astype('uint8')
    def heights(s,x0,z0,size):
        n=int(size/40);st=n//256;c,r=s.at(x0,z0);return s.h[r:r+n+1:st,c:c+n+1:st]
    def grids(s,x0,z0,size):
        n=int(size/40);st=n//256;c,r=s.at(x0,z0);h=s.heights(x0,z0,size);p=lambda a:a[r:r+n,c:c+n].reshape(256,st,256,st)
        w=p(s.wat).mean((1,3)).astype('uint8');e=(p(s.sea).mean((1,3))*255).astype('uint8');wc=s.wc[2*r:2*r+2*n,2*c:2*c+2*n].reshape(256,2*st,256,2*st);bt=((wc==50).mean((1,3))*255).astype('uint8')
        kind=np.select([wc[:,st,:,st]==v for v in(10,50,30,40,60,20,90)],[1,2,4,5,6,4,4],0).astype('uint8');return hpng(h),png(np.dstack([np.maximum(w,e),bt,kind*30]))
def hpng(h):q=np.clip(np.round((h+10)*16),0,65535).astype('uint16');return png(np.dstack([q>>8,q&255,np.zeros_like(q)]).astype('uint8'))
class Town:      # as in bprep.py and tiles.py
    def __init__(s,n):
        import pyarrow.parquet as pq
        t=pq.read_table(f'b{n}.pq',columns=['geometry','height','num_floors']);g=shapely.from_wkb(t['geometry'].to_numpy(zero_copy_only=False));h=t['height'].to_pandas().to_numpy(float);f=t['num_floors'].to_pandas().to_numpy(float);h=np.where(np.isnan(h),np.where(np.isnan(f),0,f*3.3+1),h)
        if n in TW:
            c=shapely.centroid(g);X,Y=shapely.get_x(c),shapely.get_y(c);k=np.zeros(len(g),bool)
            for a,b,c,d in TW[n]:k|=(X>a)&(X<c)&(Y>b)&(Y<d)
            g,h=g[k],h[k]
        g=shapely.transform(g,lambda p:np.column_stack(xz(p[:,0],p[:,1])));a=shapely.area(g);k=a>=28;g,h,a=g[k],h[k],a[k];o=shapely.oriented_envelope(g);k=shapely.get_type_id(o)==3;g,h,a,o=g[k],h[k],a[k],o[k]
        c=shapely.get_coordinates(o).reshape(-1,5,2);e1=c[:,1]-c[:,0];e2=c[:,2]-c[:,1];s.w=np.hypot(*e1.T);s.d=np.hypot(*e2.T);s.m=c[:,:4].mean(1);s.r=np.arctan2(e1[:,1],e1[:,0]);s.g=g;s.big=(a>1200)|(h>90)
        i=np.floor((s.m-s.m.min(0))/160).astype(int)+2;D=np.zeros(i.max(0)[::-1]+4);np.add.at(D,(i[:,1],i[:,0]),a);den=nd.uniform_filter(D/25600,3)[i[:,1],i[:,0]]
        # small towns, so hardly anything is taller than four floors where no height is mapped
        rnd=np.random.default_rng(7);u,v=rnd.random(len(a)),rnd.random(len(a));k=np.clip((den-.08)/.25,0,1);q=np.where(a>1500,6+6*v,np.where((a>220)&(u<.03+.09*k),13+13*v*v,4+(2+6*k)*(.4+.8*v)));q=np.where(h>0,h,q);s.h=np.where(a<60,np.minimum(q,6),q);s.seed=(rnd.random(len(a))*255).astype('uint8');s.key=np.floor((s.m+HALF)/10240).astype(int)
        print(n,len(a),'buildings, with height',round((h>0).mean(),2),flush=True)
    def tile(s,x,y):
        x0,z0=-HALF+x*10240,-HALF+y*10240;polys=[];small=[]
        for i in np.where((s.key==[x,y]).all(1))[0]:
            if s.big[i]:
                g=shapely.simplify(s.g[i],.5);g=max(g.geoms,key=lambda a:a.area) if g.geom_type=='MultiPolygon' else g
                if g.geom_type=='Polygon' and len(g.exterior.coords)<140:p=np.round((np.array(g.exterior.coords)[:-1]-[x0,z0])*10).astype(int);polys.append([int(round(s.h[i])),int(s.seed[i])]+np.vstack([p[:1],np.diff(p,axis=0)]).ravel().tolist());continue
            small.append(i)
        I=np.array(small,int);b=np.zeros((len(I),9),'uint8');d={}
        if len(I):
            q=np.clip(np.round((s.m[I]-[x0,z0])/10240*65535),0,65535).astype('uint16');b[:,0]=q[:,0]>>8;b[:,1]=q[:,0]&255;b[:,2]=q[:,1]>>8;b[:,3]=q[:,1]&255
            b[:,4]=np.clip(s.w[I]*2,1,255);b[:,5]=np.clip(s.d[I]*2,1,255);b[:,6]=np.round((s.r[I]%np.pi)/np.pi*255);b[:,7]=np.clip(s.h[I],2,255);b[:,8]=s.seed[I];b=b[np.lexsort((q[:,0]>>11,q[:,1]>>11))]
        if len(I) or polys:d['b']=zlib.compress(b.T.tobytes(),9)
        if polys:d['p']=zlib.compress(json.dumps(polys,separators=(',',':')).encode(),9)
        return d
def label(X,Y):return '-'.join(f'n{-v}' if v<0 else str(v) for v in(X,Y))
def pack(name,tiles):
    idx={};blob=b''
    for t,d in tiles.items():
        idx[t]={}
        for k,v in d.items():idx[t][k]=[len(blob),len(v)];blob+=v
    j=json.dumps(idx,separators=(',',':')).encode();j+=b' '*(-len(j)%4);open(f'packs/{name}.bin','wb').write(struct.pack('<I',len(j))+j+blob);return 4+len(j)+len(blob)
def rd(p):
    d=open(p,'rb').read();n=struct.unpack('<I',d[:4])[0];return {t:{k:d[4+n+v[0]:4+n+v[0]+v[1]] for k,v in e.items()} for t,e in json.loads(d[4:4+n]).items()}
L=V=None
def tile(l,x,y,im,q=74):
    s=2*HALF/2**l;x0,z0=-HALF+x*s,-HALF+y*s;h,k=L.grids(x0,z0,s);d=dict(c=webp(im,q),h=h,k=k)
    if l==5 and V:d.update(V.tile(x,y))
    return d
def block(a):
    X,Y=a;x0,z0=-HALF+X*B,-HALF+Y*B
    if not L.land(x0,z0,B):return None
    t0=time.time();T={}
    if far(L.n,x0,z0,B)<FINE[3]:
        im=L.sheet(image(x0,z0,B,4096),x0,z0,B);S={5:im,4:down(im)};S[3]=down(S[4])
    else:S={3:L.sheet(image(x0,z0,B,1024),x0,z0,B)}
    todo=[(3,X,Y)]
    for l,x,y in todo:
        s=2*HALF/2**l;a,b=-HALF+x*s,-HALF+y*s
        if not L.land(a,b,s):continue
        i,j=x-(X<<l-3),y-(Y<<l-3);T[f'{l}/{x}/{y}']=tile(l,x,y,S[l][j*1024:j*1024+1024,i*1024:i*1024+1024])
        if l<5 and far(L.n,a,b,s)<FINE[l]:todo+=[(l+1,2*x+p,2*y+q) for q in(0,1) for p in(0,1)]
    n=pack(label(X,Y),T);print(L.n,label(X,Y),len(T),'tiles',round(n/1e6,2),'MB',round(time.time()-t0),'s',flush=True);return X,Y
def base(a):
    x,y=a;s=2*B;x0,z0=-HALF+x*s,-HALF+y*s;fine=far(L.n,x0,z0,s)<FINE[2]
    if not L.land(x0,z0,s):return None
    px=1024 if L.n in 'SP' else 512;im=L.sheet(image(x0,z0,s,px),x0,z0,s);return f'2/{x}/{y}',tile(2,x,y,im,80),fine
if __name__=='__main__' and sys.argv[1]=='image':
    n=sys.argv[2];L=Land(n);V=Town(n) if os.path.exists(f'b{n}.pq') else None;a,b,c,d=WIN[n];c=8 if n=='S' else c
    with mp.Pool(int(sys.argv[3])) as p:
        two=[t for t in p.map(base,[q for q in NEW2 if a<=2*q[0]<b and c<=2*q[1]<d],1) if t];cut={t[0] for t in two if t[2]};pickle.dump(two,open(f'tmp/two_{n}.pkl','wb'));print(n,'level 2',[(t[0],t[2],sum(map(len,t[1].values()))) for t in two],flush=True)
        done=[q for q in p.imap_unordered(block,[(x,y) for y in range(c,d) for x in range(a,b) if f'2/{x>>1}/{y>>1}' in cut]) if q]
    pickle.dump(done,open(f'tmp/done_{n}.pkl','wb'));print(n,'done',len(done))
if __name__=='__main__' and sys.argv[1]=='ground':ground(sys.argv[2])
