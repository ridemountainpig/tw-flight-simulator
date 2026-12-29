import json,shapely,numpy as np
F=json.load(open('fac.json')); P='packs/'
NAME=dict(RCTP='桃園國際機場|TAOYUAN INTERNATIONAL AIRPORT',RCSS='台北國際航空站|TAIPEI SONGSHAN AIRPORT',RCMQ='台中國際機場|TAICHUNG INTERNATIONAL AIRPORT',RCKH='高雄國際機場|KAOHSIUNG INTERNATIONAL AIRPORT',RCYU='花蓮航空站|HUALIEN AIRPORT',RCFN='台東航空站|TAITUNG AIRPORT',RCQC='澎湖航空站|PENGHU AIRPORT',RCNN='台南航空站|TAINAN AIRPORT',RCKU='嘉義航空站|CHIAYI AIRPORT')
STY=[('RCTP','第一航廈','tp1'),('RCTP','第二航廈','tp2'),('RCTP','第三航廈北','tp3p'),('RCTP','第三航廈','tp3'),('RCSS','第一航廈','ss1'),('RCSS','第二航廈','ss2'),('RCMQ','國際線','mq1'),('RCMQ','國內線','mq2'),('RCKH','國際航廈','kh1'),('RCKH','國內航廈','kh2'),('RCYU','花蓮','yu'),('RCFN','台東','fn'),('RCQC','澎湖','qc'),('RCNN','台南','nn'),('RCKU','嘉義','ku')]
TOWER=dict(RCTP=('queen',65,None),RCSS=('square',38,(-71,-492)),RCKH=('round',45,None),RCQC=('slim',26,None),RCMQ=('round',36,None),RCYU=('slim',30,None),RCFN=('slim',26,None),RCNN=('round',30,None),RCKU=('round',28,None))
gone={}
for k,f in F.items():
    d=json.load(open(P+k+'.json')); c=d['c']; b=f['b']; old=[shapely.Polygon([(p[0]-c[0],p[1]-c[1]) for p in t]).buffer(0) for t in d.get('terminals0',d['terminals'])]
    d.setdefault('terminals0',d['terminals']); out=[]; tower=None
    for e in b:
        g=shapely.Polygon(np.array(e['p']).reshape(-1,2)).buffer(0); n=e.get('n') or ''; hit=[i for i,o in enumerate(old) if g.intersection(o).area>.6*max(g.area,o.area)]
        if e['k']=='tower':
            q=[round(g.centroid.x,1),round(g.centroid.y,1)]
            if k in('RCTP','RCSS') or k=='RCKH' and '新塔台' in n: tower=q; 
            if k=='RCQC': print('QC',g.area,q); tower=q
            if k=='RCSS': tower=[round(g.bounds[0]+20,1),round(g.bounds[1]+(g.bounds[3]-g.bounds[1])/2,1)]; e['k']='office'; out.append(e)
            continue
        if e['k']=='term':
            s=next(s for a,m,s in STY if a==k and m in n)
            if s=='tp3' and g.area<60000: e['k']='misc'; print('small T3',g.area,g.centroid)
            else: e['s']=s; e['n2']=NAME[k] if s not in('tp3','tp3p') else None
        elif hit and k=='RCTP':
            i=hit[0]; e['k']='term'; e['s']={1:'tp1p',5:'tp1p',2:'tp2p',3:'tp2p',4:'tp2h',0:'tp3p'}[i]
        if e.get('n2') is None: e.pop('n2',None)
        if e['k']!='term' and any(g.intersection(shapely.Polygon(np.array(o['p']).reshape(-1,2)).buffer(0)).area>.5*g.area for o in out if o['k']=='term'): continue
        e.pop('n',None); out.append(e)
    terms=[e for e in out if e['k']=='term']; tg=[shapely.Polygon(np.array(e['p']).reshape(-1,2)).buffer(0) for e in terms]
    out=[e for e in out if e['k']=='term' or not any(shapely.Polygon(np.array(e['p']).reshape(-1,2)).buffer(0).centroid.within(t) for t in tg)]
    # anything standing where an aircraft parks or rolls is dropped
    keep=[]
    pads=[shapely.Point(s['p'][0]-c[0]-np.sin(np.radians(s['h']))*24,s['p'][1]-c[1]+np.cos(np.radians(s['h']))*24).buffer(26) for s in d['stands']]
    taxi=shapely.unary_union([shapely.LineString([(p[0]-c[0],p[1]-c[1]) for p in t['p']]).buffer(max(t['w'],15)/2+9) for t in d['taxiways'] if len(t['p'])>1]+[shapely.LineString([(r[q][0]-c[0],r[q][1]-c[1]) for q in 'ab']).buffer(70) for r in d['runways']])
    for e in out:
        g=shapely.Polygon(np.array(e['p']).reshape(-1,2)).buffer(0)
        if e['k'] not in('term','hangar','shelter') and g.intersects(taxi): gone[k]=gone.get(k,0)+1; continue
        if e['k']!='term' and any(g.intersects(p) for p in pads): print(k,'on stand',e['k'],round(g.area)); continue
        if tower and k!='RCSS' and g.distance(shapely.Point(tower))<6 and e['k']!='term': print(k,'at tower',e['k'],e.get('h'),round(g.area)); continue
        if (e.get('h') or 0)>30: print(k,'tall',e['k'],e['h'],round(g.area),round(g.centroid.x),round(g.centroid.y))
        keep.append(e)
    d['b']=keep; d['tanks']=f['tanks']; T=TOWER[k]; d['tower']=dict(k=T[0],h=T[1],**({'p':tower} if tower else {}))
    d['terminals']=[[[round(e['p'][i]+c[0],1),round(e['p'][i+1]+c[1],1)] for i in range(0,len(e['p']),2)] for e in terms]
    print(k,len(keep),[e['s'] for e in terms],d['tower'])
    json.dump(d,open(P+k+'.json','w'),ensure_ascii=False,separators=(',',':'))

print(gone)
