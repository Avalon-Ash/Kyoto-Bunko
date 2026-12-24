# 京都專案交接：現在的狀態與要問使用者的事

更新：2026-12-24（換班）。新對話依序讀 `../AGENTS.md`、本檔、[`TODO.md`](TODO.md)。12-19～12-24 各輪的經過與量測數字在[封存的上一份](archive/2026-12-24-HANDOFF.md)，要查才讀。

## 現在的狀態
- 12-23～24 做的都已合併、push、上線，沒有做到一半的工作。最新 commit 用 `git log -3 main origin/main` 查，部署用 `gh run list --workflow deploy.yml --limit 3` 查；push `main` 就會自動部署到 https://avalon-ash.github.io/Kyoto-Bunko/ 。
- **資料**：673 處，中京剛好 100，十一區都不超過 100。資料驗證 ERROR 0、WARN 0。
- **歲時記**：90 天內要辦、還沒公告日期的 4 筆（EV-003、032、035、046），12-23 查過。伏見稻荷初午大祭官方只寫「2 月初午の日」。吉田神社頁是 Shift_JIS，一般抓取會亂碼。

| 日期 | 最近做完的 | 細節 |
|---|---|---|
| 12-24 | **收錄重審**：80 處逐一查實，撤 35、留 45，另撤重複與搬家的 3 處；72 張卡照事實改寫（710 → 673） | [第二輪的決定](plans/2026-12-24-listing-decisions.md)；收錄標準在 [`DECISIONS.md`](DECISIONS.md) |
| 12-24 | **盤面的光與技法重做**：線烘回圖集當付描與描割、岩與樹幹有成群的切金切銀；不動的光用光追算好烘進去，跟手的燈即時算 | [計畫](plans/2026-12-23-light-first.md)、ADR [0045](adr/0045-raised-pieces-are-built-in-layers.md)、[0046](adr/0046-still-light-is-traced-ahead-and-baked.md)。改了房間、相機、構圖或圖集都要重烘（`scripts/build-reliefs.py`、`scripts/bake-light.py`） |
| 12-23 | 收藏「栞」按區翻；歲時記連到景點；名稱搜尋；85 處寺社位置 | ADR [0043](adr/0043-a-volume-is-one-history-entry.md)、[0044](adr/0044-landmarks-stay-put-seals-are-one-line.md) |
| 12-22 | 四季的函與季節按鈕、開箱、內文、地圖一輪 | ADR [0040](adr/0040-a-ward-may-have-a-relief-atlas-per-season.md)～0044、[計畫](plans/2026-12-22-season-and-uiux.md) |

## 這一輪在跑的（12-24 下午開跑，做完要刪這一段）
整合分支 `claude/chain-1224`（主資料夾）。五條線各在自己的工作樹與分支，由主席派 Claude 子代理做、主席審 diff 後合進整合分支；全部做完才問使用者合併與 push。請求的模型寫在後面，實際設定未確認。

| 線 | 工作樹／分支 | 請求的模型 | 報告 |
|---|---|---|---|
| 盤面：金偏白、梨子地與盒身進光追（TODO 2） | `C:\Git\_wt_kyoto_plate`／`claude/plate-light-2` | Opus | `docs/agent-runs/2026-12-24-plate-light-2.md` |
| 每區入口頁（TODO 3） | `C:\Git\_wt_kyoto_entry`／`claude/ward-entry-pages` | Sonnet | `docs/agent-runs/2026-12-24-ward-entry-pages.md` |
| 栞分天（TODO 4） | `C:\Git\_wt_kyoto_issue2`／`claude/issue2-rest` | Sonnet | `docs/agent-runs/2026-12-24-saved-days.md` |
| 首頁盒子：放大後的控制項、霞帶（TODO 4） | `C:\Git\_wt_kyoto_boxui`／`claude/issue2-box-ui` | Opus | `docs/agent-runs/2026-12-24-box-ui.md` |
| 設施、自然景點、車站上地圖（TODO 5） | `C:\Git\_wt_kyoto_map`／`claude/map-facilities-stations` | Sonnet | `docs/agent-runs/2026-12-24-map-facilities-stations.md` |

- 使用者 12-24 的四個選擇已寫進 [`TODO.md`](TODO.md) 與 [`DECISIONS.md`](DECISIONS.md)：入口頁做有內容的介紹頁（中日 22 頁）、漆齡預設不改、栞做分天而距離交給 Google 地圖、地圖圖示沿用篩選列的類別圖示。
- 工作樹都登記在 `C:\Git\_contracts\FOLDERS.md`，`node_modules` 是連到主資料夾的 junction（拆工作樹前先拆連結）。各線的 dev server 用 3101～3105 埠，腳本吃環境變數 `DEV_ORIGIN`。
- ADR 編號：入口頁 0047、栞分天 0048；盤面、地圖、盒子畫面要立 ADR 時草稿在各自的報告裡，由主席編號。

