# 0054 背景可以算一種光：手上的燭

狀態：採用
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
- **放在哪**：`plate/room-hand.js` 是算式與燈的位置（純函式），`plate/room-hand-layer.js` 是圖層；夜間第一次點亮才抓資料，白天全部放掉。拍靜態快照的那一格沒有房間，不能當成白天。
- **採用時量到的**：獨顯每格 0.8 ms，和改前分不出來；內顯（兩組運算單元）每格約 40 → 43 ms，同一頁交替八對的差的中位數是 2.7 ms，超過主席自訂的 2 ms，內顯的畫面間隔從 46 變 50 ms（本來就跟不上，每秒約 22 → 20 格）。主席判斷照收：這台內顯是最弱的那種，獨顯不受影響；這個代價寫在請使用者同意合併的卡片上。時間平均花在填滿畫面、影子、材質三段，沒有單獨一項可拿掉。第一次看到即時盒子 13.3～13.6 → 12.3～12.8 秒，沒有變慢。 和光追比，看得到的地方各差在兩成以內（`docs/agent-runs/2026-12-28-hand-room-report.md`）。

## 放棄的做法

- 存 16-bit 深度圖與法線圖：每像素 4 bytes，有損壓縮會破壞窗框。
- 在 JS／GLSL 重寫敷居、障子的幾何：和 `scripts/bake-room.py` 重複定義尺寸，違反 0017。
- 把紙面放進反射率圖：紙色分日夜並疊各區透かし，會和 `ground-shadow.js` 重複計光。
- 把被照亮的障子當第二盞燈去照敷居：試算只差 2% 上下。

## 後果

- 每個版面多載 `bare.albedo`（117～151 KB）、`bare.plane`（13～17 KB）與 `bare.json`（約 4 KB），夜間第一次用手燭才抓。
- 改了相機、取景、`SHOIN`、`ROOM.candle.at` 或室內材質，除了重烘季節圖還要跑 `bake-room.py --bare`（約 1 分鐘）；`scripts/room-pictures.test.mjs` 把關。
- 燭台與院子在索引中是 `0`，手燭不照。手燭離得遠時敷居只有光追的一半，但那裡加上去的不到 2/255。
- 採用時桌面的凹凸沒有存出來，倒影是光滑的一團；2026-12-29 補上，見下一節。
- 回退：拿掉房間層，讓 `ground-shadow.js` 照回桌面，季節圖不必重烘。

## 補記（2026-12-29）：桌面的凹凸

- `--bare` 每個版面多一張 `bare.relief`（紅：漆膜橫過木紋的傾斜；綠：這一點比同一種材質的平均更亮或更霧；藍：露出木纖維的比例多或少），大小是反射率圖的一半，兩張合計 350 KB；中性值與每一格代表多少在 `bare.json` 的 `relief`，木紋朝哪個方向在 `grain`。作舊之後同一塊板上的光澤不均勻，只存平均會差超過兩成，所以兩樣一起存。
- 桌面映出的障子除了漆膜裡清楚的那一片，再加木頭與纖維反回來的一大片（擬合的一條式子，是逐格加總的 .8～1.5 倍）。
- 每一種材質怎麼反光改成查表（`finishes`），著色器裡不再有按編號分支的地方。
- 和光追比（手在桌子左邊與前面）：桌上加的光總量差 2% 以內；倒影裡細條的方向差 2 度以內、對比少 15～18%。低於八成而看得到的剩兩處：手機版手在障子前的桌面（.77）、手機版手在右邊的木框（.78）。

## 補記（2026-12-29）：編號圖不經瀏覽器讀圖

- 使用者的 iPhone 上，桌面的燭光是一格一格的網格。`bare.plane` 的每一點是「屬於哪一個平面」的編號，相鄰的編號毫不相干，差 1 就照錯：桌面變成不亮，紙上變成亮點。
- WebKit 的 `createImageBitmap` 會轉換圖的色彩空間與格式（原始碼 `ImageBitmap.cpp` 自己標了 FIXME），`colorSpaceConversion: 'none'` 擋不住。截圖上的格子每 34 點重複一次，正好是編號圖的 32 格；在 Chrome 裡把讀進來的圖加上同樣大小的抖動，得到一樣的網格。沒有在 iPhone 上直接讀出數字；改了讀法上線後，使用者的 iPhone 上網格消失（12-30）。
- 所以這張圖由 `plate/png.js` 自己解（`DecompressionStream`，Safari 16.4 起），直接當資料貼圖送進顯示卡；檔案與大小不變，多花約 12～20 ms，只在夜裡第一次用手燭時。
- 不採用：把編號的間隔拉開。會轉多少沒有文件，也量不到，拉多開才夠是猜的。
- 反射率圖與凹凸圖照舊由瀏覽器讀，差 1 看不出來。
- 日照圖（`room/box/*.sun.png`）2026-12-30 起也由 `png.js` 讀：`sunPlanes` 要分得出 0 和 1，才知道哪些部件不必畫進太陽的影子圖。Chrome 裡 20 張的數字和原本的讀法完全相同；模擬 iPhone 的細點時，原本的讀法早晨會把蓋面 9% 的範圍當成有太陽，正確是 1%。

## 補記（2026-12-30）：加上去的光至少蓋住一級

- 使用者的電腦上，紙上的燭光被一條筆直的斜線切掉一半，桌面完全沒有光。畫布上算出來的顏色是對的，只是透明度是 0：這兩層只加光、不遮底圖。斜線就是透明度從 0 變成 1/255 的地方。
- 他的螢幕是廣色域。Chrome 把畫布換算成螢幕的色域時先除以透明度，透明度是 0 的點整個丟掉；一般（sRGB）螢幕不必換算，所以看不到。在他的 Chrome 上把畫布的最低透明度改成 1/255，斜線當場消失。
- 所以兩層都由 `ontoPage`（`ground-shadow.js`）送出：有一級以上的顏色，就至少蓋住 1/255。底圖因此最多暗一級。之後疊在頁面圖上的加光也走它。
- 量到的（無頭 Chrome，`--force-color-profile=display-p3-d65`）：紙上的光和 sRGB 那張換算過去的平均差，修前 21 級、修後 .6 級；sRGB 螢幕上紙面修前修後最多差 1 級。
- 不採用：另開一張畫布用 `mix-blend-mode: plus-lighter` 加光。多一張全螢幕畫布，影子和光還要拆開畫，換來的只是少暗那一級。

## 證據

- `tools/box-trace/hand.py`、`tools/box-trace/hand_model.py`、`tools/box-trace/hand-live.mjs`、`scripts/room-hand.test.mjs`、`scripts/smoke.mjs`（`COLOURED`）、`scripts/png.test.mjs`、`scripts/bake-room.py`、`scripts/room-pictures.test.mjs`、`scripts/room.test.mjs`
- `src/studies/toji/backdrop.js`、`src/studies/toji/plate/room-hand.js`、`src/studies/toji/plate/room-hand-layer.js`、`src/studies/toji/plate/png.js`、`src/studies/toji/plate/ground-shadow.js`、`src/studies/toji/plate/room.js`
- `docs/plans/2026-12-28-hand-candle-on-the-room.md`、`docs/adr/0053-the-room-behind-the-box-is-traced-ahead.md`、`docs/adr/0055-the-rooms-light-is-physical-and-shown-as-an-eye-adapts.md`
