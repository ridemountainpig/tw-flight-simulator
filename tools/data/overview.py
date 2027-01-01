# The wide chart behind flights between the maps: public/data/wide-tw.webp and wide-jp.webp, from the same satellite picture as the tiles.
# usage: python3 overview.py output-folder
import concurrent.futures as cf, math, os, sys
import numpy as np, rasterio
from PIL import Image
from pyproj import Transformer

S2 = '/vsicurl/https://esa-worldcover-s2.s3.eu-central-1.amazonaws.com/rgbnir/2021/N{0:02}/ESA_WorldCover_10m_2021_v200_N{0:02}E{1:03}_S2RGBNIR.tif'
LON, LAT, N = (95, 158), (10, 56), 64  # degrees, and pixels in each
SEA = np.array([25, 45, 62])
TWO = {
    # projection of each map, and its anchor in src/core/region.ts: longitude, latitude, x, z
    'tw': (None, (121.2328, 25.0777, 58821, -130571.5)),
    'jp': (None, (139.7811, 35.5533, 44126.6, 5581.5)),
}
PX = 1600  # metres


def maps():
    here = os.path.dirname(os.path.abspath(__file__))
    sys.path[:0] = [here, os.path.join(here, 'japan')]
    import common, grid

    return {'tw': common.CRS, 'jp': grid.CRS}


def away(a, b):
    r = math.pi / 180
    p, q, d = a[1] * r, b[1] * r, (b[0] - a[0]) * r
    y, x = math.sin(d) * math.cos(q), math.cos(p) * math.sin(q) - math.sin(p) * math.cos(q) * math.cos(d)
    return 6371000 * math.atan2(math.hypot(x, y), math.sin(p) * math.sin(q) + math.cos(p) * math.cos(q) * math.cos(d)), math.atan2(y, x)


def cell(p):
    try:
        with rasterio.open(S2.format(*p)) as s:
            return p, s.read(out_shape=(4, N, N), resampling=rasterio.enums.Resampling.average)
    except rasterio.errors.RasterioIOError as e:
        if '404' in str(e) or 'not exist' in str(e) or 'not recognized' in str(e):
            return p, None
        raise


def mosaic():
    os.environ.update(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR', GDAL_HTTP_MAX_RETRY='4', GDAL_HTTP_RETRY_DELAY='1')
    out = np.zeros(((LAT[1] - LAT[0]) * N, (LON[1] - LON[0]) * N, 4), 'float32')
    with cf.ThreadPoolExecutor(48) as ex:
        for (la, lo), a in ex.map(cell, [(la, lo) for la in range(*LAT) for lo in range(*LON)]):
            if a is not None:
                r, c = (LAT[1] - 1 - la) * N, (lo - LON[0]) * N
                out[r : r + N, c : c + N] = a.transpose(1, 2, 0)
    f = (out[..., :3] / 1e4 * 3.6) ** 0.8
    f = np.where(f > 0.62, 0.62 + 0.36 * (1 - np.exp(-(f - 0.62) / 0.36)), f)
    wet = (out[..., 3] <= out[..., 1]) | (out.max(2) == 0)
    return np.where(wet[..., None], SEA, np.clip(f, 0, 1) * 255).astype('uint8')


def draw(pic, me, other, crs):
    A, B = TWO[me][1], TWO[other][1]
    l, h = away(A, B)
    shift = np.array([A[2] + math.sin(h) * l - B[2], A[3] - math.cos(h) * l - B[3]])
    x0, x1 = min(0, shift[0]) - 1300000, max(0, shift[0]) + 1300000
    z0, z1 = min(0, shift[1]) - 1000000, max(0, shift[1]) + 1000000
    w, h_ = round((x1 - x0) / PX), round((z1 - z0) / PX)
    x, z = np.meshgrid(x0 + (np.arange(w) + 0.5) * PX, z0 + (np.arange(h_) + 0.5) * PX)
    inv = {k: Transformer.from_crs(c, 'EPSG:4326', always_xy=True) for k, c in crs.items()}
    # each end lies exactly where the tiles of its own map do, with a smooth change between them
    a, b = np.array(inv[me].transform(x, -z)), np.array(inv[other].transform(x - shift[0], -(z - shift[1])))
    t = (x * shift[0] + z * shift[1]) / (shift @ shift)
    k = np.clip((t - 0.12) / 0.76, 0, 1)
    k = k * k * (3 - 2 * k)
    lon, lat = a * (1 - k) + b * k
    c, r = ((lon - LON[0]) * N).astype(int), ((LAT[1] - lat) * N).astype(int)
    ok = (c >= 0) & (r >= 0) & (c < pic.shape[1]) & (r < pic.shape[0])
    out = np.where(ok[..., None], pic[r.clip(0, pic.shape[0] - 1), c.clip(0, pic.shape[1] - 1)], SEA).astype('uint8')
    f = os.path.join(sys.argv[1], f'wide-{me}.webp')
    Image.fromarray(out).save(f, quality=76, method=6)
    print(f, out.shape, round(os.path.getsize(f) / 1e3), 'KB', 'wide:', [round(x0), round(z0), round(x0 + w * PX), round(z0 + h_ * PX)])


if __name__ == '__main__':
    pic, crs = mosaic(), maps()
    Image.fromarray(pic).save(os.path.join(sys.argv[1], 'mosaic.png')) if os.environ.get('KEEP') else None
    draw(pic, 'tw', 'jp', crs)
    draw(pic, 'jp', 'tw', crs)
