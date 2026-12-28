# 京都專案交接：現在的狀態與要問使用者的事

更新：2026-12-28 晚（主席第五棒）。手燭照桌與窗做完、檢查全過，在分支 `claude/hand-candle`；合併與 push 的答覆見「要使用者回答的」。新對話依序讀 `../AGENTS.md`、本檔、[`TODO.md`](TODO.md)。12-24～12-25 各輪的經過與數字在[封存的上一份](archive/2026-12-25-HANDOFF.md)，要查才讀。

## 現在的狀態
- **`main` 已上線**：美術輪「紙與光」「書院台」都合併、push、部署成功（使用者 12-25 看圖後同意）。push `main` 就會自動部署到 https://avalon-ash.github.io/Kyoto-Bunko/ ；查法 `git log -3 main origin/main`、`gh run list --workflow deploy.yml --limit 3`。
- **首頁現在的樣子**：文箱放在書院的桌上，後面是光追預先算好的房間圖（ADR [0053](adr/0053-the-room-behind-the-box-is-traced-ahead.md)），窗外是同一個院子的四季；夜間一支燭（ADR [0052](adr/0052-by-night-one-candle-lights-everything.md)），點燭、手上的第二支燭；盒子在紙上有影子（ADR [0051](adr/0051-the-boxs-shadow-is-worked-out-on-the-paper.md)）。介面是江戶切子玻璃，標題「雅遊 手帖」配單色朱肉的「京」印。做法與數字在開案書[紙與光](plans/2026-12-25-paper-and-light.md)、[書院台](plans/2026-12-25-shoin-room.md)。
- **資料**：673 處，中京剛好 100，十一區都不超過 100；資料驗證 ERROR 0、WARN 0。歲時記 90 天內要辦、還沒公告日期的 4 筆（EV-003、032、035、046），12-23 查過；伏見稻荷初午大祭官方只寫「2 月初午の日」；吉田神社頁是 Shift_JIS，一般抓取會亂碼。
- 還沒驗的與已知的小毛病在 [`KNOWN_ISSUES.md`](KNOWN_ISSUES.md)，動到那一塊才讀。沒人看過的：手機實機、實機輸入法、Safari、Firefox。

## 接手先做這件：書房作舊、燭台要像金屬（使用者 12-28 晚說的，待辦第 13 條）
- 原話：「書房的材質都太乾淨，要作舊一點。燭台也是材質感不明，看起來不像金屬」。原因、改哪裡、要重烘哪些都寫在待辦那一條；美術輪先照 `art-benchmark` 定標，烘一張給他看新舊再全部重烘。
- **同一次重烘一起做**：院子的太陽與月亮照京都當下時刻算角度（使用者 12-28 晚，待辦第 14 條）。兩條都要重烘全部房間圖，合成一輪只烘一次；先寫開案書。
- **剛做完的那一件**：手上的燭照到桌、敷居、障子（ADR [0054](adr/0054-backdrop-may-light-the-room-with-the-hand-candle.md) 已採用），數字與沒做到的在[報告](agent-runs/2026-12-28-hand-room-report.md)。量具：`tools/box-trace/hand.py`（光追）→ `hand-live.mjs`（網頁截圖）→ `hand_model.py --live`（逐點比）；光追圖在本機 `.shots/hand-candle/trace/`、`trace-tall/`。
- 重烘時要用 GPU，先看時段表：`node C:/Git/_contracts/tools/wait-turn.mjs 京都`。

