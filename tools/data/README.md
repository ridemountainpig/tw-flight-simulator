# 地圖資料的產生程式 / Map data programs

繁體中文 | [English](#english)

這些是製作 `public/data/packs/` 時實際用過的程式，留下來說明資料怎麼來的。公開前沒有從頭重跑過。

在一個空的工作資料夾裡執行，中間檔案和輸出的 `packs/` 都會寫在那裡。需要 Python 3 和 numpy、scipy、shapely、pyproj、rasterio、pyarrow、Pillow。

事先準備：

- `ourairports/airports.csv` 與 `ourairports/runways.csv`，來自 [OurAirports](https://ourairports.com/data/)
- 空資料夾 `dem/` 與 `packs/`

| 順序 | 程式 | 作用 |
|---|---|---|
| 1 | `dem.py` | 下載地形高度圖磚 |
| 2 | `ov.py theme type 輸出檔 xmin,ymin,xmax,ymax 欄位` | 從 Overture 取出 `bld.pq`（建築）、`infra.pq`（機場設施）、`road.pq`（道路） |
| 3 | `airports.py` | 整理九座機場的跑道、滑行道、停機坪 |
| 4 | `bprep.py` | 整理建築的大小與高度 |
| 5 | `ground.py` | 產生全台高度與地表分類，並把機場整平 |
| 6 | `tiles.py` | 產生分塊的影像、高度與建築 |
| 7 | `apt.py` | 產生停機位、機場道路與航廈 |
| 8 | `repack.py` | 移除和航廈重疊的建築後重新打包 |
| 9 | `facilities.py`、`place_facilities.py` | 把塔台、機棚等設施加進機場檔 |

`ov.py` 裡的 `REL` 是 Overture 的版本。舊版本會下架，重跑時請改成現行版本。

## 第一塊地圖以外的地方

恆春半島、蘭嶼、金門、馬祖、彭佳嶼是後來補上的。格子和編號沿用 `tiles.py`，往西、往北的編號小於 0，檔名寫成 `n1`、`n2`。另外建立空資料夾 `tmp/`，然後：

1. `ov.py` 取出建築 `bS.pq`、`bK.pq`、`bM.pq`
2. `more.py ground S`，再跑 K、M、P、N：高度與地表分類
3. `more.py image S 3`，再跑 K、M、P、N：影像、高度與建築
4. `seam.py 舊的packs資料夾`：把舊地圖的南緣接上新的土地
5. 把 `tmp/two_S.pkl` 併進 `base.bin`，其餘的併成 `far.bin`，並更新 `list.json`。這一步沒有現成的程式
6. `showpacks.py` 產生主選單背景用的機場周圍地形 `show-*.bin`

`towns.py` 只重做建築的高度。

## 日本

`japan/` 產生 `public/data/japan/`。全日本共用一套格子（`japan/grid.py`）：麥卡托投影，最大的格子邊長 327.68 公里，從日本西北角開始編號，所以相鄰地區的圖磚一定接得起來。目前只有關東，也就是第 5 欄第 4 列。

在一個空的工作資料夾裡準備好 `ourairports/`（見上方）、`dem/`、`packs/`，然後依序執行：

1. `fetch.py dem`、`fetch.py airports`，以及每一塊要有建築的地方各跑一次 `fetch.py bX-Y`，例如 `b5-4`
2. `airports.py layout`：跑道、滑行道、停機坪
3. `ground.py`：高度與地表分類，並把機場整平
4. `airports.py site`：停機位、道路與機場建築
5. `tiles.py block X Y`（每塊一次）、`tiles.py rest`、`tiles.py base`、`tiles.py show`
6. 把 `packs/` 裡的 `.bin` 與 `.json` 複製到 `public/data/japan/`

`overview.py public/data` 產生 `wide-tw.webp` 與 `wide-jp.webp`：在兩張地圖之間飛行時，小地圖與選單地圖上台灣到日本之間的衛星底圖。它印出的四個邊界要填進 `src/core/region.ts` 的 `wide`。

東京太密，一塊 10 公里見方的圖磚超過 5.2 萬棟時，相鄰的小房子會合併成一棟。機場 5.5 公里內、較高或較大的建築不合併。

---

## English

These are the programs that were used to make `public/data/packs/`, kept to show where the data comes from. They have not been run again from the start before this release.

Run them in an empty working folder. Intermediate files and the resulting `packs/` are written there. You need Python 3 with numpy, scipy, shapely, pyproj, rasterio, pyarrow and Pillow.

Prepare first:

- `ourairports/airports.csv` and `ourairports/runways.csv` from [OurAirports](https://ourairports.com/data/)
- empty folders `dem/` and `packs/`

| Order | Program | What it does |
|---|---|---|
| 1 | `dem.py` | Downloads the elevation tiles |
| 2 | `ov.py theme type output xmin,ymin,xmax,ymax columns` | Takes `bld.pq` (buildings), `infra.pq` (airport facilities) and `road.pq` (roads) from Overture |
| 3 | `airports.py` | Prepares runways, taxiways and aprons of the nine airports |
| 4 | `bprep.py` | Prepares building sizes and heights |
| 5 | `ground.py` | Makes the height and land cover of all Taiwan and flattens the airports |
| 6 | `tiles.py` | Makes the tiles of imagery, height and buildings |
| 7 | `apt.py` | Makes stands, airport roads and terminals |
| 8 | `repack.py` | Removes buildings that overlap terminals and packs again |
| 9 | `facilities.py`, `place_facilities.py` | Adds towers, hangars and other facilities to the airport files |

`REL` in `ov.py` is the Overture release. Old releases are taken down, so change it to a current one before running.

### Places outside the first map

The Hengchun peninsula, Lanyu, Kinmen, Matsu and Pengjia Islet were added later. They use the grid and numbering of `tiles.py`. Numbers to the west and north are below 0 and appear in file names as `n1`, `n2`. Create an empty folder `tmp/`, then:

1. `ov.py` takes the buildings `bS.pq`, `bK.pq` and `bM.pq`
2. `more.py ground S`, then K, M, P and N: height and land cover
3. `more.py image S 3`, then K, M, P and N: imagery, height and buildings
4. `seam.py <old packs folder>`: joins the southern edge of the old map to the new land
5. Merge `tmp/two_S.pkl` into `base.bin` and the others into `far.bin`, and update `list.json`. There is no program for this step
6. `showpacks.py` makes `show-*.bin`, the airport surroundings behind the main menu

`towns.py` only redoes the building heights.

### Japan

`japan/` makes `public/data/japan/`. All of Japan shares one grid (`japan/grid.py`): Mercator, with the largest tiles 327.68 km wide, counted from the north-west corner of the country, so tiles of neighbouring regions always meet. Only Kanto, column 5 and row 4, exists so far.

Prepare `ourairports/` (see above), `dem/` and `packs/` in an empty working folder, then run in this order:

1. `fetch.py dem`, `fetch.py airports`, and `fetch.py bX-Y` once for each block that should have buildings, such as `b5-4`
2. `airports.py layout`: runways, taxiways and aprons
3. `ground.py`: height and land cover, with the airports flattened
4. `airports.py site`: stands, roads and airport buildings
5. `tiles.py block X Y` for each block, then `tiles.py rest`, `tiles.py base` and `tiles.py show`
6. Copy the `.bin` and `.json` files of `packs/` to `public/data/japan/`

`overview.py public/data` makes `wide-tw.webp` and `wide-jp.webp`, the picture of the lands between the two maps that the charts show on flights from one to the other. The four borders it prints go into `wide` in `src/core/region.ts`.

Tokyo is too dense to draw house by house. In a 10 km tile with more than 52 000 buildings, small neighbours are merged into one. Buildings within 5.5 km of an airport and the taller or larger ones are kept as they are.
