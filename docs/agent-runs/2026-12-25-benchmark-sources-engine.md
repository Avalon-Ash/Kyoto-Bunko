查證日：2026-12-25
誰查的：Claude 子代理；型號依工作階段環境資訊為 claude-sonnet-5-6（非工具查證）
怎麼查的：`gh api` 抓原始檔到暫存區後用 grep／sed 查行號；Khronos 兩頁用 WebFetch（回答是摘要工具轉述）；WebSearch 只用來找線索。沒有跑任何程式、沒有量效能。

版本與倉庫資料（`gh api repos/...`，2026-12-25；皆未封存）

| repo | 讀的版本 | 星數 | 最後 push | 授權 |
| --- | --- | --- | --- | --- |
| mrdoob/three.js | tag r186 | 122633 | 12-24 | MIT |
| pmndrs/react-three-fiber | d23a8b4b6415ba8df3516a37d379c076c5343e28 | 34658 | 12-08 | MIT |
| pmndrs/drei | cde4f6aedb2a8a2cc22ea6b6b5209ce4dca3d823 | 10340 | 12-08 | MIT |
| google/model-viewer | 84aa2eb0c6b7798ae761dc5abb3647af13b6a72f | 8471 | 12-23 | Apache-2.0 |
| pmndrs/detect-gpu | 880b69188f4f155ff090ffe8b5d911a1294f8d58 | 1232 | 12-20 | MIT |
| google/angle | b96aa213020821979fe859d8ac7f5e76e4ab674d | 4148 | 12-25 | gh 回 NOASSERTION |
| CloudAI-X/threejs-skills | 9dd1234d3a3bbc23be6d0d46bce63c2962b940c6 | 5665 | 12-23 | MIT |
| bdero/flutter_scene | PR #502（已合併，e97bf958b326c835f8b4698ad27dd8b44742e344） | 1081 | 12-25 | MIT |

model-viewer 的 `src/...` 一律在 `packages/model-viewer/` 底下，下表省略這段前綴。

網址格式：`https://github.com/<repo>/blob/<版本>/<路徑>`。下表路徑省略這段前綴。

## E1 著色器冷編譯

