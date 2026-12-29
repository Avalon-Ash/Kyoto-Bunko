# 0065 紙上盒影擋掉多少光，由每個時段自己的房間算

狀態：採用
日期：2026-12-29

## 背景

盒子在紙上的影子把屋外來的光分成三份：開著的窗、高障子、四周的餘光（0060）。三份各占多少是 `ROOM.shadow.day` 的一組常數，從秋天正午的光追讀出來，全年日夜共用。太陽走到窗外的下午與黃昏，窗光占的從三成變成五到八成，用同一組數字，影子裡的紙就太亮，影子的邊還多一條斜線。影子落到桌面時，也用紙的比例拿掉日光；桌面的亮大半是鏡面映的庭院，盒子擋不掉，於是影子偏暗偏紅。

修訂 0060「紙上從屋外來的光分三份」那條的「三份的顏色在 `ROOM.shadow.day`」，其餘不變。

## 決定

- **三份的比例每個時段一組**，寫在 `box.json` 的 `calibration`：`window`、`round`，剩下的是高障子。`bake-box-room.py` 的 `comes_from()` 從那個時段的全景圖算，全景圖本來就有，不必多追。
- **紙沒曬到太陽時不是一樣亮**：白天另存 `fall`，一條二次式，從房間圖扣掉太陽後擬合。夜裡燭光的落差照舊由著色器算。
- **桌面有自己的一組**：`desk`（桌面沒曬到時的亮度）與 `sun.desk`（太陽在桌面上多出幾倍）。紙與桌面的界線取撕邊的外側。
- `ROOM.shadow.day` 只留 `soft`（高障子的張角），那是幾何，不隨時段變。

## 放棄的做法

- 每個時段追一次盒子的影子存成圖：開蓋、傾斜時對不上，0051 就是為此不存圖。
- 逐像素讀房間圖算比例：房間圖在畫布後面，由瀏覽器疊，著色器讀不到。

## 後果

- 改了房間圖或全景圖，跑 `bake-box-room.py --calibration` 重算（約 7 分鐘），不必重追。
- 桌面的比例只量紙前面那一條，影子落到窗邊或右側桌面時是近似。
- 盒壁彈回紙上的光沒有算，緊貼盒子左壁的紙黃昏比光追暗約 17／255。

## 證據

- `scripts/bake-box-room.py`、`scripts/room.test.mjs`、`scripts/sky-page.test.mjs`
- `src/studies/toji/plate/ground-shadow.js`、`src/studies/toji/plate/room-probe.js`、`src/studies/toji/plate/room.js`
- `docs/adr/0051-the-boxs-shadow-is-worked-out-on-the-paper.md`、`docs/adr/0060-the-sun-comes-in-at-the-window.md`