## 這一輪：單線，先做引擎（使用者 12-26 中午：「那兩條線都乾淨交接後，你收回單線跑，先處理引擎」）
- **[金映出真的書院](plans/2026-12-25-gold-mirrors-the-room.md)**：盒上的金現在映的還是公式畫的舊房間，要換成光追的這一間。第一步是光追草圖，馬上給使用者看，問哪些金要跟著變。
- **[圖像引擎體檢](plans/2026-12-25-engine-audit.md)**：第一次打開要 12～15 秒才畫出盒子、內顯每格約 154 ms，先量清楚花在哪，該修的修、該換的換。
- **定標的公開來源已查**（12-25），寫在第一份的「定標」，兩條線共用；都只讀原始碼、沒有跑過，各線照公開流程重現時要量。使用者的原話：「我們自己寫的skill不見的是對的!github上高分的應該是相對準確，所以要正視問題後修正我們的」。我們的 skill 和公開來源對不上的，列成清單（四欄：我們寫的、公開來源寫的、實測的、建議）放 `docs/`，路徑傳給合約總管的工作階段「合約總管（Fable）：GitHub 高分 repo 更新 skill」。
- **機器照時段表輪流用**（使用者 12-26 凌晨定的）：表在 `C:\Git\_contracts\MACHINE-SCHEDULE.md`，一次只給一個專案；沒輪到就整個停下來等（`node C:/Git/_contracts/tools/wait-turn.mjs 京都` 放背景，輪到會叫醒），主席、兩條線、幫手、外派都算在京都那一段裡，段內怎麼分由總主席定，不再和別的專案主席傳訊息協調。量測要獨占，算圖可以和算圖同時跑。Wallpaper Engine 的網頁桌布一直掛在顯示卡上，會讓絕對數字偏低，不要自己去關，有影響就寫進回報。
- **取捨的準則**（使用者 12-26）：「我要真實物理。所以不用再問我這些吧?」光、反射、材質照光追或物理模型算出來的做，不為好看另外調，也不為這個開卡片；會改變他已接受的構圖、造形、季節樣子的事，以及合併、push、花錢，才問。
- **12-26 凌晨使用者畫箭頭的那一包（已做）**：手機首頁的區名牌貼到頁首下、少一行，開蓋鈕變矮；房間的桌面、敷居、障子框有木紋與面取り，障子紙有纖維；楓四季同一副枝幹；垣的橫竹改回圓竹；四季 24 張重烘。烘圖腳本的只讀審查與回覆在 `docs/agent-runs/2026-12-26-bake-room-review*.md`。同一包還沒做的在 `TODO.md` 第 12 條。
- **12-26 中午：兩條線都已收回、全部上線**（`main` 21db5a8，部署成功；兩位線主席已封存，分支已刪）。之後的工作都從乾淨的 `main` 開始，不疊未合併的分支（使用者：「因為引擎要乾淨環境」）。
  - **新房間**（使用者：「採用，往下做」）：書院補成封閉的房間，光照物理一致，顯影用局部適應（ADR [0055](adr/0055-the-rooms-light-is-physical-and-shown-as-an-eye-adapts.md)），燭火換成物理算的和蝋燭；四季 24 張已重烘。紀錄與沒確認的在 [`2026-12-26-room-physical.md`](agent-runs/2026-12-26-room-physical.md)。手上的燭照桌與窗 12-28 做完。
  - **引擎**：盒子出現時的卡頓獨顯約 880 → 42 ms；拆邊框後內顯每格 121 → 38 ms、首開獨顯 10.1 → 8.6 秒，畫面不變。紀錄在[蓋面方案](plans/2026-12-26-lid-programs.md)。
  - 那時還是舊的 README、og 圖、靜態圖與不會動的燭火，12-28 都換了（見下面「12-28 上線的那一包」）。