| 來源 | 星數與最後 push | 它怎麼做 | 對我們不適用或要注意的 | 你沒確認的 |
| --- | --- | --- | --- | --- |
| three r186 `src/renderers/WebGLRenderer.js` 1358–1382、1396–1499、1515–1573 | 122633／12-24 | `compile` 先收集燈光，再走訪場景裡的 Mesh／Points／Line／Sprite，對每個材質呼叫 `getProgram`（透明雙面材質編背、正兩次）。`compileAsync` 呼叫 `compile` 後，每 10 ms 查各材質 `currentProgram.isReady()`，全好才 resolve。有 `KHR_parallel_shader_compile` 時第一次查詢立即做，沒有時先等 10 ms。 | `compile` 只在 `_nodesHandler`（節點材質）非空時呼叫 `shadowMap.render`（1454）；一般 WebGL 材質路徑不處理陰影深度材質，所以陰影深度程式不在預編範圍。`isReady` 只看 `currentProgram`，雙面透明的第一個變體不在等待清單內（推論：`currentProgram` 在 2303 每次 `getProgram` 覆寫）。場景的燈光與環境要在呼叫前設好（1389 註解）。 | 後製 pass、背景、PMREM 等不在傳入場景裡的程式是否被涵蓋：依 1460 起的走訪推斷不會，未實測。 |
| three r186 `src/renderers/webgl/WebGLProgram.js` 861–985、992–1007；`webgl/WebGLPrograms.js` 384 | 同上 | `linkProgram` 後不立刻查狀態。`isReady` 在有擴充時查 `COMPLETION_STATUS_KHR`（0x91B1）；沒有擴充時一開始就回 true。第一次取 uniforms／attributes 時跑 `onFirstUse`。 | 沒有擴充時 `compileAsync` 的 Promise 不代表編完，卡頓仍發生在首次使用（992–993 註解）。 | 使用者機器上擴充是否可用。 |
| three r186 `WebGLRenderer.js` 160–196；`WebGLProgram.js` 863–945 | 同上 | `debug.checkShaderErrors` 預設 true：首次使用時取 program 與兩個 shader 的 info log 並查 `LINK_STATUS`。設 false 則整段略過。官方註解說正式版可關掉換效能，開發期建議開著。`onShaderError` 只取代錯誤回報。 | 關掉後編譯失敗不會有訊息。這些同步查詢的主要代價是逼主執行緒等編譯；先 `compileAsync` 再首次使用時，等待應已結束（推論）。 | 成本的毫秒數：原始碼與註解都沒給。 |
| Khronos `KHR_parallel_shader_compile` 規格 https://registry.khronos.org/webgl/extensions/KHR_parallel_shader_compile/ | 非 repo | 提供不阻塞的 `COMPLETION_STATUS_KHR` 查詢；沒有它就無法在不冒阻塞風險下查編譯／連結狀態。 | 它只讓主執行緒不卡，不縮短編譯本身（推論）。 | 經 WebFetch 摘要讀取。 |
| model-viewer `packages/model-viewer/src/three-components/Renderer.ts` 153–156；`src/model-viewer-base.ts` 760 起 | 8471／12-23 | 把 `checkShaderErrors` 設成只有 debug 模式才開。載入完成後等兩個 `requestAnimationFrame`（500 ms 逾時）才發 `load` 事件，註解說是等著色器編完、像素畫出。 | 在讀過的 `Renderer.ts`、`ModelScene.ts`、`CachingGLTFLoader.ts`、`model-viewer-base.ts` 裡沒 grep 到 `compileAsync` 呼叫；它靠 poster 蓋住首次編譯。 | 其他未讀檔案是否有預編。 |
| ANGLE `src/libANGLE/renderer/d3d/d3d11/Renderer11.cpp` 3155–3178；`renderer/d3d/HLSLCompiler.cpp` 224、252–289、344–350 | 4148／12-25 | D3D11 後端預設用 `D3DCOMPILE_OPTIMIZATION_LEVEL2`，依序備有 default、skip validation、skip optimization 三組旗標，前一組失敗才換下一組。帶 `ANGLE_ENABLE_LOOP_FLATTEN` 巨集編譯；遇 X3531／X4014／X3504 迴圈類錯誤就拿掉巨集重編一次。 | 每次失敗重試都是再一次完整 `D3DCompile`，所以有這類錯誤時冷編譯時間會加倍以上（推論）。網頁端無法改旗標。官方量測點：`HLSLCompiler.cpp` 233 的 `gpu.angle`／`D3DCompile` trace event、296 的 `D3DShaderCompilationTimeUs` 直方圖。 | Chrome 目前出貨的 ANGLE 是否就是這個 commit；在 Chrome 怎麼看到這兩項、怎麼取出產出的 HLSL。 |
| ANGLE `src/compiler/translator/hlsl/OutputHLSL.cpp` 669–675、2457、2513 | 同上 | 迴圈的呼叫圖裡有梯度運算（`hasGradientInCallGraph`）時加 `LOOP`，巨集開啟時展成 `[loop]`。含梯度迴圈的 if 加 `FLATTEN`（`[flatten]`）。 | 意思是ANGLE 認定的梯度內建函式含 `texture`、`textureProj`、`dFdx`、`fwidth` 等（`ASTMetadataHLSL.cpp` 38–47 起）；改 `textureLod` 可能避開屬性（依 PR，未實測）。 | ANGLE 沒有找到說明函式內聯或編譯時間的官方文件；`doc/DynamicShaderCompilation.md` 只講 draw 時重編（render target、頂點格式）。 |
| flutter_scene PR #502（非官方、單一專案、各量一次） https://github.com/bdero/flutter_scene/pull/502 | 1081／12-25 | 用 `fxc /T ps_5_0 /O2` 編 ANGLE 產出的 HLSL：13.8 s；拿掉 `[loop]`／`[flatten]` 後 8.5 s；`/Od` 2.2 s。兩個改法：把被內聯四次的陰影 cascade 取樣改成一個迴圈、迴圈內取樣改 `textureLod(...,0.0)`。四個打光著色器連結合計從約 23.6 s 降到 9.5 s。 | 不是 three 也不是 WebGL 網頁；數字只能當方向。`textureLod` 只在單一 mip 層貼圖上等價。 | 我們的著色器是否同樣瓶頸。 |

