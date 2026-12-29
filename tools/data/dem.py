import math,urllib.request,os,concurrent.futures as cf,time
n=4096
def t(la,lo): return int((lo+180)/360*n),int((1-math.asinh(math.tan(math.radians(la)))/math.pi)/2*n)
x0,y0=t(25.42,119.0);x1,y1=t(22.38,122.3)
def g(p):
    f=f'dem/{p[0]}_{p[1]}.png'
    if os.path.exists(f):return
    for k in range(5):
        try: open(f,'wb').write(urllib.request.urlopen(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/12/{p[0]}/{p[1]}.png',timeout=30).read());return
        except Exception: time.sleep(1)
    print('fail',p)
L=[(x,y) for x in range(x0,x1+1) for y in range(y0,y1+1)];list(cf.ThreadPoolExecutor(32).map(g,L));print(x0,x1,y0,y1,len(L))
