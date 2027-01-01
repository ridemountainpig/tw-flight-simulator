# Imagery, heights, land cover and houses, cut into the tiles that the simulator downloads.
# usage: python3 tiles.py block X Y   one 41 km block with houses (levels 3 to 5), numbered 0-7 inside the region
#        python3 tiles.py rest        every other block with land, level 3 only
#        python3 tiles.py base        levels 0 to 2 and list.json, after all blocks
#        python3 tiles.py show        show-ICAO.bin: just the ground around each airport, for the scene behind the menu
import glob, io, json, math, os, re, struct, sys, time, zlib
import numpy as np
from grid import CRS, HALF, SQUARE, inv, key, xz

BLOCK = 40960
MOST = 52000  # houses in one 10 km tile; the densest of Taiwan has 66 000
SEA_TONE = (25, 45, 62)
S2 = '/vsicurl/https://esa-worldcover-s2.s3.eu-central-1.amazonaws.com/rgbnir/2021/{0}/ESA_WorldCover_10m_2021_v200_{0}{1}_S2RGBNIR.tif'


def load():
    global H, SEA, WAT, OFF, WC
    H, SEA, WAT, OFF, WC = (np.load(f + '.npy', mmap_mode='r') for f in ('h40', 'sea', 'water', 'off', 'wc20'))


def encode(a, form, **o):
    from PIL import Image

    b = io.BytesIO()
    Image.fromarray(a).save(b, form, **o)
    return b.getvalue()


def image(x0, z0, size, px):
    import rasterio
    from rasterio.transform import from_origin
    from rasterio.warp import Resampling, reproject

    out = np.zeros((3, px, px), 'uint16')
    e = [inv.transform(x0 + size * i / 4, -(z0 + size * j / 4)) for i in range(5) for j in range(5)]
    fine = size / px < 15
    for n in range(int(min(p[1] for p in e)), int(max(p[1] for p in e)) + 1):
        for w in range(int(min(p[0] for p in e)), int(max(p[0] for p in e)) + 1):
            for t in range(5):
                try:
                    with rasterio.open(S2.format(f'N{n}', f'E{w}'), **({} if fine else {'overview_level': 1})) as s:
                        d = np.zeros_like(out)
                        reproject(rasterio.band(s, [1, 2, 3]), d, dst_transform=from_origin(x0, -z0, size / px, size / px), dst_crs=CRS, resampling=Resampling.cubic if fine else Resampling.bilinear, src_nodata=0, dst_nodata=0)
                    out = np.where(d > 0, d, out)
                    break
                except rasterio.errors.RasterioIOError as err:
                    if '404' in str(err) or 'not exist' in str(err):
                        break
                    if t == 4:
                        raise
                    time.sleep(1 + t)
    f = (out.transpose(1, 2, 0) / 1e4 * 3.6).astype('float32') ** 0.8
    f = np.where(f > 0.62, 0.62 + 0.36 * (1 - np.exp(-(f - 0.62) / 0.36)), f)
    return (np.clip(f, 0, 1) * 255).astype('uint8')


def sheet(x0, z0, size, px):
    """The picture with the open sea in one even tone."""
    from PIL import Image

    im = image(x0, z0, size, px)
    n, c, r = int(size / 40), int((x0 + HALF) / 40), int((z0 + HALF) / 40)
    k = np.clip((np.array(OFF[r : r + n, c : c + n]) - 300) / 1500, 0, 1)
    k = np.asarray(Image.fromarray(k).resize((px, px), Image.BILINEAR))[..., None]
    k = np.where(im.max(2, keepdims=True) == 0, 1, k)
    return (im * (1 - k) + np.array(SEA_TONE) * k).astype('uint8')


