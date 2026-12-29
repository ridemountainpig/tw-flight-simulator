import pyarrow.parquet as pq,shapely,numpy as np,time
from common import *
t=pq.read_table('bld.pq',columns=['geometry','height','num_floors']);g=shapely.from_wkb(t['geometry'].to_numpy(zero_copy_only=False))
h=t['height'].to_pandas().to_numpy(float);f=t['num_floors'].to_pandas().to_numpy(float);h=np.where(np.isnan(h),np.where(np.isnan(f),0,f*3.3+1),h)
g=shapely.transform(g,lambda p:np.column_stack(xz(p[:,0],p[:,1])));a=shapely.area(g);k=a>=28;g,h,a=g[k],h[k],a[k]
o=shapely.oriented_envelope(g);typ=shapely.get_type_id(o)==3;g,h,a,o=g[typ],h[typ],a[typ],o[typ]
c=shapely.get_coordinates(o).reshape(-1,5,2);e1=c[:,1]-c[:,0];e2=c[:,2]-c[:,1];w=np.hypot(*e1.T);d=np.hypot(*e2.T);m=c[:,:4].mean(1);r=np.arctan2(e1[:,1],e1[:,0])
np.savez('bld.npz',m=m,w=w,d=d,r=r,h=h,a=a);big=np.where((a>1200)|(h>90))[0];np.save('big.npy',big);open('big.wkb','wb').write(b'')
import pickle;pickle.dump([(int(i),shapely.to_wkb(shapely.simplify(g[i],.5))) for i in big],open('big.pkl','wb'))
print(len(a),'buildings; with height',(h>0).mean(),'big',len(big),'tallest',np.sort(h)[-8:],'median area',np.median(a))
