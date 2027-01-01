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
| 10 | `stands.py packs資料夾 osm資料夾` | 把停機位移到地面真正畫的停機線上，並移除停機坪上不存在的小建築。`osm/` 放 Overpass API 的機場資料，查詢寫在程式開頭 |
| 11 | `runways.py <packs 資料夾>` | 補足桃園 05R/23L 的鋪面長度，並加上桃園與高雄內移的降落跑道頭 |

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
| 10 | `stands.py <packs folder> <osm folder>` | Moves the stands onto the lines really painted on the ground and removes huts on aprons that do not exist. `osm/` holds airport data from the Overpass API; the query is at the top of the program |
| 11 | `runways.py <packs folder>` | Completes the pavement of Taoyuan 05R/23L and adds the displaced landing thresholds of Taoyuan and Kaohsiung |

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
