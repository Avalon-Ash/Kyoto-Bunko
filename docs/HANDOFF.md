# 京都專案交接：現在的狀態與要問使用者的事

更新：2026-12-10（V4 南區樣板回 `main`，這條線的紀錄封存）。新對話依序讀 `../AGENTS.md`、本檔、[`TODO.md`](TODO.md)、目前的開案書 [`plans/2026-12-06-rocks-v4.md`](plans/2026-12-06-rocks-v4.md)。

## 現在的狀態
- `main`＝`origin/main`（12-01 時 `51913e0`，實際以 `git log -1 main` 為準），GitHub Pages 已部署：https://avalon-ash.github.io/Kyoto-Bunko/ 。push `main` 自動部署，結果用 `gh run list --workflow deploy.yml --limit 3` 查。
- B10 做完。12-06 視覺收尾（已回 `main`）：金閣鳳凰重畫成日本絵型的側面立鳥（細頸、放射飛羽、五條長尾；形由 `scripts/phoenix-forma.gen.mjs` 寫出 `.forma`，ADR 0031 的流程不變），身翼比例與肩、腳接點經三方會談定案、使用者說對了；南區岸草放大；README 與 OG 圖重拍。岩與細線草在 TODO 第 2 項。
- **V4 岩：南區樣板已回 `main`（12-10）**。南區三簇改成瘤岩（`plate/rock-mesh.js`，數字表 `rock-common.js` 的 `LOBE_FACE`）：形照實物正面描、肉合研出剖面；材質是橄欖漆身、切金錯落成行＋行間細金粉、描割細線、孔底金粒（新材質列 `rockLobe*`，id 30–33）。使用者 12-10 核可。其他十區仍是舊尖峰岩（`crag-mesh.js`），往後的工作在 [`TODO.md`](TODO.md) 第 2 項；這條線的完整紀錄封存在 [`archive/2026-12-10-v4-minami-log.md`](archive/2026-12-10-v4-minami-log.md)，開案書 [`plans/2026-12-06-rocks-v4.md`](plans/2026-12-06-rocks-v4.md)。
  - **P4 進行中（12-10 晚，Opus 主席）**：分支 `claude/rocks-v4-p4`，工作樹 `C:\Git\_wt_kyoto_p4`（`node_modules` 是 junction，拆前先 `cmd /c rmdir`）。已做：開案書 §5.2 照合併後的程式改寫成派工用的定案段；20 簇的空間量測（不必移位置）。下一步：先自己做一區試點再派工（顧問：只在 `pagoda-bank` 驗證過描照片的做法，別區要有自己的輪廓來源）。實物那件天板只有一組岩。使用者 12-10 選「上網找江戶蒔繪的岩來描」：Sonnet 幫手找了 25 分鐘，只下載到 4 張（本機 `C:\Git\Kyoto-Bunko\.shots\ref\rock2\`，來源表在該資料夾 `README.md`），主席看過都不能用：01 是中國式的岩柱山水、02 的岩太小太低、03 與 04 更弱。Met 的 API 被幫手查太快限流；ColBase 的圖小、角度不對。之後主席照使用者「去 Yahoo 找」搜了 Yahoo!オークション（八組關鍵字、出品中＋落札相場，約 480 件縮圖，挑 16 件看大圖）：都是花鳥、山水、尖岩，沒有圓瘤相疊的岩簇，沒下載。P0 那件是少見的例子。之後使用者貼了初音調度一系的照片（本機 `C:\Git\Kyoto-Bunko\.shots\ref\rock3\`，見該資料夾 `README.md`），多簇岩可描。**北區試點已做**（`fe2629a`）：`shore-west`、`island` 照兩張描，後排瘤往前瘤底下延伸才讀成一團；島岩往下 5 讓出島松的間距。對照板 `C:\Git\Kyoto-Bunko\.shots\p4-kita-pilot.png`，**使用者否定（12-10 原話）：「又退步了，形狀不是饅頭耶」**，`fe2629a` 作廢。顧問判讀：描點太少、延伸時把凹口換成圓點、`rise` 沒從照片讀、跳過灰模關卡；而且 `rock-mesh.js` 每條輪廓都圓滑、每道邊都是圓肩，這次的參考（初音一系）是多個平面在亮的硬邊相接、有出簷與孔，可能不合現在的做法。下一步：只拿島岩做灰模探針（每個平面寫成一片，唇當脊線，試轉角留不留得住），正視與低角度兩張配照片；寫不出來就照 §8 第 4 點提案改模組。 **灰模結果（12-10）**：島岩正視、低角度都是一顆顆枕頭（`C:\Git\Kyoto-Bunko\.shots\p4-island-gray.png`，工具 `.shots/p4/gray/`）。查 `rock-mesh.js`：輪廓一律圓滑（`rounded`，第 148 行）、肉上げ邊一律圓肩（`NIKU.shoulder`，第 193 行）、面再抹平兩次（`NIKU.soften`，第 229 行），三個都是模組常數，區檔寫不出硬邊與平面，**照 §8 第 4 點停下提案**：在 `rock-mesh.js` 加一張邊的樣式表（`soft` 現行、`crisp` 新增：輪廓照點連直線不圓滑、肩寬很窄、面是平的斜面、不抹平），每顆瘤在區檔選樣式，預設 `soft`；南區不寫就不變，用部件雜湊證明南區沒動；回退就是刪掉那張表與選項。使用者同意（12-10「可以，先做島岩」）。**做了**（`f967837`）：`rock-mesh.js` 加 `EDGE` 表（`soft`／`crisp`），各區部件雜湊改前改後相同；島岩照原圖分六面重描、全用 `crisp`。灰模板 `C:\Git\Kyoto-Bunko\.shots\p4-island-crisp.png`，**等使用者看形**；過了才上材質、做北區岸邊岩與其他區。已知：陡邊在 0.5 格距下有鋸齒。 之後使用者連糾三次（內凹、接縫 V 溝、梯田），照使用者指示問三生顧問（API Fable，本機 `C:\Git\Kyoto-Bunko\.shots\v4-rocks-line\ask-sansei-stack-answer.md`）：稜在每片遠側上緣、長坡往近側收回漆面、前高於後只在接縫、不累加。`6d8284b` 照這個改（`EDGE.crisp`：`ridgeOnEdge`、`tail` 1.8、`cover`）。剖面板 `C:\Git\Kyoto-Bunko\.shots\p4-island-profile.png`，**等使用者看**。這三題使用者交給三生顧問看圖回答（`api-call` 加了 `-Images`；本機 `C:\Git\Kyoto-Bunko\.shots\v4-rocks-line\ask-sansei-3q-answer.md`）。之後又照使用者「高起處最暗是陰影線、越前越亮、法線抓一抓」把照描岩的法線放大四倍（`EDGE.shade`），並照顧問把淡色片、金片、前緣片的近緣留厚（`rise.lip`）。打光板 `C:\Git\Kyoto-Bunko\.shots\p4-island-lit.png`，**等使用者看**。顧問列的材質待辦（下一輪，一輪只改一類）：底色暖灰褐、粉做不規則疏密遮罩（頭左半與頸不撒粉）、輪廓暗帶加寬柔化、近緣奶白亮線、孔改淡色中心加暗環、金片要認得出且缺口露暗底；淡色片與頸是同一座盛起（現在是兩片）。 **蒔的定義（12-10，使用者「都去問蒔定義」）**：本機 `C:\Git\Kyoto-Bunko\.shots\v4-rocks-line\ask-maki-define-answer.md`，末尾有逐旋鈕的定義表（新材質 plain、各片底色加亮、金片黃 #c79a3e、切金格距 1.2、每片各自 stray／dust、頭左右 fade、奶白線只在近緣、片間無割線、孔改暗環加奶白芯、關掉帶狀聚集）。要動共用的 `mat.js`、`rock-common.js`、`three-pack.js` 著色器，南區用同一批材質與 `KIRI_TILE`，**先提案給使用者**：照描岩另開材質與一張「照描岩的面」表，南區不動、用部件雜湊與南區像素對照證明。主席自評：讀成相疊的一團了，但瘤面比原作平滑、像卵石，原作島岩頭上那道捲唇沒做出來（描的時候為了往下延伸把凹口拿掉了）。額度（21:18）：Claude 週剩 18%（12/13 重設）、Fable 0、Gemini 7.9%（不派 Neon）、Codex 4%（23:00 重設後再查）。
  - 部件雜湊基準刻意沒更新：`plate-parts-hash --check` 會報 W_MINAMI 變，等 P4 收尾一起 `--write`。
  - 對照板在本機 `.shots/v4/`（`fleck-tune3.png` 是定案版），不提交。
- 量測腳本與 agy 原文在本機 `.shots/vc/v4/`（不提交）。
- 待清：`C:\Git\_wt_kyoto_rocks` 已從 git 拆掉，剩一個空資料夾被別的行程佔用刪不掉（12-10）；下次開工先刪。
- 資料 733 筆。11-16 之後上線的畫面沒有人在手機實機看過。

## 要使用者回答的
（目前沒有）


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
