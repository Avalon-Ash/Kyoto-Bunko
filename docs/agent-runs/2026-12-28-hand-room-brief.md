# 交辦：網頁上，手上的燭照到桌與窗

給：Gemini 4 Neon（agy）。主席（Claude）審 diff、用瀏覽器量、代為提交。
分支 `claude/hand-candle`，工作資料夾 `C:\Git\Kyoto-Bunko`。先讀 `docs/adr/0054-backdrop-may-light-the-room-with-the-hand-candle.md` 與 `tools/box-trace/hand_model.py`。

## 目標與成果
夜間在首頁移動滑鼠，手上的燭除了照盒子與紙，也要照到桌面、敷居、障子。使用者要的是「真實物理」：算法已經用 NumPy 和光追逐項對過（`hand_model.py`，各處差在一成上下），你要做的是把同一套算式搬進網頁的著色器，接好資料。看得到的主要效果是漆桌上映出一道燭光。

## 範圍
可改、可新增的檔：
- `src/studies/toji/plate/ground-shadow.js`、`src/studies/toji/plate/three-renderer.js`、`src/studies/toji/plate/room-picture.js`
- `src/studies/toji/backdrop.js`、`src/studies/toji/renderer.js`、`src/studies/toji/study.js`（只為了傳資料；型別註解要跟上）
- 新增 `src/studies/toji/plate/room-hand.js`（房間層的著色器與純函式；檔名可換）、`scripts/room-hand.test.mjs`
其他檔不動。不改 `room.js` 的數字，不改 `bare.*`，不新增套件。

## 現在的樣子
- `ground-shadow.js` 的 `handLight()`：紙的平面上算手燭；紙外是平均色 `DESK_COLOR`；窗的平面以後用 `reach` 切掉。`three-renderer.js` 的 `lightPaper()` 每格算燈的位置 `uHand`。
- `backdrop.js` 的 `paper()` 每格把紙的纖維與透かし交給 `study.js` → `renderer.draw({paper})` → `setPaper()`。白天是 `null`。
- 資料已經在 `plate/room/`：`bare.albedo.<wide|tall>.avif`（反射率，sRGB 編碼）、`bare.plane.<wide|tall>.png`（8-bit 灰階索引，0 是紙、燭台、院子）、`bare.json`（`planes[i]=[nx,ny,nz,d]`、`finish[i]` 指到 `finishes`、`shoji`）。目前網頁沒有讀它們。
- 圖怎麼對到畫面：`static-layout.js` 的 `ROOM_REF`（圖蓋住的相機平面範圍）與 `pictureLayout()`；相機在 `camera.js`；`view.js` 的 `viewBox()`。寬版還是高版照 `backdrop.js` 的 `shapeOf()`。