建議照哪一個來源原樣重現、為什麼：先用 ANGLE 的 `gpu.angle` trace 確認時間花在 `D3DCompile`，再照 flutter_scene PR 的量法（取出 ANGLE 產的 HLSL，用 `fxc` 分別量有無屬性、`/Od` 與 `/O2`），因為它能直接指出 10 秒花在哪；網頁端同時照 three 的 `compileAsync` 做法（陰影程式要另外處理）。

## E2 填充率與解析度

| 來源 | 星數與最後 push | 它怎麼做 | 對我們不適用或要注意的 | 你沒確認的 |
| --- | --- | --- | --- | --- |
| model-viewer `src/three-components/Renderer.ts` 40–45、123–132、299–337、339 起 | 8471／12-23 | 以連續渲染幀的間隔做指數平均（衰減 0.2，單次變化上限 5 ms）。平均大於 60 ms 降一級、小於 40 ms 升一級，級距 `[1, 0.79, 0.62, 0.5, 0.4, 0.31, 0.25]`，預設最低到第 3 級（0.5），`minScale` 可改。畫面停止變動時補畫一幀全解析度。 | 門檻很寬（約 17–25 fps），目標是展示器不是 60 fps。只有連續渲染時才有樣本。我們 154 ms 一格預期會降到最低級（推論）。 | 無。 |
| drei `src/core/PerformanceMonitor.tsx` 59–145 | 10340／12-08 | 在 `useFrame` 每 250 ms 算一次 fps，收 10 筆後，超過 75% 高於上界就 `factor` +0.1，超過 75% 低於下界就 -0.1；預設界線 40／60（刷新率大於 100 時 60／100）。`flipflops` 次數超過就呼叫 `onFallback` 並停止取樣。像素比由使用者在回呼裡設。型別註解寫的預設界線與程式不同，以程式為準。 | 需要 r3f。按需重畫時 `useFrame` 不跑，取樣間隔會含閒置時間而低估 fps（依 99–102 推論）。 | 無。 |
| drei `src/core/AdaptiveDpr.tsx` 4–23 | 同上 | 像素比設為 `performance.current * initialDpr`，可選 `image-rendering: pixelated`，卸載時還原。 | 只跟著 r3f 的 regress 走，本身不量效能。 | 無。 |
| r3f `docs/advanced/scaling-performance.mdx`208–327（Performance monitoring、Movement regression）；`packages/fiber/src/core/store.ts` 208–224 | 34658／12-08 | 移動時呼叫 `performance.regress()`，把 `current` 降到 `min`（預設 0.5），200 ms 沒再呼叫就回 `max`；應用自己決定依 `current` 降像素比、關後製等。`Canvas` 的預設 `dpr` 是 `[1, 2]`（`configuration.ts` 146）。 | 只處理「動的時候」；靜止畫面仍是全解析度。文件範例的 `min: 0.1` 與 `store.ts` 的 0.5 不同，以原始碼為準。 | 無。 |
| detect-gpu `src/index.ts` 98–140、166–267、332 起；`README.md` 38、70 | 1232／12-20 | 讀 WebGL renderer 字串，到 benchmark JSON 找同型號、取螢幕像素數最接近的 fps，依 15／30／60 分 tier 1–3。 | 預設在執行時向 unpkg.com 抓資料（第三方請求，可用 `benchmarksURL` 自架）。建暫時 context 要 `high-performance`，可能和我們實際用的 GPU 不同。查不到時回 tier 1。 | 內顯型號在資料裡的覆蓋度。 |

