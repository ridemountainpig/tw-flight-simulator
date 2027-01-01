# Heights, land cover and the sea for the whole square at 40 m, with the airports graded onto their runways.
# usage: python3 ground.py   after fetch.py dem and airports.py layout
import glob, json, math, time
import numpy as np, rasterio, shapely
from PIL import Image
from rasterio.transform import from_origin
from rasterio.warp import Resampling, reproject
from scipy import ndimage as nd
from grid import CRS, HALF

N = 8192
t0 = time.time()
P = {tuple(map(int, f[4:-4].split('_'))): f for f in glob.glob('dem/*.png')}
a, b = min(p[0] for p in P), min(p[1] for p in P)
D = np.zeros(((max(p[1] for p in P) - b + 1) * 256, (max(p[0] for p in P) - a + 1) * 256), 'float32')
for (x, y), f in P.items():
    q = np.asarray(Image.open(f).convert('RGB')).astype('float32')
    D[(y - b) * 256 : (y - b + 1) * 256, (x - a) * 256 : (x - a + 1) * 256] = q[..., 0] * 256 + q[..., 1] + q[..., 2] / 256 - 32768
R = 20037508.342789244
ps = 2 * R / 4096 / 256
H = np.zeros((N + 1, N + 1), 'float32')
reproject(D, H, src_transform=from_origin(-R + a * 256 * ps, R - b * 256 * ps, ps, ps), src_crs='EPSG:3857', dst_transform=from_origin(-HALF - 20, HALF + 20, 40, 40), dst_crs=CRS, resampling=Resampling.bilinear, num_threads=4)
del D
print('heights', H.min(), H.max(), round(time.time() - t0), flush=True)
W = np.zeros((2 * N, 2 * N), 'uint8')
for la in (33, 36):
    for lo in (135, 138, 141):
        w = np.zeros_like(W)
        try:
            with rasterio.open(f'/vsicurl/https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_N{la}E{lo}_Map.tif') as s:
                reproject(rasterio.band(s, 1), w, dst_transform=from_origin(-HALF, HALF, 20, 20), dst_crs=CRS, resampling=Resampling.nearest, num_threads=4)
        except rasterio.errors.RasterioIOError as e:
            print('no land cover', la, lo, str(e)[:60])
        W = np.maximum(W, w)
np.save('wc20.npy', W)
print('cover', round(time.time() - t0), flush=True)
water = ((W == 80) | (W == 0)).reshape(N, 2, N, 2).mean((1, 3)).astype('float32')
lab, n = nd.label(water > 0.5)
sz = np.bincount(lab.ravel())
big = np.where(sz > 200000)[0]  # over 320 km2 is the sea; Lake Kasumigaura stays a lake
sea = np.isin(lab, big[big > 0])
del lab
H1 = np.where(H[:N, :N] < -5, 0, H[:N, :N])
low = nd.gaussian_filter(nd.median_filter(H1, 5), 1.6)
sm = nd.gaussian_filter(H1, 6)
rough = nd.gaussian_filter(np.abs(H1 - sm), 4)
# the radar saw the tops of the houses: flat built-up land is smoothed harder
town = nd.gaussian_filter((W == 50).reshape(N, 2, N, 2).mean((1, 3)).astype('float32'), 4)
f = np.clip((14 - rough) / 8, 0, 1) * np.clip((400 - sm) / 200, 0, 1)
H1 = H1 * (1 - f) + (low * (1 - town) + nd.gaussian_filter(nd.percentile_filter(H1, 30, 7), 2.5) * town) * f
H1 = np.where(sea, 0, np.maximum(H1, 1.5))
for k, d in json.load(open('layout.json')).items():
    cx, cz = d['c']
    S = 260
    c0, r0 = int((cx + HALF) / 40) - 130, int((cz + HALF) / 40) - 130
    rr, cc = np.mgrid[r0 : r0 + S, c0 : c0 + S]
    X, Z = cc * 40.0 - HALF, rr * 40.0 - HALF
    parts = [shapely.LineString([r['a'][:2], r['b'][:2]]).buffer(210) for r in d['runways']] + [shapely.LineString(t['p']).buffer(70) for t in d['taxiways'] if len(t['p']) > 1] + [shapely.Polygon(p['p']).buffer(90) for p in d['aprons'] if len(p['p']) > 3]
    U = shapely.unary_union(parts).buffer(60).buffer(-60)
    dist = shapely.distance(U, shapely.points(X.ravel(), Z.ravel())).reshape(X.shape)
    num = den = 0
    for r in d['runways']:
        p, q = np.array(r['a']), np.array(r['b'])
        L = math.hypot(*(q - p)[:2])
        u = (q - p)[:2] / L
        s = np.clip((X - p[0]) * u[0] + (Z - p[1]) * u[1], -200, L + 200)
        w = 1 / (np.maximum(np.hypot(X - p[0] - u[0] * s, Z - p[1] - u[1] * s) - 60, 0) + 4) ** 2
        num, den = num + w * (p[2] + (q[2] - p[2]) * s / L), den + w
    plane = num / den
    here = H1[r0 : r0 + S, c0 : c0 + S]
    kk = np.clip(1 - dist / 320, 0, 1)
    kk = kk * kk * (3 - 2 * kk)
    wet = sea[r0 : r0 + S, c0 : c0 + S] & (dist > 30)
    sea[r0 : r0 + S, c0 : c0 + S] &= ~(dist <= 30)
    m = dist <= 0
    print(k, 'ground under the airport against the graded plane', round(float((here - plane)[m].mean()), 1), '+-', round(float((here - plane)[m].std()), 1))
    H1[r0 : r0 + S, c0 : c0 + S] = np.where(wet, 0, here * (1 - kk) + plane * kk)
O = np.zeros((N + 1, N + 1), 'float32')
O[:N, :N] = H1
np.save('h40.npy', O)
np.save('sea.npy', sea)
np.save('water.npy', (water * 255).astype('uint8'))
np.save('off.npy', np.minimum(nd.distance_transform_edt(sea) * 40, 20000).astype('float32'))
print('land', round(float(1 - sea.mean()), 2), 'done', round(time.time() - t0))
