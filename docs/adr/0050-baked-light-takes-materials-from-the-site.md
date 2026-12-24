# 0050 烘光用的材質由網站自己的著色器交出來，盒身的光也烘

狀態：採用
日期：2026-12-24

## 背景

0046 把不動的光用光追算好烘進圖集，但留了兩個缺口：蓋面的梨子地在光追裡當成單一顏色，盒身沒有烘。光追要梨子地的反射率；在 Python 裡把畫法重寫一次，兩邊遲早不同。另外造形上的手燈是點光源，照度隨距離平方倒數增加、沒有上限，金閣站起來貼著燈時整片發白；蓋面的著色器用的是另一種較緩的落差。

補充 0046「後果」的最後一條；0046 其餘不變。

## 決定

- 光追用的反射率只從網站自己的著色器取：開發模式 `?ground` 交出 `window.__kyotoGround`，`scripts/bake-light.py` 讀它當材質。不在 Python 重畫梨子地。
- 光圖的版面與盒身的範圍只寫在 `src/studies/toji/plate/room.js` 的 `BAKED_LIGHT`。
- 手燈的落差只寫在 `room.js` 的 `ROOM.lamp`，蓋面與造形共用同一個。
- 盒身兩面牆的光存成「佔蓋面受光的比例」，由盒身自己的著色器上色；牆腳原本用乘暗做的漸層拿掉。
- 盒身的顏色只做一次色調與編碼，和蓋面相同。

## 放棄的做法

- 把磨過的金調暗來擋發白：暗一成擋不住數倍的照度。
- 整張存盒身的反射光：會把金粉的顆粒糊掉，每張也大約多 25 KB。

## 後果

- 重烘要先開 dev server 與 Chrome；改了梨子地或盒身的畫法也要重烘。
- 每區每季多下載 5.4～10.9 KB。
- 盒身由偏淺的卡其色變成和蓋面同一種深色梨子地（十一區日夜）。
- 手燈照到的金比之前暗一些，日間手燈在金上的效果較溫和。
- 還沒烘的：盒內（內壁、懸盤、紙）、蓋緣與盒口的金線。盒內壁的著色器仍編碼兩次。
- 守門：`scripts/room.test.mjs`（光圖尺寸要符合版面、盒身不重複編碼、手燈落差）。

## 證據

- `src/studies/toji/plate/room.js`、`src/studies/toji/plate/room-env.js`、`src/studies/toji/plate/three-pack.js`、`src/studies/toji/plate/three-renderer.js`
- `scripts/bake-light.py`、`scripts/plate-ground.mjs`、`scripts/relief-places.mjs`、`scripts/room.test.mjs`
- `docs/agent-runs/2026-12-24-plate-light-2.md`
- `docs/adr/0046-still-light-is-traced-ahead-and-baked.md`