建議照哪一個來源原樣重現、為什麼：model-viewer 的 `updateRendererScale`。它只有幾個常數和一個函式、不需 r3f，而且有「靜止補一幀全解析度」，適合一只多數時間不動的盒子。

## E3 按需重畫

| 來源 | 星數與最後 push | 它怎麼做 | 對我們不適用或要注意的 | 你沒確認的 |
| --- | --- | --- | --- | --- |
| three r186 `manual/pages/rendering-on-demand.html` 42–43、105–155 行 | 122633／12-24 | 不跑 rAF 迴圈，改在 controls 的 `change` 與 `resize` 事件畫。開 `enableDamping` 時用 `renderRequested` 旗標加 `requestRenderIfNotRequested`，同一幀只排一次 rAF，render 裡呼叫 `controls.update`。手冊指出貼圖或模型載入完成、外部資料到達等變化也要重畫。 | 有持續動畫（飄雪、流光）時不會省。 | 無。 |
| r3f `packages/fiber/src/core/loop.ts` 79–80、99–122、130–153；`store.ts` 336；`docs/advanced/scaling-performance.mdx` 9–67 | 34658／12-08 | `frameloop="demand"` 時只有 `internal.frames > 0` 才畫，沒人要就 `cancelAnimationFrame` 停掉。`invalidate` 只設幀數並在停著時重啟迴圈；在 `useFrame` 內呼叫會設 2 幀。store 一變就自動 `invalidate`。 | 直接改物件（相機、uniform）React 看不到，要自己呼叫。文件提醒動畫起步前先 `invalidate`，否則會跳一下。 | 無。 |
| model-viewer `src/three-components/ModelScene.ts` 186–196；`Renderer.ts` 321–337 | 8471／12-23 | 場景有 `isDirty` 旗標，`queueRender()` 設起；`setAnimationLoop` 仍每幀跑，但 `shouldRender()` 為 false 就跳過繪製（停下後先補一幀全解析度）。 | 迴圈本身不停，只省 GPU。 | 無。 |

建議照哪一個來源原樣重現、為什麼：three 手冊的旗標寫法（沒有 r3f 依賴）；若專案已用 r3f，直接用 `frameloop="demand"`。

## E4 陰影圖只在會變時更新

| 來源 | 星數與最後 push | 它怎麼做 | 對我們不適用或要注意的 | 你沒確認的 |
| --- | --- | --- | --- | --- |
| three r186 `src/renderers/webgl/WebGLShadowMap.js` 86–97、170、370、376 | 122633／12-24 | 全域 `autoUpdate=false` 且 `needsUpdate=false` 時整個 `render` 直接返回；每盞燈另有 `shadow.autoUpdate`／`needsUpdate`，畫完自動清回 false。 | 物件、燈、陰影參數一變就要自己設 `needsUpdate`。改陰影類型會讓所有材質重編（130–150 一帶）。 | 無。 |
| drei `src/core/BakeShadows.tsx` 4–13 | 10340／12-08 | 掛上時設 `autoUpdate=false`、`needsUpdate=true`（畫一次後凍結），卸載時兩者設回 true。 | 掛上時若模型還沒載完，凍住的是不完整的陰影（推論）。 | 無。 |
| model-viewer `src/three-components/ModelScene.ts` 1342–1366 | 8471／12-23 | 自家軟陰影：內容改變時設 `shadow.needsUpdate`，`renderShadow` 只在旗標為真時重畫並清掉。 | 是它自己的 Shadow 類別，不是 three 內建陰影圖。 | 無。 |

建議照哪一個來源原樣重現、為什麼：three 原生的 `autoUpdate=false` 加在事件點設 `needsUpdate`，比 `BakeShadows` 可控（蓋子會動）。

## E5 資產與啟動的載入順序

