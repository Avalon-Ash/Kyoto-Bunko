# 京都專案交接：現在的狀態與要問使用者的事

更新：2026-12-22。新對話依序讀 `../AGENTS.md`、本檔、[`TODO.md`](TODO.md)。12-12～12-20 各輪的經過與數字在[封存的上一份](archive/2026-12-20-HANDOFF.md)，要查才讀。

## 現在的狀態
- 只有一個未合併的分支 `claude/season-button-uiux`（下一班的工作，開頭只有交接文件）；沒有工作樹、開著的伺服器或開著的 PR。最新 commit 用 `git log -3 main origin/main` 查，部署用 `gh run list --workflow deploy.yml --limit 3` 查；push `main` 就會自動部署到 https://avalon-ash.github.io/Kyoto-Bunko/ 。
- **資料**：733 筆景點。歲時記 12-20 跑過稽核：90 天內要辦仍待公告 5 筆（EV-003、022、032、035、046），官方頁 12-14 查過都還沒有 2027 年日期。吉田神社頁是 Shift_JIS，一般抓取會亂碼。

## 下一班要做的（使用者 2026-12-22 指定）
原話：「作季節按鈕讓我可控 UIUX順便優化一輪包含開箱，內文以及京都地圖」。

目標：訪客自己能切季節；從文箱、開蓋、讀卷到看地圖這一路更好懂、更好看、更順。桌機 1440 與手機 375 都要。下面的對應是上一班的解讀，不是使用者說的：「開箱」＝首頁文箱到開蓋展卷，「內文」＝卷裡的清單與卡片（`DetailView`、`SpotCard`），「京都地圖」＝卷裡的探索地圖（`ClusterMap`）。

**季節按鈕：現況與會撞到的地方**
- 季節只在 `study.js` 的 `init` 寫一次（當天日期，或網址 `?season=`），之後不會變。執行中切換要連帶換掉：已建好的各區盤、左右鄰區的小圖、載入時的靜態圖、開蓋用的快照；季節表與圖集也要等下載。日夜切換走 `setPreferences`，可以當參考路徑。
- [ADR 0040](adr/0040-a-ward-may-have-a-relief-atlas-per-season.md) 寫「只在建 renderer 之前寫一次」，做這件事要新開一份 ADR 改掉這一條；「樹不換種、形不變、雪由程式算」不變。
- 工具列已有書籤、日夜、減少動態、語言四顆。351～370px 寬為了讓標題維持一行，已經把「京」字印章拿掉（使用者 12-21 同意），再加一顆要先量窄螢幕。按鈕加 `data-tool`，拍圖腳本靠它找。
- 日夜與動態的偏好現在不會記住，重新載入就回預設；季節要不要記住、怎麼回到「依今天」，下一班設計。

**優化一輪：手上已有的線索**
- 開箱：開蓋到展卷的連續感，盲評一直只有 2 分（滿分 5）。issue 2 的 P2：雲紋壓住換函箭頭與漆齡標籤、11 個小點太小且不能直接跳區、縮放後地區名與箭頭消失、漆齡自動流動讓人分心。
- 內文：issue 2 的 P1 剩下的：底部捲軸裝飾切到卡片文字、點標籤後來源卡片不在首位、沒有搜尋、重新載入會回到南區。
- 地圖：擠的縮放級地標可能不畫（世界遺產・全京都 375 寬 15 個畫 6 個）、底邊說明文字偶爾被周邊說明框壓到、北區標籤落在區界外沒查。`DECISIONS.md` 原本寫「地圖不再投資」，這次使用者點名，所以重開。
- 以上是舊回報，不是範圍上限也不是必做清單；先用現在的線上版自己走一遍、拍圖，再排輕重。

**界線**
- 使用者否決過：全京都全景當入口、點蓋上地標開不同內容、一處一景繪卷、「四個入口平起平坐」。卷裡的篩選維持 Tab（「我之前刻意作成 TAB 就是省腦力思考」）。
- 視覺檔（`theme.css`、`index.css`、`bunko-ui.css`、`ClusterMap.tsx`、`studies/toji/` 的 `bunko.css`、`study.css`、`backdrop.js`、`ward-art.js`）同時只有一個寫手。
- 這一包的合併與 push 都還沒問，做完給使用者看圖後用一張卡片分兩題問。UIUX 定調派誰照 `CLAUDE.md` 的表，送 Codex 前先查 5 小時窗。