## 建議的做法（可以換，換了說明理由）
1. **另開一支程式、一個網格**，不要塞進紙的那一支：這樣紙與白天的畫面在結構上就不會變，第一次打開也不必多編它。材質等資料到了才建，編好（看 `three-renderer.js` 怎麼用 `compileAsync`）才顯示。可以用蓋滿畫布的三角形，從裁切座標換算到圖的座標；索引是 0 就 `discard`。畫在盒子後面、紙影之後（`renderOrder`），只加光：輸出 `vec4(差額, 0.)`，沿用 `premultipliedAlpha`。
2. **算式照 `hand_model.py` 的 `Model.light(square=False)` 與 `Model.shown()`**，名稱與常數一一對應，讀的人要能對照。`shutOut` 重用 `ground-shadow.js` 那一支的 GLSL 文字（抽成共用的常數，不要複製一份），把高度改成從受光點算起；盒子上緣以上的點不受影。燭台讀 `CANDLESTICK`。顯影重用 `DEVELOP_GLSL`，反函數寫在它旁邊或你的檔案裡。菲涅耳用精確式。
3. **說明文字旁要收光**：`handLight` 裡 `uRead` 那一段（`ROOM.hand.read`、`clear`）房間層也要套，同樣共用。
4. **底下多亮**：從 `backdrop.js` 已經載入的夜間圖（`hung.images.night`）縮成長寬各一半的貼圖，經 `paper()` 交出來。換季、換寬窄版要換新的一張，舊貼圖要 `dispose()`。
5. **索引貼圖不能縮、不能內插、不能經過色彩轉換**：`NEAREST`、不做 mipmap，解碼用 `createImageBitmap` 時 `colorSpaceConversion: 'none'`、`premultiplyAlpha: 'none'`。反射率圖可以縮成一半。平面表可以是小張的浮點貼圖或編進著色器的常數。顯示卡記憶體合計不超過 20 MB。
6. **紙的那一支**：桌面的平均色改成 uniform；房間層真的顯示之後設成 0，桌面才不會照兩次；沒顯示時維持現在的值，畫面和現在一模一樣。
7. **燈的位置**抽成純函式（可測）：手在紙與桌上照舊（紙平面上那一點的正上方 `ROOM.lamp.height`）；往窗移時燈的 z 不越過紙的遠緣（`SHOIN.sheet.at[1] - SHOIN.sheet.half[1]`）；視線碰到窗的平面（`SHOIN.window.z`）以後，那一點沿視線往上走，燈跟著它上升。整條路連續，不能跳。`uHand` 與房間層用同一個位置。
8. **什麼時候抓資料**：夜間、手燭第一次要亮的時候；抓不到就安靜地維持原樣（`console.warn` 一次）。手已經在上面時資料才到，光要漸亮（約 0.3 秒），減少動態時直接亮。離開夜間或銷毀時收乾淨。

## 界線
- 紙、盒子、白天、沒有手燭時的畫面，和現在逐像素相同（紙緣內側 6 個單位除外，那裡本來混了桌面的平均色）。
- `backdrop.js` 不自己算光（`scripts/room.test.mjs` 有圍欄，不能改）。不列入載入頁要等的東西（ADR 0061，`onSettled`／`settled` 不等它）。
- 一個性質只定義在一處；不留魔術數字（`hand_model.py` 裡有名字的常數，搬過來也要有名字與一句依據）；不加 `as any`。
- 內顯每格多不超過 2 ms。沿光線走的那一段（`lattice`，12 步、每步讀兩次貼圖）最貴：只對桌面以外、比敷居前緣深的點做。每一項都寫成容易單獨拿掉的樣子（例如各自一個函式）。
- 註解照檔案既有的風格：英文、一兩行、寫為什麼。既有檔案是 CRLF，保持原樣；新檔用 LF。
- 不載入任何 skill、不讀工作資料夾以外的檔、不讀 `.shots/`、`node_modules/`。無人值守：不要等確認。
- 不提交、不建分支、不刪檔。發現範圍外的問題寫進報告，不要改。

## 驗收
只能跑這些指令，每次單獨一個、字串照抄，不加 `cd`、不串接：
- `npm run lint`
- `npm test`
- `node --test scripts/room-hand.test.mjs`

測試至少要有：
- 燈的位置：紙上和現在的公式相同；從桌沿著一條直線移到窗上，位置連續（每一小步的位移有上限）；不會跑到窗的後面。
- 著色器文字裡用到的數字來自 `bare.json`、`room.js`、`box.js`，不是另抄的（例如比對產生出來的常數）。
- 紙的那一支在沒有房間資料時，桌面的平均色還是 `SHOIN.desk`。
瀏覽器裡的畫面、和光追的比對、每格時間由主席量，你不用做；但 GLSL 你要自己逐行檢查能在 WebGL2（three.js 會轉成 GLSL ES 3.00）編過。

## 回報
寫進 `docs/agent-runs/2026-12-28-hand-room-report.md`（繁體中文，短）：改了哪些檔、各為什麼；和建議做法不同的地方與理由；交件前站在想駁回這份 diff 的資深工程師角度自審，找到什麼、改了什麼；三個指令的結果；沒把握的地方。
時限：約 40 分鐘；到了先交已完成的部分與阻礙。
