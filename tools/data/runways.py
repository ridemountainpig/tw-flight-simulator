# Full runway pavement and displaced landing thresholds. usage: python runways.py packs-folder
# Measured on satellite pictures and checked with OurAirports and the X-Plane Gateway.
import json,math,os,sys
P=sys.argv[1]
# first name of the runway: metres of pavement to add at each end, and how far in from each pavement end its landing threshold lies
RUNWAYS={
 'RCKH':{'09':((0,0),(160,445))},
 'RCTP':{'23L':((70,70),(350,103))},
}
for icao,todo in RUNWAYS.items():
    path=os.path.join(P,icao+'.json')
    d=json.load(open(path))
    for r in d['runways']:
        if r['names'][0] not in todo or 'off' in r:continue
        add,off=todo[r['names'][0]]
        a,b=r['a'],r['b'];l=math.dist(a[:2],b[:2])
        u=[(q-p)/l for p,q in zip(a,b)]
        r['a']=[round(p-k*add[0],1) for p,k in zip(a,u)]
        r['b']=[round(p+k*add[1],1) for p,k in zip(b,u)]
        r['len']=round(l+sum(add))
        r['off']=list(off)
    json.dump(d,open(path,'w'),ensure_ascii=False,separators=(',',':'))
