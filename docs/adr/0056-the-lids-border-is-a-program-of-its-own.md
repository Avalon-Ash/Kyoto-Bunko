# 0056 蓋緣的邊框是自己的一支著色器程式

狀態：採用
日期：2026-12-26

## 背景

蓋面的盤面與蓋緣邊框原本在同一支片段著色器裡，用一個 `if` 分開。內顯（AMD，1440×810，南區）每格要 121 ms。讀 ANGLE 產的 HLSL 與實測，慢的原因是兩半湊在一起：

- 盤面那一側的描邊 `mEdgeOut` 迴圈裡有 `texture()`（隱含 LOD）。D3D 不准分支裡有這種迴圈，ANGLE 就把外面九層 `if` 全標成攤平，最外層正是「邊框或盤面」。
- 邊框那一側有三層金片的迴圈。攤平之後，每個盤面像素都把它跑完。
- 內顯對攤平的金片層數是跳的：0、1、2、3 層各 22、25、38、101 ms。為什麼跳，要看驅動的機器碼，沒有查到。

## 決定

- 蓋面分成兩支程式、兩個網格：盤面 `kyoto-ground`（`MAKIE_GROUND_FRAG_GLSL`）、邊框 `kyoto-ground-border`（`MAKIE_BORDER_FRAG_GLSL`）。兩支讀同一批頂點；跨界的格子兩邊都有，片段用同一個條件各自丟掉對方的像素，所以不重不漏。這個條件只定義一次（`ON_BORDER_GLSL`）。
- 之後改蓋面與盒側的著色器照這幾條：
  1. 迴圈裡（含迴圈呼叫的函式）不用 `texture()`、`fwidth`、`dFdx`、`dFdy`。要取樣用 `textureLod`，或在 `main` 最前面算好導數再用 `textureGrad`。`mEdgeOut` 是唯一的例外。
  2. 一個 `if` 的兩邊不各放一套金片；兩種表面就用兩支程式。
  3. 新東西不加進描邊那一串 `if`（`uCoatK` 與各個 `ck==…`）：它們仍是攤平的，每個像素都會跑。只有某種材質要的，放在 `rc==…` 的分支裡。
  4. 每次改蓋面都重量每格與冷編譯：`perf-engine.mjs frame --igpu --sets base,byProgram`、`compile --gpu --programs … --only lid`。

## 放棄的做法

- 只把 `mEdgeOut` 改成 `textureLod`：每格也會變快，但冷編譯多 1.4～1.9 秒，畫面差 0.06%。
- 把盤面各材質抽成函式：ADR 0013 量過，冷編譯由 10～15 秒增到 32～49 秒。
- 減少金片：改到使用者定的樣子。

## 後果

- 內顯每格 121 → 38 ms（十一區 37～43 ms），獨顯 1.51 → 1.03 ms；第一次打開到盒子出現，獨顯 10.1 → 8.6 秒，內顯 11.2 → 8.4 秒。
- 十一區日夜共 44 張：獨顯和同一版拍兩次的雜訊分不出來；內顯有 10 點差 1 級，主席接受。開蓋與傾斜的姿勢、手機實機、這張以外的內顯沒有驗。
- 陰影圖裡跨界的格子畫兩次，深度相同。
- `scripts/plate-fences.test.mjs` 守兩件事：迴圈裡沒有隱含 LOD 的取樣（`mEdgeOut` 除外）、兩支程式丟像素的條件互補。第 2、3 條沒有測試，靠審 diff。
- 回退：還原 `6a58fad`。

## 證據

- commit `6a58fad`
- `docs/plans/2026-12-26-lid-programs.md`、`docs/agent-runs/2026-12-26-engine-audit-accounts.md`
- `src/studies/toji/plate/three-pack.js`、`src/studies/toji/plate/three-renderer.js`、`scripts/perf-engine.mjs`
- `docs/adr/0013-no-coupling-ssot-and-material-table.md`、`scripts/plate-fences.test.mjs`
