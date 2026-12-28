# 交辦：手燭在桌上的倒影要被木紋切成細條

主席（Claude）審 diff、整合、看畫面。無人值守：不要等確認，現在就做完。
先讀 `docs/adr/0054-*.md`、`docs/agent-runs/2026-12-28-hand-room-report.md`、`tools/box-trace/hand_model.py`、`src/studies/toji/plate/room-hand.js`、`scripts/bake-room.py` 的 `bake_bare()`、`bare_layout()`、`finish_of()`、`joinery()` 附近的材質。

## 目標
夜裡使用者拿著一支燭照書房。光追裡，燭火在漆桌上的倒影被木紋的凹凸切成細條；網頁上是光滑的一團，因為桌面的凹凸沒有存出來。書房剛作舊過，同一塊板上有的地方磨得亮、有的地方霧，所以光澤也不再是一塊板一個數字。做完後，網頁的倒影看起來和光追是同一張桌子。使用者的話：「我要真實物理」。

## 範圍
`scripts/bake-room.py`（只有 `--bare` 那幾個函式）、`tools/box-trace/hand_model.py`、`tools/box-trace/hand.py`（只修呼叫）、`src/studies/toji/plate/room-hand.js`、`room-hand-layer.js`、`room-picture.js` 的 `roomBare()`、`scripts/room-hand.test.mjs`。

## 線索（可以換做法）
- 可以考慮 `--bare` 多輸出一張 `bare.relief.<wide|tall>`：每個像素的表面傾斜（沿著板面的兩個方向，從 Mitsuba 的 shading normal 取）與漆膜的粗糙度。一個像素裡有好幾條木紋時，平均掉的傾斜要還給粗糙度（LEAN／Toksvig 的想法），不然倒影會太亮太尖。
- 先在 `hand_model.py`（同一套算式的 NumPy 版）做對，對 `hand.py` 的光追逐點比，過了才寫進著色器；兩邊的式子一條對一條。
- `finish_of()` 現在一塊板只給一個平均的粗糙度。作舊後的材質結構可能和它假設的不同，先確認它讀得對。
- 倒影在紙門上的那一段（`shojiMirror`）也經過同一層漆。

## 界線
- 著色器不散落用編號分支；一個性質只定義在一處，數字有名字與一句來由。不加套件、不加 `as any`。
- 每次來訪的下載量：手燭的資料是第一次點亮才抓。新檔兩張合計盡量在 400 KB 內，超過就回報幾 KB、為什麼。
- 手移開時畫面和現在逐像素相同；白天這一層不存在。
- 房間圖還沒重烘：你的試跑輸出到工作樹的 `.shots/` 底下，**不覆寫** `src/studies/toji/plate/room/` 的任何檔。要讓測試與網頁讀到新資料，用環境變數或參數指到別的資料夾，或在測試裡造小假資料。
- 既有檔案保持原行尾，新檔用 LF；註解照檔案的風格：英文、短、寫為什麼。

## 驗收
1. `hand_model.py` 對 `hand.py`（新材質、含凹凸）：桌、敷居、障子、木框，看得到的地方總量差在兩成內，最亮的一成也在兩成內；列表。
2. 對照圖：光追、改前、改後三張同一視角，倒影那一塊放大，存 PNG；細條的方向、粗細、對比說得出差多少。
3. `node --test scripts/room-hand.test.mjs` 過；著色器和 NumPy 版同一組輸入算出同一個數（既有做法延伸）。
4. 貼圖單元：這支著色器現在用幾個、之後幾個。
