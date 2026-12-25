# 給合約總管：skill 與文件對不上的地方（引擎體檢線，第 1、2 步）

日期：2026-12-26　提出：京都「圖像引擎體檢」線主席。四欄：我們寫的、公開來源寫的、實測的、建議。沒量的寫「沒量」。實測的機器與指令在 [`2026-12-26-engine-audit-accounts.md`](2026-12-26-engine-audit-accounts.md)。全域 skill 的正本在 `C:\Git\_contracts`，這裡只列差異，沒有改。

## 全域 skill
| 我們寫的 | 公開來源寫的 | 實測的 | 建議 |
|---|---|---|---|
| `realtime-rendering/references/perf-geometry.md`「shader 編譯」：「ANGLE 的 D3D11 後端預設用最高的最佳化等級」 | 是第二高。ANGLE `b96aa21` `src/libANGLE/renderer/d3d/d3d11/Renderer11.cpp:3155` 用 `D3DCOMPILE_OPTIMIZATION_LEVEL2`；微軟的 [D3DCOMPILE 常數頁](https://learn.microsoft.com/en-us/windows/win32/direct3dhlsl/d3dcompile-constants)寫 LEVEL2 是「second highest」，最高的是 LEVEL3 | （待量） | 改成「第二高的最佳化等級（/O2）」 |
| 同一節：「正式版設 `renderer.debug.checkShaderErrors = false`」 | three 0.186.1 `src/renderers/webgl/WebGLProgram.js` 的 `onFirstUse`：關掉之後 `LINK_STATUS` 也不查，`onShaderError` 不會被呼叫。PlayCanvas `webgl-shader.js:312` 是編完後只查一次 `LINK_STATUS`，失敗才拿記錄 | （待量） | 加一句：靠 `onShaderError` 做退路的專案（京都 ADR 0022）不能直接關；要關就自己在編完後查一次 `LINK_STATUS` |
| `realtime-rendering` 全部檔案都沒有提「透明＋雙面」會畫兩次 | three 0.186.1 `src/materials/Material.js:418–431` 與 `src/renderers/WebGLRenderer.js:2165–2175`：先畫背面再畫正面，每次都設 `needsUpdate`；平的片用 `forceSinglePass = true` 關掉 | （待量） | 加進 `perf-geometry.md`「每幀的固定開銷」 |

## 專案文件
| 我們寫的 | 公開來源寫的 | 實測的 | 建議 |
|---|---|---|---|
| `docs/PRODUCT_STATE.md` 第 11 行：蓋面冷編譯 5.0–5.2 秒、冷快取到實景 8.1–9.7 秒 | — | （待量） | 換成新數字 |
| `docs/adr/0018`：蓋面片段程式約 12.5 萬字元 | — | （待量） | 只在新 ADR 寫新數字，舊文不改 |
