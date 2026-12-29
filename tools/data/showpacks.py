# Packs of just the ground around each airport, for the scene behind the menu. usage: python3 showpacks.py <site> ; reads data/packs/*.bin, writes data/packs/show-ICAO.bin
import struct,json,sys,os,math,re
root=sys.argv[1]+'/data/packs/';HALF=163840;R=3500
def size(l):return HALF*2/2**l
def gap(l,x,y,px,pz):
    s=size(l);x0=-HALF+x*s;z0=-HALF+y*s
    return math.hypot(max(x0-px,0,px-x0-s),max(z0-pz,0,pz-z0-s))
packs={}
def pack(n):
    if n not in packs:
        d=open(root+n+'.bin','rb').read();l=struct.unpack('<I',d[:4])[0];packs[n]=(json.loads(d[4:4+l]),d,4+l)
    return packs[n]
have=set(json.load(open(root+'list.json')))
for a in json.loads(sys.argv[2]):
    icao,px,pz=a;up=[(x,y) for x in range(4) for y in range(4) if gap(2,x,y,px,pz)<R and f'2/{x}/{y}' in pack('base')[0]];idx={};body=b''
    for l in (3,4,5):
        kids=[(x*2+i,y*2+j) for x,y in up for j in (0,1) for i in (0,1)];up=[]
        for x,y in kids:
            n=f'{x>>(l-3)}-{y>>(l-3)}'
            if n not in have: continue
            ix,d,f=pack(n);e=ix.get(f'{l}/{x}/{y}')
            if not e: idx[f'{l}/{x}/{y}']=0;continue
            q={}
            for k,v in e.items(): q[k]=[len(body),v[1]];body+=d[f+v[0]:f+v[0]+v[1]]
            idx[f'{l}/{x}/{y}']=q
            if gap(l,x,y,px,pz)<R: up.append((x,y))
    h=json.dumps(idx,separators=(',',':')).encode();open(root+f'show-{icao}.bin','wb').write(struct.pack('<I',len(h))+h+body);print(icao,len(idx),round(len(body)/1e6,1),[k for k,v in idx.items() if not v])
