查證日：2026-12-25（星數、push 日、授權、archived 皆當天用 `gh api` 查）
誰查的：claude-sonnet-5-6（執行環境顯示的模型名稱，未另經工具查證）
怎麼查的：用 `gh api` 抓指定 tag／commit 的原始碼，行號由 `grep -n` 取得；只讀不跑，沒有任何一條在瀏覽器實測過。

讀的版本：three.js tag `r186`｜drei `cde4f6a`｜model-viewer `84aa2eb`｜filament `e617d5e`｜Babylon.js `2ffa3d5`｜PlayCanvas `c76b6ff`｜three-gpu-pathtracer `6d3b42f`（HEAD，0.0.31）與 tag `v0.0.24`。
網址格式：`https://github.com/<repo>/blob/<版本>/<路徑>#L<起>-L<迄>`。
星數與最後 push：three ★122633／12-24（MIT）、drei ★10340／12-08（MIT）、model-viewer ★8471／12-23（Apache-2.0）、filament ★20948／12-23（Apache-2.0）、Babylon ★26798／12-25（Apache-2.0）、PlayCanvas ★17590／12-25（MIT）、pathtracer ★2225／12-25（MIT），皆未 archived。
專案現況（`package.json`）：three `^0.186.0`；找不到 `@react-three`／`drei` 相依，所以 drei 只能當寫法參考。

## G1 金屬映出自己的場景

| 來源 | 星數與最後 push | 它怎麼做 | 不適用／注意 | 沒確認 |
|---|---|---|---|---|
| mrdoob/three.js `r186`：`src/extras/PMREMGenerator.js` L93-L131、L332-L424<br><https://github.com/mrdoob/three.js/blob/r186/src/extras/PMREMGenerator.js> | ★122633／12-24 | `fromScene(scene, sigma, near, far, {size, position})` 以內部 90 度透視相機從 `position` 拍六面，轉成預濾波的環境圖；`sigma>0` 時先模糊。預設 near 0.1、far 100、size 256、位置原點。拍攝時關掉 tone mapping。 | near/far 要包住整個房間；`position` 要放在盒子附近而非預設原點。一次性成本，房間或燈變了要重拍。 | 以我們房間的尺度、光照單位拍出的亮度是否合用。 |
| 同上：`examples/jsm/environments/RoomEnvironment.js` L15-L26、L33-L57、L172-L180<br><https://github.com/mrdoob/three.js/blob/r186/examples/jsm/environments/RoomEnvironment.js> | 同上 | 範例「房間」就是一個 `Scene`：內面朝內的大盒、幾個方塊、點光與自發光面，檔頭註解示範交給 `fromScene` 使用。 | 是示意房間，只能當流程範本。 | 無。 |
| pmndrs/drei `cde4f6a`：`src/core/Environment.tsx` L123-L209、`src/core/Lightformer.tsx` L18-L75<br><https://github.com/pmndrs/drei/blob/cde4f6aedb2a8a2cc22ea6b6b5209ce4dca3d823/src/core/Environment.tsx> <https://github.com/pmndrs/drei/blob/cde4f6aedb2a8a2cc22ea6b6b5209ce4dca3d823/src/core/Lightformer.tsx> | ★10340／12-08 | `<Environment>` 有子物件時，把子物件放進另一個虛擬 `Scene`，用 `CubeCamera` 拍到 HalfFloat 的 `WebGLCubeRenderTarget`（預設 256、拍 1 次），再設成場景的環境圖。`Lightformer` 是 `toneMapped=false`、顏色乘上 `intensity` 的發光面片。 | 需要 React Three Fiber，專案沒有。拍的是子物件組成的虛擬場景，不是主場景。 | 無。 |
| google/model-viewer `84aa2eb`：`packages/model-viewer/src/three-components/TextureUtils.ts` L272-L300、`EnvironmentScene.ts` L198 起<br><https://github.com/google/model-viewer/blob/84aa2eb0c6b7798ae761dc5abb3647af13b6a72f/packages/model-viewer/src/three-components/TextureUtils.ts> <https://github.com/google/model-viewer/blob/84aa2eb0c6b7798ae761dc5abb3647af13b6a72f/packages/model-viewer/src/three-components/EnvironmentScene.ts> | ★8471／12-23 | 用程式建 `EnvironmentScene`，以 `CubeCamera(0.1, 100)` 拍到 256 HalfFloat cube，暫時關 tone mapping、用線性色彩空間，再做一次 sigma 0.04 的模糊。 | 拍的是內建中性棚，不是主場景。原始碼註解提到 Safari 上 dispose 暫存 target 會出事（L337-L342）。 | 之後在哪裡轉 PMREM。 |
| mrdoob/three.js `r186`：`examples/webgl_materials_cubemap_dynamic.html` L83-L93、L149；`src/cameras/CubeCamera.js` L178、L253<br><https://github.com/mrdoob/three.js/blob/r186/examples/webgl_materials_cubemap_dynamic.html> <https://github.com/mrdoob/three.js/blob/r186/src/cameras/CubeCamera.js> | ★122633／12-24 | 主場景裡放 `CubeCamera`，動畫迴圈裡每幀 `update(renderer, scene)`，材質直接用 `cubeRenderTarget.texture` 當 `envMap`；`update` 結尾設 `needsPMREMUpdate`。 | 每幀六面，成本高；靜態房間拍一次即可。拍之前通常要把反射體藏起來（做法見 G2 的 bpcem 範例 L223-L231）。 | 無。 |

