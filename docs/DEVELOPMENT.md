# 開發說明 / Development notes

繁體中文 | [English](#english)

## 指令

```bash
pnpm check       # 只做型別檢查
pnpm build       # 型別檢查，並把網站產生到 dist/
pnpm preview     # 在本機查看 dist/ 的成品
pnpm test        # 用 Chrome 開啟成品，讓每種飛機飛幾秒（先執行 build）
pnpm format      # 用 Prettier 整理格式
```

`pnpm test` 預設使用系統安裝的 Chrome。要換瀏覽器，請用 `CHROME_PATH` 指定執行檔。只測一種飛機可以寫 `pnpm test A320`。

## 部署

`dist/` 可以放到任何靜態網站主機。建置前先設定網站的完整網址，分享連結才會有預覽圖，搜尋引擎也才找得到各語言的頁面：

- **Vercel：** 會自動使用專案的正式網域，不用設定。
- **其他主機：** 設定環境變數 `SITE_URL`，例如 `SITE_URL=https://example.com/ pnpm build`，或直接寫在 `site.config.ts`。

每種語言有自己的網址：`/` 是中文、`/en/` 是英文、`/ja/` 是日文。第一次打開 `/` 的人會依瀏覽器語言轉到對應的頁面。各頁的標題、描述和分享文字都在 `site.config.ts`。

## 運作方式

每一個畫面依序做兩件事，都在 `src/main.ts`：

1. `advance()` 把時間往前推。飛行運算以約 1/120 秒為一步，接著更新塔台、天氣與任務。
2. `render()` 決定鏡頭位置，再畫出地形、機場、飛機與駕駛艙。

地圖切成許多小塊，只下載飛機附近的部分。

## 想改東西，從哪裡開始

| 想改的內容 | 檔案 |
|---|---|
| 飛機的重量、速度、推力與塗裝顏色 | `src/flight/types.ts` |
| 飛機外型 | `src/aircraft/` |
| 某一種飛機的駕駛艙 | `src/cockpit/deck-*.ts` |
| 天氣種類 | `src/render/engine.ts` 的 `WEATHER` |
| 降落挑戰、單項練習、生涯等級 | `src/play/play.ts` |
| 模擬對戰（鎖定、對手的飛法、無線電對話） | `src/play/duel.ts`、`src/play/rival.ts` |
| 空戰（飛彈、機砲、機體、熱焰彈） | `src/play/combat.ts` |
| 一般飛行的武裝（試射、叫對手） | `src/play/armed.ts` |
| 從零開始的教學 | `src/play/tutor.ts` |
| 故障處理步驟 | `src/play/drills.ts` |
| 自訂航點 | `src/ui/planner.ts`、`src/flight/waypoints.ts`、`src/flight/nav.ts` |
| 選單與工具列 | `src/ui/ui.ts`、`src/style.css` |

## 修改時要注意

- **不要改寫 `public/voices/*.mp3` 的檔頭。** 程式用位元組位置切出每一段語音，加上 ID3 標籤會讓所有語音錯位。
- **介面文字以繁體中文寫在程式裡。** 新增或修改文字時，`public/lang/en.json` 和 `ja.json` 也要加上對應的翻譯。
- **程式註解使用英文。**

除錯時，可以在瀏覽器主控台用 `sim` 查看目前的飛行狀態。

---

# English

## Commands

```bash
pnpm check       # type check only
pnpm build       # type check, then build the site into dist/
pnpm preview     # look at the built site locally
pnpm test        # open the built site in Chrome and fly every aircraft for a few seconds (build first)
pnpm format      # format the code with Prettier
```

`pnpm test` uses the Chrome installed on your system. Set `CHROME_PATH` to use another browser. To test one aircraft, run `pnpm test A320`.

## Deploying

`dist/` works on any static host. Set the full address of the site before building. Without it, shared links have no preview picture and search engines are not told about the language pages:

- **Vercel:** the production domain of the project is used, with nothing to set.
- **Other hosts:** set the environment variable `SITE_URL`, as in `SITE_URL=https://example.com/ pnpm build`, or write the address in `site.config.ts`.

Each language has its own address: `/` is Chinese, `/en/` English and `/ja/` Japanese. Someone who opens `/` for the first time is sent to the page for their browser's language. The title, description and sharing text of each page are in `site.config.ts`.

## How it works

Every frame does two things in turn, both in `src/main.ts`:

1. `advance()` moves time forward. The flight model runs in steps of about 1/120 second, then air traffic control, weather and tasks are updated.
2. `render()` places the camera and draws the terrain, airports, aircraft and cockpit.

The map is cut into small tiles, and only those near the aircraft are downloaded.

## Where to start when changing something

| To change | File |
|---|---|
| Weight, speed, thrust and livery colours of an aircraft | `src/flight/types.ts` |
| The shape of an aircraft | `src/aircraft/` |
| The cockpit of one type | `src/cockpit/deck-*.ts` |
| Kinds of weather | `WEATHER` in `src/render/engine.ts` |
| Landing challenges, single lessons and career ranks | `src/play/play.ts` |
| Practice duels: locking, how the other pilot flies, radio talk | `src/play/duel.ts`, `src/play/rival.ts` |
| Air combat: missiles, gun, hull, flares | `src/play/combat.ts` |
| Weapons in free flight: test shots, calling an opponent | `src/play/armed.ts` |
| The lessons for beginners | `src/play/tutor.ts` |
| Emergency procedures | `src/play/drills.ts` |
| Waypoints chosen by the player | `src/ui/planner.ts`, `src/flight/waypoints.ts`, `src/flight/nav.ts` |
| Menus and toolbar | `src/ui/ui.ts`, `src/style.css` |

## Keep in mind

- **Do not rewrite the headers of `public/voices/*.mp3`.** The program cuts out each phrase by its byte position, so adding an ID3 tag shifts every voice.
- **Interface text is written in Traditional Chinese in the code.** When you add or change text, add its translation to `public/lang/en.json` and `ja.json` as well.
- **Code comments are in English.**

While debugging, use `sim` in the browser console to look at the current flight.