### 最近做完的（都已上線，使用者看過圖後同意）
| 日期 | 做了什麼 | 細節 |
|---|---|---|
| 12-22 | **四季的函**：十一區的盤面依京都當天日期換季（春開花、夏青葉、秋紅葉、冬枯枝與積雪），樹種與枝幹四季不變；`?season=spring` 等可指定。秋天的底版也換了四區（清水中間那棵改成櫻、御所左近櫻與東寺的梅改成帶葉、山科兩棵楓重畫）。浮雕縮小時細枝不再消失（`kyotoReliefCover`） | [ADR 0040](adr/0040-a-ward-may-have-a-relief-atlas-per-season.md)；來源圖與提示詞在 `reliefs/README.md`。重拍靜態圖先拍到 `.shots/` 再搬進 `static/`，直接寫進 `src` 會讓開發伺服器重載、打斷拍圖 |
| 12-22 | README 八張截圖與 OG 圖重拍：冬天的盤、書籤鈕、名所在前的卡片順序 | 工具列按鈕加了 `data-tool`，拍圖腳本改用它找按鈕（書籤鈕加進來後，用「第幾個」會按錯）。腳本照當天季節拍，換季後要重拍才會換景 |
| 12-22 | 卷打開先看到名所，車站與巴士站的卡片排最後；合約拿掉過期的鎖（[ADR 0039](adr/0039-core-data-files-guarded-by-checks.md)）；「一處一景」與全京都全景入口被否決 | README 截圖同日重拍 |
| 12-21 | issue 2 的兩個 P1 上線：收藏行程「栞」（卡片書籤鈕、工具列入口、上下移順序、Google 地圖多站路線、存瀏覽器本機）；卷的清單往下捲收起標題與篩選列、返回鈕寫出去向。已在 issue 2 留言回報 | [ADR 0038](adr/0038-saved-itinerary-local-scope-and-route-url.md)；Neon high 寫、主席審，量具 `.shots/issue2/collapse-check.mjs`（本機） |
| 12-21 | 十份 11 月的規劃文件搬進 `archive/`（檔名加 `2026-12-21-`），引用全部改到新路徑；`AGENTS.md` 開工入口不再點名 `PLAN` | [封存索引](archive/README.md)；盤點由 Helium 做 |
| 12-21 | README 八張截圖與 OG 圖重拍（`scripts/readme-shots.mjs` 現在八張都拍）；落後的文件對齊現況（三語 README、`PRODUCT_STATE.md`、`DEVELOPMENT.md`、`DECISIONS.md`、`AGENT_EXECUTION_PLAN.md`、ADR 索引） | 盤點由 Helium 做、主席抽查 |
| 12-21 | issue 2 的地圖 P0：群聚排不下才合併成合計印，點了放大拆開；標記離錨點不超過 70px | [ADR 0037](adr/0037-crowded-map-clusters-merge-in-screen-space.md) |
| 12-20 | 梨子地的金粉有大小與形狀：細中大三種片，加約四分之一小圓粒 | [研究與結果](plans/2026-12-19-nashiji-grain.md) |
| 12-19 | 金粉依自己的傾角與深度受光，閃光被上面的漆染色（漆膜加厚一倍） | `three-pack.js` 的 `M_CHIP_*`、`M_LAYER_SINK` |
| 12-19 | 第一次展卷不再停約 0.45 秒：載入時先在頁面底下畫一小塊卷面 | `DetailView.tsx` 的 `VolumePaintWarmup`；藏它不能用 `visibility` 或 `opacity:0` |
| 12-19 | 飛出盒子的卷改用文箱自己畫的那一支 | [ADR 0036](adr/0036-the-roll-leaves-the-box-in-its-own-picture.md) |
| 12-19 | 十一區盤面的型全部換成 Nano Banana 3 出圖轉高度與法線 | [ADR 0035](adr/0035-plate-forms-from-generated-relief-maps.md) |

### 使用者對金粉說過的（下一次動盤面先看）
- 很喜歡大片的金粉；加深度後說「看起來舒服多了」，但嫌大小形狀單一、有點平，所以有了 12-20 這版。
- 現在的代價：中等大小的片變少，金色不如之前滿。使用者要「大片再多一點」時，先調小 `M_CELL_B` 出圖給他看。
- 混丸粉圓粒是我們自己的設計，沒有史料根據；初音的地實際用哪種粉沒查到。

