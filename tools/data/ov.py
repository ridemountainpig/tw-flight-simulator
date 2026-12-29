# Overture rows in a bounding box: reads parquet footers, then only the row groups that touch the box.
import sys,io,re,time,urllib.request,concurrent.futures as cf,pyarrow as pa,pyarrow.parquet as pq,pyarrow.compute as pc
B='https://overturemaps-us-west-2.s3.us-west-2.amazonaws.com/';REL='release/2026-12-16.0/'
theme,typ,out=sys.argv[1:4];box=[float(v) for v in sys.argv[4].split(',')];cols=sys.argv[5].split(',')
def get(url,h={}):
    for k in range(5):
        try: return urllib.request.urlopen(urllib.request.Request(url,headers=h),timeout=60).read()
        except Exception as e:
            err=e;time.sleep(1+k)
    raise err
files=[];tok=''
while True:
    x=get(f'{B}?list-type=2&prefix={REL}theme={theme}/type={typ}/'+(f'&continuation-token={urllib.parse.quote(tok)}' if tok else '')).decode()
    files+=re.findall(r'<Key>([^<]*)</Key>.*?<Size>(\d+)',x)
    m=re.search(r'<NextContinuationToken>([^<]*)',x)
    if not m: break
    tok=m[1]
class R(io.RawIOBase):
    def __init__(s,k,n): s.u=B+k;s.n=n;s.p=0;s.tail=None
    def seekable(s): return True
    def readable(s): return True
    def seek(s,o,w=0): s.p=o if w==0 else s.p+o if w==1 else s.n+o;return s.p
    def tell(s): return s.p
    def read(s,n=-1):
        if n<0:n=s.n-s.p
        if n==0:return b''
        a=s.p;s.p+=n;T=2_000_000
        if a>=s.n-T:
            if s.tail is None:s.tail=get(s.u,{'Range':f'bytes={max(0,s.n-T)}-{s.n-1}'})
            o=a-max(0,s.n-T);return s.tail[o:o+n]
        return get(s.u,{'Range':f'bytes={a}-{a+n-1}'})
def one(f):
    k,n=f[0],int(f[1]);r=R(k,n);p=pq.ParquetFile(r);md=p.metadata;ix={md.schema.column(i).path:i for i in range(md.num_columns)};g=[]
    for i in range(md.num_row_groups):
        rg=md.row_group(i);s={c:rg.column(ix['bbox.'+c]).statistics for c in('xmin','xmax','ymin','ymax')}
        if s['xmin'].min<=box[2] and s['xmax'].max>=box[0] and s['ymin'].min<=box[3] and s['ymax'].max>=box[1]:g.append(i)
    if not g:return None
    t=p.read_row_groups(g,columns=cols+['bbox']);b=t['bbox'].combine_chunks()
    m=pc.and_(pc.and_(pc.less(b.field('xmin'),box[2]),pc.greater(b.field('xmax'),box[0])),pc.and_(pc.less(b.field('ymin'),box[3]),pc.greater(b.field('ymax'),box[1])))
    return t.filter(m)
t0=time.time()
with cf.ThreadPoolExecutor(24) as ex: ts=[t for t in ex.map(one,files) if t is not None and t.num_rows]
t=pa.concat_tables(ts,promote_options='default');pq.write_table(t,out);print(typ,len(files),'files',t.num_rows,'rows',round(time.time()-t0),'s')
