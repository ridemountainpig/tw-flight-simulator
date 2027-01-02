# TW Flight Simulator

**繁體中文** | [English](README.en.md)

![梅花鹿航空的客機飛過台灣東海岸](public/og.jpg)

在瀏覽器裡飛遍台灣，手機和電腦都能玩，不用安裝。

- 真實的台灣地形、衛星影像與建築，九座機場
- 即時計算的天空、雲層、海面與日夜光影
- 19 種飛機，從 Cessna 172、A380 到戰鬥機和直升機，駕駛艙的開關都能點
- 冷艙啟動、塔台通話、自動駕駛與 ILS，也可以讓電腦自動飛完
- 教學、降落挑戰、競速、戰鬥機空戰與模擬對戰、生涯與故障練習
- 介面有繁體中文、英文、日文

| | |
|---|---|
| ![從 A350 駕駛艙看桃園](docs/images/cockpit.jpg) | ![波音 787 飛向台北市區](docs/images/taipei.jpg) |
| ![F-16V 飛近花蓮](docs/images/fighter.jpg) | ![契努克直升機飛過高雄](docs/images/heli.jpg) |

## 在自己的電腦執行

需要 [Node.js](https://nodejs.org/) 22.12 以上和 [pnpm](https://pnpm.io/)。

```bash
pnpm install
pnpm dev      # http://localhost:5173
pnpm build    # 產生網站到 dist/，可以放到任何靜態網站主機
```

## 專案架構

使用 TypeScript、[three.js](https://threejs.org/) 和 [Vite](https://vite.dev/)。

```
src/          程式
  main.ts       主程式與主迴圈
  world/        地形、機場與其他飛機
  flight/       飛行運算、系統、塔台與機型資料
  aircraft/     飛機外型
  cockpit/      駕駛艙與儀表
  ui/           選單、地圖與觸控操作
  play/         教學、挑戰與生涯
public/       地圖、語音、翻譯與圖片
tools/data/   產生地圖資料的程式
```

想修改程式，請看[開發說明](docs/DEVELOPMENT.md)。

## 授權

程式採用 [MIT](LICENSE)，地圖資料[另有授權](THIRD_PARTY_NOTICES.md)。僅供娛樂，不可用於真實飛行。
