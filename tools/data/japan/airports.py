# Airport layouts from Overture and OurAirports, in two steps.
# usage: python3 airports.py layout   runways, taxiways, aprons -> layout.json (before ground.py)
#        python3 airports.py site     stands, roads, buildings  -> packs/ICAO.json (after fetch.py bX-Y)
import csv, json, math, os, pickle, re, sys
import numpy as np
from grid import HALF, xz

# Chinese name, city, English, IATA, tower height in metres, sign on the terminals. layout: runways whose ends OurAirports has wrong.
AP = {
    'RJTT': ('東京羽田機場', '東京', 'Haneda', 'HND', 116, '東京国際空港|TOKYO INTERNATIONAL AIRPORT'),
    'RJAA': ('成田國際機場', '成田', 'Narita', 'NRT', 88, '成田国際空港|NARITA INTERNATIONAL AIRPORT'),
}


def rows(name):
    return csv.DictReader(open(f'ourairports/{name}.csv', encoding='utf-8'))


def place(k):
    r = next(r for r in rows('airports') if r['ident'] == k)
    return float(r['longitude_deg']), float(r['latitude_deg'])


def table(f):
    import pyarrow.parquet as pq, shapely

    t = pq.read_table(f).to_pandas()
    t['g'] = shapely.transform(shapely.from_wkb(t.geometry.to_numpy()), lambda p: np.column_stack(xz(p[:, 0], p[:, 1])))
    return t


R1 = lambda c: [[round(float(v[0]), 1), round(float(v[1]), 1)] for v in c]
tag = lambda r, n: (dict(r.source_tags) if r.source_tags is not None else {}).get(n)
number = lambda v, other: float(re.sub('[^0-9.]', '', str(v or '')) or other)


def layout():
    import shapely

    out = {}
    for k, (zh, city, en, iata, _, _) in AP.items():
        info = next(r for r in rows('airports') if r['ident'] == k)
        elev = float(info['elevation_ft']) * 0.3048
        cx, cz = map(float, xz(*place(k)))
        t = table(f'inf-{k}.pq')
        t = t[t.subtype == 'airport']
        near = shapely.Point(cx, cz).buffer(5500)
        t = t[shapely.intersects(near, t.g.to_numpy())]
        ends = [r for r in rows('runways') if r['airport_ident'] == k and r['closed'] == '0' and r['le_latitude_deg']]
        lines = [(r, g) for r in t[t['class'] == 'runway'].itertuples() for g in getattr(r.g, 'geoms', [r.g]) if g.geom_type == 'LineString' and g.length > 60]
        rs = []
        for e in ends:
            # the published ends, moved onto the mapped centreline when there is one
            a, b = (np.array([float(v) for v in xz(float(e[s + '_longitude_deg']), float(e[s + '_latitude_deg']))]) for s in ('le', 'he'))
            d = (b - a) / np.hypot(*(b - a))
            side = np.array([-d[1], d[0]])
            on = []
            for r, g in lines:
                p = np.array(g.coords)
                v = (p[-1] - p[0]) / np.hypot(*(p[-1] - p[0]))
                if abs(v @ d) > 0.9995 and abs((p.mean(0) - a) @ side) < 90:
                    on.append((r, p))
            w = float(e['width_ft'] or 197) * 0.3048
            if on:
                P = np.vstack([p for _, p in on])
                s = P @ d
                lo, hi = P[s.argmin()], P[s.argmax()]
                print(k, e['le_ident'], 'mapped', round(float(np.hypot(*(hi - lo)))), 'published', round(float(np.hypot(*(b - a)))), 'ends apart', round(float(np.hypot(*(lo - a)))), round(float(np.hypot(*(hi - b)))))
                a, b = lo, hi
            else:
                print(k, e['le_ident'], 'not mapped')
            z = [float(e[s + '_elevation_ft'] or info['elevation_ft']) * 0.3048 for s in ('le', 'he')]
            rs.append(dict(names=[e['le_ident'], e['he_ident']], a=R1([a])[0] + [round(z[0], 1)], b=R1([b])[0] + [round(z[1], 1)], w=round(w), len=round(float(np.hypot(*(b - a))))))
        tx = [dict(ref=str(tag(r, 'ref') or ''), w=number(tag(r, 'width'), 0), p=R1(g.simplify(0.15).coords)) for r in t[t['class'] == 'taxiway'].itertuples() for g in getattr(r.g, 'geoms', [r.g]) if g.geom_type == 'LineString' and g.length > 1]
        ap = [dict(p=R1(g.simplify(0.3).exterior.coords), h=[R1(i.coords) for i in g.interiors]) for g0 in t[t['class'] == 'apron'].g for g in getattr(g0, 'geoms', [g0]) if g.geom_type == 'Polygon']
        gates = [dict(ref=str(tag(r, 'ref') or ''), p=R1(r.g.coords)[0]) for r in t[t['class'] == 'airport_gate'].itertuples() if r.g.geom_type == 'Point']
        area = [g for g, c in zip(t.g, t['class']) if c in ('airport', 'international_airport') and g.area > 3e5]
        A = shapely.unary_union(area) if area else shapely.Point(cx, cz).buffer(2000)
        out[k] = dict(icao=k, iata=iata, name=zh, city=city, en=en, c=[round(cx, 1), round(cz, 1)], elev=round(elev, 1), runways=rs, taxiways=tx, aprons=ap, gates=gates, helipads=[], area=[R1(g.simplify(3).exterior.coords) for g in getattr(A, 'geoms', [A])])
        print(k, [(r['names'], r['len'], r['w'], r['a'][2], r['b'][2]) for r in rs], len(tx), 'taxiways', len(ap), 'aprons', len(gates), 'gates')
    json.dump(out, open('layout.json', 'w'), ensure_ascii=False)


if __name__ == '__main__':
    if sys.argv[1] == 'layout':
        layout()
    else:
        import site_plan

        site_plan.run(AP)
