# Whole-domain rasters at 40 m: heights, class, sea; airports graded onto their runways.
import numpy as np,json,math,rasterio,shapely,time
from PIL import Image
from rasterio.warp import reproject,Resampling
from rasterio.transform import from_origin
from scipy import ndimage as nd
from shapely.ops import unary_union
from common import *
N=8192;t0=time.time()
D=np.zeros((39*256,39*256),'float32')
for i in range(39):
    for j in range(39):
        a=np.asarray(Image.open(f'dem/{3401+i}_{1748+j}.png').convert('RGB')).astype('float32');D[j*256:j*256+256,i*256:i*256+256]=a[...,0]*256+a[...,1]+a[...,2]/256-32768
R=20037508.342789244;ps=2*R/4096/256;H=np.zeros((N+1,N+1),'float32')
reproject(D,H,src_transform=from_origin(-R+3401*256*ps,R-1748*256*ps,ps,ps),src_crs='EPSG:3857',dst_transform=from_origin(-HALF-20,HALF+20,40,40),dst_crs=CRS,resampling=Resampling.bilinear,num_threads=4);del D
print('dem',H.min(),H.max(),time.time()-t0)
W=np.zeros((2*N,2*N),'uint8')
for q in('N21E117','N21E120','N24E117','N24E120'):
    try:
        w=np.zeros_like(W)
        with rasterio.open(f'/vsicurl/https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_{q}_Map.tif') as s: reproject(rasterio.band(s,1),w,dst_transform=from_origin(-HALF,HALF,20,20),dst_crs=CRS,resampling=Resampling.nearest,num_threads=4)
        W=np.maximum(W,w)
    except Exception as e:print(q,str(e)[:80])
np.save('wc20.npy',W);print('wc',time.time()-t0)
water=((W==80)|(W==0)).reshape(N,2,N,2).mean((1,3)).astype('float32')
lab,n=nd.label(water>.5);sz=np.bincount(lab.ravel());big=np.where(sz>40000)[0];big=big[big>0]   # over 64 km2: the sea
sea=np.isin(lab,big);del lab
print('sea',sea.mean(),len(big))
H1=np.where(H[:N,:N]<-5,0,H[:N,:N])
low=nd.gaussian_filter(nd.median_filter(H1,5),1.6);sm=nd.gaussian_filter(H1,6);rough=nd.gaussian_filter(np.abs(H1-sm),4)
f=np.clip((14-rough)/8,0,1)*np.clip((400-sm)/200,0,1);H1=H1*(1-f)+low*f;H1=np.where(sea,0,np.maximum(H1,1.5));del low,sm,rough,f
A=json.load(open('airports.json'))
for k,a in A.items():
    cx,cz=a['c'];c0=int((cx+HALF)/40)-130;r0=int((cz+HALF)/40)-130;S=260
    rr,cc=np.mgrid[r0:r0+S,c0:c0+S];X=cc*40.-HALF;Z=rr*40.-HALF
    parts=[shapely.LineString([r['a'][:2],r['b'][:2]]).buffer(210) for r in a['runways']]+[shapely.LineString(t['p']).buffer(70) for t in a['taxiways'] if len(t['p'])>1]+[shapely.Polygon(p['p']).buffer(90) for p in a['aprons'] if len(p['p'])>3]
    U=unary_union(parts).buffer(60).buffer(-60);d=shapely.distance(U,shapely.points(X.ravel(),Z.ravel())).reshape(X.shape)
    num=den=0
    for r in a['runways']:
        p,q=np.array(r['a']),np.array(r['b']);L=math.hypot(*(q-p)[:2]);u=(q-p)[:2]/L;s=np.clip((X-p[0])*u[0]+(Z-p[1])*u[1],-200,L+200);dd=np.hypot(X-p[0]-u[0]*s,Z-p[1]-u[1]*s);w=1/(np.maximum(dd-60,0)+4)**2;num=num+w*(p[2]+(q[2]-p[2])*s/L);den=den+w
    plane=num/den;here=H1[r0:r0+S,c0:c0+S];kk=np.clip(1-d/320,0,1);kk=kk*kk*(3-2*kk)
    wet=sea[r0:r0+S,c0:c0+S]&(d>30);sea[r0:r0+S,c0:c0+S]&=~(d<=30);H1[r0:r0+S,c0:c0+S]=np.where(wet,0,here*(1-kk)+plane*kk)
    m=d<=0;print(k,'dem under airport vs graded',round(float((here-plane)[m].mean()),1),'+-',round(float((here-plane)[m].std()),1))
O=np.zeros((N+1,N+1),'float32');O[:N,:N]=H1;np.save('h40.npy',O);np.save('sea.npy',sea);np.save('water.npy',(water*255).astype('uint8'))
np.save('off.npy',np.minimum(nd.distance_transform_edt(sea)*40,20000).astype('float32'));print('done',time.time()-t0)
