import json,struct,glob,zlib,numpy as np,shapely,os,multiprocessing as mp
import tiles as T
bad=json.load(open('bad.json'));A=json.load(open('airports2.json'))
for a in A.values():
    for g in a['terminals']:
        p=shapely.Polygon(g);c=p.representative_point();n=np.where((np.abs(T.M-[p.centroid.x,p.centroid.y])<200).all(1))[0]
        bad+=[int(i) for i in n if p.contains(shapely.Point(T.M[i])) or (int(i) in T.BIG and shapely.from_wkb(T.BIG[int(i)]).intersection(p).area>.5*p.area)]
bad=np.array(sorted(set(bad)));tl=set((int(T.ix[i,0]),int(T.ix[i,1])) for i in bad);mask=np.zeros(len(T.M),bool);mask[bad]=True
T.order=T.order[~mask[T.order]];T.starts=np.searchsorted(T.key[T.order],np.arange(1025))
by={}
for x,y in tl:by.setdefault((x//4,y//4),[]).append((x,y))
for (X,Y),L in by.items():
    f=f'packs/{X}-{Y}.bin'
    if not os.path.exists(f):continue
    d=open(f,'rb').read();n=struct.unpack('<I',d[:4])[0];ix=json.loads(d[4:4+n]);blob=d[4+n:];S={t:{k:blob[v[0]:v[0]+v[1]] for k,v in e.items()} for t,e in ix.items()}
    for x,y in L:
        t=f'5/{x}/{y}'
        if t in S:
            o=T.houses(x,y,-T.HALF+x*10240,-T.HALF+y*10240);S[t].pop('b',0);S[t].pop('p',0)
            if o[2]:S[t]['b']=zlib.compress(o[0],9)
            if o[3]:S[t]['p']=zlib.compress(o[1],9)
    T.pack(f'{X}-{Y}',S);print(f,len(L))
