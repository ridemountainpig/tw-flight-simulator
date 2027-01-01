"""Puts the parking stands of packs/<ICAO>.json on the lines painted on the apron.

python stands.py packs-folder osm-folder

The osm folder holds one <ICAO>.json per airport from the Overpass API: [out:json];(nwr[aeroway](box););out body geom;
A stand is where the nose of a parked aircraft stops (p) and the way it points (h), on the painted line, not at the gate in the terminal.
"""
import json,math,sys
from shapely import LineString,Polygon,unary_union
from common import xz

packs,osm=sys.argv[1:3]
heading=lambda a,b:math.degrees(math.atan2(b[0]-a[0],-(b[1]-a[1])))%360
def ahead(p,h,d):
    h=math.radians(h);return [p[0]+math.sin(h)*d,p[1]-math.cos(h)*d]
def ways(icao,kind):
    for e in json.load(open(f'{osm}/{icao}.json'))['elements']:
        if e['type']=='way' and e['tags'].get('aeroway')==kind:
            yield e,[[float(v) for v in xz(q['lon'],q['lat'])] for q in e['geometry']]
def painted(icao,near,kind='parking_position'):
    """Nose end and heading of the mapped line that ends closest to a point."""
    best=None
    for _,g in ways(icao,kind):
        for l in(g,g[::-1]):
            # a last piece of a few metres says little about the direction
            back=next((q for q in l[-2::-1] if math.dist(q,l[-1])>8),None)
            if back and (best is None or math.dist(l[-1],near)<best[0]):best=(math.dist(l[-1],near),l[-1],heading(back,l[-1]))
    if best[0]>3:raise SystemExit(f'{icao}: no line ends at {near}')
    return best[1:]

# Lines mapped in OpenStreetMap: stand number, where the line ends, how far past that end the nose stops, bridge or not
LINES={
 'RCTP':('parking_position',-4,1,{
  'A2':(59331.5,-131346.9),'A3':(59303.5,-131326.9),'A4':(59261.7,-131254.1),'A7':(59053.0,-131110.4),'A8':(58991.2,-131053.6),'A9':(58930.6,-131000.1),
  'B1':(59636.3,-131031.0),'B2':(59636.0,-130996.1),'B3':(59610.6,-130973.3),'B4':(59540.5,-130936.0),'B5':(59477.1,-130881.5),'B6':(59413.1,-130826.7),
  'B7':(59347.4,-130774.1),'B8':(59284.9,-130719.8),'B9':(59234.0,-130652.1),
  'C1':(59177.1,-130604.5),'C2':(59108.2,-130545.9),'C3':(59052.2,-130496.7),'C4':(58996.5,-130446.1),'C5':(58938.1,-130398.0),'C6':(58884.3,-130347.3),
  'C7':(58827.9,-130298.1),'C8':(58770.4,-130249.1),'C9':(58714.0,-130200.3),'C10':(58658.0,-130149.5),
  'D1':(58873.7,-130950.0),'D2':(58808.3,-130894.1),'D3':(58760.5,-130850.3),'D4':(58704.5,-130802.4),'D5':(58644.4,-130749.7),'D6':(58578.8,-130692.7),
  'D7':(58512.2,-130634.9),'D8':(58451.2,-130583.5),'D9':(58398.0,-130531.5)}),
 # the lines of 7 and 9 lie between these and are used instead of them, never together with them
 'RCSS':('parking_position',-4,1,{
  '4':(91236.0,-129294.0),'5':(91170.4,-129290.9),'6':(91102.8,-129289.1),'8':(91033.9,-129288.3),'10':(90969.8,-129287.1),'11':(90920.8,-129286.0),
  '12':(90865.1,-129284.0),'13':(90823.5,-129299.5),'14':(90788.3,-129310.9)}),
 'RCKH':('parking_position',-12,1,{
  '21':(-31671.5,146900.4),'22':(-31673.6,146965.6),'23':(-31675.3,147039.9),'24':(-31732.4,146904.4),
  '25':(-31734.2,146963.1),'26':(-31736.3,147022.1),'27':(-31935.7,146896.4),'28':(-31937.9,146955.2),'29':(-31941.3,147013.6),'30':(-31999.7,146889.3),
  '31':(-32001.3,146954.8),'32':(-32004.6,147027.6)}),
 'RCNN':('parking_position',0,0,{
  '1':(-45133.3,105209.9),'2':(-45134.0,105162.7),'3':(-45136.0,105093.9),'4':(-45136.8,105046.4),'5':(-45141.4,104997.4)}),
 # mapped as taxiways here
 'RCMQ':('taxiway',-14,1,{
  '1':(-5127.5,-39089.4),'2':(-5108.1,-39130.8),'3':(-5087.4,-39174.8),'4':(-5065.3,-39221.8),'5':(-5044.2,-39266.7),'6':(-5027.5,-39302.5),
  '7':(-5010.4,-39338.7),'8':(-4987.2,-39384.4),'9':(-4966.4,-39426.4),'10':(-4949.4,-39467.9)}),
 'RCFN':('taxiway',14,1,{
  '1':(47012.6,126397.1),'2':(46981.4,126435.1),'3':(46952.0,126473.6),'4':(46904.1,126533.0),'5':(46875.2,126568.7)}),
}
OPEN={'RCMQ':('9','10'),'RCFN':('1','2','3')}  # no bridge, unlike the rest of the airport
# Lines that nobody has mapped yet, measured in satellite pictures: nose, heading, bridge or not
MEASURED={
 'RCTP':{'A1':((59372.5,-131340.5),204.9,1),'A5':((59197.5,-131196.5),139.2,1),'A6':((59135.0,-131142.5),139.2,1),'D10':((58346.0,-130496.5),139.1,1)},
 'RCKH':{'11':((-31238.2,147106.9),182.0,1),'12':((-31277.7,147106.7),182.0,1),'13':((-31318.7,147104.2),182.0,1),'14':((-31359.7,147102.5),182.0,1),'15':((-31402.0,147100.5),182.0,1),'16':((-31448.6,147098.6),182.0,1),'17':((-31498.6,147096.8),182.0,1),'18':((-31550.7,147097.8),182.0,1)},
 'RCQC':{'2':((-104258.2,37247.3),108.9,0),'3':((-104245.2,37202.3),108.9,1),'4':((-104227.2,37163.3),108.9,1),'5':((-104214.2,37122.3),108.9,1),
         '6':((-104197.2,37077.3),108.9,0),'7':((-104186.2,37037.3),108.9,0),'8':((-104174.2,37002.3),108.9,0)},
 'RCYU':{'1':((98064.3,-14062.7),294.5,0),'2':((98081.3,-14093.7),294.5,0),'3':((98098.7,-14126.7),294.5,0),'4':((98108.8,-14167.2),294.5,0),
         '5':((98121.1,-14215.9),294.5,1),'6':((98142.0,-14259.3),294.5,1),'7':((98167.0,-14305.0),294.5,1)},
 'RCKU':{'1':((-25699.0,49492.5),90,0),'2':((-25699.0,49533.5),90,0),'3':((-25699.0,49573.5),90,0)},
}
# The new pier of Terminal 3 has its bridges but no line on any map: each stand lies to its gate as D1 to D9 lie to theirs
T3=[f'D{n}' for n in range(11,19)]