建議照哪一個原樣重現：three `r186` 的 `examples/webgl_loader_ldraw.html`（`PMREMGenerator.fromScene(new RoomEnvironment())` 設給 `scene.environment`，行號見下行）。版本相同、不加相依，之後把 `RoomEnvironment` 換成自己的房間、用 `options.position` 指定拍攝點。
行號：`webgl_loader_ldraw.html` L43、L98、L102（<https://github.com/mrdoob/three.js/blob/r186/examples/webgl_loader_ldraw.html>）。

和 G2 的關係：G1 是 `fromScene`，G2 的官方範例是 `CubeCamera` 加 `pmremTexture`，兩條拍攝管線不同。做 box projection 時拍攝點要對上盒心（PlayCanvas 範例 L148-L149 註解；bpcem 拍攝點 y=-49、盒心 y=-50）。

## G2 照位置修正的環境反射（box projection）

| 來源 | 星數與最後 push | 它怎麼做 | 不適用／注意 | 沒確認 |
|---|---|---|---|---|
| mrdoob/three.js `r186`：`examples/webgpu_materials_envmaps_bpcem.html` L72-L100、L223-L231；`src/nodes/functions/material/getParallaxCorrectNormal.js` L21 起<br><https://github.com/mrdoob/three.js/blob/r186/examples/webgpu_materials_envmaps_bpcem.html> <https://github.com/mrdoob/three.js/blob/r186/src/nodes/functions/material/getParallaxCorrectNormal.js> | ★122633／12-24 | `CubeCamera` 拍到 512 HalfFloat 的 `CubeRenderTarget`；拍攝位置在 `updateCubeMap` 裡被設成地板位置（蓋掉 L80 的初值），拍時隱藏地板。材質 `envNode = pmremTexture(target, getParallaxCorrectNormal(reflectVector, 盒尺寸, 盒心))`。函式從像素世界座標沿反射方向求與盒面交點，回傳交點減盒心。範例盒尺寸 (200,200,100)。 | 只有 `WebGPURenderer`＋TSL 版本。在 `r186` 的 WebGL envmap chunk 搜不到 box projection。範例是透視相機。 | 用 WebGPURenderer 的 WebGL2 後備能否跑。 |
| pmndrs/drei `cde4f6a`：`src/core/useBoxProjectedEnv.tsx` L23、L60-L100<br><https://github.com/pmndrs/drei/blob/cde4f6aedb2a8a2cc22ea6b6b5209ce4dca3d823/src/core/useBoxProjectedEnv.tsx> <https://github.com/mrdoob/three.js/blob/r186/src/renderers/shaders/ShaderChunk/envmap_physical_pars_fragment.glsl.js> | ★10340／12-08 | 用 `onBeforeCompile` 把同一套交點函式塞進標準材質，在漫射取樣方向與反射方向兩處各修正一次。 | **它替換的字串是 `inverseTransformDirection(...)`（L76、L82）；`r186` 的 `envmap_physical_pars_fragment.glsl.js` L8、L31 已改用 `transformNormalByInverseViewMatrix`／`transformDirectionByInverseViewMatrix`。照字面比對不會命中；推論會無聲失效。** | 沒實跑；drei 宣告支援 three `>=0.159`。 |
| BabylonJS/Babylon.js `2ffa3d5`：`packages/dev/core/src/Shaders/ShadersInclude/helperFunctions.fx` L219-L233、`reflectionFunction.fx` L81-L91、L133-L134；`Materials/materialHelper.functions.ts` L309-L314、L1230、`Materials/standardMaterial.pure.ts` L1580<br><https://github.com/BabylonJS/Babylon.js/blob/2ffa3d5373d4dbb79afa63bf659eb993881661b6/packages/dev/core/src/Shaders/ShadersInclude/helperFunctions.fx> <https://github.com/BabylonJS/Babylon.js/blob/2ffa3d5373d4dbb79afa63bf659eb993881661b6/packages/dev/core/src/Shaders/ShadersInclude/reflectionFunction.fx> <https://github.com/BabylonJS/Babylon.js/blob/2ffa3d5373d4dbb79afa63bf659eb993881661b6/packages/dev/core/src/Materials/materialHelper.functions.ts> <https://github.com/BabylonJS/Babylon.js/blob/2ffa3d5373d4dbb79afa63bf659eb993881661b6/packages/dev/core/src/Materials/standardMaterial.pure.ts> <https://github.com/BabylonJS/Babylon.js/blob/2ffa3d5373d4dbb79afa63bf659eb993881661b6/packages/dev/core/src/Materials/Textures/renderTargetTexture.pure.ts> | ★26798／12-25 | 反射貼圖有 `boundingBoxSize` 時開 `USE_LOCAL_REFLECTIONMAP_CUBIC`，反射向量經 `parallaxCorrectNormal`（與盒面求交、取最近、減盒心）後才取樣；另傳 `boundingBoxPosition`。`CubeTexture` 與 `RenderTargetTexture`（`renderTargetTexture.pure.ts` L599-L620）都有這兩個屬性。 | 是 Babylon 的材質系統，只能抄數學。 | StandardMaterial 傳 `supportLocalProjection=true`（L1580）；PBR 材質是否也是，未確認。`ReflectionProbe` 整條流程沒實跑。 |
| playcanvas/engine `c76b6ff`：`src/scene/shader-lib/glsl/chunks/lit/frag/cubeMapProject.js` L3-L26；`examples/src/examples/graphics/reflection-box/example.mjs` L3-L8、L130-L133、L146-L162、L233、L241、L385-L417、L426-L429<br><https://github.com/playcanvas/engine/blob/c76b6ff5c608484d46be0047803697ef97634b68/src/scene/shader-lib/glsl/chunks/lit/frag/cubeMapProject.js> <https://github.com/playcanvas/engine/blob/c76b6ff5c608484d46be0047803697ef97634b68/examples/src/examples/graphics/reflection-box/example.mjs> | ★17590／12-25 | 材質設 `cubeMapProjection = BOX` 與 `cubeMapProjectionBox`。範例在盒心放 probe，拍 256 HDR cube，拍完用 `EnvLighting.generateAtlas` 預濾波。註解明說要從盒心拍。shader 同樣是求交後減盒心。 | PlayCanvas 專用 API。球與環面放在 probe 不畫的層，所以它們不出現在反射裡（L7-L8、L233、L241）。 | 無。 |
| google/filament `e617d5e`：`filament/include/filament/IndirectLight.h` L48-L49；`docs_src/src_markdeep/Filament.md.html` L1788<br><https://github.com/google/filament/blob/e617d5e7de692885c60b940c521f4a9c4eb25e39/filament/include/filament/IndirectLight.h> <https://github.com/google/filament/blob/e617d5e7de692885c60b940c521f4a9c4eb25e39/docs_src/src_markdeep/Filament.md.html> | ★20948／12-23 | 文件描述 local light probe 的概念（依周圍幾何做投影）；`IndirectLight` API 註明目前只用於「無限遠」的 distant probe。 | 沒有可抄的 box projection 實作。 | shader 目錄沒有逐檔搜遍。 |

