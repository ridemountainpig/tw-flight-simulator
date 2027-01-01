# 第三方素材與授權 / Third-party notices

繁體中文 | [English](#english)

`LICENSE`（MIT）只涵蓋本專案自己寫的程式。`public/data/` 內的地圖資料不是 MIT，請依下表的授權使用。

## 地圖資料（`public/data/packs/`、`public/data/japan/`）

| 內容 | 來源 | 授權與標示 |
|---|---|---|
| 建築、滑行道、停機坪、道路 | [Overture Maps](https://overturemaps.org/)，含 [OpenStreetMap](https://www.openstreetmap.org/copyright) | [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/)。© OpenStreetMap contributors, Overture Maps Foundation。部分道路來自 TomTom，經 Overture 以 ODbL 提供。其他來源見 [Overture attribution](https://docs.overturemaps.org/attribution/) |
| 建築（台灣、金門、馬祖的多數輪廓，經 Overture 取得） | Qian Shi 等，[A first high-quality vector data of buildings in East Asian countries based on a comprehensive large-scale mapping framework](https://doi.org/10.5281/zenodo.8174931)，Zenodo，2023 | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)，已簡化並重新打包 |
| 建築（關東的一部分，經 Overture 取得） | [Microsoft Global ML Building Footprints](https://github.com/microsoft/GlobalMLBuildingFootprints) | [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/)。關東的小型建築已合併簡化 |
| 衛星影像 | ESA WorldCover 2021 的 Sentinel-2 合成影像，調整過顏色與投影 | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。© ESA WorldCover project / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium |
| 地表分類 | [ESA WorldCover 2021](https://esa-worldcover.org/) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。標示同上 |
| 地形高度 | [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/)，機場附近整平過 | [各來源的標示](https://github.com/tilezen/joerd/blob/master/docs/attribution.md)。SRTM 與 GMTED2010 data courtesy of the U.S. Geological Survey；ETOPO1 由 U.S. National Oceanic and Atmospheric Administration 提供 |
| 機場與跑道座標 | [OurAirports](https://ourairports.com/data/) | 公有領域 |

從 Overture 與 OpenStreetMap 衍生的資料（建築、道路、機場配置）同樣以 ODbL 1.0 提供。產生這些檔案的程式在 `tools/data/`。

## 程式與模型

| 內容 | 來源 | 授權 |
|---|---|---|
| three.js 0.170.0（打包在成品裡） | [three.js](https://github.com/mrdoob/three.js) | MIT，© 2010-2024 three.js authors，全文見下方 |
| 客機外型的參考 | [amvlab/aircraft-models](https://github.com/amvlab/aircraft-models) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)，已修改 |
| 著色器的 `hash()` | David Hoskins，[Hash without Sine](https://www.shadertoy.com/view/4djSRW) | MIT，全文見下方 |
| 著色器的 `tonemap()` | Krzysztof Narkowicz，[ACES Filmic Tone Mapping Curve](https://knarkowicz.wordpress.com/2016/01/06/aces-filmic-tone-mapping-curve/) | CC0 或 MIT |
| 語音（`public/voices/`） | 以 [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) 經 [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx) 合成 | 模型為 Apache 2.0 |
| 網頁字型 | Google Fonts 線上載入 B612 Mono、Roboto Condensed、Noto Sans TC、Noto Sans JP | [SIL OFL 1.1](https://openfontlicense.org/)，字型檔不包含在本 repo |
| 選單的飛機圖片、分享預覽圖、說明文件截圖、網站圖示 | 本專案自己產生（遊戲畫面與程式繪製），沒有使用外部照片 | 畫面中的地圖資料與客機外型依上面各列標示 |

### three.js

```
The MIT License

Copyright © 2010-2024 three.js authors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
```

### Hash without Sine

```
MIT License

Copyright (c) 2014 David Hoskins

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## 商標

機型、製造商、機場與單位名稱屬於各自的權利人，只用來說明模擬的對象。本專案與 Airbus、Boeing、Textron、Lockheed Martin、Microsoft、任何航空公司或政府單位沒有關係，也沒有得到他們的認可。玩家駕駛的「梅花鹿航空 Sika Air」是虛構的。空中其他班機使用真實航空公司的名稱、呼號與代表色，塗裝沒有照抄。

---

## English

`LICENSE` (MIT) covers only the code written for this project. The map data in `public/data/` is not MIT. Use it under the licences below.

### Map data (`public/data/packs/`, `public/data/japan/`)

| Content | Source | Licence and attribution |
|---|---|---|
| Buildings, taxiways, aprons, roads | [Overture Maps](https://overturemaps.org/), including [OpenStreetMap](https://www.openstreetmap.org/copyright) | [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). © OpenStreetMap contributors, Overture Maps Foundation. Some roads come from TomTom, provided through Overture under ODbL. For other sources see [Overture attribution](https://docs.overturemaps.org/attribution/) |
| Buildings (most outlines in Taiwan, Kinmen and Matsu, obtained through Overture) | Qian Shi et al., [A first high-quality vector data of buildings in East Asian countries based on a comprehensive large-scale mapping framework](https://doi.org/10.5281/zenodo.8174931), Zenodo, 2023 | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), simplified and repacked |
| Buildings (some of those in Kanto, obtained through Overture) | [Microsoft Global ML Building Footprints](https://github.com/microsoft/GlobalMLBuildingFootprints) | [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Small buildings in Kanto are merged and simplified |
| Satellite imagery | The Sentinel-2 composite of ESA WorldCover 2021, with changed colours and projection | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). © ESA WorldCover project / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium |
| Land cover | [ESA WorldCover 2021](https://esa-worldcover.org/) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Same attribution |
| Terrain height | [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/), flattened near airports | [Attribution of each source](https://github.com/tilezen/joerd/blob/master/docs/attribution.md). SRTM and GMTED2010 data courtesy of the U.S. Geological Survey; ETOPO1 provided by the U.S. National Oceanic and Atmospheric Administration |
| Airport and runway coordinates | [OurAirports](https://ourairports.com/data/) | Public domain |

Data derived from Overture and OpenStreetMap (buildings, roads, airport layouts) is also offered under ODbL 1.0. The programs that made these files are in `tools/data/`.

### Code and models

| Content | Source | Licence |
|---|---|---|
| three.js 0.170.0 (bundled in the built site) | [three.js](https://github.com/mrdoob/three.js) | MIT, © 2010-2024 three.js authors, full text above |
| Reference for the airliner shapes | [amvlab/aircraft-models](https://github.com/amvlab/aircraft-models) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), modified |
| `hash()` in the shaders | David Hoskins, [Hash without Sine](https://www.shadertoy.com/view/4djSRW) | MIT, full text above |
| `tonemap()` in the shaders | Krzysztof Narkowicz, [ACES Filmic Tone Mapping Curve](https://knarkowicz.wordpress.com/2016/01/06/aces-filmic-tone-mapping-curve/) | CC0 or MIT |
| Voices (`public/voices/`) | Synthesised with [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) through [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx) | The model is under Apache 2.0 |
| Web fonts | B612 Mono, Roboto Condensed, Noto Sans TC and Noto Sans JP, loaded from Google Fonts | [SIL OFL 1.1](https://openfontlicense.org/). The font files are not included in this repo |
| Aircraft pictures in the menu, link previews, screenshots in the documents, site icons | Made by this project (game renders and drawings made by a program). No outside photos are used | Map data and airliner shapes seen in them are credited in the rows above |

### Trademarks

The names of aircraft types, manufacturers, airports and organisations belong to their owners and are used only to say what is being simulated. This project is not connected with or endorsed by Airbus, Boeing, Textron, Lockheed Martin, Microsoft, any airline or any government body. Sika Air, the airline you fly for, is fictional. Other flights use the names, callsigns and main colours of real airlines, but their liveries are not copied.
