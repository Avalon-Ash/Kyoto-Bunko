# 京都專案交接：現在的狀態與要問使用者的事

更新：2026-12-25 晚（美術輪「書院台」合併進 `main` 並 push；使用者看四季日夜的對照板後同意）。新對話依序讀 `../AGENTS.md`、本檔、[`TODO.md`](TODO.md)。12-19～12-24 上午各輪的經過與量測數字在[封存的上一份](archive/2026-12-24-HANDOFF.md)，要查才讀。

## 現在的狀態
- **美術輪「紙與光」已合併進 `main` 並 push**（使用者 12-25 看圖後同意；分支 `claude/art-1225-paper-light`）。每包一個 commit；做法、量測與圖在[開案書](plans/2026-12-25-paper-and-light.md)的「進度」一節。
  - 和紙（全站同一張楮紙，夜間紺紙）、梨子地遠看不再有斜織紋、盒子在紙上有影子（ADR [0051](adr/0051-the-boxs-shadow-is-worked-out-on-the-paper.md)）、夜間一支燭（ADR [0052](adr/0052-by-night-one-candle-lights-everything.md)）。
  - 驚喜兩件，各自一個 commit、可單獨拿掉：入夜時「點燭」；手上的第二支燭照在紙上，各區底紋變成透かし。
  - 整套檢查通過：lint、`validate_data.js --strict`（0／0）、`npm test`（207＋154）、build；正式建置在 `/Kyoto-Bunko/` 子路徑下走過首頁日夜、手燈、開卷、地圖、靜態模式、入口頁（1440 與 375），console 錯誤 0。
- **美術輪「書院台」已合併進 `main` 並 push**（使用者 12-25 晚同意；分支 `claude/shoin-room`，每包一個 commit）。首頁的文箱放在書院的桌上，後面是光追預先算好的房間圖（ADR [0053](adr/0053-the-room-behind-the-box-is-traced-ahead.md)）：拉開的書院障子看得到院子，春夏秋冬是同一個院子；壓在房間上的介面是使用者選的江戶切子玻璃；夜裡的燭照使用者選的放低，桌機也看得到火。做了什麼、走過的彎路、量到的數字、怎麼重烘，在[開案書](plans/2026-12-25-shoin-room.md)的「進度」與「收尾」兩節。
  - 整套檢查通過：lint、`validate_data.js --strict`（0／0）、`npm test`（214＋154）、build。四季日夜的文字對比最低 5.0，最小字 14 px。首次開啟沒有變慢（盒子出現中位 12.6 秒，`main` 12.9 秒，同機交錯各 6 次）。
- **12-24 下午那一輪的五包已合併進 `main`、push 上線**（使用者 12-24 看圖後同意）。最新 commit 用 `git log -3 main origin/main` 查。
- 合併前在整合分支上整套檢查通過：`npm run lint`、`validate_data.js --strict`（ERROR 0、WARN 0）、`npm test`（204＋154 項）、`npm run build`。
- 這一輪的五個工作樹與分支都拆了，`FOLDERS.md` 的登記也刪了。各線沒進 git 的截圖與量具搬到主資料夾的 `.shots/wt-1224/<線>/`（盤面那份含 Mitsuba 的 venv 與烘圖中間檔；venv 搬過路徑後若不能用，照盤面報告「怎麼重烘」重建）。給使用者看的圖在 `.shots/report-1224/`。
- 部署：push `main` 就會自動部署到 https://avalon-ash.github.io/Kyoto-Bunko/ ，用 `gh run list --workflow deploy.yml --limit 3` 查。
- **資料**：673 處，中京剛好 100，十一區都不超過 100。有地圖位置的多了 75 處（設施 22、自然景點 13、車站 40）。資料驗證 ERROR 0、WARN 0。
- **歲時記**：90 天內要辦、還沒公告日期的 4 筆（EV-003、032、035、046），12-23 查過。伏見稻荷初午大祭官方只寫「2 月初午の日」。吉田神社頁是 Shift_JIS，一般抓取會亂碼。

