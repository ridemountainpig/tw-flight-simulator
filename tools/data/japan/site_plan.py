# The second step of airports.py: where aircraft park, the roads around, and every building of the airport with what it is.
import collections, glob, json, math, re
import numpy as np, pyarrow.parquet as pq, shapely
from grid import HALF, xz

WIDTH = dict(motorway=22, trunk=18, primary=16, secondary=13, tertiary=10, residential=6.5, unclassified=6.5, service=5, living_street=5)


def table(f, cols):
    t = pq.read_table(f, columns=cols + ['bbox'])
    return t


def kind(name, cl, area, touch):
    n = name or ''
    if re.search('ターミナル|サテライト|[Tt]erminal|[Ss]atellite|旅客', n) and not re.search('貨物|[Cc]argo|バス|駅|駐車|[Pp]arking|倉庫|京浜|連絡', n) and area > 2500:
        return 'term'
    if '管制塔' in n or 'Control Tower' in n:
        return 'tower'
    if '消防' in n or cl == 'fire_station':
        return 'fire'
    if re.search('格納庫|ハンガー|整備|[Hh]angar', n) or cl == 'hangar':
        return 'hangar'
    if re.search('貨物|[Cc]argo|物流|倉庫|上屋', n):
        return 'cargo'
    if cl == 'hotel' or 'ホテル' in n or 'イン' in n and area > 800:
        return 'hotel'
    if cl == 'roof':
        return 'canopy'
    if cl in ('industrial', 'warehouse'):
        return 'works'
    return 'office' if (n and area > 600) or cl in ('office', 'commercial', 'government') else 'misc'


def buildings(c):
    """Every building within 5.5 km of c from the files of the blocks around."""
    out = []
    for f in sorted(glob.glob('bld-*.pq')):
        x, y = map(int, re.findall(r'\d+', f))
        x0, z0 = -HALF + x * 40960, -HALF + y * 40960
        if not (x0 - 5500 < c[0] < x0 + 46460 and z0 - 5500 < c[1] < z0 + 46460):
            continue
        t = pq.read_table(f)
        b = t['bbox'].combine_chunks()
        X, Z = xz((b.field('xmin').to_numpy() + b.field('xmax').to_numpy()) / 2, (b.field('ymin').to_numpy() + b.field('ymax').to_numpy()) / 2)
        m = (np.abs(X - c[0]) < 5500) & (np.abs(Z - c[1]) < 5500) & (X >= x0) & (X < x0 + 40960) & (Z >= z0) & (Z < z0 + 40960)
        for r in t.filter(m).to_pylist():
            g = shapely.transform(shapely.from_wkb(r['geometry']), lambda p: np.column_stack(xz(p[:, 0], p[:, 1])))
            if g.geom_type == 'MultiPolygon':
                g = max(g.geoms, key=lambda q: q.area)
            if g.geom_type == 'Polygon' and g.area >= 30:
                h = r['height'] or (r['num_floors'] and r['num_floors'] * 3.6) or 0
                out.append((g, (r['names'] or {}).get('primary'), r['class'], h))
    return out


