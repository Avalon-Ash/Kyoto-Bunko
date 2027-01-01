# 工具與踩過的坑

拍圖、量測、動著色器前讀。2026-12-02 從 HANDOFF §4.5 原文移來；「開案書」指 `plans/2026-11-24-chain-3.md`（標 B9 的例外，在 `plans/2026-11-16-roadmap.md` 一系）。

- 拍圖：`node scripts/plate-shot.mjs <outDir> <job…>`，job＝`name:steps:theme:WxH:zoom:fx,fy`。步數：南 0、右京 1、西京 2、山科 3、伏見 4、北 5、上京 6、下京 -1、東山 -2、中京 -3、左京 -4。環境變數：`PLATE_TONE=1`（分層調子）、`PLATE_KIRI=1`（切金佔比）、`PLATE_CPU=4`、`PLATE_LIGHT=fx,fy`（把游標光移開）、`PLATE_SHOT_QUERY='?coat=0'`。dev server 在 127.0.0.1:3000、無頭 Chrome 用 9377。
- **使用者看得到、無頭 Chrome 拍不到的顏色或光**：先想螢幕的色域。使用者的螢幕是廣色域，無頭 Chrome 當自己是 sRGB；用 `launchTempChrome({extraArgs: ['--force-color-profile=display-p3-d65']})` 另開一個就會一樣（12-30，ADR 0054）。還是重現不了，就用 Claude in Chrome 開他的瀏覽器看，他的滑鼠會搶燭火，改在頁面裡送 `pointermove`。
- **瀏覽器設定檔不放系統暫存**：新的截圖、量測腳本用 `scripts/lib/plate-env.mjs` 的 `ensureSharedChrome`（9377，常駐），要全新設定檔就用 `launchTempChrome`（自己的埠；設定檔在 `node_modules/.cache/chrome-<埠>`，腳本結束、出錯或 Ctrl+C 都會關掉並刪除）。不在 `%TEMP%` 用 `mkdtemp` 建設定檔，也不沿用使用者自己的瀏覽器設定檔。派截圖工作時把這條抄進交辦。
- 房間量測：`PLATE_MASK=gold,silver,parts,room` 搭配 `scripts/plate-shot.mjs` 拍出各組洋紅遮罩（批次用 `bash scripts/plate-room-shots.sh <dir>`），再跑 `node scripts/plate-room-stats.mjs stats <dir> | check <baseDir> <dir> | lid-diff <dirA> <dirB> | daynight <dir>` 量金銀亮度分佈、驗蓋面差異與日夜色比。
- 逐像素比蓋面要用 `lid-diff`（部件邊緣是半透明的，洋紅遮罩外擴 2 px 不夠）。
- 量測：`node scripts/plate-doha-measure.mjs <區…>`（佔比、留白、直線）、`plate-doha-similar.mjs`（形的相似度）。降級圖：`node scripts/plate-fallback-shots.mjs`（22 張；只改了幾區就把其餘 `git checkout` 還原）。 影子另外出：`… static day,night shadow`；拍圖時影子會先藏起來並當場重畫，沒藏掉會報錯（2026-12-25 曾經拍進圖裡）。改了 `room.js` 的光、盒子尺寸或蓋面畫法都要重拍，再跑 `node scripts/og-wards.mjs`。
- **冒煙測試**：`npm run smoke`（首頁 → 換函 → 開蓋進卷 → 返回，console 無錯；約 5 秒；要 dev server 與 GPU，不在 `npm test` 裡；對 `vite preview` 或線上版一定逾時，它讀的 `__kyotoCabinetIds` 只有 dev 有）。改了文箱或首頁的流程就跑一次。
- **圖裡存的是數字（編號、距離）時，不要用 `createImageBitmap` 或 canvas 讀**：iPhone 的 Safari 會轉色彩空間並加 32×32 的抖動，每格差 1，`colorSpaceConversion: 'none'` 擋不住；電腦的 Chrome 不會，所以測不出來。用 `plate/png.js` 的 `readPng` 自己解（ADR 0054 補記）。
- **改了樹、鶯的位置或浮雕圖集**：跑 `python scripts/bird-cover.py [區名…]`（四季十一區約 8 秒，不用瀏覽器）。頭被蓋住超過三成就退出碼 1，並印出還要墊高多少；墊高寫在構圖檔停枝點的最後一個數。
- **拍圖 job 可以直接寫區名**（`kita`、`W_KITA`），步數的寫法照舊能用；腳本的 dev 位址、埠與 Chrome 啟動都在 `scripts/lib/plate-env.mjs`。
- **有幾個像素會自己跳 1 級**：南區 (448,261)、中京 (755–757, 387–392)、中京日 (550,196)、中京日 swapA (523,185)、伏見兩個點、下京夜 (634,360)、西京日 (488–681, 219–264 之間的三點)（1440×900 的圖）；375×812 的南區日景在 dev server 剛啟動後的第一次拍攝曾差 1 級 285 點（27–628, 390–632），重拍不重現（開案書 §9.8）。逐像素比對只在這些位置差 1 級時，重拍那一張再比；和任何一次改前的拍攝相同就不算差異（開案書 §9.4、§9.5、§9.9）。
- **量第一次載入與換函**：`node scripts/perf-home.mjs [--cpu 4] [--size 375x812 --mobile] [--url …] [--compile] [--taps] [--gpu]`（用法在檔頭；自己開、自己關一個 9379 埠的 Chrome）。`--taps` 量按鍵等多久（Event Timing，L3）；`--gpu` 強制用 RTX 4070、每列記顯示卡字串（沒加時無頭 Chrome 可能跑在內顯上，11/25 以前的數字沒記顯示卡）。量的時候瀏覽器面板不要開著盤面。要量正式建置就 `vite build` 到別處再 `vite preview`，用 `--url` 指過去；dev server 沒打包，JS 載入會被高估。換函那列的 `prefetched: false` 表示鄰區還沒預建好、換函當場建造（`--cpu 4 --taps` 時常見），那一列量到的是建造不是換函；前後比較要兩邊都是 `true`。同一指令在不同時段可差到 1.7 倍（11/25 晚桌面開著動態桌布），前後比要在同一段時間裡拍（最好 `main` 與分支輪流 `vite build` 到同一個資料夾、同一個 `vite preview`）。`--taps` 另有 `input.phases`：`beforePaint`（首次繪製前，不算）、`load`（首次繪製到換函鍵，L3d 的門檻）、`switch`，與 `longOver100`（載入期間超過 100 ms 的任務）。
- **拍圖腳本報 `missing cabinet order`、盤停在降級圖**：dev server 重開後，共用無頭 Chrome（9377）的快取還留著舊的 Vite 依賴，`three-renderer.js` 動態載入失敗。對它送 CDP `Network.clearBrowserCache` 再拍（第三條鏈開案書 §9.10）。
- **不要在拍圖用的 Chrome 開著時跑 `npm ci`**：`node_modules/.cache/chrome-profile` 被它鎖住，`npm ci` 會刪到一半以 EBUSY 中斷。要乾淨安裝就在工作樹裝，或先關掉自己啟動的那個 Chrome（開案書 §9.6）。
- **要證明一個修改沒有動到畫面**：`bash scripts/plate-matrix.sh <資料夾>` 拍改前與改後（固定時鐘、只拍盤），`node scripts/plate-diff.mjs <改前>/<組> <改後>/<組>` 逐像素比。改前與改後要在同一次開機、同一個 dev server 裡拍（跨一次重開機會差 1–2 級）；有差異的那一張要重拍，重現才算。拍圖進行中不改 `src/`。細節在材質表提案 §8.2、§8.7、§8.8。拍圖腳本的檢查偶爾會讀早了、對某一張報 WRONG 而圖本身是對的（`plans/2026-11-20-next.md` N5）：以比對結果為準並重拍那一張。
- **加材質**：在 `mat.js` 的 `MAT_LOOK` 加一列：地的欄與配方（`recipe`）、烘焙畫法（`fine`）、網格（`mesh`，`meshLook` 的欄）；地著色器不比材質編號、renderer 不比名字（測試會擋）。不要把上色搬進 GLSL 函式：冷編譯從十幾秒變成 32–49 秒（推測是共用的鋪粉被編譯器在每個配方裡各展開一份）。
- **要拍開盒的畫面**（盒內、托盤、紙）：`plate-shot.mjs` 加 `PLATE_EVAL_SHOT=1` 與送 Enter 鍵的 `PLATE_EVAL`，會多存一張 `<name>-after.png`；指令在材質表提案 §8.18。
- **著色器的編譯時間要在真的瀏覽器裡、排除快取後量**：做法在材質表提案 §8.12（把程式的原始碼拿出來、加一個有用到的 uniform、另開 context 編譯計時；dev 模式的 `window.__kyotoRenderer`）。在著色器裡加一個沒用到的常數不保證快取失效；無頭 Chrome 也量不到。冷快取量測用 dev 的 `?cold`（ADR 0018）。
- **量換函**：自己開無頭 Chrome（ANGLE D3D11），第二次載入、等 4 秒讓鄰區預建完，對 `#scene` 送方向鍵；記長任務、超過 50 ms 的 rAF 間隔、`renderedWard` 改變的時間（`plans/2026-11-20-next.md` N5；腳本沒提交）。
- 改著色器不要用 `sed -i`：dev server 偵測不到，會量到舊畫面。用編輯工具或整檔寫回。
- **外觀要在沒有光的時候也成立**：手機沒有滑鼠，光要等閒置自動移光才出現；桌機截圖的光剛好照在盤心，會把只靠金粉反光的差別（例如池心的深淺）拍得比實際明顯。檢查時加一張 `PLATE_LIGHT=.02,.95`（光移到盤外）和一張 375×812。
- **在瀏覽器面板量「多久畫出第一幀」前，先確認面板與分頁在前景**：面板隱藏或分頁在背景時 `requestAnimationFrame` 一秒 0 次（頁面仍回報 `visibilityState: visible`），盤面會停在 `data-renderer="webgl"`，看起來像卡住（第三條鏈開案書 §8.4）。
- 批次拍圖時別讓別的頁面同時佔用 GPU（瀏覽器面板開著盤面、另一支拍圖腳本）：換區的按鍵會被吃掉，拍到別區或別的日夜。拍完核對輸出裡每張的 `"ward"`，日夜看圖的角落亮度。
- 收尾停 dev server 與無頭 Chrome 時，**只結束自己啟動的行程（記下 PID）**。11/17 有子代理用太寬的條件結束了 10 個行程。
- 直線檢查（`plate-doha-measure.mjs` 的 `longestStraight`）只是防呆；不要為了過檢查在輪廓上加等距的小波浪。
- 把整張照片的亮度中位數當成地的目標是錯的（地被調太亮過一次）；目標要分層量。
- `npm test` 在重裝依賴（`npm ci`）後第一次偶發 1 個失敗，之後連跑 11 次都過，沒定位；再出現先存完整輸出（開案書 B9）。
- 本機有 ThreeRT（`C:\Git\_ext\ThreeRT`，RTX 4070 走 Vulkan 硬體光追，南區 64 spp 約 1.1 秒），可以算參考圖；沒有烘焙模式、沒有正交相機。
- **Codex 沙箱跑不起 `tsx`**（`uv_os_get_passwd` 回 `ENOMEM`；11/25 連續四包都這樣）：`validate_data.js` 與 `npm test` 的 TS 部分它會改用 node 補跑。它回報的數字只當參考，主席在沙箱外重跑四項檢查才算。
- 整合子代理成果的流程：在工作樹 `git add -A scripts src docs && git commit`，主資料夾 `git cherry-pick`，主資料夾重跑四項驗收，複製截圖到主資料夾 `.shots/`。
- **拍季節圖之前先重開 dev server**（2026-12-29）：開著的 dev server 裡改過 `room.js` 這類被很多檔引用的檔之後，`season.js` 會被載成兩份（網址多了 `?t=`），季節只設在其中一份，部件就畫成秋天的，冬天屋頂沒有雪，也不報錯。重開就好，正式建置沒有這個問題。拍圖時也不要寫 `docs/`：頁面會重新整理，腳本以 `not ready` 中斷。