| 日期 | 最近做完的 | 細節 |
|---|---|---|
| 12-24 下午 | **盤面再真一點**：手燈照到金不再發白；梨子地與盒身算進光追的光，24 張光圖重烘、68 張靜態圖重拍。盒身因此由淺卡其變成和蓋面同一種深色梨子地 | [報告](agent-runs/2026-12-24-plate-light-2.md)（含退回方法）、ADR [0050](adr/0050-baked-light-takes-materials-from-the-site.md) |
| 12-24 下午 | **每區入口頁**：中日 22 頁、sitemap、各區連結預覽圖，建置時從資料產生 | [報告](agent-runs/2026-12-24-ward-entry-pages.md)、ADR [0047](adr/0047-ward-entry-pages-built-from-data.md) |
| 12-24 下午 | **issue 2 剩下的**：放大盒子後區名、箭頭、漆齡還在，霞帶繞開控制項；栞可以分天，每天各開路線 | [盒子畫面](agent-runs/2026-12-24-box-ui.md)、[栞分天](agent-runs/2026-12-24-saved-days.md)、ADR [0048](adr/0048-saved-itinerary-days.md) |
| 12-24 下午 | **設施、自然景點、車站 75 處上地圖**：新地標只填空位，原本的地標與分區印一筆不動 | [報告](agent-runs/2026-12-24-map-facilities-stations.md)、ADR [0049](adr/0049-new-landmarks-only-fill-free-room.md)、[查證紀錄](plans/2026-12-23-spot-positions.md) |
| 12-24 | **收錄重審**：80 處逐一查實，撤 35、留 45，另撤重複與搬家的 3 處；72 張卡照事實改寫（710 → 673） | [第二輪的決定](plans/2026-12-24-listing-decisions.md)；收錄標準在 [`DECISIONS.md`](DECISIONS.md) |
| 12-24 | **盤面的光與技法重做**：線烘回圖集當付描與描割、岩與樹幹有成群的切金切銀；不動的光用光追算好烘進去，跟手的燈即時算 | [計畫](plans/2026-12-23-light-first.md)、ADR [0045](adr/0045-raised-pieces-are-built-in-layers.md)、[0046](adr/0046-still-light-is-traced-ahead-and-baked.md) |
| 12-23 | 收藏「栞」按區翻；歲時記連到景點；名稱搜尋；85 處寺社位置 | ADR [0043](adr/0043-a-volume-is-one-history-entry.md)、[0044](adr/0044-landmarks-stay-put-seals-are-one-line.md) |

## 使用者說過的（動之前先看）
- 盤面（12-23）：「現在3D還是太假，目標是"真實"」「人眼的真實感來源是光」。照片樣本不缺，缺的是物理堆疊；漆藝技法要先學仔細再動手。
- 金粉：很喜歡大片的；加深度後「看起來舒服多了」，但嫌大小形狀單一，所以有了 12-20 的三種片加圓粒。代價是中等大小的片變少、金色不如之前滿；要「大片再多一點」時，先調小 `M_CELL_B` 出圖給使用者看。圓粒是我們自己的設計，沒有史料根據。
- 「出處」這個詞，使用者會讀成收錄數量；講來源時寫「資料來源」。
- 12-24 的四個選擇（入口頁做有內容的介紹頁、漆齡預設不改、栞分天而距離交給 Google 地圖、地圖圖示沿用篩選列的類別圖示）在 [`DECISIONS.md`](DECISIONS.md)。

