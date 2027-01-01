# Downloads what the other programs need: elevation tiles, and Overture buildings, airport facilities and roads.
# usage: python3 fetch.py   (in the work folder, with dem/ made)
import concurrent.futures as cf, math, os, subprocess, sys, time, urllib.request
from grid import HALF, inv
HERE = os.path.dirname(os.path.abspath(__file__))
OV = os.path.join(HERE, '..', 'ov.py')
n = 4096
a, b = inv.transform(-HALF - 4000, HALF + 4000), inv.transform(HALF + 4000, -HALF - 4000)


def tile(lon, lat):
    return int((lon + 180) / 360 * n), int((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n)


(x0, y0), (x1, y1) = tile(*a), tile(*b)


def dem(p):
    f = f'dem/{p[0]}_{p[1]}.png'
    for k in range(6):
        if os.path.exists(f):
            return
        try:
            q = urllib.request.urlopen(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/12/{p[0]}/{p[1]}.png', timeout=30).read()
            open(f + '.part', 'wb').write(q)
            os.rename(f + '.part', f)
            return
        except OSError:
            time.sleep(1 + k)
    raise SystemExit(f'no elevation {p}')


if __name__ == '__main__':
    what = sys.argv[1]
    if what == 'dem':
        list(cf.ThreadPoolExecutor(32).map(dem, [(x, y) for x in range(x0, x1 + 1) for y in range(y0, y1 + 1)]))
        print('dem', x0, x1, y0, y1)
    elif what == 'airports':
        import airports
        for k in airports.AP:
            lon, lat = airports.place(k)
            box = f'{lon - .09},{lat - .075},{lon + .09},{lat + .075}'
            for theme, typ, out, cols in (('base', 'infrastructure', 'inf', 'geometry,subtype,class,source_tags'), ('transportation', 'segment', 'road', 'geometry,class,subtype,subclass,road_flags,rail_flags,level_rules,access_restrictions')):
                subprocess.run([sys.executable, OV, theme, typ, f'{out}-{k}.pq', box, cols], check=True)
    else:  # buildings of one block: bX-Y
        from tiles import BLOCK
        x, y = map(int, what[1:].split('-'))
        lo, hi = inv.transform(-HALF + x * BLOCK, HALF - (y + 1) * BLOCK), inv.transform(-HALF + (x + 1) * BLOCK, HALF - y * BLOCK)
        subprocess.run([sys.executable, OV, 'buildings', 'building', f'bld-{x}-{y}.pq', f'{lo[0]},{lo[1]},{hi[0]},{hi[1]}', 'geometry,height,num_floors,names,class'], check=True)
