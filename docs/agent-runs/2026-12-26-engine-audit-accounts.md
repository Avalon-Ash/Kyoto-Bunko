# 圖像引擎體檢：第 1、2 步（分帳與對外對照）

日期：2026-12-26　分支 `claude/gracious-hugle-ba8e8c`（從 `main` `f5e7ca6` 切）　開案書：[`../plans/2026-12-25-engine-audit.md`](../plans/2026-12-25-engine-audit.md)

（分帳的數字待量，先放對外對照。）

## 對外對照：公開來源怎麼做，我們怎麼做

每列標明是**讀碼**還是**實測**。公開來源的版本與行號在 [`2026-12-25-benchmark-sources-engine.md`](2026-12-25-benchmark-sources-engine.md)；這裡只列這一輪自己重讀過原始碼的，three 讀的是專案裝的 0.186.1。

### 一、冷編譯
| 公開做法 | 我們 | 差在哪 |
|---|---|---|
| three `compileAsync`（`WebGLRenderer.js` 1515 起）：先編、好了才畫 | 同（`three-renderer.js` `compilePrograms`，ADR 0018） | 一樣。陰影深度程式不在範圍內，我們也沒另外補 |
| flutter_scene PR 502：迴圈裡的 `texture()` 會讓 ANGLE 加 `[loop]`／`[flatten]`；改 `textureLod` | 蓋面只有一處符合：`mEdgeOut`（`three-pack.js` 760 起，6 圈各兩次 `texture()`）。20 次的光痕迴圈裡沒有取樣；兩處 8 圈的迴圈用的是 `texelFetch`，不算 | 開案書的線索把光痕迴圈算進去了，讀碼看不成立 |
| 同一個 PR 的另一半：同一段程式被內聯四份，改成一個迴圈後從 9.0 秒降到 4.8 秒 | 蓋面主體寫了 7 次 `mNashiji`、11 次 `mMetal`、4 次 `mSheet`、3 次 `mHirame`，每次都展開一份 | 同一類問題，我們的份數更多 |
| PlayCanvas `webgl-shader.js` 312：編完後只查一次 `LINK_STATUS`，失敗才去拿記錄 | `checkShaderErrors = true`（`three-renderer.js` 126），每支程式首次使用都拿三份記錄 | 不能照抄 three 與 model-viewer 的「正式版關掉」：ADR 0022 靠它在編譯失敗時退回靜態圖。可以關掉它、自己查一次 `LINK_STATUS`，兩邊都顧到 |

### 二、每一格
| 公開做法 | 我們 | 差在哪 |
|---|---|---|
| model-viewer `Renderer.ts` 299 起：幀間隔的滑動平均大於 60 ms 降一級解析度、小於 40 ms 升一級，停下來補一張全解析度 | 固定 `min(dpr, 1.5)`（`view.js` 61） | 慢的顯示卡沒有任何退路 |
| three 手冊 rendering on demand、model-viewer `shouldRender`：畫面沒變就不畫 | 盒子合著時一直畫：沒人碰時 30 格，手一動就每格都畫（`study.js` `tick`） | 這是設計（閒置時光會自己掃過去），不是漏寫；要省得先決定光要不要停 |
| three `shadowMap.autoUpdate = false` 加 `needsUpdate` | 每格重畫陰影圖，桌機 2048² | 盒子會傾、鳥會動，不是每格都不變 |
| three 對「透明＋雙面」材質畫兩次（先背面、再正面），並且每次都設 `needsUpdate`（`WebGLRenderer.js` 2165 起）；文件叫人用 `forceSinglePass` 關掉（`Material.js` 425） | 粉蒔（遠山、霞）的材質是 `transparent` 加 `DoubleSide`（`three-renderer.js` 523 與 `physical`），沒設 `forceSinglePass` | 平貼在蓋面上的片被畫兩次，每格還重算兩次程式的鍵；開案書沒列到 |
| model-viewer、r3f 傳 `high-performance`；three 預設 `default` | `low-power`（`renderer.js` 45 附近） | 規格說只是提示；這台的實際行為見分帳 |

### 三、載入
| 公開做法 | 我們 | 差在哪 |
|---|---|---|
| model-viewer 用 `poster` 蓋住首次編譯 | 同一件事：靜態圖墊著（ADR 0018） | 一樣 |
| model-viewer `model-viewer-base.ts` 709 起：模型與環境 `Promise.all` 並行 | 圖集與光圖等 CPU 烘完才開始抓（`buildWard` 尾端 `loadReliefPicture`） | 可以提前發請求 |
| `web-guidance` 的預載指引：晚才被發現但關鍵的檔用 `preload` | `three-renderer` 那包、圖集、靜態圖都要等主程式跑起來才發現 | 沒有任何預載 |
| 字型的做法沒有查到同類來源（首頁一次要三套明體） | 一條 `fonts.googleapis.com` 樣式擋著首次繪製 | 量了再說 |
