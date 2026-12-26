# 京都專案交接：現在的狀態與要問使用者的事

更新：2026-12-26 中午（主席換班，Opus 接）。新對話依序讀 `../AGENTS.md`、本檔、[`TODO.md`](TODO.md)。12-24～12-25 各輪的經過與數字在[封存的上一份](archive/2026-12-25-HANDOFF.md)，要查才讀。

## 現在的狀態
- **`main` 已上線**：美術輪「紙與光」「書院台」都合併、push、部署成功（使用者 12-25 看圖後同意）。push `main` 就會自動部署到 https://avalon-ash.github.io/Kyoto-Bunko/ ；查法 `git log -3 main origin/main`、`gh run list --workflow deploy.yml --limit 3`。
- **首頁現在的樣子**：文箱放在書院的桌上，後面是光追預先算好的房間圖（ADR [0053](adr/0053-the-room-behind-the-box-is-traced-ahead.md)），窗外是同一個院子的四季；夜間一支燭（ADR [0052](adr/0052-by-night-one-candle-lights-everything.md)），點燭、手上的第二支燭；盒子在紙上有影子（ADR [0051](adr/0051-the-boxs-shadow-is-worked-out-on-the-paper.md)）。介面是江戶切子玻璃，標題「雅遊 手帖」配單色朱肉的「京」印。做法與數字在開案書[紙與光](plans/2026-12-25-paper-and-light.md)、[書院台](plans/2026-12-25-shoin-room.md)。
- **資料**：673 處，中京剛好 100，十一區都不超過 100；資料驗證 ERROR 0、WARN 0。歲時記 90 天內要辦、還沒公告日期的 4 筆（EV-003、032、035、046），12-23 查過；伏見稻荷初午大祭官方只寫「2 月初午の日」；吉田神社頁是 Shift_JIS，一般抓取會亂碼。
- 還沒驗的與已知的小毛病在 [`KNOWN_ISSUES.md`](KNOWN_ISSUES.md)，動到那一塊才讀。沒人看過的：手機實機、實機輸入法、Safari、Firefox。

