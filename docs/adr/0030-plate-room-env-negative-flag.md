# 0030 部件的環境圖可在窗旁加黑旗

狀態：採用
日期：2026-12-04

## 背景

ADR 0028 讓環境貼圖就是 `room.js` 的房間，只允許 `ROOM_ENV.fill` 偏離蓋面的天光比例。B10 §1 量到立起部件的金只亮在中位數、高光不夠，Neon 整面提亮的那輪讓金變粉。金繼與 glsl-studies `metals/lib/03` 的做法是讓反射環境在亮窗旁有刻意的暗面（負補光黑旗），金反射到窗的地方亮、反射到黑旗的地方深。

## 決定

- 環境貼圖可以有第二個偏離房間的旋鈕：`ROOM_ENV.flag`（`offset`、`radius` 以窗的角半徑為單位，`depth` 是中心遮掉的比例），只在 `room-env.js` 畫，蓋面不受影響（蓋面不吃 `scene.environment`）。
- 部件金的環境反射可沿物件軸做彎折法線的異向高光（`brushBend`，值在 `mat.js` 的部件外觀），只改底層鏡面的環境取樣；不用 three.js 內建 `anisotropy`（部件 UV 不是切線）。
- 其他沿用 0028：房間正本仍只在 `room.js`，環境仍只烘一張日色貼圖，日夜差別只經 `ROOM_ENV.gain`。

## 放棄的做法

- 把房間主光加倍、降金屬度（B10 的 Neon 輪）：金變粉米色、反差沒了。
- three.js 內建 `anisotropy`：切線從 UV 推，Kyoto 部件的 UV 存棲點與木紋偏移，推出來是錯的。
- 只調 `fill`：白天 5/11 通過，夜間背光被提亮。

## 後果

- 部件的金與銀反射多了一塊暗面；調窗或 fill 時要一起看黑旗。蓋面 0 差異的驗證照 0028。
- 部件著色器多一段環境取樣補丁，綁 three.js `lights_fragment_maps` 的字串；字串對不上時丟錯，退回降級圖（ADR 0022）。

## 證據

- `src/studies/toji/plate/room-env.js`
- `src/studies/toji/plate/mat.js`
- `docs/plans/2026-12-01-b10.md` §1、§6
- `docs/agent-runs/2026-12-04-b10-astra-s1b.md`