for icao in sorted(LINES.keys()|MEASURED.keys()):
    f=f'{packs}/{icao}.json';a=json.load(open(f));out={}
    if icao in LINES:
        kind,past,jet,lines=LINES[icao]
        for ref,end in lines.items():
            p,h=painted(icao,end,kind);out[ref]=(ahead(p,h,past),h,jet and ref not in OPEN.get(icao,()))
    out.update(MEASURED.get(icao,{}))
    if icao=='RCTP':
        gate={g['ref'].split(';')[0]:g['p'] for g in a['gates']};h=139.1;c,s=math.cos(math.radians(h)),math.sin(math.radians(h));D=[f'D{n}' for n in range(1,10)]
        off=[sorted(out[d][0][k]-gate[d][k] for d in D)[len(D)//2] for k in(0,1)]
        for d in T3:out[d]=([gate[d][0]+off[0],gate[d][1]+off[1]],h,1)
        # taxiway L was moved when stands Z were built
        for e,g in ways(icao,'taxiway'):
            if e['id']==360536654:
                for t in a['taxiways']:
                    if t['ref']=='L' and math.dist(t['p'][0],g[0])<5 and math.dist(t['p'][-1],g[-1])<60:t['p']=[[round(v,1) for v in q] for q in g]
    if icao=='RCKH' and not any(t['ref']=='11' for t in a['taxiways']):
        # stand 11 lies past the last taxiway: its own line leads there
        g=next(g for e,g in ways(icao,'parking_position') if e['tags'].get('ref')=='11')
        x,z=out['11'][0];a['taxiways'].append(dict(ref='11',w=23,p=[[round(v,1) for v in q] for q in g[:-1]+[[x,z-40]]]))
    if icao=='RCKU':
        # the apron goes on south to the stands of the civil side
        a['aprons'][0]['p']=[[-25815,48640],[-25665,48640],[-25665,49610],[-25765,49610],[-25795,49500],[-25815,49440],[-25815,48640]]
    # Paint and shadows that the building data took for huts: nothing stands on an apron, or within a wing's reach of a taxiway at the big airports
    c=a['c'];keep=[];apron=unary_union([Polygon(q['p'],q['h']).buffer(0) for q in a['aprons']])
    bays=unary_union([Polygon([ahead(ahead(p,h,d),h+90,t) for d,t in((5,-15),(5,15),(-45,15),(-45,-15))]) for p,h,_ in out.values()])
    ways_=unary_union([LineString(t['p']) for t in a['taxiways'] if len(t['p'])>1 and 'closed' not in t['ref']])
    real=[(59244,-128249),(59622,-131157)]  # these two do stand there
    for b in a['b']:
        q=Polygon([(b['p'][i]+c[0],b['p'][i+1]+c[1]) for i in range(0,len(b['p']),2)]).buffer(0)
        if b['k']=='misc' and not any(math.dist(r,q.centroid.coords[0])<3 for r in real) and (q.intersects(bays) or q.intersection(apron).area>q.area*.5 or icao in('RCTP','RCKH','RCSS') and q.distance(ways_)<30):
            print('  no hut at',[round(v) for v in q.centroid.coords[0]],round(q.area),'m2')
        else:keep.append(b)
    a['b']=keep
    order=lambda r:(r.rstrip('0123456789'),int(r.lstrip('ABCD')))
    a['stands']=[dict(ref=r,p=[round(float(v),1) for v in out[r][0]],h=round(out[r][1]%360,1),jet=int(out[r][2])) for r in sorted(out,key=order)]
    json.dump(a,open(f,'w'),ensure_ascii=False,separators=(',',':'))
    print(icao,len(a['stands']),'stands')