| 來源 | 星數與最後 push | 它怎麼做 | 對我們不適用或要注意的 | 你沒確認的 |
| --- | --- | --- | --- | --- |
| model-viewer `src/features/loading.ts` 193–216、370–427 | 8471／12-23 | `poster` 是模型顯示前的靜態圖；`loading` 預設 `auto`（等同 lazy）。符合 eager、或 `reveal="auto"` 且進入視窗、或已要求關掉 poster 時才開始載；進度到 1 且已載入才撤 poster。 | 我們首頁盒子一定在視窗內，lazy 幫助不大；poster 可直接借用（編譯期間先放靜態圖）。 | 無。 |
| model-viewer `src/model-viewer-base.ts` 355–375、709–775 | 同上 | `IntersectionObserver`（`rootMargin 0`）進視窗才 `$updateSource`。模型與環境貼圖用 `Promise.all` 並行，再標記 loaded、等兩幀才發 `load`。 | 沒有在此做著色器預編。 | 無。 |
| three r186 `examples/webgl_loader_gltf.html` 56、139–148 | 122633／12-24 | 環境（`UltraHDRLoader`）與 GLTF 各自用回呼載入；GLTF 載入後、加進場景前 `await renderer.compileAsync(model, camera, scene)`，再顯示與 render。 | 傳 `targetScene` 讓燈光與環境正確。首頁若沒有外部模型，重點只剩「先設好環境再編」。 | 編譯時環境是否一定已載到：讀到的段落沒有保證。 |
| three r186 `src/loaders/LoadingManager.js` 86–145 | 同上 | `itemStart`／`itemEnd` 計數，全部完成呼叫 `onLoad`，另有 `onProgress`／`onError`。 | 只計下載項目，不管著色器編譯或 CPU 產生的貼圖。 | 無。 |

「CPU 準備與下載並行、著色器先編」的完整公開流程：讀過的來源裡沒有一個三者齊備；沒有另外用關鍵字搜尋這種流程，未確認。

建議照哪一個來源原樣重現、為什麼：three 的 gltf 範例（載入後 `compileAsync` 再顯示）加上 model-viewer 的 poster；兩者都是小段、可直接搬。

## E6 powerPreference

| 來源 | 星數與最後 push | 它怎麼做 | 對我們不適用或要注意的 | 你沒確認的 |
| --- | --- | --- | --- | --- |
| three r186 `src/renderers/WebGLRenderer.js` 81、395、3696 | 122633／12-24 | 建構子預設 `'default'`，原樣放進 context attributes。 | — | 無。 |
| model-viewer `src/three-components/Renderer.ts` 47、66–72、148 | 8471／12-23 | 預設 `'high-performance'`，可由全域 `ModelViewerElement.powerPreference` 覆寫。 | — | 為何選它，讀過的範圍沒有說明。 |
| r3f `packages/fiber/src/core/renderer.ts` 11 | 34658／12-08 | 預設傳 `'high-performance'`，`gl` prop 可覆寫。 | — | 同上。 |
| detect-gpu `src/internal/getWebGLContext.ts` 5–21 | 1232／12-20 | 偵測用 context 傳 `'high-performance'`，Safari 12 例外拿掉。 | — | 無。 |
| Khronos WebGL 1.0 規格 context attributes https://registry.khronos.org/webgl/specs/latest/1.0/ | 非 repo | 只是提示、實作可忽略；雙 GPU 系統上可能影響用哪顆。`high-performance` 只建議絕對需要時用，實作可能先照做、之後讓 context lost 再改用省電配置，所以要處理 context loss。 | 不保證切到獨顯。 | 經 WebFetch 摘要讀取。Chrome／Windows 雙顯卡筆電的實際行為：未確認。 |

建議照哪一個來源原樣重現、為什麼：照 model-viewer／r3f 傳 `'high-performance'` 並保留覆寫口，同時照規格處理 context lost；效果要實機量。

## E7 CloudAI-X/threejs-skills（只盤點）

授權 MIT（`LICENSE`，Copyright 2026 CloudAI-X）。README 5、104 行自述目標版本為 three r188（我們是 r186），並稱經原始碼審查、部分量測；各 SKILL.md 本身對個別主張沒有附出處（performance、lighting、materials、shaders、textures、loaders 六檔 grep 不到 http 連結）。下表「引用」指該條旁是否附來源。

