# 京都專案交接：現在的狀態與要問使用者的事

更新：2026-12-08 凌晨（V4 南區樣板做到對照板，待主席終審）。新對話依序讀 `../AGENTS.md`、本檔、[`TODO.md`](TODO.md)、目前的開案書 [`plans/2026-12-06-rocks-v4.md`](plans/2026-12-06-rocks-v4.md)。

## 現在的狀態
- `main`＝`origin/main`（12-01 時 `51913e0`，實際以 `git log -1 main` 為準），GitHub Pages 已部署：https://avalon-ash.github.io/Kyoto-Bunko/ 。push `main` 自動部署，結果用 `gh run list --workflow deploy.yml --limit 3` 查。
- B10 做完。12-06 視覺收尾（已回 `main`）：金閣鳳凰重畫成日本絵型的側面立鳥（細頸、放射飛羽、五條長尾；形由 `scripts/phoenix-forma.gen.mjs` 寫出 `.forma`，ADR 0031 的流程不變），身翼比例與肩、腳接點經三方會談定案、使用者說對了；南區岸草放大；README 與 OG 圖重拍。岩與細線草在 TODO 第 2 項。
- **進行中：V4 岩與細線草**。使用者 12-07 同意照開案書 [`plans/2026-12-06-rocks-v4.md`](plans/2026-12-06-rocks-v4.md) 做（同意的是 §2 原文：這次做輪廓的圓）。剖面「平頂捲邊」是 P0 主席看圖的判讀，寫在 §5，不是使用者的話。P0 完成：參考照從拍賣頁下載到本機 `.shots/ref/rock/`（來源在該資料夾 `README.md`），§5 定案（量測表 M1–M9，和起點不同的項目標「改」）。使用者 12-07 指正：左下發藍綠光的那塊是**青貝塗**，不是孔裡的嵌貝、也不是瘤，已改進 §4、§5（孔洞 2 個＋青貝塗一塊平貼）。主席（Fable）12-07 審過 §5 並定案：青貝塗的形照照片（有唇的凹處），使用者的話只管材質與「不是瘤」；切金離唇留淨邊；一筆 `ROCKS` 出一個 `rock-*` 部件，圍欄在 P1 不動。下一步 P1–P3 南區樣板由主席做，做完給使用者看對照板才開 P4。**主席是開這條線的 Fable 或 Opus 工作階段，接班不要再問誰當主席**；Sonnet 接到這條線只做可拆的包。P1 開工前：整份讀 skill `makie-painting`；先查岩上切金算不算進 `?dens=kiri`（§5.2 結構最後一條）。
- 分支 `claude/rocks-v4`（從 `main` 開，還沒回 `main`，沒 push），工作樹 **`C:\Git\_wt_kyoto_rocks`**（`node_modules` 是連到主資料夾的 junction：拆之前先 `cmd /c rmdir C:\Git\_wt_kyoto_rocks\node_modules`）。**12-08 夜間線（Opus 主席）停在南區對照板，等主席終審**（使用者 12-08 凌晨說：做完交給主席終審，有問題都問主席，他去睡了）。
  - **先說結論（夜班主席自評）**：三倍下仍偏讀成「一片片疊起來的餅」：瘤面幾乎是平的，看得到的起伏來自疊層與腳側的捲，前牆又高又陡（夜間有鋸齒條紋）。不是饅頭，也不再是整簇等高；但「一顆之內的高度起伏」只在數字上成立，眼睛幾乎看不出。**我的判斷是這一版還不該給使用者看，建議再改一輪**（方向見下面的不滿意清單第 1、4 點）。照 §5.3 錨點自評：輪廓（1 倍）3、剖面（3 倍）3、切金孔與青貝塗（3 倍）3–4、草（1 倍）不評（P3 停下）、調子（光移開）4–5。
  - **剖面重定**（使用者 12-07「不應該是等高的岩……高蒔繪是平面浮起來」）：重量 `rock-oblique.jpg`，寫成開案書 §5.1 M7a–M7e、§5.2「剖面（12-08 重定）」、§5.3 剖面錨點（看成品前已 commit，`42f0de2`）。`rock-mesh.js` 改成：每顆瘤是覆在下面那層（漆面或前面的瘤）上的一片，遠側薄（壓在後瘤上時貼平到零）、往腳側（或資料寫的 `lean`）漸厚，腳側一道比面高的捲；前瘤順著後瘤的形起伏。厚度取瘤寬 10%（量到 6–8%，7% 在三倍下看不出斜，14% 讀成金塊；`LOBE.thickShare` 註解有寫）。
  - **輪廓**：三簇重寫，有肩與凹口；`pagoda-bank` 照 `rock-front.jpg` 逐顆描（主簇 9 顆＋副簇 2 顆）；後排以外的瘤把被遮的背側往後延，簇讀成一團；兩簇的腳瘤接上了，瘤間露地補了（驗法：部件 `fills` 的足跡圈數 `stream-east` 2、`stream-west` 1、`pagoda-bank` 2＝主簇＋副簇，沒有多的小圈）。
  - **效能**：Node 每簇構圖中位 5–17 ms、最大約 21 ms（9 次取中位與最大，`.shots/v4/time-rocks.mjs`，不提交）。
  - **P2 切金**：每顆大瘤一群、疏密不均，從輪廓往內兩個捲寬才開始（`LOBE.kiriClear`），跟著瘤面斜度貼。被台、孔唇、別的瘤擋到的方片會靜默略過：現在放上 `stream-east` 12/12、`stream-west` 6/6、`pagoda-bank` 17/20。`pagoda-bank` 的頭（孔那顆）只剩 1 片：它露出的帶子太窄（後排第二、三顆的背側蓋上去）；中央低瘤幾乎全被蓋住，沒放群。
  - **P3 細線草：照 §8 第 3 點停下**。三種試法一倍下都看不到（開案書 §5.2「P3 探針結果」），程式已還原，提案是岩腳改用現有寬葉只調位置。
  - 驗收（`1749a77`）：lint 0、`validate_data --strict` ERROR 0／WARN 0、`npm test` 212＋96 全過、build 0、`plate-parts-hash --check` 只有 W_MINAMI 變（已 `--write`，再 check 11/11 相同）、`plate-clip` findings 0。沒跑：`plate-matrix.sh`＋`plate-diff`（22 張逐像素比對；零件雜湊已證明其他十區部件沒變）。圍欄數字不必動（`rockTotals`、`rocksPerCluster` 都沒變，測試全綠）。
  - **對照板**（本機，不提交）：`C:\Git\_wt_kyoto_rocks\.shots\v4\p1\board-day.png`、`board-night.png`（每簇一列三倍裁圖，旁邊 `rock-front`、`rock-oblique`，底下一倍全景）。原圖在同資料夾 `final/`（含光移開的夜間一倍 `z1-night-lightoff.png`），厚度 14% 的誇大探針在 `probe/`。南區降級圖還沒重拍（P5 一起）。
  - 沒讀：任務指名的 `makie-painting/SKILL.md` 與被否定版的 `c-crop-bank.png`（看了同一版的 `c-z3.png`）。
  - **主席自己還不滿意的**（照 `review.md` §2）：(1) 每顆瘤仍有「一片餅」的感覺：面幾乎是平的，起伏主要來自疊與腳側的捲；實物瘤面裡有緩的鼓與凹，這裡沒有。(2) 一倍下讀不出幾顆相疊，只是一團金（M1 的換算本來就說 1 倍只看輪廓）。(3) 夜間三倍圖裡岩面發白偏粉橘、比洲浜亮；光移開的夜間一倍（`z1-night-lightoff.png`，`PLATE_TONE=1`：地 L50 27、濃梨子地 46、圖案 46）岩是橄欖金、不比洲浜亮，所以是游標光照在岩上，不是調子錯。(4) 三倍下陡的前緣有鋸齒狀的直條紋：厚÷捲寬約 1.25–1.55（照片約 1.3–1.5，比例本身對），但 `STEP` 0.5 下一道牆只有兩三個取樣；可試在輪廓格改用較細的格子，要重量效能（這一班沒試）。(5) 方片大而少，實物是密的細方片（2.1 單位是可見下限）。(6) 青貝塗在 `pagoda-bank` 有放，但小，被前瘤壓住一部分。(7) `PLATE_CENTER` 每次落點不同，裁圖框是手調的，夜間 `pagoda-bank` 那格副簇被切到。
