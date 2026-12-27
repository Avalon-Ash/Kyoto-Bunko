# 0058 盒子映光追的書院，和房間圖用同一個曝光與顯影

狀態：採用
日期：2026-12-28

## 背景

房間圖換成光追的書院之後（0053、0055），盒上的金映的還是公式畫的舊房間（0028）。盒子還有自己的兩條色調映射：造形用 three 的 NeutralToneMapping，蓋面與盒側用 `mFinish` 乘 1.25。兩條都在紙的亮度附近和房間圖接得上，但夜裡很早就到頂：同一個曝光下，近燭的金在場景線性約是光追的兩倍，左角燒白。使用者的準則是「我要真實物理」；12-26 看過草圖後選「金片也變，保留閃光」。

## 決定

- **盒子讀的房間是一份資料**：`scripts/bake-box-room.py` 從蓋面中央追出每季的日、月與一張燭，連同球諧、房間六面的位置寫進 `plate/room/box/`。`room-probe.js` 是唯一載入者，夜間把月與燭依點燃的程度合成一張，著色器只讀一張 `uProbeMap`。
- **顯影也只有一份**：曝光、日間的白點、曲線由同一支腳本照 `bake-room.py` 的 `tone()` 算好，寫在 `box.json` 的 `calibration`；`kyotoShown()` 是盒子唯一的曲線，部件、盒側與蓋面都經過它。0055「盒子用自己的色調映射」那一段由本篇取代，那篇其餘照舊。
- **每盞光只給一次**（0046）：燭不在全景圖裡，用方向光加逐點距離衰減；日間高障子的光在全景圖裡，寬的反射瓣不再加方向光。
- **金不是紙**：蓋面上的金收燭光用微面元的瓣（`kyotoFlame()`，瓣寬是金片原有的 `M_CHIP_LOBE`），不是餘弦漫射。閃光那一瓣不動。
- **沒有全景圖就照舊**：全部放在 `uProbeExposure > 0` 後面，0028 的公式房間留作備援，也是全景圖下載完之前的樣子。
- **著色器的改寫集中在 `room-env.js`**（`patchTracedRoom`、`patchNashijiRoom`、`patchLidPars`）：對 `three-pack.js` 的文字做一次性替換，錨點不在就丟錯。取樣不用隱含導數（0056）。

## 放棄的做法

- 盒子保留自己的曲線，另加一個「眼睛適應」的倍數：多一個要調的數字，而且兩邊還是不同一條曲線。
- 蓋面沿 three 的 `envMap` 走：蓋面不用 three 的光照，漆膜、金粉、三層金片要各自的瓣寬。
- 蓋面每次取樣混兩級模糊（three 的 `textureCubeUV`）：瓣寬固定，讀最近的一級，取樣少一半。
- 夜間在著色器裡分別讀月與燭兩張：內顯蓋面每格多約 0.6 ms。

## 後果

- 量具 `tools/box-trace/` 用網站自己的材質追出標準圖，在場景線性比：秋、北區近看，夜間正面對屋面的比和光追差 0%，白天差 −19%（換之前 −20%）；蓋面十處取樣，夜間即時對光追在 0.76～1.11 倍，白天 0.89～1.12 倍。
- 內顯每格 GPU 時間多約 2.6 ms（約 30.2 → 33.0）；獨顯首次編譯蓋面 5.5 → 7.3 秒，期間照舊顯示靜態圖（0018）。
- 已知的差別：部件投在蓋面上的影子比光追短。標準圖把部件邊緣扶成直牆，網站的網格在邊緣緩降到漆面。
- 改房間、天或 `tone()` 要重跑 `scripts/bake-box-room.py`；只改顯影用 `--calibration`。`scripts/room.test.mjs` 比對兩邊的房間編號與曲線。

## 證據

- `scripts/bake-box-room.py`、`src/studies/toji/plate/room-env.js`、`src/studies/toji/plate/room-probe.js`、`src/studies/toji/plate/room/box/box.json`
- `tools/box-trace/trace.py`、`tools/box-trace/compare.py`、`docs/agent-runs/2026-12-26-room-for-the-box.md`、`docs/agent-runs/2026-12-26-gold-sketch.md`
- `docs/plans/2026-12-25-gold-mirrors-the-room.md`
