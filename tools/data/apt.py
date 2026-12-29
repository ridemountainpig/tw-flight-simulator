import json,shapely,pickle,numpy as np,math,pyarrow.parquet as pq,zlib
from shapely.ops import unary_union
from common import *
A=json.load(open('airports.json'));B=np.load('bld.npz');M=B['m'];BA=B['a'];G=pickle.load(open('big.pkl','rb'));gi={i:k for k,(i,_) in enumerate(G)}
def poly(i):
    if int(i) in gi:
        g=shapely.from_wkb(G[gi[int(i)]][1]);return max(g.geoms,key=lambda a:a.area) if g.geom_type=='MultiPolygon' else g
    w,d,r=B['w'][i]/2,B['d'][i]/2,B['r'][i];c,s=math.cos(r),math.sin(r);return shapely.Polygon([(M[i][0]+c*x-s*y,M[i][1]+s*x+c*y) for x,y in((-w,-d),(w,-d),(w,d),(-w,d))])
bad=[]
t=pq.read_table('road.pq',columns=['geometry','class','subtype']);cls=t['class'].to_pandas().to_numpy();sub=t['subtype'].to_pandas().to_numpy();rg=shapely.from_wkb(t['geometry'].to_numpy(zero_copy_only=False))
keep=np.isin(cls,['motorway','trunk','primary','secondary','tertiary','residential','unclassified','service','living_street'])&(sub=='road')|(sub=='rail');rg,cls,sub=rg[keep],cls[keep],sub[keep]
rc=np.stack(xz(shapely.get_x(shapely.get_point(rg,0)),shapely.get_y(shapely.get_point(rg,0))),1)
W=dict(motorway=22,trunk=18,primary=16,secondary=13,tertiary=10,residential=6.5,unclassified=6.5,service=5,living_street=5)
MAN={'RCNN':[((-45150,104900),(-1,0),5)],'RCYU':[((98150,-14150),(-1,-.5),6)],'RCFN':[((46870,126480),(.7,.7),5)],'RCQC':[((-104250,37050),(1,.35),5)]}
A['RCKU']['aprons'].append(dict(p=[[-25815,48640],[-25665,48640],[-25665,49060],[-25815,49060],[-25815,48640]],h=[],guess=1));MAN['RCKU']=[((-25740,48850),(1,0),5)]
for k,a in A.items():
    c=np.array(a['c']);near=np.where((np.abs(M-c)<5200).all(1))[0]
    run=unary_union([shapely.LineString([r['a'][:2],r['b'][:2]]).buffer(r['w']/2+45) for r in a['runways']])
    twy=unary_union([shapely.LineString(x['p']).buffer(13) for x in a['taxiways'] if len(x['p'])>1]);aps=[shapely.Polygon(x['p'],x['h']).buffer(0) for x in a['aprons']];ap=unary_union(aps)
    zone=unary_union([run,twy,ap]).simplify(5);shapely.prepare(zone);near=near[shapely.dwithin(zone,shapely.points(M[near]),400)];ps=[poly(i) for i in near];shapely.prepare(run);kill=set()
    for i,g in zip(near,ps):
        ar=max(g.area,1)
        if g.intersects(run) or g.intersection(twy).area/ar>.12 or g.intersection(ap).area/ar>.35: kill.add(int(i))
    bad+=kill;live=[(i,g) for i,g in zip(near,ps) if int(i) not in kill];big=[g for i,g in live if g.area>900]
    st=[]
    def stand(ref,p,d,jet):
        p=np.array(p,float);d=np.array(d)/np.hypot(*d)      # d: direction the nose points
        if any(math.hypot(*(p-np.array(s['p'])))<(24 if k in('RCSS','RCKH') else 34) for s in st):return
        st.append(dict(ref=ref,p=[round(float(p[0]),1),round(float(p[1]),1)],h=round((math.degrees(math.atan2(d[0],-d[1])))%360,1),jet=int(jet)))
    def axes(g):
        r=np.array(shapely.oriented_envelope(g).exterior.coords);u=r[1]-r[0];v=r[2]-r[1];return [s*w/np.hypot(*w) for w in(u,v) for s in(1,-1)],max(np.hypot(*u),np.hypot(*v))
    for g in a['gates']:
        p=shapely.Point(g['p']);q=min(aps,key=lambda s:s.distance(p));best=None
        for d in axes(q)[0]:
            f=lambda s:shapely.Point(np.array(g['p'])-d*s)
            blds=min([b.distance(shapely.Point(np.array(g['p'])+d*18)) for b in big] or [99])
            sc=sum(q.contains(f(s)) for s in(15,30,45,60))*10-min(blds,60)*.5
            if best is None or sc>best[0]:best=(sc,d,f,blds)
        sc,d,f,bl=best
        if sc>5:
            nose=np.array(g['p'])-d*(16 if bl<25 else 4);stand(g['ref'].split(';')[0],nose,d,bl<25)
    for ctr,d,n in MAN.get(k,[]):
        q=min(aps,key=lambda s:s.distance(shapely.Point(ctr)));ax,_=axes(q);d=max(ax,key=lambda v:v@np.array(d));s=np.array([-d[1],d[0]]);co=np.array(q.exterior.coords);e=(co@d).max();lo,hi=(co@s).min(),(co@s).max();sp=min(46,(hi-lo-30)/n);mid=(lo+hi)/2
        for i in range(n):
            pos=d*(e-14)+s*(mid+(i-(n-1)/2)*sp)
            if q.buffer(3).contains(shapely.Point(pos-d*20)):stand(str(len(st)+1),pos,d,False)
    a['stands']=st
    if not a['gates']:a['gates']=[]
    I=np.where((np.abs(rc-c)<5500).all(1))[0];roads=[];gg=shapely.simplify(shapely.transform(rg[I],lambda p:np.column_stack(xz(p[:,0],p[:,1]))),1.2)
    for i,g in zip(I,gg):
        if g.geom_type!='LineString' or g.intersects(run):continue
        p=np.round((np.array(g.coords)-c)*2).astype(int);p=np.vstack([p[:1],np.diff(p,axis=0)]);roads.append([(-1 if sub[i]=='rail' else W.get(cls[i],6))]+p.ravel().tolist())
    a['roads']=roads
    # the big buildings that touch the aprons are the terminals
    T=[(g.distance(ap),g) for g in big if g.area>1500];a['terminals']=[[[round(float(v[0]),1),round(float(v[1]),1)] for v in g.exterior.coords] for d,g in T if d<130 and (not st or min(g.distance(shapely.Point(s['p'])) for s in st)<75)]
    print(k,'killed',len(kill),'stands',len(st),'jet',sum(s['jet'] for s in st),'roads',len(roads),'terminals',len(a['terminals']))
    json.dump(a,open(f'packs/{k}.json','w'),ensure_ascii=False,separators=(',',':'))
json.dump(sorted(set(bad)),open('bad.json','w'));json.dump(A,open('airports2.json','w'),ensure_ascii=False)