## 這一輪：單線，先做引擎（使用者 12-26 中午：「那兩條線都乾淨交接後，你收回單線跑，先處理引擎」）
- **[金映出真的書院](plans/2026-12-25-gold-mirrors-the-room.md)**：盒上的金現在映的還是公式畫的舊房間，要換成光追的這一間。第一步是光追草圖，馬上給使用者看，問哪些金要跟著變。
- **[圖像引擎體檢](plans/2026-12-25-engine-audit.md)**：第一次打開要 12～15 秒才畫出盒子、內顯每格約 154 ms，先量清楚花在哪，該修的修、該換的換。
- 兩條線都會動蓋面的著色器，所以只設計一次；分工表在第一份的最後一節，照它接力。
- 使用者 12-25 深夜在卡片上選：兩條線都開跑；各線主席用 Opus，各自一個工作樹（從 `main` 切）；總主席是 Fable 的主工作階段，負責整合、審圖、和使用者對話、最後合併與 push 的卡片。各線到停點時把對照圖交給總主席，由總主席問使用者。
- **定標的公開來源已查**（12-25），寫在第一份的「定標」，兩條線共用；都只讀原始碼、沒有跑過，各線照公開流程重現時要量。使用者的原話：「我們自己寫的skill不見的是對的!github上高分的應該是相對準確，所以要正視問題後修正我們的」。我們的 skill 和公開來源對不上的，列成清單（四欄：我們寫的、公開來源寫的、實測的、建議）放 `docs/`，路徑傳給合約總管的工作階段「合約總管（Fable）：GitHub 高分 repo 更新 skill」。
- **機器照時段表輪流用**（使用者 12-26 凌晨定的）：表在 `C:\Git\_contracts\MACHINE-SCHEDULE.md`，一次只給一個專案；沒輪到就整個停下來等（`node C:/Git/_contracts/tools/wait-turn.mjs 京都` 放背景，輪到會叫醒），主席、兩條線、幫手、外派都算在京都那一段裡，段內怎麼分由總主席定，不再和別的專案主席傳訊息協調。量測要獨占，算圖可以和算圖同時跑。Wallpaper Engine 的網頁桌布一直掛在顯示卡上，會讓絕對數字偏低，不要自己去關，有影響就寫進回報。
- **取捨的準則**（使用者 12-26）：「我要真實物理。所以不用再問我這些吧?」光、反射、材質照光追或物理模型算出來的做，不為好看另外調，也不為這個開卡片；會改變他已接受的構圖、造形、季節樣子的事，以及合併、push、花錢，才問。
- **12-26 凌晨使用者畫箭頭的那一包（已做）**：手機首頁的區名牌貼到頁首下、少一行，開蓋鈕變矮；房間的桌面、敷居、障子框有木紋與面取り，障子紙有纖維；楓四季同一副枝幹；垣的橫竹改回圓竹；四季 24 張重烘。烘圖腳本的只讀審查與回覆在 `docs/agent-runs/2026-12-26-bake-room-review*.md`。同一包還沒做的在 `TODO.md` 第 10～12 條。
- **12-26 上午三個分支的成果（引擎線與燭火中午已合併上線，金線還沒）**：
  - **金線** `claude/magical-goldstine-8180e5`（候選版 `34f877e`，交接 `4f8d1c7`）：書院補成封閉的房間；光照物理一致（障子與院子吃同一片薄雲的天，沒有校準倍數），顯影用局部適應（ADR 0055 提案）；燭火換成物理算的和蝋燭；不含光的房間資料（`--bare`，約 0.2 MB）與 ADR 0054 提案（手上的燭照桌與窗）。四季 24 張已重烘。**還不能上線**：靜態圖、影子圖、README 與 og 圖沒重拍，網頁上的燭火圖沒換；顯影改寫後窗框邊的光暈只看了縮圖；障子紙透過率 50% 沒有實測。入口是該分支的 `docs/agent-runs/2026-12-26-room-physical.md`。下一步是開案書第 3 步（從蓋面中央拍房間給盒子映），使用者已採用新房間（四季對照板在主資料夾 `.shots/gold-1226/gold-sketch/board-seasons.png`）。
  - **引擎線** `claude/gracious-hugle-ba8e8c`（`0eeb969`）：第 3 步（盒子出現時的卡頓獨顯約 880 → 42 ms）、拆邊框（內顯每格 121 → 38 ms，首開獨顯 10.1 → 8.6 秒；總主席抽查拆完的首開是 8.77、8.78 秒）、粉蒔不投影（畫面只差雜訊）、量具與報告。畫面逐像素相同（內顯有 10 點差 1 級，已接受），檢查都過，**可以合併**。入口是該分支的 `docs/plans/2026-12-26-lid-programs.md`。下一步是改蓋面網格（會動到畫面）與拆邊框的 ADR。
  - **燭火** `claude/candle-flame`：`scripts/candle-flame.py` 與模型文件（金線已併進它的分支）；本段的交接更新也在這個分支。
  - **使用者 12-26 中午在卡片上的回答**：新房間「採用，往下做」；引擎線與燭火兩個分支「都合併」「合併後就 push」（已做，見下一行）；WebGPU「先把蓋面一支驗到底」（只做蓋面：畫面逐像素比對、每格速度、內顯也量，都過了再回來問要不要全面換；不動線上的網站）。
  - **12-26 中午已合併進 `main` 並 push**：引擎線與燭火兩個分支。金線還在自己的分支上（還不能上線，理由見上）；它開工前要先把 `main` 併進去。
  - **還沒問、之後要問的**：內顯在 1.5 倍解析度下要不要「動的時候降解析度」（甲：閒置也降；乙：只在手動時降；丙：不做），問之前先拍甲與丙的並排圖。
  - **兩條線已收回（12-26 12:05）**：最後一次部署（`d7d83af`）確認成功；兩位線主席的工作階段都已封存，由京都主席單線接著做。引擎線的內容全在 `main`，分支已刪。金線的 11 個提交只在本機分支 `claude/magical-goldstine-8180e5`（`d747725`），沒有 push（使用者在卡片上選「封存，提交留本機」），**這條分支不能刪**。
  - **先不要封存前任主席的工作階段**（「Kyoto-Bunko主席」，`local_932224a2-ca9b-4b9d-a81c-ac2260dd2ef3`）：App 封存它時，會連帶封存它開的、閒置中的工作階段並清掉工作樹，現任主席（工作樹 `chair-1226`）就是它開的。順序是：現任主席的分支回 `main`、本機檔搬走、現任主席收好，最後才封存它。
  - **沒進 git 的本機檔**搬到主資料夾，不要清：`.shots/engine-1226/`（`work/` 是量測腳本、`notes/` 是共用筆記與各次的原始數字，WebGPU 小試驗在 `notes/webgpu-trial/`）、`.shots/gold-1226/`（`gold-sketch/` 是對照板與腳本，`shoin/` 是 24 張房間圖的線性資料，2.1 GB，改顯影不必重新追光；房間上線後可刪）。
  - **順序**（12:00 查時段表，京都沒有下一段；已請合約總管接在第 9 段後面排 2 小時。讀檔與實作派 agy 或 Codex，主席審）：
    1. 引擎：補拆邊框的 ADR，編號 0056（0054、0055 在金線），內容取自[蓋面方案](plans/2026-12-26-lid-programs.md)的「為什麼拆邊框」與「給金線的規則」。
    2. 引擎：WebGPU 的蓋面一支驗到底。過關條件是使用者選的三樣：畫面逐像素比對、每格速度、內顯也量；都過了再回來問要不要全面換。
    3. 引擎：蓋面網格 40×26 先做一區，新舊並排給使用者看；同時拍 1.5 倍解析度甲與丙的並排，好問下面那一題。
    4. 引擎告一段落才回金線：從 `claude/magical-goldstine-8180e5` 開工作樹、把 `main` 併進去（12-26 試算沒有衝突），做開案書第 3 步，做法在該分支的 `docs/agent-runs/2026-12-26-room-for-the-box.md`。
  - **額度**（12-26 11:59 查）：Claude 每週剩 7%（只當路由）、Fable 剩 10%，兩者 12-27 21:00 重設；Gemini 每週剩 29%，12-27 22:45 重設；Codex 每週剩 100%，1-02 重設；API 點數約剩 34 美元。