## 還沒驗、已知的小毛病
**盤面**
- 還沒烘的：盒內（內壁、懸盤、紙）、蓋緣與盒口的金線，仍是即時光；盒內壁的著色器仍把顏色編碼兩次。夜間的反射沿用日間烘的光當月光，燭光的二次反射沒有烘（和光追並排看不出差，ADR 0052）。
- 手燈照到的金比之前暗一些（北區金閣站起時平均 176,136,72 → 141,110,54），日間手燈在金上的效果較溫和。
- 全新瀏覽器第一次打開（著色器快取是空的）：靜態圖約 3 秒出現，真的盤面約 15 秒才畫出來，期間顯示靜態圖。這一輪新舊各量 8 次（`scripts/perf-home.mjs`，12-24）：舊中位 16.6 秒、新 15.1 秒，配對差 −10～+1.9 秒跨過 0，看不出差別；量的時候別的工作階段在吃 CPU，不算乾淨的數字（`.shots/report-1224/first-open.txt`）。
- 春夏只看過靜態圖縮圖。東寺等以松為主的盤，春夏秋幾乎一樣，靠盒子後面的飄落物分辨；減少動態時不畫飄落物，只剩文字。頁面開著跨過換季那天，要重新整理才會換。
- 左京「大」字與草叢偏小、窗格偏碎、西京燈籠有鋸齒：使用者看過後接受。堀川長牆瓦與牆的接縫有一排斷續的點，舊問題。
- 展卷停下來之後上下軸太細，看不出是盒裡那卷，是下一次可以做的（12-23 盲評，連續感沒有升）。

**首頁盒子與栞**
- 放大時詩句與印章疊在盤面（本來就有）。
- 栞的「加第二天」在清單尾，要捲到底才看得到。Google 地圖在手機瀏覽器只收 3 個中途點，栞超過 5 站時畫面有提示。

**地圖與流程**
- 新加的設施、自然景點、車站只填空位：開場縮放級手機有六區一個都看不到，放大才出現（各區數字在地圖報告）。點開其中一處時它會和寺社一起排，附近版面暫時重排，關掉復原；測試與逐名比對只涵蓋沒有點開的狀態。375 開場時下京的京都塔、京都駅是 12px 小圖示，緊貼分區印，不容易注意到。
- 手機上點地標打開清單再關掉，地圖停在上移約 112px 的位置，不回原位（`ClusterMap.tsx` 的 `panInside`；12-24 拿沒有這一輪改動的建置實際跑過，位移數字相同，是舊行為，沒修）。
- 沒收的車站 5 處（兩個來源相距超過 100 公尺）：伏見稲荷駅、丹波橋駅、阪急大宮駅、上桂駅、JR 嵯峨嵐山駅。山科駅的第二來源是 OpenStreetMap 的 JR 站點。京阪與叡電的出町柳座標相同，地圖上只畫得出前一個。
- 縮放時最長一格（12-24 安靜時量，改前改後沒有差）：打卡卷 1440 約 83ms、375 約 200ms；寺院卷 1440 固定約 450ms，原因沒查。
- 縮小時地標畫得少，放大才出來；狹長的區在手機上，分區印可能超出區界一點；放大兩次後右京 320 寬、左京 375 與 667 寬各有兩個標記稍微重疊；高度 540px 以下，清單會蓋滿地圖。日文「など N 組」的語感沒有人看過。
- 直接開啟的卷按「歸、」回首頁後再按瀏覽器的下一頁，標籤卷的返回鈕寫的去處可能不對（少見，沒修）。
- WebGL 內容真的遺失時，盒子會變空白，不是靜態圖（只用模擬試過，舊問題）。
- issue 2「篩選列全黑、暖日不可讀」重現不了，使用者 12-20 決定先關；再有人回報先問瀏覽器。範圍剛好是套 `mask-image` 的篩選列。

**入口頁**
- Search Console 12-24 已驗證、sitemap 已提交；Google 收錄要幾天到幾週，還沒有人回去看收錄結果。`robots.txt` 沒加：專案頁在子路徑，主機根目錄不屬於本 repo。
- 盤面靜態圖重拍後要重跑 `node scripts/og-wards.mjs` 更新預覽圖；它的 Chrome 偵錯埠 9390 寫在腳本裡，沒併進 `plate-env.mjs`。

**資料**
- 「還在營業」是 12-24 看網頁判斷的，不是現場；店名沒有逐一在 Google 地圖試過導航；YS-033 岩屋神社只有百科鏡像當來源。

**「紙與光」還沒驗的**：手機實機；減少動態以外的低階手機跑不跑得順（紙平面在 RTX 4070 上量不出成本）；盒內沒有烘燭光的反射；站起來的造形在紙上沒有影子；燭的影子用一張平行光的陰影圖，蓋面邊緣的影子方向略有偏差；手燈照紙只在夜間、有 WebGL 時。

