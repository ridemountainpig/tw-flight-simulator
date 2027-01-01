# The map grid shared by all of Japan. Mercator, in metres true at 35.6 N, cut into squares of 327.68 km (level 0) counted from the
# north-west corner of the country, so that tiles of neighbouring regions always meet. A region is one square with its middle as (0, 0).
import numpy as np
from pyproj import Transformer
SPAN = 327680.0
HALF = SPAN / 2
LAT, LON = 35.6, 139.3
Y0 = Transformer.from_crs('EPSG:4326', f'+proj=merc +lat_ts={LAT} +lon_0={LON} +datum=WGS84 +units=m', always_xy=True).transform(LON, LAT)[1]
# Kanto is column 5, row 4; other regions are named by their own column and row.
REGIONS = {'kanto': (5, 4)}
SQUARE = REGIONS['kanto']
CRS = f'+proj=merc +lat_ts={LAT} +lon_0={LON} +y_0={-Y0} +datum=WGS84 +units=m'
fwd = Transformer.from_crs('EPSG:4326', CRS, always_xy=True)
inv = Transformer.from_crs(CRS, 'EPSG:4326', always_xy=True)


def xz(lon, lat):
    x, y = fwd.transform(lon, lat)
    return np.asarray(x), -np.asarray(y)  # x east, z south


def key(level, x, y):
    """National tile number of tile x, y of this region."""
    n = 2**level
    return f'{level}/{SQUARE[0] * n + x}/{SQUARE[1] * n + y}'
