# 0054 背景可以算一種光：手上的燭

狀態：提議
日期：2026-12-26

## 背景

0053 將文箱後面的書院房間預先光追成靜態圖，並規定 `backdrop.js` 不自己算光。目前使用者移動手上的燭時，盒子與紙面會亮（`ground-shadow.js` 只照紙與單色 `SHOIN.desk`），桌面的木紋與窗前的敷居、書院障子、組子、立框卻不會亮。為了讓手燭照在這些房面上而不重做整套 3D 房間，需要一份不含光的屋內資料與明確的即時計算邊界。

## 決定

- 修訂 0053「`backdrop.js` 不自己算光」一條：房間背景層允許即時計算**唯一一種**光——手上的燭（`ROOM.lamp`／`ROOM.hand`）。天光、窗光、月光與立燭仍只由預先光追圖提供。
- **資料來源**：`scripts/bake-room.py --bare` 從同一份室內幾何與材質產出每個版面（`wide`、`tall`）一套、不分季節與日夜的無光資料，放於 `src/studies/toji/plate/room/`：`bare.albedo.<wide|tall>.avif`（線性反射率經 sRGB 編碼、邊緣外擴 4 px 防壓縮滲黑；障子紙取正面漫射份 `1 - diff_trans / 2`）、`bare.plane.<wide|tall>.png`（無損 8-bit 灰階平面索引，硬切不混色，`0` 為窗外、燭台與紙）、`bare.json`（共用平面表 `planes[id] = [nx, ny, nz, d]`，單位法線朝相機 `n·VIEW < 0`，並記下 `room-places.mjs` 摘要 `site`）。由 `scripts/room-pictures.test.mjs` 檢查尺寸、格式與摘要。
- **索引反推三維位置**：正交相機（`plate/camera.js` 與 `ROOM_REF[layout]`）對每像素定義一條射線 `P(t) = O(u, v) + t·VIEW`。網頁以 `NEAREST` 讀平面索引 `id`（`0` 略過），查 `planes[id]` 得 `(n, d)`，以 `t = (d - n·O) / (n·VIEW)` 得三維點 `P` 與法線 `n`，乘上 `bare.albedo` 還原的線性反射率計算手燭漫射光，不必存深度與法線圖。
- **影子與「每盞光只給一次」**：房面受盒遮擋的影子沿用 `ground-shadow.js` 的 `shutOut`（讀 `BOX_WALLS` 盒蓋與盒身）。紙面因日夜色不同且帶各區紋樣與纖維凸紋，在索引中為 `0`，繼續由 `ground-shadow.js` 單獨算手燭；桌面則自 `ground-shadow.js` 移交給無光房間層（不再用 `DESK_COLOR` 照桌面，紙緣以索引 `0` 與紙面切齊）；燭台在索引中為 `0` 自動讓開。每處表面只受手燭照一次，不重算立燭或環境光。
- **效能額度**：本案維持「提議」，網頁端實作前須等引擎線定出每格時間與貼圖記憶體額度並實測通過，再改為「採用」。
- **圍欄調整（僅提議，尚未改動）**：`scripts/room.test.mjs` 第 105 行（`'room: the candle is one place and one colour for all it lights, and burns without pulsing'`）以正則禁止 `backdrop.js` 出現 `ROOM.(?:key|amb|shadow|lamp|shelf)`。若房面手燭歸入既有 Three.js 畫布（如與 `ground-shadow.js` 同管線、畫在盒子後面），`backdrop.js` 仍不碰光、該圍欄不動；若由 `backdrop.js` 自行掛載手燭層，則只放行 `ROOM.lamp`／`ROOM.hand`，繼續封鎖 `ROOM.key`、`ROOM.amb`、`ROOM.shadow` 與 `ROOM.candle`。
- **回退**：既有季節房間圖格式不變；回退只需移除手燭房面層載入與繪製，並讓 `ground-shadow.js` 恢復原本的 `DESK_COLOR` 桌面路徑，即回到 0053 狀態，不必重烘任何季節圖。

## 放棄的做法

- 存 16-bit 深度圖與八面體法線圖：每像素 4 bytes 且連續斜坡深度不利無損壓縮，體積遠大於平面索引 PNG；有損壓縮會破壞窗框與組子法線。
- 在 JS／GLSL 重寫敷居、障子、組子與紙緣幾何：與 `scripts/bake-room.py` 重複定義尺寸，違反 SSOT（0017）。
- 把紙面放進 `bare.albedo`：紙色分日夜（`--washi-centre`）並疊各區透かし與纖維法線，放進無光圖會拆成日夜兩套或與 `ground-shadow.js` 重複計光。

## 後果

- 採納後每版面多載入 `bare.albedo.<shape>.avif`（估 25～80 KB）、`bare.plane.<shape>.png`（估 20～70 KB）與共用 `bare.json`（約 2～4 KB），兩版面進 repo 合計約 130～270 KB；可延遲至夜間需要手燭時才下載。
- 改了相機、取景、`SHOIN`、`ROOM.candle.at` 或 `shokudai.obj` 時，除重烘季節圖外須執行 `python scripts/bake-room.py --bare`（純射線交點，數秒完成），由 `scripts/room-pictures.test.mjs` 把關。
- 燭台與窗外院子在索引中為 `0`，手燭不照這兩者；房面手燭僅算漫射反射，不含木面微光澤。

## 證據

- `scripts/bake-room.py`、`scripts/room-places.mjs`、`scripts/room-pictures.test.mjs`、`scripts/room.test.mjs`
- `src/studies/toji/backdrop.js`、`src/studies/toji/plate/ground-shadow.js`、`src/studies/toji/plate/camera.js`、`src/studies/toji/plate/room.js`、`src/studies/toji/plate/static-layout.js`
- `docs/adr/0051-the-boxs-shadow-is-worked-out-on-the-paper.md`、`docs/adr/0052-by-night-one-candle-lights-everything.md`、`docs/adr/0053-the-room-behind-the-box-is-traced-ahead.md`、`docs/agent-runs/2026-12-26-room-data-brief.md`