| 檔案（`skills/` 下）與行號 | 重點主張 | 引用 |
| --- | --- | --- |
| `threejs-performance/SKILL.md` 81–83 | 片段成本隨像素比平方；建議 `min(devicePixelRatio, 2)`。 | 沒有 |
| 同上 85–87 | 靜態場景用 `shadowMap.autoUpdate=false` 加 `needsUpdate=true`，或逐燈設；每盞投影燈多一個 pass，收緊陰影相機。 | 沒有 |
| 同上 93–106 | 程式是首次用到才編；載入時 `await compileAsync`；陰影深度程式仍在首次陰影繪製時才建；`compile` 立即返回。 | 沒有 |
| 同上 43–52 | Measure First：用 `renderer.info`、`Timer`；幀間隔看不出餘裕。 | 沒有 |
| 同上 54–68 | Draw Calls：合併、instancing、`BatchedMesh`、LOD。 | 沒有 |
| 同上 70–79 | GPU Memory：KTX2、縮貼圖、`dispose`。 | 沒有 |
| 同上 89–91 | CPU：靜態物件關 `matrixAutoUpdate`。 | 沒有 |
| 同上 161–167 | Common Mistakes：`info` 計數、矩陣更新、GPU 計時、raycast 的舊寫法。 | 沒有 |
| `threejs-fundamentals/SKILL.md` 94 | 範例把像素比上限設 2 以限制填充率。 | 沒有 |
| `threejs-postprocessing/SKILL.md` 59 | composer 建立時複製像素比，之後要另外設。 | 沒有 |
| `threejs-react-three-fiber/SKILL.md` 53–54、99–108、163 | `gl`／`frameloop`／`demand` 與 `invalidate`、`regress` 自適應解析度。 | 沒有 |
| `threejs-shaders/SKILL.md` 66–70 | `ShaderMaterial` 一律 GLSL ES 3.00；`RawShaderMaterial` 要自己寫 precision 與宣告。 | 沒有 |
| 同上 92–98 | `onBeforeCompile` 每個 program 跑一次；產出不同時要定義 `customProgramCacheKey`。 | 沒有 |
| 同上 104–116 | `checkShaderErrors` 預設 true；`onShaderError` 取代回報。 | 沒有 |
| `threejs-lighting/SKILL.md` 125–143 | equirect HDR 直接指給 `scene.environment`，兩種 renderer 會自己預濾；`PMREMGenerator` 只留給由場景產生的環境。 | 沒有 |
| `threejs-loaders/SKILL.md` 23、53–64 | 可用 `RoomEnvironment` 加 PMREM；HDR 檔不需手動 PMREM；用 `scene.environmentIntensity` 調。 | 沒有 |
| `threejs-textures/SKILL.md` 74–89 | `scene.environment` 每面預濾尺寸約為圖寬四分之一（至少 256），1024 寬已達最小；省記憶體就給小檔。 | 沒有 |
| `threejs-materials/SKILL.md` 129–141 | `envMap` 增減會自動重編；`scene.environment` 照亮 Standard／Physical（WebGL 下含 Lambert／Phong）。 | 沒有 |

各檔快速上手範例的 `setPixelRatio` 未逐一列。

建議照哪一個來源原樣重現、為什麼：本題不評對錯；引用它的主張前先對照 r186 原始碼（它寫的是 r188）。

## 找過但不採用的

- WebSearch 找到的 Mozilla bug 785848、angleproject 郵件群組舊文、各專案 issue（Hinterlands、daggerfall-js-source、OneJS、gpuweb #4110、Ogre 論壇）：年代舊或單一個案、只看到搜尋摘要，沒讀原文。
- BabylonJS、playcanvas、filament、pmndrs/postprocessing：時限內沒查。
- 函式內聯對 HLSL 編譯時間的官方說明：以 ANGLE shader compile／unroll／inlining 為關鍵字沒找到，未確認。
