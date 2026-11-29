# 0029 蓋的幾何與部件的姿勢數字只定義在 lid.js

狀態：採用
日期：2026-11-29

## 背景

耦合體檢（`docs/plans/2026-11-29-coupling-audit.md` #1–#3）列出蓋的同一組數字寫在多處：畫面半寬 360×230 有四份（`vocab.js` 的 `PLATE`、GLSL 的 `K_HALF`、`M_HALF`、`export-glb.js`），軟隆起 17 三份，邊緣淡出 44／6 兩份，穹（高 3.2、半寬 370×240）五份，其中 `DOME_GLSL` 沒有人 import；部件離地 .35／樹 .6、站起區間 .1–.7、差分步長 1.5 在 GLSL 與 CPU 鏡像 `poseKit` 各寫一份，沒有測試綁住；開蓋位移 360／650 與樞紐 y −48 在 GLSL 寫了六份，盒繩固定點另寫 ±48。改一份漏一份時畫面不報錯，只會錯位或量測失準。使用者 2026-11-29 同意做這三條。

## 決定

- **正本**：蓋的畫面範圍、蓋頂（穹）範圍與高度、軟隆起高度與邊緣淡出、部件／樹／霞的離地高度、站起區間、差分步長、開蓋位移、傾斜樞紐，只定義在無 import 的 `src/studies/toji/plate/lid.js`（`LID`）。畫面（360×230）與蓋頂（370×240）仍是兩個量，分別寫成欄位。
- **JS 讀表**：`vocab.js` 的 `PLATE` 就是 `LID.picture`；`box.js` 的穹與蓋緣、`interaction.js` 的 `LID_HALF_X`／`LID_HALF_Z`、`export-glb.js` 的 `poseKit`、`three-renderer.js` 的盒繩樞紐都讀 `LID`。
- **GLSL 讀注入的常數**：`three-pack.js` 的 `LID_GLSL` 把表印成具名常數（`glslFloat`，不經 `toFixed`），用 `#ifndef` 守住，一個著色器包含多段也只定義一次。開蓋與傾斜由 JS 文字樣板 `lidPoseGlsl` 展開在六處，不抽成 GLSL 函式（ADR 0028 的 B0：抽函式會讓金片閃點翻面）。
- **死碼**：刪 `DOME_GLSL`。
- **守門**：`scripts/lid.test.mjs` 檢查 `LID_GLSL` 逐值等於表，以及 `three-pack.js`、`export-glb.js`、`box.js`、`three-renderer.js`、`interaction.js` 不再寫這些字面值。

## 放棄的做法

- **開蓋與傾斜抽成 GLSL 函式 `kyotoLidPose`（體檢書 #3 的建議）**：ADR 0028 實測同類改動會讓金片閃點翻面，改用文字樣板，展開後的算式與改前相同。
- **把 CPU 鏡像的算式與 GLSL 共用一份**：GLSL 與 JS 無法共用算式；只把數字收成一處，算式仍兩份。
- **把盒身側面的尺寸（372.6、373.5 等）也收進表**：那是盒身的造形，不是蓋的幾何，這次不動；`backdrop.js` 的盒影輪廓同理。

## 後果

- 著色器字串改變，部署後訪客冷編譯一次（期間顯示降級圖，ADR 0018）。
- 改 `LID` 的任一欄，畫面、烘焙、CPU 鏡像、穿模量測與盒繩一起變；畫面範圍改了要重產降級圖與 parts-hash 基準。
- 算式仍有 GLSL 與 `poseKit` 兩份：改算式（不是數字）時兩邊都要改，`plate-clip` 是唯一的對照。

## 證據

- `docs/plans/2026-11-29-coupling-audit.md`（#1–#3、§6）、`docs/plans/2026-11-29-burn.md`
- `docs/adr/0017-no-coupling-one-material-table.md`、`docs/adr/0018-plate-precompile-with-still-placeholder.md`、`docs/adr/0028-plate-room-one-source-environment-drawn-from-it.md`
- `src/studies/toji/plate/lid.js`、`src/studies/toji/plate/three-pack.js`、`src/studies/toji/plate/export-glb.js`、`src/studies/toji/plate/box.js`、`src/studies/toji/interaction.js`
- `scripts/lid.test.mjs`