正交相機：上述修正都用像素的世界座標，平面上各點會得到不同取樣方向；這是由公式推得，沒有實測。

建議照哪一個原樣重現：three `r186` 的 `webgpu_materials_envmaps_bpcem`。它是唯一官方、同版本、完整（拍攝＋材質）的範例。重現後若專案留在 `WebGLRenderer`，把同一函式用 `onBeforeCompile` 接到上表 `r186` 的新函式名上（drei 的架構可參考，字串要改）。

## G3 閃粉、金屬片、glints

| 來源 | 星數與最後 push | 它怎麼做 | 不適用／注意 | 沒確認 |
|---|---|---|---|---|
| mrdoob/three.js `r186`：`examples/jsm/textures/FlakesTexture.js` L7、L27；`examples/webgl_materials_physical_clearcoat.html` L84-L104<br><https://github.com/mrdoob/three.js/blob/r186/examples/jsm/textures/FlakesTexture.js> <https://github.com/mrdoob/three.js/blob/r186/examples/webgl_materials_physical_clearcoat.html> | ★122633／12-24 | 在 canvas 上以平面法線色打底，畫 4000 個半徑 3-6 px、法線隨機傾斜的圓點，當法線貼圖重複 10×6、`normalScale` 0.15、anisotropy 16；材質 `clearcoat 1`、`clearcoatRoughness 0.1`、`metalness 0.9`、`roughness 0.5`。 | 靜態貼圖，不是真正的 glint 模型；閃爍來自法線與反射方向隨視角變化。範例用透視相機與 HDR 環境圖。用 `Math.random`，每次圖不同。正交相機下靠環境圖本身的明暗變化才看得出顆粒（推論）。 | 在我們的盒面尺度下是否閃爍或走樣。 |