## 開工（2027-01-01 從 HANDOFF 搬來，原文）

```powershell
Set-Location C:\Git\Kyoto-Bunko
git fetch --prune; git status -sb; git log --oneline -5
npm run audit:events
Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue
# 3000 沒有 listener 時才啟動：
npm run dev -- --host 127.0.0.1 --strictPort
```

- 動結構先查 [`adr/`](adr/README.md)；動盤面先讀 skill `makie-painting`；派工前讀 `dispatch` 與 `quota`。`.claude/`、`.shots/`、`dist/` 不提交。
- 首頁照京都當下的日夜與日月選圖。截圖與測試要釘住：`?at=<ISO 時間或 ms>`、`?at=steady`（正午與月在南）、`?night=1|0`、`?season=`；腳本用 `scripts/lib/plate-env.mjs` 的 `homeUrl()`、`studyUrl()`。
- 同時開多條線：每條線自己的埠，腳本吃 `DEV_ORIGIN`。工作樹的 `node_modules` 是連到主資料夾的，vite 快取共用，兩個 dev server 會互相清快取，`npm test` 也會（開著的 dev server 之後讀 three.js 得到 504，重開就好；拍圖時不要跑測試）；各線用自己的 `cacheDir`，或改看 `vite preview`。
- 首頁手感的本機量具在 `.shots/icon/`（腳本自己連共用 Chrome，`DEV_ORIGIN` 選本機或線上）：拖動後紙有沒有亮 `drag.mjs`、金框 `ring.mjs`、閒置 `idle.mjs`、觸控 `touch.mjs`、影子切邊 `seam.mjs`、拖動順暢度 `glide.mjs`。整套測試可分兩組平行跑，約 20 秒；測試紅了行程不會自己結束，加逾時。
- 本機量具在 `.shots/`：走查與開卷計時 `uiux/`、地圖 `issue2/repro.mjs`、金粉 `chip-light/`、第一次展卷 `first-unroll/`、卷的美術 `volume-art/`。十一區比對用 `scripts/plate-matrix.sh`，拍圖時不可改 `src/`。地圖的計數、截圖、鍵盤用 `scripts/map-landmarks.mjs`。
- 盒子和光追比：`tools/box-trace/live.mjs [day,night,day.afternoon…] [near,whole]` → `trace.py` → `compare.py`。手燭和光追比：`hand.py` → `hand-live.mjs`（對 `vite preview`，對 dev server 會讀圖失敗）→ `hand_model.py --live`。
- 重烘盤面的光要 Mitsuba 3，而且要先開 dev server 與 Chrome（反射率從網站自己的著色器取，ADR 0050）；指令在盤面報告「怎麼重烘」。烘的時候不要用同一個 dev server 拍圖：每烘完一張頁面就重新整理，取蓋面那一步會失敗，或取到錯的蓋面卻不報錯（12-29 遇過）；烘完和舊圖比一次，蓋與牆那半的差應該只有約 1／255。Python 用 `.shots/wt-1224/plate/venv/Scripts/python.exe`。
- 重烘房間圖：`scripts/bake-room.py <season>`（一季約 25 分鐘，烘的時候腳本不能改：圖記著它的雜湊；只改顯影用 `--retone`）→ `scripts/bake-box-room.py`（約 20 分鐘）；改了取景、`SHOIN`、`ROOM`、紙色、日月或 `scripts/room/` 的模型都要重烘，測試會紅著提醒。顯示卡一次只跑一個有樹葉的場景，兩個會慢幾十倍。
- 重拍靜態圖先拍到 `.shots/` 再搬進 `static/`；README 截圖用 `scripts/readme-shots.mjs`，照當天季節拍。
- 資料檔與 `three-pack.js` 有些是 CRLF，用 `sed -i` 會弄壞行尾。MCP `threejs-devtools` 代理 3000 埠，FFT 也用 3000：試改前先用 `scene_tree` 確認是 Kyoto。