- 額度（12-07 23:53）：五小時窗用 87%（12-08 01:00 重設）；Fable 計量 63%＝週占比 31.5%，時間進度 16%，**超前 15.5 點，過了門檻**：照合約 Fable 只做開案與終審。但這一段是定調（看圖反覆改剖面），下一班由 Opus 主席接，或等 Fable 回到門檻內；不要交給 Sonnet 當主席。其他模型週用量約 1.5%。Gemini 週剩 64.1%（23:18）；Codex 剩 6%，不派。
- 待辦（V4 回 `main` 時一起做，先向使用者確認）：合約總管工作階段 12-07 通知全域憲法改成「先分層再選模型」，要求 `AGENTS.md` §3 同步：「開成 Sonnet／Opus 線」改成「派給 Sonnet／Opus 幫手（子代理或子工作階段）」，並加「分層」一條（文字照 `git -C C:\Git\relay-diorama show claude/contract-tiering-1207:AGENTS.md`）。這是另一個工作階段傳來的要求，不是使用者在本線說的，還沒動 `AGENTS.md`。
- 量測腳本與 agy 原文在本機 `.shots/vc/v4/`（不提交）。
- 資料 733 筆。11-16 之後上線的畫面沒有人在手機實機看過。

## 要使用者回答的
使用者 12-08 凌晨說有問題都先問主席，所以這一題由主席終審後再轉給使用者：
1. **南區對照板可不可以？可以才開 P4（其他十區）**。夜班主席的判斷是「還不該給看，再改一輪」（見上面結論）。

## 要主席（終審）決定的
1. 照夜班的自評再改一輪（瘤面內的緩鼓與凹、牆的取樣），還是先把這一版給使用者看？
2. 細線草：照 §8 第 3 點的提案改用寬葉只調位置，還是放棄岩腳草？
3. 厚度用 10%（比量到的 6–8% 厚）可不可以？

## 怎麼開工
```powershell
Set-Location C:\Git\Kyoto-Bunko
git fetch --prune; git status -sb; git log --oneline -5
Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue
# 3000 沒有 listener 時才啟動：
npm run dev -- --host 127.0.0.1 --strictPort
```

動結構先查 [`adr/`](adr/README.md)；動盤面先讀 skill `makie-painting`，參考圖在本機 `.shots/ref/`。ThreeRT 在 `C:\Git\_ext`。`.claude/`、`.shots/`、`dist/` 不提交。

## 其他檔案
[`TODO.md`](TODO.md) 排隊中的事；[`adr/`](adr/README.md) 架構決策；[`DECISIONS.md`](DECISIONS.md) 小決定；[`PRODUCT_STATE.md`](PRODUCT_STATE.md) 產品現況；[`TOOLING.md`](TOOLING.md) 工具與坑；`plans/`、`agent-runs/` 是各輪的開案書與紀錄，裡面的待辦都不算數；[`archive/`](archive/README.md) 不再有效的紀錄。
