import numpy as np,json,io,struct,pickle,sys,shapely,rasterio,math,time
from PIL import Image
from rasterio.warp import reproject,Resampling
from rasterio.transform import from_origin
import multiprocessing as mp
from common import *
H=np.load('h40.npy',mmap_mode='r');SEA=np.load('sea.npy',mmap_mode='r');WAT=np.load('water.npy',mmap_mode='r');OFF=np.load('off.npy',mmap_mode='r');WC=np.load('wc20.npy',mmap_mode='r')
S2='/vsicurl/https://esa-worldcover-s2.s3.eu-central-1.amazonaws.com/rgbnir/2021/{0}/ESA_WorldCover_10m_2021_v200_{0}{1}_S2RGBNIR.tif'
B=np.load('bld.npz');M,BW,BD,BR,BH,BA=[B[k] for k in 'mwdrha']
ix=np.floor((M+HALF)/10240).astype(int);key=ix[:,1]*32+ix[:,0];order=np.argsort(key,kind='stable');starts=np.searchsorted(key[order],np.arange(1025))
# built density on a 160 m grid drives the guess where no height is mapped
dc=np.floor((M+HALF)/160).astype(int);ok=(dc>=0).all(1)&(dc<2048).all(1);DEN=np.zeros((2048,2048));np.add.at(DEN,(dc[ok,1],dc[ok,0]),BA[ok]);DEN/=25600
from scipy import ndimage as nd
DEN=nd.uniform_filter(DEN,3);den=np.zeros(len(BA));den[ok]=DEN[dc[ok,1],dc[ok,0]]
rnd=np.random.default_rng(7);u=rnd.random(len(BA));v=rnd.random(len(BA));k=np.clip((den-.08)/.25,0,1)
guess=np.where(BA>1500,8+6*v,np.where((BA>220)&(u<.04+.30*k),22+38*v*v+10*k,4+(3+13*k)*(.4+.8*v)));HH=np.where(BH>0,BH,guess);HH=np.where(BA<60,np.minimum(HH,6),HH)
BIG=dict(pickle.load(open('big.pkl','rb')));C=[];seeds=(rnd.random(len(BA))*255).astype('uint8')
def png(a):b=io.BytesIO();Image.fromarray(a).save(b,'PNG',compress_level=9);return b.getvalue()
def webp(a,q):b=io.BytesIO();Image.fromarray(a).save(b,'WEBP',quality=q,method=4);return b.getvalue()
def down(a):return a.reshape(a.shape[0]//2,2,a.shape[1]//2,2,3).astype('float32').mean((1,3)).astype('uint8')
def image(x0,z0,size,px):
    out=np.zeros((3,px,px),'uint16');inv=Transformer.from_crs(CRS,'EPSG:4326',always_xy=True)
    e=[inv.transform(x0+size*i/4,-(z0+size*j/4)) for i in range(5) for j in range(5)];lo=[p[0] for p in e];la=[p[1] for p in e]
    for n in range(int(min(la)),int(max(la))+1):
        for w in range(int(min(lo)),int(max(lo))+1):
            if not(119<=w<=122 and 21<=n<=25):continue
            for t in range(4):
                try:
                    with rasterio.open(S2.format(f'N{n}',f'E{w}')) as s:
                        d=np.zeros_like(out);reproject(rasterio.band(s,[1,2,3]),d,dst_transform=from_origin(x0,-z0,size/px,size/px),dst_crs=CRS,resampling=Resampling.cubic if size/px<15 else Resampling.average,src_nodata=0,dst_nodata=0)
                    out=np.where(d>0,d,out);break
                except rasterio.errors.RasterioIOError as err:
                    if '404' in str(err) or 'not exist' in str(err) or t==3:break
                    time.sleep(1)
    f=(out.transpose(1,2,0)/1e4*3.6).astype('float32')**.8;f=np.where(f>.62,.62+.36*(1-np.exp(-(f-.62)/.36)),f)
    return (np.clip(f,0,1)*255).astype('uint8')
def sheet(im,x0,z0,size):
    px=im.shape[0];n=int(size/40);c,r=int((x0+HALF)/40),int((z0+HALF)/40);o=np.array(OFF[r:r+n,c:c+n]);k=np.clip((o-300)/1500,0,1)
    k=np.asarray(Image.fromarray(k).resize((px,px),Image.BILINEAR))[...,None];empty=(im.max(2,keepdims=True)==0);k=np.where(empty,1,k)
    return (im*(1-k)+np.array([25,45,62])*k).astype('uint8')
def grids(x0,z0,size):
    n=int(size/40);st=n//256;c,r=int((x0+HALF)/40),int((z0+HALF)/40)
    h=np.array(H[r:r+n+1:st,c:c+n+1:st]);q=np.clip(np.round((h+10)*16),0,65535).astype('uint16')
    p=lambda a:np.array(a[r:r+n,c:c+n]).reshape(256,st,256,st)
    w=p(WAT).mean((1,3)).astype('uint8');s=(p(SEA).mean((1,3))*255).astype('uint8');wc=np.array(WC[2*r:2*r+2*n,2*c:2*c+2*n]).reshape(256,2*st,256,2*st);bt=((wc==50).mean((1,3))*255).astype('uint8')
    kind=np.select([wc[:,st,:,st]==v for v in(10,50,30,40,60,20,90)],[1,2,4,5,6,4,4],0).astype('uint8')
    k=np.dstack([np.maximum(w,s),bt,kind*30]);return png(np.dstack([q>>8,q&255,np.zeros_like(q)]).astype('uint8')),png(k)
def houses(x,y,x0,z0):
    I=order[starts[y*32+x]:starts[y*32+x+1]];polys=[];small=[]
    for i in I:
        if int(i) in BIG:
            g=shapely.from_wkb(BIG[int(i)]);g=max(g.geoms,key=lambda a:a.area) if g.geom_type=='MultiPolygon' else g
            if g.geom_type=='Polygon' and len(g.exterior.coords)<140:
                p=np.round((np.array(g.exterior.coords)[:-1]-[x0,z0])*10).astype(int);polys.append([int(round(HH[i])),int(seeds[i])]+np.vstack([p[:1],np.diff(p,axis=0)]).ravel().tolist());continue
        small.append(i)
    I=np.array(small,int);b=np.zeros((len(I),9),'uint8')
    if len(I):
        q=np.clip(np.round((M[I]-[x0,z0])/10240*65535),0,65535).astype('uint16');b[:,0]=q[:,0]>>8;b[:,1]=q[:,0]&255;b[:,2]=q[:,1]>>8;b[:,3]=q[:,1]&255
        b[:,4]=np.clip(BW[I]*2,1,255);b[:,5]=np.clip(BD[I]*2,1,255);b[:,6]=np.round((BR[I]%np.pi)/np.pi*255);b[:,7]=np.clip(HH[I],2,255);b[:,8]=seeds[I]
        b=b[np.lexsort((q[:,0]>>11,q[:,1]>>11))]
    return b.T.tobytes(),json.dumps(polys,separators=(',',':')).encode(),len(I),len(polys)
import zlib
def pack(name,tiles):
    idx={};blob=b''
    for t,d in tiles.items():
        idx[t]={}
        for k,v in d.items():idx[t][k]=[len(blob),len(v)];blob+=v
    j=json.dumps(idx,separators=(',',':')).encode();j+=b' '*(-len(j)%4);open(f'packs/{name}.bin','wb').write(struct.pack('<I',len(j))+j+blob);return 4+len(j)+len(blob)
def block(b):
    X,Y=b;size=40960;x0=-HALF+X*size;z0=-HALF+Y*size;c,r=X*1024,Y*1024
    if OFF[r:r+1024,c:c+1024].min()>1000:return None
    im=sheet(image(x0,z0,size,4096),x0,z0,size);T={};nb=0
    for lv in(5,4,3):
        n=2**(lv-3);s=size/n;p=im.shape[0]//n
        for j in range(n):
            for i in range(n):
                cc,rr=c+i*int(s/40),r+j*int(s/40);m=int(s/40)
                if OFF[rr:rr+m,cc:cc+m].min()>1000:continue
                h,k=grids(x0+i*s,z0+j*s,s);d=dict(c=webp(im[j*p:j*p+p,i*p:i*p+p],74),h=h,k=k)
                if lv==5:
                    o=houses(X*4+i,Y*4+j,x0+i*s,z0+j*s);nb+=o[2]+o[3]
                    if o[2]:d['b']=zlib.compress(o[0],9)
                    if o[3]:d['p']=zlib.compress(o[1],9)
                T[f'{lv}/{X*n+i}/{Y*n+j}']=d
        im=down(im)
    np.save(f'packs/s_{X}_{Y}.npy',im);n=pack(f'{X}-{Y}',T);print(b,len(T),'tiles',nb,'bld',round(n/1e6,2),'MB',flush=True);return b
if __name__=='__main__':
    with mp.Pool(4) as p:done=[b for b in p.imap_unordered(block,[(x,y) for y in range(8) for x in range(8)]) if b]
    # coarse levels, 512 px each block
    big=np.zeros((4096,4096,3),'uint8');big[:]=(25,45,62)
    for X,Y in done:big[Y*512:Y*512+512,X*512:X*512+512]=np.load(f'packs/s_{X}_{Y}.npy')
    T={};im=big
    for lv in(2,1,0):
        n=2**lv;s=2*HALF/n;p=im.shape[0]//n
        for j in range(n):
            for i in range(n):
                m=8192//n
                if OFF[j*m:j*m+m,i*m:i*m+m].min()>1000:continue
                h,k=grids(-HALF+i*s,-HALF+j*s,s);T[f'{lv}/{i}/{j}']=dict(c=webp(im[j*p:j*p+p,i*p:i*p+p],80),h=h,k=k)
        im=down(im)
    print('base',pack('base',T)/1e6);json.dump(sorted(f'{x}-{y}' for x,y in done),open('packs/list.json','w'));Image.fromarray(big[::4,::4]).save('tw.png')
