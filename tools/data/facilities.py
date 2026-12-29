import pyarrow.parquet as pq,shapely,numpy as np,json,re,collections,sys
from common import xz
ALL={}
box={l.split()[0]:[float(v) for v in l.split()[1:]] for l in open('boxes.txt')}
def load(fn):
    t=pq.read_table(fn).to_pandas(); b=t['bbox']; t['x0']=[v['xmin'] for v in b]; t['y0']=[v['ymin'] for v in b]; return t
B,I=load('bld.pq'),load('inf.pq'); P='packs/'
MIL={'RCMQ','RCYU','RCNN','RCKU','RCQC','RCFN','RCSS'}
def kind(k,n,cl,a,dx):
    n=n or ''
    if re.search('航廈|航空站$|登機廊|台東航空站|澎湖航空站|花蓮航空站$|嘉義航空站$|國際線航|國內線航|第一航廈|第二航廈',n) and not re.search('觀景|咖啡|貨運|派出|航警',n): return 'term'
    if '塔台' in n: return 'tower'
    if '消防' in n and '車棚' not in n or cl=='fire_station': return 'fire'
    if re.search('棚|維修機|飛機庫|維修廠',n) and not re.search('停車|機車|車棚',n) or cl=='hangar': return 'hangar' if a>1350 else 'shelter' if k in MIL and k!='RCSS' and k!='RCFN' else 'hangar'
    if re.search('貨運|華儲|倉儲|貿易港',n): return 'cargo'
    if cl=='hotel' or '酒店' in n or '飯店' in n: return 'hotel'
    if cl=='roof' or '車棚' in n: return 'canopy'
    if re.search('廚',n) or cl in('industrial','warehouse'): return 'works'
    return 'office' if (n and a>600) or cl in('office','commercial','government') else 'misc'
for k,bx in box.items():
    d=json.load(open(P+k+'.json')); c=np.array(d['c'])
    ar=d.get('area') or []; ar=[ar] if ar and isinstance(ar[0][0],(int,float)) else ar
    zone=shapely.unary_union([shapely.Polygon(r).buffer(0) for r in ar if len(r)>3]+[shapely.Polygon(a['p']).buffer(60) for a in d['aprons']])
    run=shapely.unary_union([shapely.LineString([r['a'][:2],r['b'][:2]]).buffer(r['w']/2+30) for r in d['runways']]+[shapely.LineString(t['p']).buffer(t.get('w') and t['w']/2 or 9) for t in d['taxiways'] if len(t['p'])>1])
    m=(B.x0>bx[0]-.01)&(B.x0<bx[2]+.01)&(B.y0>bx[1]-.01)&(B.y0<bx[3]+.01); out=[];seen=[]
    for _,r in B[m].iterrows():
        g=shapely.transform(shapely.from_wkb(r['geometry']),lambda p:np.column_stack(xz(p[:,0],p[:,1])))
        if g.geom_type=='MultiPolygon': g=max(g.geoms,key=lambda q:q.area)
        if g.geom_type!='Polygon' or g.area<30: continue
        nm=(r['names'] or {}).get('primary') if r['names'] else None; cl=r['class'] if isinstance(r['class'],str) else None
        kd=kind(k,nm,cl,g.area,0); inz=zone.contains(g.centroid)
        dist=zone.distance(g)
        if not inz and not(kd in('term','hangar','fire','tower','shelter','cargo','hotel') and dist<900 or kd=='works' and dist<500 and nm): continue
        if g.intersection(run).area>.15*g.area: continue
        out.append((g,kd,nm,r['height'],r['num_floors']))
    # tanks
    J=[]
    m=(I.x0>bx[0])&(I.x0<bx[2])&(I.y0>bx[1])&(I.y0<bx[3])&(I['class']=='storage_tank')
    for _,r in I[m].iterrows():
        g=shapely.transform(shapely.from_wkb(r['geometry']),lambda p:np.column_stack(xz(p[:,0],p[:,1]))); 
        if zone.distance(g)<900: J.append([round(float(v),1) for v in(g.centroid.x-c[0],g.centroid.y-c[1],max(1.5,(g.area/3.1416)**.5 if g.area else 3))])
    b=[]
    for g,kd,nm,h,f in out:
        g=shapely.simplify(g,.5); q=(np.array(g.exterior.coords)[:-1]-c); flat=[]; 
        e=dict(k=kd,p=[round(float(v),1) for v in q.ravel()])
        if nm: e['n']=nm
        if h==h and h: e['h']=round(float(h),1)
        elif f==f and f: e['h']=round(float(f)*3.6,1)
        b.append(e)
    d['b']=b; d['tanks']=J; ALL[k]=dict(b=b,tanks=J)
    print(k,len(b),dict(collections.Counter(e['k'] for e in b)),'tanks',len(J),'bytes',len(json.dumps(b)))
    for e in b:
        if e['k'] in('term','tower','fire','cargo','hotel'): print('   ',e['k'],e.get('n'),e.get('h'),len(e['p'])//2)
    if len(sys.argv)>1: json.dump(d,open(P+k+'.json','w'),ensure_ascii=False,separators=(',',':'))
json.dump(ALL,open('fac.json','w'),ensure_ascii=False)