def down(a):
    return a.reshape(a.shape[0] // 2, 2, a.shape[1] // 2, 2, 3).astype('float32').mean((1, 3)).astype('uint8')


def grids(x0, z0, size):
    n = int(size / 40)
    st, c, r = n // 256, int((x0 + HALF) / 40), int((z0 + HALF) / 40)
    q = np.clip(np.round((np.array(H[r : r + n + 1 : st, c : c + n + 1 : st]) + 10) * 16), 0, 65535).astype('uint16')
    mean = lambda a: np.array(a[r : r + n, c : c + n]).reshape(256, st, 256, st).mean((1, 3))
    wet = np.maximum(mean(WAT).astype('uint8'), (mean(SEA) * 255).astype('uint8'))
    wc = np.array(WC[2 * r : 2 * r + 2 * n, 2 * c : 2 * c + 2 * n]).reshape(256, 2 * st, 256, 2 * st)
    built = ((wc == 50).mean((1, 3)) * 255).astype('uint8')
    kind = np.select([wc[:, st, :, st] == v for v in (10, 50, 30, 40, 60, 20, 90)], [1, 2, 4, 5, 6, 4, 4], 0).astype('uint8')
    png = lambda a: encode(a, 'PNG', compress_level=9)
    return dict(h=png(np.dstack([q >> 8, q & 255, np.zeros_like(q)]).astype('uint8')), k=png(np.dstack([wet, built, kind * 30])))


def tile(im, x0, z0, size, quality=74):
    return dict(c=encode(im, 'WEBP', quality=quality, method=4), **grids(x0, z0, size))


def pack(name, tiles):
    idx, blob = {}, []
    at = 0
    for t, d in tiles.items():
        idx[t] = {}
        for k, v in d.items():
            idx[t][k] = [at, len(v)]
            blob.append(v)
            at += len(v)
    j = json.dumps(idx, separators=(',', ':')).encode()
    j += b' ' * (-len(j) % 4)
    open(f'packs/{name}.bin', 'wb').write(struct.pack('<I', len(j)) + j + b''.join(blob))
    return round((4 + len(j) + at) / 1e6, 2)


def land(x0, z0, size):
    c, r, m = int((x0 + HALF) / 40), int((z0 + HALF) / 40), int(size / 40)
    return OFF[r : r + m, c : c + m].min() <= 1000


# ---------- houses ----------
def read(f, x0, z0):
    """Houses of a block as boxes: middle, width, depth, turn, height, area, outline of the large ones."""
    import pyarrow.parquet as pq, shapely

    parts, big = [], {}
    n = 0
    for b in pq.ParquetFile(f).iter_batches(200000, columns=['geometry', 'height', 'num_floors']):
        g = shapely.from_wkb(b['geometry'].to_numpy(zero_copy_only=False))
        h, fl = (b[k].to_pandas().to_numpy(float) for k in ('height', 'num_floors'))
        h = np.where(np.isnan(h), np.where(np.isnan(fl), 0, fl * 3.3 + 1), h)
        g = shapely.transform(g, lambda p: np.column_stack(xz(p[:, 0], p[:, 1])))
        a = shapely.area(g)
        o = shapely.oriented_envelope(g)
        ok = (a >= 22) & (shapely.get_type_id(o) == 3)
        g, h, a, o = g[ok], h[ok], a[ok], o[ok]
        c = shapely.get_coordinates(o).reshape(-1, 5, 2)
        m = c[:, :4].mean(1)
        ok = (m >= [x0, z0]).all(1) & (m < [x0 + BLOCK, z0 + BLOCK]).all(1)
        g, h, a, c, m = g[ok], h[ok], a[ok], c[ok], m[ok]
        e, d = c[:, 1] - c[:, 0], c[:, 2] - c[:, 1]
        for i in np.where((a > 1600) | (h > 70))[0]:
            big[n + int(i)] = shapely.simplify(g[i], 0.7)
        parts.append(np.column_stack([m, np.hypot(*e.T), np.hypot(*d.T), np.arctan2(e[:, 1], e[:, 0]), h, a]))
        n += len(a)
    return np.vstack(parts), big


def guess(B, x0, z0):
    """A height for the two thirds that have none, from the size of the house and how densely built the place is."""
    from scipy import ndimage as nd

    q = np.floor((B[:, :2] - [x0, z0]) / 160).astype(int)
    D = np.zeros((256, 256))
    np.add.at(D, (q[:, 1], q[:, 0]), B[:, 6])
    den = nd.uniform_filter(D / 25600, 3)[q[:, 1], q[:, 0]]
    rnd = np.random.default_rng(7)
    v, a = rnd.random(len(B)), B[:, 6]
    k = np.clip((den - 0.15) / 0.3, 0, 1)
    h = np.select([a < 60, a < 160, a < 400, a < 1600], [4.5 + 3 * v, 6 + 3.5 * v + 2 * k, 7 + (4 + 14 * k) * v, 8 + (5 + 20 * k) * v * v], 9 + 8 * v)
    return np.where(B[:, 5] > 0, B[:, 5], h)


def merge(B, size):
    """Small neighbours become one block of the same floor area, turned like the largest of them."""
    q = np.floor(B[:, :2] / size).astype(np.int64)
    order = np.lexsort((-B[:, 6], q[:, 0], q[:, 1]))
    B, q = B[order], q[order]
    first = np.r_[True, (np.diff(q, axis=0) != 0).any(1)]
    s = np.flatnonzero(first)
    a = np.add.reduceat(B[:, 6], s)
    w = lambda i: np.add.reduceat(B[:, i] * B[:, 6], s) / a
    O = B[s].copy()
    O[:, 0], O[:, 1], O[:, 5], O[:, 6] = w(0), w(1), w(5), a
    shape = np.clip(O[:, 2] / np.maximum(O[:, 3], 1), 0.55, 1.8)
    many = np.diff(np.r_[s, len(B)]) > 1
    O[:, 2] = np.where(many, np.sqrt(a * shape), O[:, 2])
    O[:, 3] = np.where(many, np.sqrt(a / shape), O[:, 3])
    return O


def houses(B, big, ids, x0, z0, keep):
    """One 10 km tile. keep: places whose houses stay one by one."""
    T = np.array([i not in big for i in ids], bool)
    small = B[ids[T]]
    polys = []
    seeds = np.random.default_rng(int(x0 + z0 * 3) & 0xFFFF)
    for i in ids[~T]:
        g = big[int(i)]
        g = max(g.geoms, key=lambda a: a.area) if g.geom_type == 'MultiPolygon' else g
        p = np.round((np.array(g.exterior.coords)[:-1] - [x0, z0]) * 10).astype(int)
        if len(p) < 160:
            polys.append([int(round(B[i, 5])), int(seeds.integers(256))] + np.vstack([p[:1], np.diff(p, axis=0)]).ravel().tolist())
    step = 0
    if len(small) > MOST:
        near = np.zeros(len(small), bool)
        for c in keep:
            near |= np.hypot(*(small[:, :2] - c).T) < 5500
        fixed = near | (small[:, 6] > 260) | (small[:, 5] > 16)
        loose = small[~fixed]
        for step in (18, 21, 24, 27, 30, 34, 38, 43, 48):
            m = merge(loose, step)
            if len(m) + fixed.sum() <= MOST:
                break
        small = np.vstack([small[fixed], m])
    b = np.zeros((len(small), 9), 'uint8')
    q = np.clip(np.round((small[:, :2] - [x0, z0]) / 10240 * 65535), 0, 65535).astype('uint16')
    b[:, 0], b[:, 1], b[:, 2], b[:, 3] = q[:, 0] >> 8, q[:, 0] & 255, q[:, 1] >> 8, q[:, 1] & 255
    b[:, 4], b[:, 5] = np.clip(small[:, 2] * 2, 1, 255), np.clip(small[:, 3] * 2, 1, 255)
    b[:, 6], b[:, 7] = np.round((small[:, 4] % np.pi) / np.pi * 255), np.clip(small[:, 5], 2, 255)
    b[:, 8] = seeds.integers(0, 256, len(small))
    b = b[np.lexsort((q[:, 0] >> 11, q[:, 1] >> 11))]
    return b.T.tobytes(), json.dumps(polys, separators=(',', ':')).encode(), len(small), len(polys), step


def taken(B, big, x0, z0):
    """Houses that the airport files draw themselves, or that stand on pavement or on a landmark with its own shape."""
    import shapely

    out = np.zeros(len(B), bool)
    P = shapely.points(B[:, :2])
    for f in glob.glob('packs/RJ*.json'):
        d = json.load(open(f))
        c = np.array(d['c'])
        if not (x0 - 6000 < c[0] < x0 + BLOCK + 6000 and z0 - 6000 < c[1] < z0 + BLOCK + 6000):
            continue
        U = [shapely.LineString([r['a'][:2], r['b'][:2]]).buffer(r['w'] / 2 + 60) for r in d['runways']]
        U += [shapely.LineString(t['p']).buffer(26) for t in d['taxiways'] if len(t['p']) > 1]
        U += [shapely.Polygon(a['p']).buffer(4) for a in d['aprons']]
        U += [shapely.Polygon(np.array(e['p']).reshape(-1, 2) + c).buffer(3) for e in d['b']]
        U = shapely.unary_union(U)
        shapely.prepare(U)
        n = np.flatnonzero((np.abs(B[:, :2] - c) < 6000).all(1))
        out[n] |= shapely.contains(U, P[n])
    from landmarks import OWN

    for lon, lat, r in OWN:
        x, z = xz(lon, lat)
        out |= np.hypot(B[:, 0] - x, B[:, 1] - z) < r
    return out


def block(X, Y):
    t0 = time.time()
    size, x0, z0 = BLOCK, -HALF + X * BLOCK, -HALF + Y * BLOCK
    B, big = read(f'bld-{X}-{Y}.pq', x0, z0)
    B[:, 5] = guess(B, x0, z0)
    gone = taken(B, big, x0, z0)
    where = np.floor((B[:, :2] - [x0, z0]) / 10240).astype(int)
    print(X, Y, len(B), 'houses,', int(gone.sum()), 'left out,', len(big), 'large', round(time.time() - t0), 's', flush=True)
    keep = [json.load(open(f))['c'] for f in glob.glob('packs/RJ*.json')]
    im = sheet(x0, z0, size, 4096)
    coarse = {}
    for lv in (5, 4, 3):
        n = 2 ** (lv - 3)
        s, p = size / n, im.shape[0] // n
        fine = {}
        for j in range(n):
            for i in range(n):
                xx, zz = x0 + i * s, z0 + j * s
                if not land(xx, zz, s):
                    continue
                d = tile(im[j * p : j * p + p, i * p : i * p + p], xx, zz, s)
                if lv < 5:
                    coarse[key(lv, X * n + i, Y * n + j)] = d
                    continue
                ids = np.flatnonzero((where == [i, j]).all(1) & ~gone)
                if len(ids):
                    b, q, nb, np_, step = houses(B, big, ids, xx, zz, keep)
                    d['b'] = zlib.compress(b, 9)
                    if np_:
                        d['p'] = zlib.compress(q, 9)
                    print('  tile', i, j, len(ids), '->', nb, '+', np_, 'cells of', step, flush=True)
                fine.setdefault((i // 2, j // 2), {})[key(5, X * 4 + i, Y * 4 + j)] = d
        for (i, j), t in fine.items():
            l = key(4, X * 2 + i, Y * 2 + j).split('/')
            print('  pack', pack(f'{l[1]}-{l[2]}-f', t), 'MB', flush=True)
        im = down(im)
    l = key(3, X, Y).split('/')
    print('  pack', pack(f'{l[1]}-{l[2]}', coarse), 'MB', round(time.time() - t0), 's', flush=True)
    np.save(f'packs/s_{X}_{Y}.npy', im)


def plain(b):
    X, Y = b
    x0, z0 = -HALF + X * BLOCK, -HALF + Y * BLOCK
    if os.path.exists(f'bld-{X}-{Y}.pq') or not land(x0, z0, BLOCK):
        return
    im = sheet(x0, z0, BLOCK, 1024)
    l = key(3, X, Y).split('/')
    print(b, pack(f'{l[1]}-{l[2]}', {key(3, X, Y): tile(im, x0, z0, BLOCK)}), 'MB', flush=True)
    np.save(f'packs/s_{X}_{Y}.npy', down(im))


def base():
    big = np.zeros((4096, 4096, 3), 'uint8')
    big[:] = SEA_TONE
    for f in glob.glob('packs/s_*.npy'):
        X, Y = map(int, re.findall(r'\d+', f))
        big[Y * 512 : Y * 512 + 512, X * 512 : X * 512 + 512] = np.load(f)
    T, im = {}, big
    for lv in (2, 1, 0):
        n = 2**lv
        s, p = 2 * HALF / n, im.shape[0] // n
        for j in range(n):
            for i in range(n):
                if land(-HALF + i * s, -HALF + j * s, s):
                    T[key(lv, i, j)] = tile(im[j * p : j * p + p, i * p : i * p + p], -HALF + i * s, -HALF + j * s, s, 80)
        im = down(im)
    print('base', pack('base', T), 'MB')
    names = [os.path.basename(f)[:-4] for f in glob.glob('packs/*-*.bin')]
    json.dump(sorted(names), open('packs/list.json', 'w'))
    from PIL import Image

    Image.fromarray(big[::4, ::4]).save('look.png')


def show():
    opened = {}

    def find(l, x, y):
        """Files of this region by national tile number, which the names of the packs use."""
        X, Y = map(int, key(l, x, y).split('/')[1:])
        name = 'base' if l < 3 else f'{X >> 1}-{Y >> 1}-f' if l == 5 else f'{X >> (l - 3)}-{Y >> (l - 3)}'
        if name not in opened:
            try:
                d = open(f'packs/{name}.bin', 'rb').read()
            except FileNotFoundError:
                return None
            n = struct.unpack('<I', d[:4])[0]
            opened[name] = json.loads(d[4 : 4 + n]), d, 4 + n
        idx, d, at = opened[name]
        e = idx.get(f'{l}/{X}/{Y}')
        return e and {k: d[at + o : at + o + n] for k, (o, n) in e.items()}

    for f in glob.glob('packs/RJ*.json'):
        a = json.load(open(f))
        px, pz = a['c']

        def near(l, x, y):
            s = 2 * HALF / 2**l
            x0, z0 = -HALF + x * s, -HALF + y * s
            return math.hypot(max(x0 - px, 0, px - x0 - s), max(z0 - pz, 0, pz - z0 - s)) < 3500

        up, out = [(x, y) for x in range(4) for y in range(4) if near(2, x, y)], {}
        for l in (3, 4, 5):
            kids = [(x * 2 + i, y * 2 + j) for x, y in up for i in (0, 1) for j in (0, 1)]
            up = [q for q in kids if near(l, *q)]
            for q in kids:
                d = find(l, *q)
                if d:
                    out[key(l, *q)] = d
        print(a['icao'], len(out), 'tiles', pack(f'show-{a["icao"]}', out), 'MB')


if __name__ == '__main__':
    load()
    if sys.argv[1] == 'block':
        block(int(sys.argv[2]), int(sys.argv[3]))
    elif sys.argv[1] == 'rest':
        import multiprocessing as mp

        with mp.Pool(4) as p:
            list(p.imap_unordered(plain, [(x, y) for x in range(8) for y in range(8)]))
    elif sys.argv[1] == 'show':
        show()
    else:
        base()