## 做一面蓋子

要做成什麼樣、每一關怎樣算過在 [`PRD_LIDS.md`](PRD_LIDS.md)；這裡只有做法與坑。

- **對位**：`python scripts/lid-on-draft.py <草圖> <圖>…`，超過 3 像素退出碼 1。
- **圖**：一層三張（彩圖、`-height`、`-normal`），原檔在 `C:\Git\_asset_staging\kyoto_reliefs\`；整張畫布對位時 `place` 是 `[-387.692, -267.692, 775.385]`（匯入後四周各多 96 像素，2688×1856）。圖集高度上限 4096。只能等比縮放，長寬比不對就是壓扁了。
- **材質與分色**：白砂上的花不用銀色；葉子要大到在盒上看得出是葉子；換構圖時四季讀同一份構圖，舊的當場拆掉，`reliefs/summer.js` 跟著新圖的分色改。薄粉件的 `rise` 不能設 0，法線會壞、整片變灰。
- **換季**：只換葉的材質看 `reliefs/kinds.js`（`valley()`、`bank()`）；落葉成枝要自己的圖與光，站的點用 `feet.mjs` 回算，差 0 才算對。雪用 `snowTo` 截在屋簷。只有一棵樹時鳥自己帶停處（`reliefBird` 第六欄、`parts.js` 的 `branch`）。
- **倒影**不另外畫，照水線翻過來（`mirror.py`）。
- **光**：零件的位置、大小定了才烘。先把主資料夾 `.shots/shoin/box`（1.1 GB）複製到工作樹、開 3000 的 dev server，再 `bash .shots/<區>/light.sh <區>[-<季>]`（約 4 分鐘，期間不改 `src/`）。少了那一份它會很快結束、光圖沒變：看 log 最後一行與檔案有沒有變，不看退出碼。之後重拍備用圖 `DEV_ORIGIN=http://localhost:3000 node scripts/plate-fallback-shots.mjs src/studies/toji/plate/static day,night <W_區> [季]` 與 `node scripts/og-wards.mjs`。
- **工具**在主資料夾 `.shots/<區>/`（不進 git）：最新、最完整的是 `yamashina/`（多了 `import.py`＋`sheets.json`：一張原圖怎麼裁、怎麼分色都寫在設定裡；`feet.py` 對齊四季的樹腳）；`watch.mjs` 存檔就重建並拍圖，`shot.mjs` 可加 `AT=15:00`、`PHONE=1`、`WARD=`、`ORIGIN=<網址>`（拍線上版），`daynight.sh` 拍日夜。換區複製一份改區名，路徑也要改。
- **派 Codex**：輸出資料夾讓它自己建，主席先建好的它寫不進（2026-12 到 2027-01 遇過三次）。它寫報告時會撞掉 dev server，報告放 `.shots/` 底下。用量約：秋天兩包加冬天一包，週額度 9～14 點。
- **檢查的圍欄**每區各有下限與件數，換構圖要跟著改：`scripts/plate-fences.test.mjs`、`scripts/plate.test.mjs`、`scripts/lib/plate-test-helpers.mjs`、`scripts/plate-doha-measure.mjs`。
