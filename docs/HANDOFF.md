# 京都專案交接：現在的狀態與要問使用者的事

更新：2026-12-23。新對話依序讀 `../AGENTS.md`、本檔、[`TODO.md`](TODO.md)。12-12～12-20 各輪的經過與數字在[封存的上一份](archive/2026-12-20-HANDOFF.md)，要查才讀。

## 現在的狀態
- 未合併的分支 `claude/season-button-uiux`：季節按鈕與一輪 UIUX 優化做完、審過，**合併進 `main` 與 push 都還沒問到答案**（見「要使用者回答的」）。最新 commit 用 `git log -3 main origin/main` 查，部署用 `gh run list --workflow deploy.yml --limit 3` 查；push `main` 就會自動部署到 https://avalon-ash.github.io/Kyoto-Bunko/ 。
- 待清：這條分支回 `main` 後，`.claude/worktrees/` 底下 `wf_cc97ebc6*`、`wf_63f35a72*` 的工作樹與同名的 `worktree-wf_*` 分支（本輪幫手的，內容都已合進這條分支）。`wf_f70bb268*` 與 `spot-positions` 是下面三個提案，使用者決定後再拆。先跑 `wt-check`。
- **資料**：733 筆景點。歲時記 12-23 查過：吉田神社節分祭（EV-022）已公告 2027-02-02～04，改成已確認；仍待公告 4 筆（EV-003、032、035、046）。伏見稻荷初午大祭官方只寫「2 月初午の日」，沒有寫出 2027 年日期。吉田神社頁是 Shift_JIS，一般抓取會亂碼。

## 這一輪做了什麼（使用者 2026-12-22：「作季節按鈕讓我可控 UIUX順便優化一輪包含開箱，內文以及京都地圖」）
「開箱＝文箱到展卷、內文＝卷裡的清單與卡片、京都地圖＝卷裡的探索地圖」是主席的解讀。走查找到的問題與證據在 [計畫](plans/2026-12-22-season-and-uiux.md)。

| 部分 | 改了什麼 | 決定 |
|---|---|---|
| 季節 | 盒子左下選今日、春、夏、秋、冬；新盤在背後建好才換；盒子後面飄的東西跟著季節（花瓣、螢火、紅葉、雪）；選擇寫在網址 | [ADR 0041](adr/0041-the-visitor-may-change-the-season.md) |
| 開箱 | 點蓋立刻掀（雙擊仍只放大）；卷從盒裡升到頁首再往下展開；開蓋鈕寫出幾處；區名打開十一區清單 | [ADR 0042](adr/0042-the-volume-is-let-down-like-a-hanging-scroll.md) |
| 上一頁 | 開一卷是一筆瀏覽紀錄；重新載入停在原處；網址可以分享 | [ADR 0043](adr/0043-a-volume-is-one-history-entry.md) |
| 內文 | 蓋上那一處先出，再來世界遺產、經典；拿掉編號與重複區名；假粗體修掉；字級 14px 起；金箔不壓字 | `src/lib/spot-order.ts` |
| 地圖 | 地標釘在實際位置、可以點；分區印一行、留在區界內；清單不擋住點到的地方 | [ADR 0044](adr/0044-landmarks-stay-put-seals-are-one-line.md) |