**書院台（12-25）還沒驗、已知的**
- 沒驗：手機實機、Safari、Firefox；不支援 `backdrop-filter` 的退路只驗了同外觀的「減少透明」；玻璃模糊在內顯上和 `main` 分不出差別（盒子本身在內顯就慢：桌機約 154 ms、手機約 67 ms 一格），真的手機顯示卡沒有量。
- 慢速網路（4 Mbps）下靜態圖晚約 0.3 秒出現（首次多傳約 164 KB，其中房間圖 137 KB）；首頁預設以夜間開，夜間要抓 `moon` 與 `night` 兩張、到齊才顯示。
- 院子：春的花瓣成群處有點像灑鹽；夏沒有參考照片那種透亮；冬的細枝近看像毛髮；三個綠色季節的夜很暗，手水鉢的水面幾乎看不出月光；垣後樹林是模糊色塊。楓在桌機上被右緣與詩句的玻璃切掉大半，手機上窗的上半多被區名的玻璃蓋住。
- 尺寸的取捨：楓葉長 75 mm、櫻花瓣 30 mm（比實物大，縮到院子比例後才讀得出來）；小障子的木料與組子格查不到出處，是約值；桌面比實物的付書院深。
- 版面：寬高比超過約 3.2 的舞台左右露底色；`ROOM_HEAD` 沒算瀏海機的安全區；320 px 的頁首靠 8 px 內距才不換行。
- 高對比模式下分頁選取、換區點、漆齡模式分不出來（舊問題，審查時沒有對照舊版畫面）。
- **盒上的金映出的還是舊的那間房**：盒子的反射環境（`plate/room-env.js`）與烘進圖集的光（ADR 0046、0050）仍是 `room.js` 用公式畫的房間（一扇窗加天光），不是這一輪光追的書院。驗算過：正交相機下平的金只朝一個方向反射，蓋面約一半映後面的障子、一半從開口映屋外上方，映不到地上的雪。照 `realtime-rendering` 的 `reflections.md`、`gi-env.md`，下一步是從盒子的位置把光追的房間算成環境圖，餵給 PMREM 與烘光；這會動到盤面的著色、24 張光圖與 68 張靜態圖，要使用者同意再開案。
- 烘圖的色調曲線（對數肩部、白點在燭焰）和盒子用的 three `NeutralToneMapping` 不是同一條；中間調用曝光對齊了（紙色相同），亮部的收法不同。還沒有並排比過要不要統一。
- 存圖（`backdrop.compose`）沒有自動測試；頁面開著時夜間圖載入失敗會停在沒點燭的圖。
- 各區連結預覽圖（`public/og/`）重出後和原本逐位元相同，沒有變更；首頁的 og 圖與 README 截圖已重拍。

**12-24 整合後的走查**（正式建置、無頭 Chrome、1440 與 375）：首頁日夜與放大、手燈、地圖日夜中日與放大、鍵盤、減少動態、入口頁進文箱、栞分天與重新整理、舊格式，console 錯誤 0。沒走到的：鍵盤走到新的類別圖示（只走到寺院）、手燈只用眼睛看沒取像素值。截圖在 `.shots/report-1224/`。

**都沒看過的**：手機實機、實機輸入法、Safari、Firefox。

## 要使用者回答的
- 書院台的合併與 push 使用者 12-25 晚已同意並做完；那次的同意只管這一輪。這一輪定的幾件在 [`DECISIONS.md`](DECISIONS.md)。
- Search Console：使用者 12-24 已驗證擁有權並提交 `sitemap.xml`（資源是網址前置字元 `https://avalon-ash.github.io/Kyoto-Bunko/`，HTML 檔案驗證）。**驗證檔 `public/google6f506438711be437.html` 不能刪，刪了驗證會失效。**
- **下一輪兩條線**（使用者 12-25 晚：金映出真的書院要做；另一條線查圖像引擎，「該改就改該換就換」；自家 skill 不當正本，要對照 GitHub 高分的來源）。開案書：[金映出真的書院](plans/2026-12-25-gold-mirrors-the-room.md)、[圖像引擎體檢](plans/2026-12-25-engine-audit.md)，兩份最後一節是同一張分工表。**還沒開跑**：規劃只產出文件，開跑與各線主席的模型要使用者點頭。兩份開案書與這幾筆交接只在分支 `claude/shoin-room` 上（`main` 之後的提交都只改文件，沒合併、沒 push）：兩條線的工作樹從這條分支的最新提交切。開跑前接班主席要先做一件事：查一次 GitHub 上高分的公開來源，寫進「金映出書院」開案書的定標（兩條線共用）。使用者 12-25 晚說「回報上層主席，一起換班」，這個工作階段在那一輪收工。
- issue 2 仍開著，要不要關由使用者決定。