def run(AP):
    L = json.load(open('layout.json'))
    for k, d in L.items():
        c = np.array(d['c'])
        B = buildings(c)
        run_ = shapely.unary_union([shapely.LineString([r['a'][:2], r['b'][:2]]).buffer(r['w'] / 2 + 45) for r in d['runways']])
        lanes = [shapely.LineString(t['p']) for t in d['taxiways'] if len(t['p']) > 1]
        twy = shapely.unary_union([g.buffer(11) for g in lanes])
        aps = shapely.unary_union([shapely.Polygon(a['p'], a['h']).buffer(0) for a in d['aprons']])
        zone = shapely.unary_union([shapely.Polygon(r).buffer(0) for r in d['area'] if len(r) > 3] + [aps.buffer(60)])
        out = []
        for g, name, cl, h in B:
            kd = kind(name, cl, g.area, 0)
            inside = zone.contains(g.centroid)
            if not inside and not (kd in ('hangar', 'cargo', 'hotel', 'term') and zone.distance(g) < 900):
                continue
            if g.intersects(run_) or g.intersection(twy).area > 0.15 * g.area:
                continue
            out.append([g, kd, name, h])
        terms = [o for o in out if o[1] == 'term']
        walls = shapely.unary_union([o[0] for o in terms])
        big = shapely.unary_union([o[0] for o in out if o[0].area > 400])
        # Aircraft park where a mapped taxi line comes to an end on an apron, facing the way the line goes.
        ends = collections.Counter()
        for g in lanes:
            for p in (g.coords[0], g.coords[-1]):
                ends[(round(p[0]), round(p[1]))] += 1
        whole = shapely.unary_union(lanes)
        st = []
        for g in lanes:
            for p, rest in ((g.coords[-1], g.coords[:-1][::-1]), (g.coords[0], g.coords[1:])):
                p = np.array(p)
                if ends[(round(p[0]), round(p[1]))] > 1 or not aps.buffer(25).contains(shapely.Point(p)):
                    continue
                if sum(q.distance(shapely.Point(p)) < 0.5 for q in lanes if abs(q.coords[0][0] - p[0]) < 900) > 1:
                    continue
                q = np.array(next((r for r in rest if math.hypot(r[0] - p[0], r[1] - p[1]) > 12), rest[-1]))
                u = (p - q) / max(1e-6, math.hypot(*(p - q)))
                st.append((p, u))
        gates = [(np.array(g['p']), g['ref'].split(';')[0]) for g in d['gates']]
        used, stands = set(), []

        def front(p, u):
            """How far the nose can go until a building is 9 m away."""
            ray = shapely.LineString([p - u * 30, p + u * 70])
            hit = ray.intersection(big)
            return None if hit.is_empty else shapely.Point(p - u * 30).distance(hit) - 30

        def park(ref, nose, u, jet):
            body = shapely.LineString([nose - u * 1, nose - u * 58]).buffer(16, cap_style='flat')
            if body.intersection(big).area > 12 or body.intersects(run_) or body.intersection(aps).area < 0.6 * body.area:
                return False
            if any(body.intersects(o) for o in bodies):
                return False
            bodies.append(body)
            stands.append(dict(ref=ref, p=[round(float(v), 1) for v in nose], h=round(math.degrees(math.atan2(u[0], -u[1])) % 360, 1), jet=int(jet)))
            return True

        bodies = []
        # The piers without the small bridges that stick out of them: aircraft stand square to these walls, beside their gate.
        piers = [shapely.simplify(q, 3) for t in terms for q in getattr(t[0].buffer(-7).buffer(7, join_style='mitre'), 'geoms', [t[0].buffer(-7).buffer(7, join_style='mitre')]) if q.area > 400]
        for p, ref in gates:
            if re.search('[-~,]', ref) or not piers:
                continue
            pt = shapely.Point(p)
            g = min(piers, key=lambda q: q.exterior.distance(pt))
            if g.exterior.distance(pt) > 45:
                continue
            tries = []
            co = np.array(g.exterior.coords)
            for a, b in zip(co[:-1], co[1:]):
                l = math.hypot(*(b - a))
                if l < 14:
                    continue
                v = (b - a) / l
                n = np.array([v[1], -v[0]])
                if g.contains(shapely.Point((a + b) / 2 + n)):
                    n = -n
                s = min(max((p - a) @ v, 0), l)
                tries.append((shapely.LineString([a, b]).distance(pt) + (0 if l > 40 else 12), a + v * s, v, n))
            tries.sort(key=lambda q: q[0])
            for far, at, v, n in tries[:3]:
                if far < 50 and any(park(ref, at + v * m + n * out_, -n, True) for out_ in (15, 22) for m in (0, 6, -6, 12, -12, 18, -18, 25, -25)):
                    used.add(ref)
                    break
        for p, u in st:
            f = front(p, u)
            park('', p + u * min(0, f - 9) if f is not None else p, u, False)
        taken = {s['ref'] for s in stands}
        n = 200 if k == 'RJTT' else 500
        for s in stands:
            if not s['ref']:
                n += 1
                while str(n) in taken:
                    n += 1
                s['ref'] = str(n)
        d['stands'] = stands
        pads = shapely.unary_union([shapely.LineString([np.array(s['p']) - np.array([math.sin(math.radians(s['h'])), -math.cos(math.radians(s['h']))]) * v for v in (-3, 62)]).buffer(24, cap_style='flat') for s in stands])
        tower, keep = None, []
        for g, kd, name, h in out:
            if kd == 'tower':
                tower = [round(g.centroid.x - c[0], 1), round(g.centroid.y - c[1], 1)]
                continue
            if kd not in ('term', 'hangar') and g.intersects(pads):
                continue
            if kd != 'term' and any(t[0] is not g and t[0].contains(g.centroid) for t in terms):
                continue
            q = np.array(shapely.simplify(g, 0.5).exterior.coords)[:-1] - c
            e = dict(k=kd, p=[round(float(v), 1) for v in q.ravel()])
            if h:
                e['h'] = round(float(h), 1)
            if kd == 'term':
                e['s'] = 'jp'
                if g.area > 20000:
                    e['n2'] = AP[k][5]
            keep.append(e)
        d['b'] = keep
        d['tanks'] = []
        d['tower'] = dict(k='round', h=AP[k][4] - 9, **({'p': tower} if tower else {}))
        d['terminals'] = [R(g.exterior.coords) for g, kd, _, _ in out if kd == 'term']
        t = pq.read_table(f'road-{k}.pq').to_pandas()
        t = t[(t.subtype == 'rail') | t['class'].isin(list(WIDTH))]
        roads = []
        for r in t.itertuples():
            g = shapely.simplify(shapely.transform(shapely.from_wkb(r.geometry), lambda p: np.column_stack(xz(p[:, 0], p[:, 1]))), 1.2)
            p = np.array(g.coords)
            if np.abs(p[0] - c).max() > 5500 or g.intersects(run_):
                continue
            q = np.round((p - c) * 2).astype(int)
            roads.append([-1 if r.subtype == 'rail' else WIDTH[t.at[r.Index, "class"]]] + np.vstack([q[:1], np.diff(q, axis=0)]).ravel().tolist())
        d['roads'] = roads
        json.dump(d, open(f'packs/{k}.json', 'w'), ensure_ascii=False, separators=(',', ':'))
        print(k, 'stands', len(stands), 'at a terminal', sum(s['jet'] for s in stands), 'gates without', len(gates) - len(used), 'roads', len(roads), 'buildings', collections.Counter(e['k'] for e in keep), 'tower', tower)
        print('  ', [(round(g.area), n) for g, kd, n, _ in out if kd == 'term'])


def R(p):
    return [[round(float(v[0]), 1), round(float(v[1]), 1)] for v in p]