真正的 glint 模型：沒找到合格的 WebGL／three 實作（見檔尾）。

建議照哪一個原樣重現：three 的 `FlakesTexture` 加 clearcoat 車漆範例。官方、同版本、幾乎零成本；不夠再另立題目評估移植 glint 論文。

## G4 透明漆層蓋在金屬片上（clearcoat）

| 來源 | 星數與最後 push | 它怎麼做 | 不適用／注意 | 沒確認 |
|---|---|---|---|---|
| mrdoob/three.js `r186`：`ShaderChunk/lights_fragment_maps.glsl.js` L55-L57、`lights_physical_pars_fragment.glsl.js` L587、`ShaderLib/meshphysical.glsl.js` L210-L216（皆在 `src/renderers/shaders/` 下）<br><https://github.com/mrdoob/three.js/blob/r186/src/renderers/shaders/ShaderChunk/lights_fragment_maps.glsl.js> <https://github.com/mrdoob/three.js/blob/r186/src/renderers/shaders/ShaderChunk/lights_physical_pars_fragment.glsl.js> <https://github.com/mrdoob/three.js/blob/r186/src/renderers/shaders/ShaderLib/meshphysical.glsl.js> | ★122633／12-24 | 漆層用自己的法線與粗糙度再取一次同一張環境圖（同一個 `getIBLRadiance`），乘 `EnvironmentBRDF`。最後：整個底層輸出乘 `(1 - clearcoat*Fcc)`，再加漆層高光乘 `clearcoat`。 | 因共用 `getIBLRadiance`，在那裡做 box projection，底層與漆層都吃得到（推論，未實跑）。底層能量只扣一次，和 Filament 文件不同。 | 漆層是否改底層 F0（沒讀 `lights_physical_fragment`）。 |
| google/filament `e617d5e`：`docs_src/src_markdeep/Filament.md.html` L806 起、L2356-L2368<br><https://github.com/google/filament/blob/e617d5e7de692885c60b940c521f4a9c4eb25e39/docs_src/src_markdeep/Filament.md.html> | ★20948／12-23 | 漆層是第二個等向性介電高光葉，IOR 1.5（F0 0.04）、GGX＋Kelemen＋Schlick。直接光：底層乘 `(1-Fc)` 再加漆層。文件的 IBL 列表：漫射乘 `(1-Fc)`、高光乘 `(1-Fc)` 的平方。有漆層時建議重算底層 F0。 | 是模型說明，不是 three 的寫法。 | 無。 |
| 同 repo：`shaders/src/surface_light_indirect.fs` L366-L381、L425-L443<br><https://github.com/google/filament/blob/e617d5e7de692885c60b940c521f4a9c4eb25e39/shaders/src/surface_light_indirect.fs> | 同上 | 實際 shader：`Fc = F_Schlick(0.04,…)*clearCoat`，`Fd`、`Fr` 各乘一次 `(1-Fc)`（不是平方），再加漆層的預濾波反射。 | 與上列文件的平方不一致，以何者為準依需求判斷。 | 為何不一致。 |

建議照哪一個原樣重現：three `MeshPhysicalMaterial` 的 clearcoat（直接用內建）。Filament 文件當觀念對照。

## G5 瀏覽器光追當對照答案