- 引擎那條線會讓第一次打開變快，但沒有承諾改得掉多少；目標數字是主席的起點，不是使用者訂的。

## 使用者說過的（動之前先看）
- 盤面（12-23）：「現在3D還是太假，目標是"真實"」「人眼的真實感來源是光」。照片樣本不缺，缺的是物理堆疊；漆藝技法要先學仔細再動手。
- 金粉：很喜歡大片的；加深度後「看起來舒服多了」，但嫌大小形狀單一，所以有了 12-20 的三種片加圓粒。代價是中等大小的片變少、金色不如之前滿；要「大片再多一點」時，先調小 `M_CELL_B` 出圖給使用者看。圓粒是我們自己的設計，沒有史料根據。
- 「出處」這個詞，使用者會讀成收錄數量；講來源時寫「資料來源」。
- 12-24 的四個選擇（入口頁做有內容的介紹頁、漆齡預設不改、栞分天而距離交給 Google 地圖、地圖圖示沿用篩選列的類別圖示）在 [`DECISIONS.md`](DECISIONS.md)。
- 首頁介面（12-25）：「Ui一整個色塊在哪很慘」「不要藍色 太搶眼 莫蘭迪色系去找」「單色 真的用印感」。壓在房間上的東西不要實心色塊，不能比文箱搶眼；定案的樣張與做法在 `.shots/kiriko/README.md`（本機），定的事在 [`DECISIONS.md`](DECISIONS.md)。

## 要使用者回答的
- 目前沒有。issue 2 使用者 12-25 晚同意後已關；再有人回報篩選列全黑，另開一張並先問瀏覽器。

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
