# 給合約總管：skill 與文件對不上的地方（引擎體檢線，第 1、2 步）

日期：2026-12-26　提出：京都「圖像引擎體檢」線主席。只列差異，全域 skill 沒有改（正本在 `C:\Git\_contracts`）。

實測都在同一台：7800X3D、RTX 4070 與 AMD 內顯、Chrome 159 無頭、D3D11、three 0.186.1，2026-12-26 03:03～03:44 獨占機器。指令與完整數字在 [`2026-12-26-engine-audit-accounts.md`](2026-12-26-engine-audit-accounts.md)。

## 寫錯的
| 我們寫的 | 公開來源寫的 | 實測的 | 建議 |
|---|---|---|---|
| `realtime-rendering/references/perf-geometry.md`「shader 編譯」：「ANGLE 的 D3D11 後端預設用最高的最佳化等級」 | 是第二高。ANGLE [`Renderer11.cpp:3155`](https://github.com/google/angle/blob/b96aa213020821979fe859d8ac7f5e76e4ab674d/src/libANGLE/renderer/d3d/d3d11/Renderer11.cpp#L3155) 用 `D3DCOMPILE_OPTIMIZATION_LEVEL2`；微軟[常數頁](https://learn.microsoft.com/en-us/windows/win32/direct3dhlsl/d3dcompile-constants)寫 LEVEL2 是「second highest」 | `fxc` 編京都蓋面：`/O2` 與 `/O3` 都是 6.8 秒、同樣 8,416 個指令；`/Od` 1.0 秒 | 改成「第二高的等級（/O2）」；補一句「/O3 在我們的例子沒有差」 |

## 不完整，照做會吃虧的
| 我們寫的 | 公開來源寫的 | 實測的 | 建議 |
|---|---|---|---|
| 同一節：迴圈裡的 `texture()` 會讓 ANGLE 加 `[loop]`／`[flatten]`，只講編譯時間 | flutter_scene [PR 502](https://github.com/bdero/flutter_scene/pull/502) 也只量編譯（13.8 → 8.5 秒） | 京都相反：拿掉屬性，編譯 6.8 → 8.2 秒。每格也受影響：獨顯 1.51 → 1.10 ms；內顯 121 → 39～44 ms，但別種減法一樣救得回來，不能算在攤平頭上 | 補一句「攤平也會讓每個像素多跑分支；編譯與每格兩個都要量」。內顯那組標成京都單例、機制未明，**不要寫成通則** |
| 同一節：「正式版設 `renderer.debug.checkShaderErrors = false`」 | three 0.186.1 `WebGLProgram.js` `onFirstUse`：關掉後連 `LINK_STATUS` 都不查，`onShaderError` 不會被呼叫。PlayCanvas `webgl-shader.js:312` 編完只查一次 | 事先編好的程式查起來約 0.02 秒。第一格才建的程式不同：查記錄時排在驅動編機器碼後面，主執行緒卡 0.7～1.0 秒（5 次） | 加兩句：靠 `onShaderError` 做退路的不能直接關（京都 ADR 0022）；真正要避免的是有程式拖到第一格才建 |
| 「載入與記憶體」：預編之後實際畫一幀暖機【他庫，效果沒量】 | PlayCanvas、drei 的做法 | 成立。預編完的第一次繪製仍卡：RTX 4070 0.93～1.29 秒（5 次），內顯 1.8～1.9 秒；驅動快取是熱的時候 0.18～0.22 秒 。照做後（先畫一次、同一任務清掉、等 fence 才放行）主執行緒最長卡頓 880 → 42 ms | 換成實測，補上「等 fence」這一步，不然只是把卡頓往後挪；註明那是顯示卡驅動在編機器碼；主執行緒會不會一起卡，看第一格有沒有同步查詢 |
| 「幀預算」：畫面縮成四分之一像素，「變快很多就是填充率，幀率不變就是主程式」 | — | 有中間的情況：121 → 62 ms，主程式每格只有 1 ms。原因是網格切太細，三角形邊上的像素重複計算；換粗格子整格 121 → 60～73 ms | 加第三種：「只快一點、主程式又很閒，查網格密度」 |
| 全部檔案都沒提「透明＋雙面」畫兩次 | three 0.186.1 `Material.js:418–431`、`WebGLRenderer.js:2165–2175`；平的片用 `forceSinglePass = true` | 京都 3 片粉蒔每格畫 6 次，內顯合計約 1 ms | 加進「每幀的固定開銷」 |

## 環境事實（`windows-env`）
| 我們寫的 | 公開來源寫的 | 實測的 | 建議 |
|---|---|---|---|
| 「只有要量弱顯示卡下限時才故意用內顯」，沒寫怎麼指定 | — | 不加旗標拿到 4070；`--force_low_power_gpu` 不生效（12-25 書院台那輪量的，這次沒重試）。`--use-adapter-luid=0,<編號>` 可以，編號在登錄檔 `HKLM\SOFTWARE\Microsoft\DirectX` 的 `AdapterLuid`，每次開機會變 | 補上做法 |
| 量 FPS 的段落沒提更新率 | — | 同一晚無頭 Chrome 的更新率從 240 變 60、再變 55（畫面間隔 4.2 → 16.7 → 18 ms），原因推測是螢幕休眠 | 比每格時間用顯示卡計時，不用畫面間隔 |

## 專案文件（由京都自己改，不必轉）
| 我們寫的 | 實測的 | 建議 |
|---|---|---|
| `docs/PRODUCT_STATE.md` 第 11 行：蓋面冷編譯 5.0–5.2 秒、冷快取到實景 8.1–9.7 秒 | 7.8～9.4 秒；10.4～12.6 秒（兩種機器狀態，見報告） | 換數字 |
| `docs/TOOLING.md`、材質表提案 §8.12：換一個 uniform 名字就排除快取 | 只排除 Chrome 的；驅動的快取仍是熱的，漏掉第一格約 1 秒 | 改用每次不同的數字（要 1e-3 左右；更小會被不透明度 1 吃掉） |
| `docs/adr/0018` 後果：編譯期間頁面不卡 | 編譯期間對，但編完後的第一格仍卡 0.9～1.3 秒 | 新 ADR 寫明，舊文不改 |