## 使用者說過的（動之前先看）
- 盤面（12-23）：「現在3D還是太假，目標是"真實"」「人眼的真實感來源是光」。照片樣本不缺，缺的是物理堆疊；漆藝技法要先學仔細再動手。
- 金粉：很喜歡大片的；加深度後「看起來舒服多了」，但嫌大小形狀單一，所以有了 12-20 的三種片加圓粒。代價是中等大小的片變少、金色不如之前滿；要「大片再多一點」時，先調小 `M_CELL_B` 出圖給使用者看。圓粒是我們自己的設計，沒有史料根據。
- 「出處」這個詞，使用者會讀成收錄數量；講來源時寫「資料來源」。

## 還沒驗、已知的小毛病
**盤面**
- 日間手燈照到時金偏白（北區金閣看得出來）：磨過的金反射率接近 1，先試把平面的金降一點。地的梨子地在光追裡當單一顏色，盒身沒有烘。春夏只抽看過靜態圖。
- 全新瀏覽器第一次打開比重做光之前慢約 3 秒，期間顯示靜態圖。
- 東寺等以松為主的盤，春夏秋幾乎一樣，靠盒子後面的飄落物分辨；減少動態時不畫飄落物，只剩文字。頁面開著跨過換季那天，要重新整理才會換。
- 左京「大」字與草叢偏小、窗格偏碎、西京燈籠有鋸齒：使用者看過後接受。堀川長牆瓦與牆的接縫有一排斷續的點，舊問題。
- 展卷停下來之後上下軸太細，看不出是盒裡那卷，是下一次可以做的（12-23 盲評，連續感沒有升）。

**地圖與流程**
- 縮小時地標畫得少，放大才出來；狹長的區在手機上，分區印可能超出區界一點；放大兩次後右京 320 寬、左京 375 與 667 寬各有兩個標記稍微重疊；高度 540px 以下，清單會蓋滿地圖。全京都的地標多，桌機縮放時最長一格約 180ms。日文「など N 組」的語感沒有人看過。
- 直接開啟的卷按「歸、」回首頁後再按瀏覽器的下一頁，標籤卷的返回鈕寫的去處可能不對（少見，沒修）。
- WebGL 內容真的遺失時，盒子會變空白，不是靜態圖（只用模擬試過，舊問題）。
- Google 地圖在手機瀏覽器只收 3 個中途點，栞超過 5 站時畫面有提示。
- issue 2「篩選列全黑、暖日不可讀」重現不了，使用者 12-20 決定先關；再有人回報先問瀏覽器。範圍剛好是套 `mask-image` 的篩選列。

**資料**
- 「還在營業」是 12-24 看網頁判斷的，不是現場；店名沒有逐一在 Google 地圖試過導航；YS-033 岩屋神社只有百科鏡像當來源。

**都沒看過的**：手機實機、實機輸入法、Safari、Firefox。

## 要使用者回答的
目前沒有。原本問的三件（issue 2 剩下的、設施與車站上地圖、每區入口頁）使用者 12-24 都選了要做，連同盤面排在 [`TODO.md`](TODO.md) 第 2～5 條；開工前把這四件要使用者決定的一次用卡片問完。合併與 push 沒有預先同意。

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
- 要使用者決定的事一律用卡片問，圖要在同一則回覆看得到。合併與 push 各要同意，12-24 的同意只管收錄那一輪。
- 只在本機、不要清的東西：出圖原檔 `C:\Git\_asset_staging\kyoto_reliefs\`（只有一份，重烘圖集要用）；實物參考圖 `.shots/ref/`；光的定標圖與腳本 `.shots/lacquer/`。
- 本機量具在 `.shots/`：走查與開卷計時 `uiux/`、地圖 `issue2/repro.mjs`、金粉 `chip-light/`、第一次展卷 `first-unroll/`、卷的美術 `volume-art/`。十一區比對用 `scripts/plate-matrix.sh`，拍圖時不可改 `src/`。
- 重烘光要 Mitsuba 3：開一個 venv 再 `pip install mitsuba numpy pillow`。
- 重拍靜態圖先拍到 `.shots/` 再搬進 `static/`。README 截圖用 `scripts/readme-shots.mjs`，照當天季節拍。
- 資料檔與 `three-pack.js` 有些是 CRLF，用 `sed -i` 會弄壞行尾。
- MCP `threejs-devtools` 代理 3000 埠，FFT 也用 3000：試改前先用 `scene_tree` 確認是 Kyoto。

## 其他檔案
[`TODO.md`](TODO.md) 排隊中的事；[`adr/`](adr/README.md) 架構決策；[`DECISIONS.md`](DECISIONS.md) 小決定；[`PRODUCT_STATE.md`](PRODUCT_STATE.md) 產品現況；[`TOOLING.md`](TOOLING.md) 工具與坑；`plans/`、`agent-runs/` 是各輪的開案書與紀錄，裡面的待辦都不算數；[`archive/`](archive/README.md) 不再有效的紀錄。
