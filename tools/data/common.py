import numpy as np,math
from pyproj import Transformer
LAT,LON=23.9,120.65
CRS=f'+proj=aeqd +lat_0={LAT} +lon_0={LON} +datum=WGS84 +units=m'
HALF=163840.0
fwd=Transformer.from_crs('EPSG:4326',CRS,always_xy=True)
def xz(lon,lat):
    x,y=fwd.transform(lon,lat);return np.asarray(x),-np.asarray(y)   # x east, z south
