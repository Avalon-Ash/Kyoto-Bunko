# 0054 背景可以算一種光：手上的燭

狀態：提議
日期：2026-12-26

## 背景

0053 把文箱後面的書院預先光追成圖，並規定 `backdrop.js` 不自己算光。使用者移動手上的燭時只有盒子與紙亮，桌面是一個平均色，敷居、障子完全不亮。12-28 以光追量過（`tools/box-trace/hand.py`，只有手燭，四個位置、寬窄兩版）：桌上看得到的主要是漆膜的反光（最亮處 .5～1.2，漫射只有 .04），障子是漫射，其中約四分之一是光穿過第一張紙、被後面那張彈回來的。

## 決定

- 房間背景層可以即時計算**唯一一種**光：手上的燭（`ROOM.lamp`／`ROOM.hand`）。天光、月光、立燭仍只由預先光追的圖提供。`backdrop.js` 只交出圖，自己不算光；`scripts/room.test.mjs` 的圍欄不動。
- **資料**：`scripts/bake-room.py --bare` 從同一份幾何與材質輸出，每個版面一套、不分季節與日夜，放 `src/studies/toji/plate/room/`：反射率圖（障子紙已含後面那張彈回來的份）、平面索引（`0` 是院子、燭台、紙）、`bare.json`（平面表 `planes`、每個平面怎麼反光 `finish`／`finishes`、桌面映得到的那片障子 `shoji`）。材質的數字由烘圖的材質本身取出，不另抄。
- **位置**：正交相機加平面索引就能算出每個像素的位置與法線，不存深度圖與法線圖。
- **算什麼**：漫射、漆膜與木頭的反光（GGX，菲涅耳用精確式：視角 56° 時常用的近似少兩成）、盒子的影子（`ground-shadow.js` 的同一支 `shutOut`，高度從受光點算起）、燭台的影子（`CANDLESTICK`）、障子骨的影子（沿光線在索引圖上走）、桌面漆膜映出被照亮的障子。燈的衰減和紙上同一條（`ROOM.lamp.spread`）。算式的正本是 `tools/box-trace/hand_model.py`，它和光追逐項比對。
- **疊到圖上**：障子在夜裡已被立燭照得很亮，不看底下就加會多加約四倍。底下的亮度從頁面已載入的夜間圖取（縮小後當貼圖），用 0055 的顯影曲線還原成光，加上手燭，再顯影，只送出差額。
- **每處只照一次**：索引大於 `0` 的歸房間層，紙照舊由 `ground-shadow.js` 算；資料到齊後 `ground-shadow.js` 不再照桌面。資料不到就維持原樣，也不列入載入頁要等的東西（0061）。
- **燈的位置**：手在紙與桌上時照舊；再往窗移，燈停在紙的遠緣那條線上，沿視線往上走，過界時連續。
- **採用的條件**：網頁量過，內顯每格的中位數多不超過 2 ms、第一次打開不變慢、和光追各差在兩成以內。

## 放棄的做法

- 存 16-bit 深度圖與法線圖：每像素 4 bytes，有損壓縮會破壞窗框。
- 在 JS／GLSL 重寫敷居、障子的幾何：和 `scripts/bake-room.py` 重複定義尺寸，違反 0017。
- 把紙面放進反射率圖：紙色分日夜並疊各區透かし，會和 `ground-shadow.js` 重複計光。
- 把被照亮的障子當第二盞燈去照敷居：試算只差 2% 上下。

## 後果

- 每個版面多載 `bare.albedo`（117～151 KB）、`bare.plane`（13～17 KB）與 `bare.json`（約 4 KB），夜間第一次用手燭才抓。
- 改了相機、取景、`SHOIN`、`ROOM.candle.at` 或室內材質，除了重烘季節圖還要跑 `bake-room.py --bare`（約 1 分鐘）；`scripts/room-pictures.test.mjs` 把關。
- 燭台與院子在索引中是 `0`，手燭不照。手燭離得遠時敷居只有光追的一半，但那裡加上去的不到 2/255。
- 回退：拿掉房間層，讓 `ground-shadow.js` 照回桌面，季節圖不必重烘。

## 證據

- `tools/box-trace/hand.py`、`tools/box-trace/hand_model.py`、`scripts/bake-room.py`、`scripts/room-pictures.test.mjs`、`scripts/room.test.mjs`
- `src/studies/toji/backdrop.js`、`src/studies/toji/plate/ground-shadow.js`、`src/studies/toji/plate/room.js`
- `docs/plans/2026-12-28-hand-candle-on-the-room.md`、`docs/adr/0053-the-room-behind-the-box-is-traced-ahead.md`、`docs/adr/0055-the-rooms-light-is-physical-and-shown-as-an-eye-adapts.md`