## 怎麼開工
```powershell
Set-Location C:\Git\Kyoto-Bunko
git fetch --prune; git status -sb; git log --oneline -5
npm run audit:events
Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue
# 3000 沒有 listener 時才啟動：
npm run dev -- --host 127.0.0.1 --strictPort
```

- 動結構先查 [`adr/`](adr/README.md)；動盤面先讀 skill `makie-painting`；派工前讀 `dispatch` 與 `quota`。`.claude/`、`.shots/`、`dist/` 不提交。
- 要使用者決定的事一律用卡片問，圖要在同一則回覆看得到。合併與 push 各要同意，舊輪次的同意不涵蓋新工作。
- 同時開多條線：每條線自己的埠，腳本吃環境變數 `DEV_ORIGIN`（`scripts/lib/plate-env.mjs`）。工作樹的 `node_modules` 是連到主資料夾的，vite 快取 `node_modules/.vite` 因此共用，兩個 dev server 會互相清快取、頁面變空白；各線用自己的 `cacheDir`，或改看 `vite preview`。
- 只在本機、不要清的東西：出圖原檔 `C:\Git\_asset_staging\kyoto_reliefs\`（只有一份，重烘圖集要用）；實物參考圖 `.shots/ref/`；光的定標圖與腳本 `.shots/lacquer/`。
- 本機量具在 `.shots/`：走查與開卷計時 `uiux/`、地圖 `issue2/repro.mjs`、金粉 `chip-light/`、第一次展卷 `first-unroll/`、卷的美術 `volume-art/`。十一區比對用 `scripts/plate-matrix.sh`，拍圖時不可改 `src/`。地圖的計數、截圖、鍵盤用 `scripts/map-landmarks.mjs`。
- 重烘光要 Mitsuba 3（開一個 venv 再 `pip install mitsuba numpy pillow`），而且要先開 dev server 與 Chrome：反射率從網站自己的著色器取（ADR 0050）。指令在盤面報告「怎麼重烘」。改了房間、相機、構圖、圖集、梨子地或盒身的畫法都要重烘。
- 重烘房間圖：`.shots\wt-1224\plate\venv\Scripts\python.exe scripts/bake-room.py <season>`（一季約 5 分鐘；Mitsuba 偶爾當掉，重跑即可）。改了取景、`SHOIN`、`ROOM.candle`、紙色或 `scripts/room/` 的模型都要重烘，測試會紅著提醒；**烘圖時不要同時改 `src/`**。
- 重拍靜態圖先拍到 `.shots/` 再搬進 `static/`。README 截圖用 `scripts/readme-shots.mjs`，照當天季節拍。
- 資料檔與 `three-pack.js` 有些是 CRLF，用 `sed -i` 會弄壞行尾。
- MCP `threejs-devtools` 代理 3000 埠，FFT 也用 3000：試改前先用 `scene_tree` 確認是 Kyoto。

## 其他檔案
[`TODO.md`](TODO.md) 排隊中的事；[`adr/`](adr/README.md) 架構決策；[`DECISIONS.md`](DECISIONS.md) 小決定；[`PRODUCT_STATE.md`](PRODUCT_STATE.md) 產品現況；[`TOOLING.md`](TOOLING.md) 工具與坑；`plans/`、`agent-runs/` 是各輪的開案書與紀錄，裡面的待辦都不算數；[`archive/`](archive/README.md) 不再有效的紀錄。