- **12-26 下午引擎這一輪做完**（使用者在卡片上選的）：蓋面網格改疏「採用並合併」「push 上線」，內顯每格約 35 → 27 ms（ADR [0057](adr/0057-the-lids-surface-is-worked-out-per-pixel.md)）；拆邊框補了 ADR [0056](adr/0056-the-lids-border-is-a-program-of-its-own.md)；WebGPU「先不換，金做完再議」；高解析度「不降」。數字與沒驗的在[紀錄](agent-runs/2026-12-26-lid-mesh-and-webgpu.md)。`claude/webgpu-lid`（`b201248`）只有驗證腳本，沒有合併，金做完再議時要用，**不能刪**。
- **12-28 上線的那一包**：使用者 14:44 用卡片同意書院的樣子、介面（詩句留在電腦版）、合併與 push，金線 14 個提交和這一包一起上線。這一包是書院受光重做（太陽從窗照進來、每種表面照自己的樣子收光）、燭火改成流體模擬、盒子與影子跟著新的光、書院上的介面去重（[`DECISIONS.md`](DECISIONS.md)），靜態圖、影子圖、og、README 都重拍了。決定在 ADR [0059](adr/0059-the-flame-is-a-flow-worked-out-ahead-and-played.md)、[0060](adr/0060-the-sun-comes-in-at-the-window.md)，經過、數字與還差的在[計畫](plans/2026-12-28-shoin-light-and-materials.md)。**載入頁**（使用者 12-28 看過手機後定的，東西到齊才開）做完了：決定在 ADR [0061](adr/0061-the-page-opens-once-its-first-view-is-here.md)，各種網路的秒數在[開案書](plans/2026-12-28-loading-page.md)「結果」。上線後請使用者在 iPhone 看兩件事：載入頁是不是一點開就出現、是不是每次都卡滿約 20 秒（是的話，是「字」那一項沒回報）。走查腳本 `.shots/box-room-1228/shots/opening/walk.mjs`（配 `serve.mjs`，沒進 git；用相對路徑讀 `scripts/lib`，要放到某個 checkout 的 `.shots/opening/` 才跑得動）。有沒有進 `main` 看 `git log -3 main`。分支 `claude/box-room` 和 `claude/webgpu-lid` 一樣**不能刪**；工作樹 `.claude/worktrees/box-room` 的 `.shots/` 有這兩輪的量測與對照圖（沒進 git），第三棒已在主資料夾留一份：`.shots/box-room-1228/`（`shots/`、`box-trace/`；是硬連結，改一份另一份也會變）。
- **順序**（讀檔與實作派 agy 或 Codex，主席審）：
  1. 金線（已上線）：盒身、部件、蓋面都映光追的書院，和房間圖用同一個曝光與顯影，數字都在 `box.json`（ADR [0058](adr/0058-the-box-mirrors-the-traced-room.md)）。秋、北區對光追：夜間正面對屋面差 0%，白天 −19%（檢查點 −20%）；盒側夜裡近黑、白天亮起來，都和光追同方向。內顯每格 GPU 時間約 32 → 35 ms，畫面間隔不變（約 36 ms，動態桌布開著）；獨顯第一次打開到看到即時盒子 8.7 → 11.2 秒，期間照舊是靜態圖。量具：`tools/box-trace/`（`live.mjs [day,night] [near,whole]` → `trace.py` → `compare.py`，約 1.5 分鐘；盒側只有 `whole` 看得到；Python 用下面重烘房間圖那一支）。**還沒做**：開案書第 6 步，蓋面烘好的「部件投光」還是公式房間底下的量，現在日間照蓋面受光的比例縮放、夜間不用；部件在蓋面上的影子比光追短（網格邊緣緩降，標準圖是直牆）；夜裡紙上的盒影比光追淺（`ROOM.shadow.night.sky` .16，光追約 .04～.1），盒側映的紙跟著它。
  2. 重拍已做（12-28）：靜態圖 78 張、影子圖 5 張、og、README。腳本在換光或換區沒到位時會停下來不拍；拍的時候不要同時跑別的瀏覽器腳本。
  3. WebGPU 不為手機換（使用者 12-28：手機第一次 7 秒多、拖動很順）；改做的載入頁已做完。手燭照桌與窗也做完了；下一件見最上面。
