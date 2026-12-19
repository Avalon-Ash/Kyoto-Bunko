# 0036 從盒裡飛出的卷用盒子自己畫的那一支

狀態：採用
日期：2026-12-19

## 背景

ADR 0033 讓卷從中間那支捲軸的位置展開，但起飛那一刻，盒裡的立體捲軸換成網頁畫的平面紙帶，沒有厚度、金帶與金箔；夜間另鋪一層象牙色再淡成紺紙。盲評的連續感停在 2 分。盒裡的捲軸本來就是對的，缺的是交接。

## 決定

- 開卷時，`study.js` 的 `rollPicture` 重畫一次文箱，沿中間那支捲軸的外框把它剪下、轉平，隨軸線一起交給 `onOpenVolume`。外框由 `SCROLLS` 與當下投影算出，不另寫尺寸。
- `UnrollOrigin` 以選填的 `picture` 帶著這張圖，取代 `source`。標籤入口沒有圖，動作照舊。
- `src/lib/unroll.ts` 決定卷的位置：轉平時等比放大（上限 `ROLL_GROWTH_MAX`），紙收在卷的中線裡不外露；展開時卷沿紙的下緣走到尾軸的位置，在 `ROLL_FADE` 之間讓給尾軸。
- 圖放在卷面旁邊，不在裡面，否則卷面的裁切會切掉軸首。動畫結束或中止時移除。
- 修訂 0033 的兩點，其餘照舊：從盒子開卷時不再是「等厚紙帶」；夜間起點的象牙色紙層與 `--volume-box-paper` 拿掉。仍只動 `clip-path`、`transform`、`opacity`。

## 放棄的做法

- 用生成圖另做一支卷（彩圖、高度、法線）：盒裡的捲軸形狀已經對，另做的要在每個區、晝夜與視窗大小重新對光，才會和盒裡那支一樣。
- 讓捲軸留在 WebGL 裡飛：卷面蓋住文箱時文箱停止重畫，這是先前的效能修正；改回每幀重畫會抵銷它。

## 後果

- 盒子的材質、燈光或捲軸尺寸改了，飛出的卷自動跟著改。
- 開卷時多畫一次文箱。圖以螢幕解析度取下，放大時略軟。
- 減少動態、靜態備用圖或渲染失敗時沒有圖，卷照 0033 淡入。

## 證據

- `src/studies/toji/study.js`、`src/lib/unroll.ts`、`src/lib/unroll.test.ts`、`src/components/DetailView.tsx`
- `docs/adr/0033-volume-unrolls-from-what-opened-it.md`、`docs/adr/0008-bunko-controller-decoupling-and-zoom.md`