量測（RTX 4070、正式建置、新舊交錯）：第二次以後的開卷，桌機 1440 從點蓋到可讀 2.31 秒（原本 2.78），最長一格 29ms（原本 42）；手機 375、CPU 降速 4 倍 2.78 秒（原本 3.00），最長一格 258ms（原本 204），各 3 次。開瀏覽器後第一次開卷（電腦閒置、全新設定檔、新舊交錯各 3 次、1440）：從點蓋到可讀 2.39 秒（原本 2.77），最長一格 83ms（原本 50）；中途一度退步到 300ms，原因與防線見 ADR 0042。文字對比最低 5.4:1（日間原本約 3:1）。慢網路（60KB/s、延遲 400ms）換季 8.4 秒，期間一直顯示「正在換成夏…」。審查：四個面向各一位代理找、另一位重現，地圖再修再驗；做法與工具在本機 `.shots/uiux/`（`walk.mjs`、`season.mjs`、`timing.mjs`、`home.mjs`、`probe.mjs`、`pipes.mjs`、`contrast.mjs`）。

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
- 地圖（12-22 改版後）：縮小時地標畫得少，放大才出來；狹長的區在手機上，分區印可能超出區界一點；放大兩次後右京 320 寬、左京 375 與 667 寬各有一處兩個標記稍微重疊；高度 540px 以下的畫面，地圖清單會蓋滿地圖、篩選列收起。日文說明「など N 組」的語感沒有人看過。量具 `.shots/issue2/repro.mjs`（旗標 `--size`、`--night`、`--ward`、`--tag`、`--ja`、`--reduced`、`--url`；自己開 9383 埠的無頭 Chrome）。
- 11-16 之後的畫面沒有人在手機實機看過；沒量 Safari、Firefox。新盤面沒有第二家審過圖。
- 左京「大」字偏小、草叢偏小、建築窗格偏碎、西京燈籠與窗板交界有鋸齒：使用者看過後接受，沒要求修。
- 開蓋到展卷 12-22 改了展開方式（ADR 0042）。12-23 盲評 R7（同一份提示與錨點）：連續感 Neon 2、Carbon 3，和 R6 一樣，**沒有升**；Neon 的理由有幾條和逐格圖不符（說中卷沒離開盒子）。兩位都說紙放下來的中段太快，之後把那段放均勻了，沒有再評。紙的質感 3／3、軸與表紙 2／2（R6 是 3）、可讀 4／4、晝夜 4／4：停下來之後的上下軸太細、看不出是盒裡那卷，是下一次可以做的。對照板 `.shots/uiux/board-r7.png`。
- 減少動態時不畫飄落物，所以那些訪客在東寺的盒子上仍分不出春、夏、秋，只看得到文字「季節・春」。
- WebGL 內容真的遺失時，盒子的位置在無頭 Chrome 會變成空白與破圖示，不是靜態圖；`main` 上本來就這樣，只用模擬遺失試過。
- 直接開啟的卷按「歸、」回首頁後再按瀏覽器的下一頁，標籤卷的返回鈕寫的去處可能不對（少見，沒修）。
- 12-21 文件更新：效能數字（冷編譯、冷快取秒數）沒重測，只標了基準日期。封存的十份規劃裡「只記在那裡、還有效」的內容列在 [封存索引](archive/README.md)，出自 Helium 的盤點，主席沒有逐條複核。
- 四季的函（12-22）：手機只看過 375 寬的模擬畫面，沒有實機；頁面開著跨過換季那天要重新整理才會換。東寺等以松為主的盤，春夏秋幾乎一樣，靠盒子後面的飄落物分辨（12-22）。堀川長牆瓦與牆的接縫在預設大小有一排斷續的點，改動前就有。
- 收藏行程與頁首收合（12-21）：沒有人在手機實機看過，沒量 Firefox、Safari。Google 地圖在手機瀏覽器（沒裝 App）只收 3 個中途點，超過 5 站時畫面有一句提示。為了讓首頁標題維持一行，351～370px 寬的手機不再顯示「京」字印章（使用者 12-21 同意）。

## 要使用者回答的
- **合併 `claude/season-button-uiux` 進 `main`、push（會自動部署）**：同一張卡片分兩題。這條分支也帶著吉田神社節分祭的日期（EV-022）與重拍的 README、OG 圖。
- **主席自己決定、使用者還沒點頭的方向**（要收回哪些，和合併一起問）：
  - 盒子後面的飄落物跟著季節：花瓣、螢火、紅葉、雪。
  - 點蓋當下就掀，雙擊時蓋子會先微微抬起再放回去放大。
  - 展卷改成升到頁首再往下放，取代使用者 12-15 留下的節奏。
  - 選的季節寫在網址，重新載入還在。
  - 要告訴使用者的代價：手機地圖一打開時地標變少（右京只剩常照皇寺有名字），放大才出來；分區印在擠的時候可以超過 ADR 0037 的 70px 上限（ADR 0044）。
- **三個提案要不要收**（12-23 做好可操作的試作，各在自己的分支，從 `claude/season-button-uiux` 切出、沒有合併；截圖在本機 `.shots/proposals/`）：
  - `claude/proposal-almanac-links`：歲時記的場地可以點，翻開那一區的卷、那個地點的卡排第一，歸來回到同一筆活動。只寫到「某某區」的場地維持文字。評審逐一點過 30 個地點，沒有必須先修的錯。
  - `claude/proposal-search`：御秘帖分頁最上方可以用名稱找地點，中日文、新舊字、咖啡／珈琲都通，結果開那一區的卷並排第一。注音組字中不搜尋。代價：首頁盒子那一頁看不出有搜尋。
  - `claude/spot-positions`：85 處寺社補上查證過的位置，地圖放大後看得到更多；查法、沒收的原因與逐筆來源在該分支的 `docs/plans/2026-12-23-spot-positions.md`。設施、自然景點、車站要上地圖得先有各自的圖示。
  - 前兩個都收時，`src/hooks/useKyotoEngine.ts` 有一處衝突要解（兩邊各加了一個紀錄欄位）；收下的要在 ADR 0043 補一筆。沒試過實機輸入法。
- GitHub [issue 2](https://github.com/Avalon-Ash/Kyoto-Bunko/issues/2) 還開著。這一輪做掉的：可分享的網址、重新載入停在原處、底部捲軸切字、來源卡片排第一、直接跳區、標籤被雲紋壓住。搜尋與歲時記連到景點是上面兩個提案。沒做的：縮放後區名與箭頭消失、漆齡自動流動。上線後要不要去 issue 留言先問（對外發布）。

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
