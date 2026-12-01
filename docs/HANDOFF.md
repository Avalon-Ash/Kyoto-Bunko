# 京都專案交接入口

更新：2026-12-01。這是**唯一的目前狀態入口**；各輪細節在 `agent-runs/`，舊狀態以 Git 歷史為準，不在文件頂端堆疊「最新狀態」。新對話依序讀 `../AGENTS.md`、本檔（**先看 §4**）、[`plans/2026-11-24-chain-3.md`](plans/2026-11-24-chain-3.md)（目前的開案書：第三條鏈與待辦）。[`plans/2026-11-24-chain-2.md`](plans/2026-11-24-chain-2.md) 是第二條鏈的紀錄，[`plans/2026-11-22-health-and-backlog.md`](plans/2026-11-22-health-and-backlog.md) 是體檢與第一條鏈的紀錄。架構決策在 [`adr/`](adr/README.md)，動結構前先查。蒔繪盤的畫法在 skill `makie-painting`（§4.4）。

## 1. Git 狀態

| 項目 | 狀態 |
|---|---|
| 主線 | `main` 與 `origin/main` 同步；實際位置以 `git log -1 main` 為準。11/18–11/20 上線的：全庫事實查核（792 → 734 筆，`56fc135`）、材質表解耦第 0–4c 步（ADR 0016、0017）、第一次載入先非同步編譯（ADR 0018）、地著色器冷編譯減半（ADR 0019）、換函不再卡（ADR 0020）。11/22 的 `b61314c` 只改合約文件 |
| 工作分支 | 本機與遠端平常只有 `main`；工作分支合併後就刪。現況以 `git branch -a` 為準，這一列不逐次改 |
| 子代理工作樹 | 目前沒有（`git worktree list` 只有主資料夾）。要用時由主代理建在 `C:\Git\_wt_kyoto_<topic>`（`git worktree add`）並負責刪除；`node_modules` 用 junction 連到主資料夾（`cmd /c mklink /J`），**刪工作樹前先 `cmd /c rmdir` 拿掉 junction**，否則會刪到主資料夾的 `node_modules`。舊工作樹 `_wt_kyoto_doha` 已拆，截圖與派工紀錄在 `.shots/_archive_wt_kyoto_doha/` |
| 遠端與部署 | GitHub repo `Avalon-Ash/Kyoto-Bunko`；GitHub Pages（`https://avalon-ash.github.io/Kyoto-Bunko/`）由 `.github/workflows/deploy.yml` 在 push `main` 時自動部署。部署結果用 `gh run list --workflow deploy.yml --limit 3` 查。`b61314c` 的 push 那次因 GitHub 取不到 artifact 失敗，同一個 commit 重跑成功（2026-11-22）。11/23 15:08 起連續三次（`6ef5f01`、`fd0afad` 與它的重跑）同樣失敗：lint、測試、build、上傳都過，是同一個 job 裡 `deploy-pages` 查不到剛上傳的 artifact（[actions/deploy-pages#451](https://github.com/actions/deploy-pages/issues/451)，11/22 起多個 repo 回報）。11/24 把 build 與 deploy 拆成兩個 job（GitHub 範本的寫法，`4947da0`），第一次就部署成功 |
| 參考資源 | ThreeRT 原始碼與參考圖在 `C:\Git\_ext`（不在本 repo）；用法見 `MAKIE_THREERT_REFERENCE.md` |
| 不提交 | `.claude/`、`.shots/`、`dist/`、`node_modules/`、驗收截圖與日誌 |

```powershell
Set-Location C:\Git\Kyoto-Bunko
git fetch --prune; git status -sb; git log --oneline -5
Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue
# 3000 沒有 listener 時才啟動：
npm run dev -- --host 127.0.0.1 --strictPort
```

預覽：首頁 `/`，獨立文箱展示 `/toji-study/index.html`。截圖：`node scripts/plate-shot.mjs <outDir> <job…>`（用法在檔頭；dev server 必須在 127.0.0.1:3000）。

## 2. 目前產品狀態（`main`，已上線）

| 範圍 | 狀態 |
|---|---|
| 資料 | **733 筆**，`validate_data.js --strict` ERROR 0／WARN 0。全庫每一類都事實查核過一輪（食處 11/16；商店、ACG、寺社、自然、近代設施、交通 11/17–18），退役與改區的來源在 `agent-runs/2026-11-16-r9*.md` 與 `2026-11-17-*audit*.md`。「營業中」的依據是 Tabelog 英文版沒有閉店類標示，不是現場確認。未結的個別項目在開案書 §3 B6、B7 |
| 首頁文庫 | 十一區文箱，每區一面蒔繪盤；單指盒面移光，長拖換函，雙指捏合／滾輪／快捷鍵放大（上限 3 倍），點蓋／Enter／空白鍵開蓋直入 `DetailView`；月光預設、閒置移光 |
| 蒔繪盤 | **只有 three.js 一條管線**（`plate/three-renderer.js`＋`three-pack.js`）。舊的自寫 WebGL2 管線、2.5D 浮雕與 `?three=0` 已刪。狐、鳳凰、鶯、銀沙灘與向月台、石垣都是 three 網格，沒有平塗佔位。岩面是菱形切金（受光大而密、背光小而疏），銀岩是銀。地有疏密場（靠近物較密）。土坡、高台、庭的面是刑部梨子地（不規則的大金片，沒有格子），切金只在稜邊成群；上京南庭與左京銀沙灘是銀的平目地。九區有依附小景（`plate/<區>.js` 裡帶 `on` 欄位的部件）。**銀的分工**（2026-11-16 對照德川美術館「初音蒔絵文台・硯箱（部分）」照片）：葉是金的樹，幹與枝是銀（背光氧化銀灰、受光淡銀、上面是切銀）；開銀花的櫻保留金幹；霞帶的金裡躺著細長的灰銀條。**作舊**：總開關 `?age=0..1`（預設 .85，0 是全新）；地是深棕橙的梨子地、圖的金比地淡、岩與樹幹的陰面是硫化銀的暖深灰；部件腳邊只有光影（環境光遮蔽與投影），沒有畫上去的汙；粉的疏密過渡加強；銀、切銀、平文銀（砂、狐、花、腳印）保持淡；平嵌小物依輪廓裁切，邊界只留 0.5 單位（`reach: .5`），否則旁邊會多一圈材質；紅珊瑚（`MAT.coral`）用在楓葉、梅心、「大」字。屋面是金粉、貼金只在小部分並透出木紋；丘與台地全部拆掉，十一區用 `plate/doha.js` 的遠山（`mountain()`）、岸（`banks()`）、洲浜（`tongues()`）與霞，輪廓逐片手寫在各區 `<區>.js`；地是最深的一層（亮度約 28–38）、濃梨子地中間（48–58）、平金與線最亮（60–85），`PLATE_TONE=1` 可分層量；包漿預設開（`?coat=0` 可關）；岩是 `crag-mesh.js` 的尖岩簇。**11/17 的修整**（都已上線）：岸與洲浜改成研出、遠山沿稜線淡出、霞改成金粉、岸與山面的金粉會閃、盒內的紙、岩的表面與稜面、漆經年變透與年代演示（漆齡用漢數字），紀錄在 [`plans/2026-11-17-finish.md`](plans/2026-11-17-finish.md) §8–§15 |
| 材質 | 材質的性質與配方只在 `plate/mat.js` 的 `MAT_LOOK` 一張表（ADR 0017、0016）：地著色器讀表、不比材質編號；renderer 不比名字；測試的範圍圍欄會擋。經過在 [`plans/2026-11-18-material-table.md`](plans/2026-11-18-material-table.md) §8 |
| 第一次載入 | 第一塊盤先非同步編譯整個場景，期間顯示該區的降級圖（ADR 0018）。地著色器冷編譯 5.0–5.2 秒、冷快取到實景 8.1–9.7 秒（桌機 D3D，材質表提案 §8.17；ADR 0019）。著色器進快取之後不受影響 |
| 換函 | 鄰盒的預覽只畫背景已預建並編譯完的區，沒好就淡出淡入（ADR 0020）；量測在 [`plans/2026-11-20-next.md`](plans/2026-11-20-next.md) N5 |
| 降級 | 沒有 WebGL2、three 載入或啟動失敗、context 遺失、或網址加 `?plate=static` 時，顯示預渲染的靜態圖（`plate/static/` 22 張 webp，十一區 × 日夜），換函與開蓋照常，盒面不動。**盤面有改動就要重拍**：`node scripts/plate-fallback-shots.mjs`（dev server 在 3000） |
| 全站 UI | 手機優先、深色預設；暖日／月光、語系、減少動態全站共用（色票唯一來源 `src/theme.css`）。卡片有傾斜與柔光（觸控只有按壓回饋）、篩選後新卡片淡入；30 張以上的列表分批渲染（`src/lib/batch-render.ts`） |
| 背景 | すやり霞＋和紙＋金箔／銀塵、障子格光與卓面光澤（`backdrop.js`）；十一區各自的紋樣與一行短句（`ward-art.js`，「地標＋該區另一個重點」） |
| 地圖 | 卷內地圖是 Leaflet＋OSM 官方圖磚（ADR 0006）。使用者 2026-11-22：維持現狀、不再投資 |
| 歲時記 | 只有[計畫](SEASONAL_PLAN.md)；首頁入口已移除。使用者 2026-11-22：擱到體質與畫面收完 |
| 文箱架構 | `study.js`（`mountBunko`：手勢、移光、縮放、換函、開蓋）、`renderer.js`（選 three 或靜態圖）、`plate/three-renderer.js`＋`three-pack.js`、`plate/static-plate.js`、`plate/parts.js`＋`vocab.js`＋`mat.js`＋`<區>.js`（構圖資料）、`plate/creature-mesh.js`／`crag-mesh.js`／`architecture-mesh.js` 等（網格）、`backdrop.js`＋`ward-art.js`（背景） |

## 3. 最近一次驗收

**2026-11-29（分支 `claude/burn-1129`，`f780730` 之後）**：lint exit 0（ADR 28 份）；`validate_data.js --strict` ERROR 0／WARN 0，734 筆；`npm test` 186／186＋94／94；build 過（`three-renderer` 810.37 kB，gzip 233.04）；smoke 三種（three、`plate=shaderfail`、`plate=static`）都過；`plate-parts-hash --check` 11／11（新基準）；`plate-clip` findings 0。截圖用無頭 Chrome（這輪是 AMD 內顯，只看畫面不量時間）。日誌在 `.shots/burn/checks.log`。

以下是 2026-11-24 上午（分支 `claude/chain3-1124`，第三條鏈）的紀錄：

| 檢查 | 結果 |
|---|---|
| `npm run lint` | exit 0（`tsc --noEmit`、JS 的 JSDoc 型別檢查、ESLint、ADR 22 份） |
| `npx --no-install tsx validate_data.js --strict` | ERROR 0、WARN 0，734 筆 |
| `npm test` | `scripts/*.test.mjs` 164／164、`src/lib/*.test.ts` 29／29（`npm test` 失敗時完整輸出存到 `.shots/test-fail/`） |
| `npm run build` | exit 0；`three-renderer` 807.78 kB（gzip 230.96）、`main` 362.58 kB（gzip 117.49）、`ClusterMap` 205.95 kB（gzip 61.44）；`dist` 沒有 `probe-*.js` |
| `npm run smoke` | 一般：three.js 畫出、console 無錯；`node scripts/smoke.mjs --allow-static --query=plate=shaderfail`：著色器失敗時退回降級圖（ADR 0022） |
| 部件雜湊、穿插 | `plate-parts-hash --check` 11／11（基準在 P4 之後重寫：南、左京、上京、山科）；`plate-clip` findings 0 |
| 像素證明 | P1–P3 沒改到靜止畫面（第三條鏈開案書 §8.1；改前要拍兩次以上，`src` 切回改前重拍才分得出是哪一邊在跳）；拍圖每輪自己會在 1–5 個像素上跳 1 級 |
| 終審 | Fable 5.2（API 點數 $1.07）：可以合併；應修 1 條已修，提問 4 條都查了（開案書 §8.2） |

以上是主代理 11/24 上午在主資料夾跑的（`claude/chain3-1124`；終審後的修正只重跑 lint、test、兩種 smoke）。11/22 那天沒有拍圖；最近一次蓋面矩陣是 11/20 的 `plate-matrix.sh`（25 張 0 差異，[`plans/2026-11-20-next.md`](plans/2026-11-20-next.md)）。穿插檢查用 `node scripts/plate-clip.mjs <out.json>`，上次跑是 11/23 的長鏈整合（`c19e02f`，findings 0）。

**沒人驗過的**：11/16 之後上線的畫面與效能，沒有人在手機實機上看過或量過；所有截圖與量測都是這台機器的無頭 Chrome（桌機 GPU）。使用者 2026-11-22 決定不看實機、畫面由主代理全權決定（§4.1）；所以報告裡不要寫「實機看過」。

## 4. 下一步

### 4.1 現在停在哪裡（2026-11-22）

使用者要主代理做專案體檢、列積壓工作、排計畫，成果是 [`plans/2026-11-22-health-and-backlog.md`](plans/2026-11-22-health-and-backlog.md)。使用者在對話裡定了四件事（開案書 §5）：

1. **先做工程體質**（文件、靜態檢查、解耦、載入），畫面排在後面。
2. **實機不看了，畫面由主代理全權決定**：岩新版、屋面顏色、貼金範圍、金片粒徑、青金與金山的差距、霞、漆變透的幅度、盒繩的光澤下限，由主代理看桌機與 375 px 截圖自己定，做完告知結果。
3. **地圖維持現狀、不再投資**：T4.3（個別景點地圖）與 MapLibre 從待辦移除；要拔掉另外開案（會取代 ADR 0006）。
4. **歲時記擱到體質與畫面收完**。

之後使用者要求把工作排成一條長鏈、對齊一次、做完才合回主線（開案書 §8；回主線前分支自由開，技術上的取捨由主代理定）。使用者事先同意了：全鏈 A–E、解耦提案 (a)(b)、新增 ESLint、刪 `.shots` 舊批次、驗收過就合併 `main` 並 push。

**長鏈做到哪裡**（已全部合併 `main` 並部署，2026-11-23；細節在開案書 §9）：階段 A（工程體質）完成：JavaScript 型別檢查與 ESLint 接進 `npm run lint`（ADR 0021）、區的順序與拍圖腳本環境只定義一處、`study.js` 的係數命名、測試拆成行為與圍欄、冒煙測試 `npm run smoke`、依賴補丁版。11/23 晚由 Opus 主席接手（Fable 週額度用完）：階段 B 完成，只量不改，數字在開案書 §9.10，量測腳本是 `scripts/perf-home.mjs`。階段 C 的資料未結項完成（`817dfc2` 與後續修正；報告 `agent-runs/2026-11-23-data-open-items.md`），門面做了 meta description 與 favicon；OG 圖與 README 的八張截圖（都是 11/13 舊管線）等階段 D 做完再拍。lib 測試 27 個、README 與 `DEVELOPMENT.md` 的修正也進了整合分支。階段 D：八項逐項決定，只改了「岩」：九區 17 顆舊圓岩換成伏見、中京的尖岩簇，其餘七項不改，理由在開案書 §9.11–§9.12。README 的八張圖與 OG 圖已重拍（§9.13）。階段 E：Fable 終審（API 點數）結論「可以合併」，應修的已修（§9.14）。**全部完成**：合併 `main`、push、部署成功，工作分支已刪；`.shots` 只刪了沒被任何文件、skill、記憶或程式引用的 19 項（約 139 MB），被引用的舊批次都留著。**11/23 晚的收尾**（開案書 §9.15）：使用者要 NK-084、NK-085 重查一輪、不合規範就拿掉；重查時 Tabelog 沒有出現安全驗證，兩頁都開得到原文、沒有閉店標示，內容與現有資料相符，兩筆保留。使用者同意刪沒人用的程式：`rock()`／`rock-mesh.js`（連同只有它讀的 `ROCK_LOOK`）與 `MAKIE_LANDMARKS` 的 `title`／`shape` 已刪。**下一步**：積壓已收成一張總表，第二條長鏈（F 體質、G 資料、H 穩健、I 畫面、J 收尾）排在 [`plans/2026-11-24-chain-2.md`](plans/2026-11-24-chain-2.md)；開跑前的十個問題使用者 11/24 已回答（該檔 §5.1），可以開跑。

**第二條長鏈（2026-11-24）**：使用者 11/24 凌晨說「長鏈開跑」，睡前說「還有長鏈可跑就安排，有問題問顧問」。F 體質（拍圖腳本步數一處、`feel.js`、`ward-keys.ts`、刪 `muraSilver`、測試失敗存檔、建置套件搬 dev）、G 資料（安祥寺、真如堂加國寶與座標）、H1 著色器失敗退回降級圖（ADR 0022，Codex 實作）、I 畫面（鳳凰頭、草葦加寬、霞避盒重算、部件跟著年代、**年代拖桿**、九區岩重畫）都做完，Fable 終審可以合併。沒做的（V6 盒內色紙、金草對比、README 重拍等）在開案書 §8.3 的積壓。**下一步（主席建議，使用者 11/24 還沒回答）**：第三條鏈做 V6 盒內色紙、金草對比（要換材質）、README 八張與 OG 圖重拍、終審小事（開案書 §8.3）；兩個解耦提案（相機眼睛位置 7 處、`HATSUNE_YEARS` 兩種意思）開跑前一起問。12/1 起做 D1 三家店複查。`C:\Git\_wt_kyoto_h1` 是被行程佔住的空資料夾，重開機後可刪（11/24 上午再試仍被佔住）。

**第三條鏈（2026-11-24 上午開案）**：開案書 [`plans/2026-11-24-chain-3.md`](plans/2026-11-24-chain-3.md)。V6 盒內色紙核對後結案（早已是料紙）。段一是短鏈：相機位置與 `HATSUNE_YEARS` 兩個解耦、終審小事（派 Neon）、金草換材質、FS-018 再查、README／OG 重拍；段二歲時記使用者 11/24 選繼續擱置。開跑前的問題使用者 11/24 上午已回答（該檔 §5.1）。**段一做完**（同日上午，開案書 §8）：P1 相機位置、P2 年數拆名、P3 終審小事（主席自己做，沒派 Neon）、P4 金草改平文金片、P6 降級圖四區與 README／OG 重拍；Fable 終審可以合併。FS-018 又遇到 Cloudflare，仍未確認。積壓在開案書 §8.3。終審問到的「context 復原後停在佔位圖」查清楚不是缺陷：瀏覽器面板沒顯示時暫停了畫格回呼（開案書 §8.4）。同日下午：年代控制改成右下角的年代面板，自動與自訂並存（開案書 §8.5）。Claude 週總量只剩 29%，段一的停損線在該檔 §1。

**11/25 積壓對帳**（開案書 §9）：U6 結案；歲時記解除擱置，範圍已定，開案書是 [`plans/2026-11-25-seasonal.md`](plans/2026-11-25-seasonal.md)（Fable 經 API 寫成，§7 的問題還沒問使用者）；FS-018 用 Chrome 擴充開 Tabelog 查核通過，改 `T_FOOD`；K11、K14、K16、L3 交 Codex 評估，結論在開案書 §9.2；使用者「按建議處理」：K11、K14 不做，K16 第一階（audit fix）與 L3 第一階（`perf-home --taps --gpu` 量按鍵延遲：溫快取 p95 過 200 ms 門檻）做完（§9.3）。

**歲時記上線（2026-11-25）**：首頁第四個模式，2027 年十一區＋大津 51 項，全年／四季／日期區間查詢。開案書 [`plans/2026-11-25-seasonal.md`](plans/2026-11-25-seasonal.md)（§10 使用者的決定、§11 執行紀錄與積壓），ADR 0023、0024，錄入規範在 `DEVELOPMENT.md` §6（資料錄入規範下）。實作大多外派（Codex、Gemini Neon），Fable 經 API 開案與終審。**每年要做**：各寺社公告後把待公告改成已確認、換年新增 `occurrences/<年>.ts`（`CATALOG_YEAR` 的換年規則還沒改，見 §11 積壓）。

**11/25 傍晚的積壓輪**（第三條鏈開案書 §9.4–§9.6）：積壓收成一張總表，使用者答了四題。歲時記：顯示年度＝東京今天的西元年（補新年度另開一單）、卡片顯示描述與主辦者、`npm run audit:events`（**每次開京都工作階段先跑**，查 90 天內要辦仍待公告的）、日期改成連續日子一段的標籤。L3 第二階：首盤分步建造（ADR 0025），按鍵最長 1.0–1.3 秒 → 224 ms，目標 200 ms 沒達到（南區構圖單步，積壓 L3c）。

**11/25 晚的下一階段**（開案書 §9.7–§9.8，分支 `claude/next-1125`）：L3c 先量再建議：正式建置下盤開始建造前就有 360–420 ms 的啟動長任務，只切構圖到不了 200 ms；主席建議不做、L3 結案（要達標得另開「首頁啟動」的案），**待使用者確認**。做了四小包：`audit:events` 多列「慣例月份已過仍待公告」、`bake.js` 切片計時器收成一處（像素不變）、換函同步建造失敗改走降級圖（實測過；ADR 0026 取代 0025）、`perf-home` 換函列記 `prefetched`。剩下有日期的：D1 三家店 12/1 起；草的葉片形狀等 11/29 Fable 重設。

**11/26 的 L3d 首頁啟動**（開案書 [`plans/2026-11-26-boot.md`](plans/2026-11-26-boot.md)，Fable 經 API 開案與終審；ADR 0027 取代 0026）：使用者「fable開案終審可以用api，繼續」。渲染器啟動分步、構圖改成步驟清單（`compose.js`，十一區）、每一次建造都依 `ward-build.js` 的 `TASK_SLICE_MS` 切細、預建依 idle deadline。同一時段對照（正式建置、溫快取、CPU×4）：首次繪製之後最長任務 290–295 → 128–131 ms，載入期間按鍵最長 160–216 → 128–152 ms（門檻 200）。P4（第一次編譯分攤）延後：慢機日約 130 ms 的任務會超過門檻。`C:\Git\_wt_kyoto_h1` 使用者 11/26 已刪。已合併並 push（`32d50a4`）。

**11/26 晚的積壓對帳**（第三條鏈開案書 §9.9）：使用者定了 L3 全部結案（L3c、L3d、P4）；這一輪只做 C1 草的葉片形狀（Opus 主席，需要時問 Fable 顧問），驗收過就合併 `main`、push 另問。分支 `claude/grass-1126`。C1 做完（開案書 §9.10）：原因是葉形本身（根距不到 1 單位，四片疊成一團），不是貼圖解析度；葉形收成 `vocab.js` 的 `BLADE` 表，草與葦各一列。

**K1「房間收成同一個來源」開案（2026-11-27）**：來源是 `C:\Git\_art_study\kyoto-bunko.md`（Fable 的美術研究提案；使用者 11/27「Kyoto 的解耦我同意」）。開案書 [`plans/2026-11-28-room.md`](plans/2026-11-28-room.md)（Fable 經 API）。已證實：材質表的 `envMapIntensity` 沒有作用（three 0.186.1 在材質沒有自己的 `envMap` 時用 `scene.environmentIntensity`）。實作使用者 11/28 開工，主席 Opus 做，開工前先看開案書 §9 的使用者回答。

**K1 實作（2026-11-27～28）**：K0 實測確認 `material.envMapIntensity` 無效後，A 包將房間正本收進 `plate/room.js`、S 包建量測腳本、B＋C 包改由 `room-env.js` 用與蓋面同一份 `roomLightGlsl` 公式畫球面環境貼圖，加上 `uRoomTint` 日夜色調與每材質 `uRoomGain` 接縫（K0b 採 (b)，欄位改名 `roomGain`），並把窗只留在環境裡、刪除 `kyotoWin` 與真塗窗瓣。工作在分支 `claude/room-1128`（A 包 `c995a35`／標籤 `k1-a`、S 包 `036e624`、B＋C 包 `545166c`、降級圖 `f22657a`），22 張降級圖已重拍。蓋面對 A 包在日夜、lightoff、mobile、`?coat=0`、`?matSwap` 合計 58 張皆為 0 差異，例行檢查與三種冒煙全過，新開 ADR 0028。使用者 2026-11-28 驗收（金的明暗起伏 1.08–1.23 倍，未到開案書 1.15 的起始門檻，照「高於改前」收），ADR 0028 改為採用，同日合併 `main`；待辦還有金堂窗格與底板閃爍（`claude/flicker-1128`）、README／OG 圖是否重拍、`ROOM.direct` 光色統一（Q2）與 K2 障子格。房間量測跑 `bash scripts/plate-room-shots.sh <dir>` 與 `node scripts/plate-room-stats.mjs stats|check|lid-diff|daynight`，完整數字見 [`plans/2026-11-28-room.md`](plans/2026-11-28-room.md) §11。

**11/29 額度消耗輪**（紀錄 [`plans/2026-11-29-burn.md`](plans/2026-11-29-burn.md)，分支 `claude/burn-1129`）：Claude 週額度 11/29 21:00 作廢，使用者要先在 Kyoto 用掉（只到重設為止；之後回到 11/28「Claude 留給戰旗、Kyoto 實作外派」）。金堂窗格與底板閃爍修好（Codex 的牆面襯底＋主席把頂點格式具名），parts-hash 基準與 22 張降級圖重產，README 五張與 OG 重拍（拍圖腳本 `scripts/readme-shots.mjs`、`.py` 已提交）。開盒圖審過沒有缺陷；蓋面不改（亮斑是手燈的移光碎閃，不是房間光；要連續亮帶得把手燈改成面光源，另案）。歲時記 21 筆待公告重查沒有公告。耦合體檢提案 [`plans/2026-11-29-coupling-audit.md`](plans/2026-11-29-coupling-audit.md)：#1–#3 使用者 11/29 01:10 要做，已在分支 `claude/lid-1129` 做完（`lid.js`、ADR 0029，蓋面像素不變、Codex 終審的應修已修），11/29 使用者同意後合併並 push（`936ace6`，部署 run 46226610878 成功）；#4–#8、#10–#14 使用者 11/30 要做，已在分支 `claude/coupling-small-1130` 做完（實作 Codex、主席審查與補 #8；36 張逐像素相同、全套檢查過，紀錄在提案書 §7），11/30 合併並 push（`bdbdf07`，部署成功）。#9 在分支 `claude/cards-1130` 修好（`e850865`，740 px 第一批 12→24，提案書 §8），12/1 合併並 push（`d66de63`）；P1 併進 Q2、P2 另開案（使用者 11/30 決定）。

**12/1 積壓輪**（紀錄 [`agent-runs/2026-12-01-backlog.md`](agent-runs/2026-12-01-backlog.md)，分支 `claude/backlog-1201`）：使用者以卡片答了 12 項。HY-065 八咫退役（Tabelog 仍當面臨時休業）、NK-111 店名與描述照 Tabelog 修、NK-120 保留；歲時記 5 項仍未公告、查核日改 12/1；4 處既有耦合修完（畫面、頂點、著色器字串都不變）；makie-painting 規則對照公開資料查證過；手機實機（U1）與 L5 的手機部分算靜默通過結案；Q2＋P1、P2、L2、V9、K16、H2、K10、K11、K14 維持擱置。B10 三項停在診斷、畫面沒改，使用者 12/1 決定寫開案書下週做（[`plans/2026-12-01-b10.md`](plans/2026-12-01-b10.md)）：鳳凰的頭與喙壓在右翼上（要重畫頭的姿勢）、細草是金片放在金色的岸上（要換銀或新增青金薄片）、圖案的亮度中位數白天夜間都比濃梨子地低（夜間 8 區低於 50，要動光或材質亮度，碰到 Q2）。

誰做什麼：照全域合約「跨模型派工」（Fable 預算、動手原則）與目前開案書（`plans/2026-11-24-chain-2.md`）§1 的額度表、§3 的執行者欄；每包開工前用 `quota` skill 重查額度。定調類的視覺由主代理自己做，可拆且有目標圖或數字驗收的才派子代理。

### 4.2 下一個工作階段照這樣開始

1. 讀 `AGENTS.md`、本檔、開案書；專案記憶會自動載入。
2. `git fetch --prune; git status -sb; git branch -a`，確認從最新的 `main` 開工作分支。
3. 跑 `npm run audit:events`（歲時記稽核）：90 天內要辦、仍待公告的，照 `DEVELOPMENT.md` §6 查官方公告後更新（使用者 11/25 定的複查方式）。
4. 查額度（`quota` skill），照目前開案書 §3 選下一包與執行者。
5. 要動結構先查 [`adr/`](adr/README.md)；要動盤面先讀 skill `makie-painting`，並看參考圖與現況圖（都在本機 `.shots/`，不在 repo；雲端工作階段看不到）：`.shots/ref/`（初音、千代姬等實物照）、`.shots/polish/FINAL-day.png`、`FINAL-night.png`。
6. 合併 `main`、push 分開問使用者；解耦提案（P3）、刪 `.shots` 也要問。

### 4.3 做完的批次（只供回溯，不是待辦）

| 期間 | 內容 | 紀錄 |
|---|---|---|
| 11/16 | 蒔繪盤收尾、UI、資料（R0–R10） | [`plans/2026-11-16-roadmap.md`](plans/2026-11-16-roadmap.md) |
| 11/17 | 盤面修整 P1–P5、盒內、岩、漆經年變透 | [`plans/2026-11-17-finish.md`](plans/2026-11-17-finish.md) |
| 11/17–18 | 全庫事實查核、資料線交接 | [`plans/2026-11-18-data-next.md`](plans/2026-11-18-data-next.md) |
| 11/18–20 | 材質表解耦、冷編譯 | [`plans/2026-11-18-material-table.md`](plans/2026-11-18-material-table.md) |
| 11/20 | 冷編譯減半、換函卡頓、ADR 回填 | [`plans/2026-11-20-next.md`](plans/2026-11-20-next.md)、[`agent-runs/2026-11-20-adr-backfill-report.md`](agent-runs/2026-11-20-adr-backfill-report.md) |

### 4.4 使用者定的設計規則

規則只在一處維護：skill `~/.claude/skills/makie-painting/`（`SKILL.md` 的 R1–R18；做法與原話在同資料夾的參考檔，2026-11-18 寫成，使用者還沒看過）。原話的證據在專案記憶。repo 裡有一份備份 [`skills/makie-painting/`](skills/makie-painting/BACKUP.md)（以 skill 為準，skill 改了要重新複製，做法寫在該資料夾的 `BACKUP.md`）。外部代理讀不到 skill，派工時把用得到的段落貼進派工單。以下只記這個 repo 的狀態：

- **岩**：使用者 2026-11-17 解除「先不動」。主代理改了表面（切金成群、露出岩身）與形（扇區成平面、稜線相接），見 `plans/2026-11-17-finish.md` §14。還沒做的是逐顆寫輪廓與峰（立面的岩）。
- **屋面顏色、貼金範圍、金片粒徑**：原本等使用者意見；2026-11-22 起由主代理決定（§4.1），改或不改都寫下理由。
- **加材質、動著色器**：照 §4.5 與 ADR 0017、0019；不要再加比材質編號或名字的分支。

### 4.5 工具與踩過的坑

- 拍圖：`node scripts/plate-shot.mjs <outDir> <job…>`，job＝`name:steps:theme:WxH:zoom:fx,fy`。步數：南 0、右京 1、西京 2、山科 3、伏見 4、北 5、上京 6、下京 -1、東山 -2、中京 -3、左京 -4。環境變數：`PLATE_TONE=1`（分層調子）、`PLATE_KIRI=1`（切金佔比）、`PLATE_CPU=4`、`PLATE_LIGHT=fx,fy`（把游標光移開）、`PLATE_SHOT_QUERY='?coat=0'`。dev server 在 127.0.0.1:3000、無頭 Chrome 用 9377。
- 房間量測：`PLATE_MASK=gold,silver,parts,room` 搭配 `scripts/plate-shot.mjs` 拍出各組洋紅遮罩（批次用 `bash scripts/plate-room-shots.sh <dir>`），再跑 `node scripts/plate-room-stats.mjs stats <dir> | check <baseDir> <dir> | lid-diff <dirA> <dirB> | daynight <dir>` 量金銀亮度分佈、驗蓋面差異與日夜色比。
- 逐像素比蓋面要用 `lid-diff`（部件邊緣是半透明的，洋紅遮罩外擴 2 px 不夠）。
- 量測：`node scripts/plate-doha-measure.mjs <區…>`（佔比、留白、直線）、`plate-doha-similar.mjs`（形的相似度）、`plate-clip.mjs <out.json>`（穿插）。降級圖：`node scripts/plate-fallback-shots.mjs`（22 張；只改了幾區就把其餘 `git checkout` 還原）。
- **冒煙測試**：`npm run smoke`（首頁 → 換函 → 開蓋進卷 → 返回，console 無錯；約 5 秒；要 dev server 與 GPU，不在 `npm test` 裡）。改了文箱或首頁的流程就跑一次。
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

### 4.6 待辦

**待辦只在開案書維護**：[`plans/2026-11-24-chain-3.md`](plans/2026-11-24-chain-3.md) §3（包與順序）、§4（擱置與有日期的）、§9.4（11/25 的積壓總表）、§9.6（之後新增的積壓）；積壓的編號沿用 [`plans/2026-11-24-chain-2.md`](plans/2026-11-24-chain-2.md) §2。舊開案書（roadmap、finish、data-next、next、health-and-backlog）裡的待辦都已收進去，不再當待辦來源。這裡只留開案書各列會用到的細節：

- **資料（B6、B7）**：三家店 12/1 複查完：HY-065 退役、NK-111 修名與描述、NK-120 保留（[積壓輪紀錄](agent-runs/2026-12-01-backlog.md) §2）。沒有原文、留給日後的：FS-018 伏水酒蔵小路改不改成食處（Tabelog 頁打不開）、NK-014 寺町通商店街的身分、延暦寺根本中堂內部參拜、安祥寺與真如堂的國寶、清水寺等國寶指定頁的原文；出處在 `plans/2026-11-18-data-next.md` §3 與三份查核報告（[商店](agent-runs/2026-11-17-shop-audit.md)、[ACG 與寺社](agent-runs/2026-11-17-audit-acg-temples.md)、[自然、近代設施與交通](agent-runs/2026-11-17-audit-nature-modern.md)）。新 ID 一律用歷史上沒用過的號碼（`git log -p -- src/data/spots` 找最大號）。
- **盤面小缺口（B10）**：12/1 三項的診斷與數字在[積壓輪紀錄](agent-runs/2026-12-01-backlog.md) §7（都還沒改）。原列：鳳凰不放大時頭與喙偏小；細小的草、葦在 C1（11/26，葉形收成 `BLADE` 表）之後放大 2.2 倍看得出一片片的葉，1 倍仍淡；夜間濃梨子地與圖案差距小；`parts.js` 的 `act()` 會讓任何 `MAT.lamp` 的部件在游標停留時發橘光，所以小景不要用 `MAT.lamp`；背景霞帶避開盒子的輪廓是照舊盒子調的，比 three 的盒子窄 2–10 px。
- **效能的小項（B13）**：中京預建的 387 ms 長工作（L4）已由 L3d 解決並結案（2026-11-27）：每次建造都依 `TASK_SLICE_MS` 切細，每步 Node 量測 ≤ 28 ms（ADR 0027；舊量測在[報告](agent-runs/2026-11-17-mesh-perf.md)）。
- **遮蔽圖（B12）**：用 ThreeRT 算每區俯視遮蔽圖給地用（[研究](plans/2026-11-16-lighting-research.md) 實驗 2），還沒做。
- **地圖**：維持現狀（§4.1）。評估與 B-0 量測在 [R10 備忘錄](plans/2026-11-16-r10-map-evaluation.md)。OSM 圖磚被擋時，最省事的替代是換 OpenFreeMap 的網址或改走 `protomaps-leaflet`。

使用者的常設決定：資料查不到就退役（ID 留給日後補資料）；「國寶」標籤含國寶建造物與國寶藏品；真實性第一，資料由主代理直接判斷。**合併 `main`、push、新增大型依賴仍要逐次問，合併與 push 分開問。**

## 5. 不變條件（摘要；全文見 `AGENTS.md` §2）

- 十一區、古地名與地標保留；蒔繪和區界是同一畫面，不恢復切換或下方清單當主要入口。
- 設計語言一律依初音調度（`MAKIE_THREE_PLAN.md` §2a）。盤上的東西是正視的畫（像松），不是俯瞰的實體；材質先分沉在漆裡、研出（面露出、邊包在漆下）、在漆上三類；地最深，圖案比地亮（使用者 2026-11-16）。初音是技法與材質的定標，不是構圖的範本：它多是近景的物語畫，我們是地標建築加山水的遠景，構圖由主代理設計（使用者 2026-11-16）。明暗差用光照與遮蔽做，不往表面混暗色；任何兩種表面相接都要有漸變（使用者 2026-11-16）。技法的堆疊照 [`plans/2026-11-16-technique-stack.md`](plans/2026-11-16-technique-stack.md) §2.3：大面積的土坡、高台、庭用刑部梨子地或平目地；切金、切銀只散在岩、樹幹與邊緣做點睛，不整面鋪（使用者 2026-11-16）。小景只能依附於物、逐區設計，不可隨機撒（`MAKIE_COMPOSITION_PLAN.md` §7）。立體做大形，特徵用平嵌的切金銀意象。
- 不做耦合、不留魔術數字；解耦是架構改動，先提案、使用者同意再動手（`AGENTS.md` §2、ADR 0017）。
- `municipalityId: 'M_OTSU'` 是唯一授權過的受保護型別擴充；其餘受保護檔案仍不可改（ADR 0003）。
- 所有導航共用 `buildGoogleMapsUrl`；地標座標只讀 `SPOT_POSITIONS`。
- `theme.css`、`index.css`、`bunko-ui.css`、`ClusterMap.tsx`、`study.css`、`bunko.css`、`backdrop.js`、`ward-art.js` 屬同一視覺工作線，同時只能有一個寫入者。

## 6. 文件地圖

| 文件 | 現在的用途 |
|---|---|
| [`plans/2026-11-24-chain-3.md`](plans/2026-11-24-chain-3.md) | **目前的開案書**：第三條鏈（段一短鏈、段二歲時記）、額度與停損線、開跑前要對齊的問題 |
| [`plans/2026-11-24-chain-2.md`](plans/2026-11-24-chain-2.md) | 第二條鏈的積壓總表（編號來源）與執行紀錄 |
| [`plans/2026-11-22-health-and-backlog.md`](plans/2026-11-22-health-and-backlog.md) | 體檢的弱點、第一條長鏈（A–E）的執行紀錄、使用者 11/22 的四個決定 |
| [`adr/`](adr/README.md) | 架構決策紀錄（21 份）；`npm run adr:check` |
| [`plans/2026-11-18-material-table.md`](plans/2026-11-18-material-table.md) | 材質表解耦與冷編譯的提案與執行紀錄；§8 有拍圖比對與編譯量測的做法 |
| [`plans/2026-11-20-next.md`](plans/2026-11-20-next.md)、[`plans/2026-11-18-data-next.md`](plans/2026-11-18-data-next.md)、[`plans/2026-11-17-finish.md`](plans/2026-11-17-finish.md)、[`plans/2026-11-16-roadmap.md`](plans/2026-11-16-roadmap.md) | 做完的批次的開案書與結果（§4.3）；裡面的待辦已收進目前的開案書 |
| `plans/2026-11-16-*.md` | 11/16 各包的開案書與結果：`patina`（作舊）、`clip`（穿插）、`technique-stack`、`roof-makie`、`doha`（疊坡，§10–§18 是遠山與岩的規則與歷次失敗）、`ground-tone`、`coat`（包漿）、`nine-wards`（九區，§9 是總結）、`lighting-research`、`r10-map-evaluation` |
| `MAKIE_THREE_PLAN.md` | three.js 架構與設計語言（§2a） |
| `MAKIE_GROUND_PLAN.md`、`MAKIE_COMPOSITION_PLAN.md` | 地與構圖的設計紀錄 |
| `MAKIE_THREERT_REFERENCE.md` | 路徑追蹤參考圖的做法 |
| `MAKIE_PLATE_HANDOFF.md`、`MAKIE_REBUILD_PLAN.md`、`MAKIE_STAMPS.md` | 11/14 以前的紀錄（舊管線時期）；只供回溯，不當待辦來源 |
| `UI_RENEWAL_PLAN.md`、`UI_RENEWAL_ARCHITECTURE.md`、`UI_RENEWAL_ART.md` | UI 翻新的設計；只供回溯 |
| `PLAN.md`、`AGENT_EXECUTION_PLAN.md` | Phase 0–4 的歷史計畫與舊派工表；模型分工以全域合約與目前的開案書為準 |
| `DEVELOPMENT.md` | 資料錄入規範（仍然有效） |

## 7. 執行紀錄索引

| 期間 | 紀錄 |
|---|---|
| Phase 0–3 | `agent-runs/2026-10-28-*.md`、`2026-10-29-phase03.md` |
| Phase 4 資料與地圖 | `2026-11-04-phase04-data.md`、`2026-11-04-phase04-location-makie.md` |
| 文庫首頁（T4-M1～M4c） | `2026-11-05-phase04-*.md`、`2026-11-06-phase04-*.md`；主線交付見 `2026-11-06-phase04-main-release.md` |
| 手機 UI（T4-M5） | [2026-11-06-mobile-bunko-ui.md](agent-runs/2026-11-06-mobile-bunko-ui.md)（含 11-09 補驗） |
| UI 翻新 P3 背景、程式審查與 UI 統一 | [背景](agent-runs/2026-11-09-ui-renewal-p3-backdrop.md)、[審查](agent-runs/2026-11-09-code-review-ui-unify.md) |
| 蒔繪浮雕盤 P0–P3、W1–W4（舊管線） | `agent-runs/2026-11-12-*.md`、`2026-11-13-*.md`、`2026-11-14-makie-plate-*.md` |
| three.js 遷移、地、部件光照 | [`2026-11-14-threert-reference.md`](agent-runs/2026-11-14-threert-reference.md)（§7–9 是部件光照與換盒）、[流水線檢討](agent-runs/2026-11-14/pipeline-retro.md) |
| 11/16–17 作舊、技法堆疊、屋頂、疊坡、地與調子、岩、包漿、九區 | `agent-runs/2026-11-16-*.md`（`clip`、`technique-stack`、`roof-makie`、`doha-pilot`、`ground-tone`、`rocks`、`rocks-lobes`、`coat`、`nine-wards`） |
| 11/16 食處與標籤查核 | `agent-runs/2026-11-16-r9a-heritage-tags.md`、`2026-11-16-r9b`～`r9f-food-*.md` |
| 11/17 效能、資料清理與全庫查核 | [`2026-11-17-perf.md`](agent-runs/2026-11-17-perf.md)、[`2026-11-17-mesh-perf.md`](agent-runs/2026-11-17-mesh-perf.md)、[`2026-11-17-data-cleanup.md`](agent-runs/2026-11-17-data-cleanup.md)、三份查核報告（§4.6） |
| 11/20 ADR 回填 | [`2026-11-20-adr-backfill.md`](agent-runs/2026-11-20-adr-backfill.md)、[報告](agent-runs/2026-11-20-adr-backfill-report.md) |