### 還沒驗、已知的小毛病
- issue 2「篩選列全黑、暖日不可讀」重現不了，使用者 12-20 決定先關：試過無頭 Chrome 與 Edge、本機 dev、線上版、12-15 部署的 224b7fa、日夜、540×1090、DPR 1 與 1.25，都正常。沒試 Firefox、Safari、手機實機。黑的範圍剛好是套 `mask-image` 的篩選列（箭頭在遮罩外所以還在），再有人回報先問瀏覽器與是不是工具截的圖。重現腳本 `.shots/issue2/repro.mjs`（本機，未提交）。
- 地圖合併後：擠的縮放級地標可能不畫（世界遺產・全京都 375 寬 15 個畫 6 個）；日文說明「など N 組」的語感沒有人看過；底邊的群聚說明文字偶爾仍被周邊說明框壓到。量具 `.shots/issue2/repro.mjs`（旗標 `--size`、`--night`、`--ward`、`--tag`、`--ja`、`--reduced`、`--url`；自己開 9383 埠的無頭 Chrome）。
- 11-16 之後的畫面沒有人在手機實機看過；沒量 Safari、Firefox。新盤面沒有第二家審過圖。
- 左京「大」字偏小、草叢偏小、建築窗格偏碎、西京燈籠與窗板交界有鋸齒：使用者看過後接受，沒要求修。
- 開蓋到展卷的連續感，盲評 R6 仍是 2 分（滿分 5）。試過的做法與評語在封存檔。
- 12-21 文件更新：效能數字（冷編譯、冷快取秒數）沒重測，只標了基準日期。封存的十份規劃裡「只記在那裡、還有效」的內容列在 [封存索引](archive/README.md)，出自 Helium 的盤點，主席沒有逐條複核。
- 四季的函（12-22）：手機只看過 375 寬的模擬畫面，沒有實機；頁面開著跨過換季那天要重新整理才會換。堀川長牆瓦與牆的接縫在預設大小有一排斷續的點，改動前就有。
- 收藏行程與頁首收合（12-21）：沒有人在手機實機看過，沒量 Firefox、Safari。Google 地圖在手機瀏覽器（沒裝 App）只收 3 個中途點，超過 5 站時畫面有一句提示。為了讓首頁標題維持一行，351～370px 寬的手機不再顯示「京」字印章（使用者 12-21 同意）。

## 要使用者回答的
- GitHub [issue 2](https://github.com/Avalon-Ash/Kyoto-Bunko/issues/2) 還開著：剩 P2（換函與縮放），以及 P1 裡這輪沒做的（可分享的狀態網址、搜尋、歲時記連到景點、底部卷軸切字、來源卡片排第一）。使用者 12-22 要的這輪優化會碰到其中幾項（見「下一班要做的」）；做完回來更新這張 issue，剩下的再問。

## 怎麼開工
```powershell
Set-Location C:\Git\Kyoto-Bunko
git fetch --prune; git status -sb; git log --oneline -5
Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue
# 3000 沒有 listener 時才啟動：
npm run dev -- --host 127.0.0.1 --strictPort
```

- 動結構先查 [`adr/`](adr/README.md)；動盤面先讀 skill `makie-painting`。`.claude/`、`.shots/`、`dist/` 不提交。
- 要使用者決定的事一律用卡片問，圖要在同一則回覆看得到。合併與 push 各要同意。
- 只在本機、不要清的東西：出圖原檔 `C:\Git\_asset_staging\kyoto_reliefs\`（只有一份，重烘圖集要用）；實物參考圖 `.shots/ref/`。
- 本機量具：金粉 `.shots/chip-light/`（`pair.sh` 拍兩版、`compile3.mjs` 量編譯、`sweep.mjs` 光掃過）、第一次展卷 `.shots/first-unroll/`、卷的美術 `.shots/volume-art/`。十一區比對用 `scripts/plate-matrix.sh`，拍圖時不可改 `src/`。
- `three-pack.js` 是 CRLF，用 `sed -i` 會弄壞行尾。
- MCP `threejs-devtools` 代理 3000 埠，FFT 也用 3000：試改前先用 `scene_tree` 確認是 Kyoto。

## 其他檔案
[`TODO.md`](TODO.md) 排隊中的事；[`adr/`](adr/README.md) 架構決策；[`DECISIONS.md`](DECISIONS.md) 小決定；[`PRODUCT_STATE.md`](PRODUCT_STATE.md) 產品現況；[`TOOLING.md`](TOOLING.md) 工具與坑；`plans/`、`agent-runs/` 是各輪的開案書與紀錄，裡面的待辦都不算數；[`archive/`](archive/README.md) 不再有效的紀錄。
