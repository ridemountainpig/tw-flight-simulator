import more,sys,pickle;from more import *
n=sys.argv[1];V=Town(n)
for q in pickle.load(open(f'tmp/done_{n}.pkl','rb')):
    f=f'packs/{label(*q)}.bin';T=rd(f);c=0
    for t in T:
        l,x,y=map(int,t.split('/'))
        if l==5:T[t].pop('b',0);T[t].pop('p',0);T[t].update(V.tile(x,y));c+='b' in T[t]
    pack(label(*q),T);print(label(*q),c)