- **沒進 git 的本機檔**在主資料夾：`.shots/engine-1226/`（`work/` 是量測腳本、`notes/` 是筆記與原始數字，WebGPU 小試驗在 `notes/webgpu-trial/`）、`.shots/gold-1226/`（`gold-sketch/` 是對照板與腳本，`shoin/` 是 24 張房間圖的線性資料，2.1 GB，改顯影不必重新追光）、`.shots/arrows-1226/`、`.shots/candle/`。引擎與金線做完前不要清。
- **合約 12-27 改了一條**：把技術路線拿給使用者選之前，也要先找 skill、上網找現成做法。專案記憶 12-27 整理過（32 → 13 則，舊檔在 `C:\Git\_contracts\backups\2026-12-27\memory\Kyoto-Bunko\`）。暫存腳本放自己的 scratchpad，不放 `%TEMP%` 根目錄：12-27 和 FFT 的主席用了同一個檔名，互相蓋掉。
- **先外派**（使用者 12-28 傍晚：「Agy和codex都滿的 要撐到禮拜天額度恢復要外派啦」）：實作、盤點、補測試、看圖審查先派 agy 或 Codex，主席寫交辦、驗收、整合；截圖與測試在京都的機器時段由主席跑。額度用 `quota` 查，不抄在這裡。
- 引擎那條線會讓第一次打開變快，但沒有承諾改得掉多少；目標數字是主席的起點，不是使用者訂的。

## 使用者說過的（動之前先看）
- 盤面（12-23）：「現在3D還是太假，目標是"真實"」「人眼的真實感來源是光」。照片樣本不缺，缺的是物理堆疊；漆藝技法要先學仔細再動手。
- 金粉：很喜歡大片的；加深度後「看起來舒服多了」，但嫌大小形狀單一，所以有了 12-20 的三種片加圓粒。代價是中等大小的片變少、金色不如之前滿；要「大片再多一點」時，先調小 `M_CELL_B` 出圖給使用者看。圓粒是我們自己的設計，沒有史料根據。
- 「出處」這個詞，使用者會讀成收錄數量；講來源時寫「資料來源」。
- 12-24 的四個選擇（入口頁做有內容的介紹頁、漆齡預設不改、栞分天而距離交給 Google 地圖、地圖圖示沿用篩選列的類別圖示）在 [`DECISIONS.md`](DECISIONS.md)。
- 首頁介面（12-25）：「Ui一整個色塊在哪很慘」「不要藍色 太搶眼 莫蘭迪色系去找」「單色 真的用印感」。壓在房間上的東西不要實心色塊，不能比文箱搶眼；定案的樣張與做法在 `.shots/kiriko/README.md`（本機），定的事在 [`DECISIONS.md`](DECISIONS.md)。

## 要使用者回答的
- **`claude/hand-candle` 合併進 `main`、push 上線**：12-28 晚附前後對照圖用卡片問，答覆沒寫在這裡就是還沒答。等他在 iPhone 試載入頁（要看的兩件事在上面「12-28 上線的那一包」）；久沒回報就算通過。
- issue 2 使用者 12-25 晚同意後已關；再有人回報篩選列全黑，另開一張並先問瀏覽器。

不能刪的：Search Console 的驗證檔 `public/google6f506438711be437.html`，刪了驗證會失效。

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
[`TODO.md`](TODO.md) 排隊中的事；[`adr/`](adr/README.md) 架構決策；[`DECISIONS.md`](DECISIONS.md) 小決定；[`KNOWN_ISSUES.md`](KNOWN_ISSUES.md) 沒驗的與小毛病；[`PRODUCT_STATE.md`](PRODUCT_STATE.md) 產品現況；[`TOOLING.md`](TOOLING.md) 工具與坑；`plans/`、`agent-runs/` 是各輪的開案書與紀錄，裡面的待辦都不算數（上面點名的兩份除外）；[`archive/`](archive/README.md) 不再有效的紀錄。
