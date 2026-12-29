import pyarrow.parquet as pq,shapely,json,csv,math,numpy as np,re
from shapely.ops import unary_union,transform
from common import *
AP={'RCSS':('台北松山機場','台北','Taipei Songshan','TSA'),'RCTP':('桃園國際機場','桃園','Taoyuan','TPE'),'RCMQ':('台中國際機場','台中','Taichung','RMQ'),'RCKH':('高雄國際機場','高雄','Kaohsiung','KHH'),'RCNN':('台南機場','台南','Tainan','TNN'),'RCYU':('花蓮機場','花蓮','Hualien','HUN'),'RCFN':('台東豐年機場','台東','Taitung','TTT'),'RCQC':('澎湖機場','馬公','Magong','MZG'),'RCKU':('嘉義機場','嘉義','Chiayi','CYI')}
C={}
for r in csv.DictReader(open('ourairports/airports.csv')):
    if r['ident'] in AP:C[r['ident']]=(float(r['longitude_deg']),float(r['latitude_deg']),float(r['elevation_ft'])*.3048)
rw={}
for r in csv.DictReader(open('ourairports/runways.csv')):
    if r['airport_ident'] in AP and r['closed']=='0' and r['le_latitude_deg']:
        for e in('le','he'):
            x,z=xz(float(r[e+'_longitude_deg']),float(r[e+'_latitude_deg']));rw.setdefault(r['airport_ident'],[]).append((float(x),float(z),float(r[e+'_elevation_ft'] or C[r['airport_ident']][2]/.3048)*.3048,r[e+'_ident']))
t=pq.read_table('infra.pq').to_pandas();a=t[t.subtype=='airport'].copy();a['g']=shapely.from_wkb(a.geometry)
proj=lambda g:shapely.transform(g,lambda p:np.column_stack(xz(p[:,0],p[:,1])))
a['p']=[proj(g) for g in a.g]
R1=lambda c:[[round(float(v[0]),1),round(float(v[1]),1)] for v in c]
out={}
for k,(zh,city,en,iata) in AP.items():
    cx,cz=[float(v) for v in xz(*C[k][:2])];here=shapely.Point(cx,cz).buffer(4500)
    q=a[[g.intersects(here) for g in a.p]]
    tag=lambda r,n:(dict(r.source_tags) if r.source_tags is not None else {}).get(n)
    area=[g for g,c in zip(q.p,q['class']) if c in('airport','military_airport','international_airport') and g.area>3e5]
    run=[]
    for _,r in q[q['class']=='runway'].iterrows():
        g=r.p
        if g.geom_type!='LineString' or g.length<60:continue
        p,e=np.array(g.coords[0]),np.array(g.coords[-1]);w=float(re.sub('[^0-9.]','',str(tag(r,'width') or 45)) or 45);ref=str(tag(r,'ref') or '')
        run.append([ref,p,e,w])
    # one entry per runway: join pieces that share a line
    done=[]
    for ref,p,e,w in sorted(run,key=lambda v:-np.hypot(*(v[2]-v[1]))):
        d=(e-p)/np.hypot(*(e-p));hit=None
        for o in done:
            od=(o[2]-o[1])/np.hypot(*(o[2]-o[1]))
            if abs(d@od)>.999 and abs((p-o[1])@np.array([-od[1],od[0]]))<12 : hit=o;break
        if hit:
            od=(hit[2]-hit[1])/np.hypot(*(hit[2]-hit[1]));s=[(v-hit[1])@od for v in(hit[1],hit[2],p,e)];b=hit[1].copy();hit[1]=b+od*min(s);hit[2]=b+od*max(s)
        else:done.append([ref,p,e,w])
    rs=[];aux=[]
    for ref,p,e,w in done:
        if np.hypot(*(e-p))<900:continue
        d=(e-p)/np.hypot(*(e-p))
        for i,(end,sg) in enumerate(((p,1),(e,-1))):
            o=min(rw[k],key=lambda o:math.hypot(o[0]-end[0],o[1]-end[1]));s=(np.array(o[:2])-end)@d*sg
            if abs(s)>100 and abs((np.array(o[:2])-end)@np.array([-d[1],d[0]]))<60:
                if i==0:p=p+d*s
                else:e=e-d*s
        if k=='RCYU' and rs:aux.append((p,e));continue
        el=lambda v:min(rw[k],key=lambda o:math.hypot(o[0]-v[0],o[1]-v[1]))
        ep,ee=el(p),el(e);h=(math.degrees(math.atan2(e[0]-p[0],-(e[1]-p[1])))+360)%360
        n=[s for s in re.split('[/;]',ref) if s]
        if len(n)==2:
            hn=int(re.sub(r'\D','',n[0]))*10
            if abs((h-hn+540)%360-180)>90:n=n[::-1]
        else:n=[ep[3],ee[3]]
        rs.append(dict(names=n,a=R1([p])[0]+[round(ep[2],1)],b=R1([e])[0]+[round(ee[2],1)],w=w,len=round(float(np.hypot(*(e-p))))))
    tx=[]
    for _,r in q[q['class']=='taxiway'].iterrows():
        for g in getattr(r.p,'geoms',[r.p]):
            if g.geom_type=='LineString':
                w=re.sub('[^0-9.]','',str(tag(r,'width') or ''));tx.append(dict(ref=str(tag(r,'ref') or ''),w=float(w) if w else 0,p=R1(g.simplify(.15).coords)))
    tx+=[dict(ref='',w=23,p=R1([p,e])) for p,e in aux]
    ap=[dict(p=R1(g.simplify(.3).exterior.coords),h=[R1(i.coords) for i in g.interiors]) for r in q[q['class']=='apron'].p for g in getattr(r,'geoms',[r]) if g.geom_type=='Polygon']
    gt=[dict(ref=str(tag(r,'ref') or ''),p=R1(r.p.coords)[0]) for _,r in q[q['class']=='airport_gate'].iterrows()]
    heli=[R1([g.centroid.coords[0]])[0] for g in q[q['class']=='helipad'].p]
    A=unary_union(area) if area else here.buffer(-2500)
    out[k]=dict(icao=k,iata=iata,name=zh,city=city,en=en,c=[round(cx,1),round(cz,1)],elev=round(C[k][2],1),runways=rs,taxiways=tx,aprons=ap,gates=gt,helipads=heli,area=[R1(g.simplify(3).exterior.coords) for g in getattr(A,'geoms',[A])])
    print(k,[(r['names'],r['len'],r['w'],r['a'][2],r['b'][2]) for r in rs],len(tx),'twy',len(ap),'apron',len(gt),'gates', 'widths',set(x['w'] for x in tx))
json.dump(out,open('airports.json','w'),ensure_ascii=False)