| 來源 | 星數與最後 push | 它怎麼做 | 不適用／注意 | 沒確認 |
|---|---|---|---|---|
| gkjohnson/three-gpu-pathtracer `v0.0.24`（tag commit 2026-02-21）：`README.md` L90、L575-L582；`src/core/PathTracingRenderer.js` L285-L304；`src/shader/bsdf/bsdf_functions.glsl.js` L186-L200；`src/core/WebGLPathTracer.js` L315-L317<br><https://github.com/gkjohnson/three-gpu-pathtracer/blob/v0.0.24/README.md> <https://github.com/gkjohnson/three-gpu-pathtracer/blob/v0.0.24/src/core/PathTracingRenderer.js> <https://github.com/gkjohnson/three-gpu-pathtracer/blob/v0.0.24/src/shader/bsdf/bsdf_functions.glsl.js> <https://github.com/gkjohnson/three-gpu-pathtracer/blob/v0.0.24/src/core/WebGLPathTracer.js> | ★2225／12-25 | WebGL2 路徑追蹤器 `WebGLPathTracer`，逐步累積樣本。依投影矩陣判斷正交相機。有 clearcoat 葉。`scene.environment` 是 cube 時轉成 equirect。只支援 `MeshStandardMaterial`／`MeshPhysicalMaterial`。 | peer `three >=0.180.0`（含 0.186）。不支援 instanced geometry；貼圖的 wrap／filter 要一致；點光、聚光、平行光需開 MIS；自發光不做 MIS（收斂慢）。自訂 shader 不會被追蹤。 | 在 0.186 實際能否跑、我們場景的收斂時間。 |
| 同 repo HEAD `6d3b42f`（0.0.31）：`README.md` L116-L121、`src/webgpu/API.md` L304-L340<br><https://github.com/gkjohnson/three-gpu-pathtracer/blob/6d3b42fe524e6edd303a26d0c2cb4d1193f5a23f/README.md> <https://github.com/gkjohnson/three-gpu-pathtracer/blob/6d3b42fe524e6edd303a26d0c2cb4d1193f5a23f/src/webgpu/API.md> <https://github.com/gkjohnson/three-gpu-pathtracer/blob/6d3b42fe524e6edd303a26d0c2cb4d1193f5a23f/package.json> | 同上 | 改為 WebGPU compute 的 `WebGPUPathTracer`，可追 node 材質（有列限制）。 | 需要 WebGPU；`package.json` 的 peer 為 `three >=0.188.0`，專案 0.186 不符。README 自述尚不穩定。 | 無。 |

能當什麼參考：房間內多次反彈、軟陰影、清漆加金屬在環境光下「大致該長怎樣」。不能當：自訂 shader 效果的答案，也沒有看到任何 glint／閃粉模型（靠法線貼圖的閃粉算得到，屬推論）。

建議照哪一個原樣重現：`v0.0.24`（最後的 WebGL 版，`v0.0.25` 起 README 要求 WebGPU）。版本相容、支援正交相機。

## 找過但不採用

- tomix1024/IBLGlints-Demo（`c477fc7`，★12，最後 push 2025-07-03）：有 Deliot–Belcour 2023 與 Kneiphof–Klein 的 glints HLSL，但沒有查到整體授權（個別雜湊檔帶 MIT 聲明，另含 Unity 套件授權）、星數低、超過一年沒更新、基於 Unity HDRP。日後要移植 glint 模型時可當線索。
- Deliot–Belcour 專案頁（ggx-research.github.io）：程式碼連結是 Google Drive 檔案，不是 repo，沒下載。
- LasseWestmark/Sparkle-Shader-Unity（★38，最後 push 2017-12-07）：太舊、Unity。
- glint／sparkle 的 GitHub 搜尋（`glint language:glsl`、`real-time glints`、`glints threejs`、`glitter shader threejs`、`sparkle glitter shader`、`glinty appearances`、`glints binomial`、`Zirr Kaplanyan glints`、`glinty BRDF shader`）：結果是 Minecraft 附魔光、無關專案、個位數星的示範，或沒有結果。
- drei `Sparkles`：只看檔名判斷是粒子效果，不是表面閃粉（沒讀原始碼）。
- Babylon、PlayCanvas、Filament、pathtracer 的檔案樹以 `glint|sparkl|glitter|flake` 過濾（排除圖檔與 third_party），沒有看到相關原始碼。
- KhronosGroup/glTF-Sample-Viewer（★1502，12-20）：抓到的檔案樹裡沒看到 shader 檔，沒再往下查。
