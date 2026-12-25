# 0052 夜間的主光是一支燭：蓋面、造形、影子與紙讀同一個位置

狀態：採用
日期：2026-12-25

## 背景

夜間原本是同一扇窗、同一個方向，只換成冷色與較低的亮度（0028、0046），畫面讀起來是調暗的白天。使用者 2026-12-24 要求做「夜間的光」。蓋面、造形、落影、背景紙各有自己的著色方式，若各自調夜色，光的來處就會對不上。

## 決定

- 夜間的主光是一支和蠟燭，位置、顏色、亮度、火的大小與擺動只寫在 `room.js` 的 `ROOM.candle`。窗光降成微弱的月光，仍在原來的方向，沿用日間烘好的光圖當它的反射。
- 四個地方讀同一個位置 `uKeyAt`（日間是方向，夜間是點）：蓋面與盒身的著色器、three.js 的方向光（`room-env.js` 的 `patchRoomTint` 把方向與衰減換成點光）、紙上的影子（0051）、背景紙的光（`backdrop.js` 的 `paintLight`，用同一台相機把畫面反推到紙平面）。
- 燭放在觀者對面的左後方，靠近蓋面會把它鏡射到眼睛的位置。金片只要斜 16 度就會閃；放在左前方要斜 56 度，金粉只會被照亮。
- 手燈對造形改由觀者這一側照（`ROOM.lamp.front`），否則站起來的正面背光。日間不變。
- 燭火動的是位置，不是亮度；蓋面中央的亮度擺動不超過 5%。減少動態時不動。
- 背景的紙畫成燭光正下方的樣子，再乘上光的分布；金霞與紋樣也在光底下。

## 放棄的做法

- 為夜間另外烘一套光圖（24 張、約 1.8 MB）：同一個燭位的光追圖和即時畫面並排，影子形狀與亮度分布一致，看不出缺了金屬互相映照。
- 點光源的陰影圖（六面）：造形的影子仍用一張平行光的陰影圖，方向取燭到蓋面中央；蓋面邊緣的影子方向因此略有偏差。

## 後果

- 夜間畫面的金比窗光時代暖而亮，盒前兩面牆是暗的。
- `patchRoomTint` 多依賴 three 的 `lights_fragment_begin` 片段名，升級時缺了會直接報錯。
- 盒內（內壁、懸盤、紙）沒有烘燭光的反射。
- 改了 `ROOM.candle` 要重出夜間的影子圖與 34 張夜間靜態圖。

## 證據

- `src/studies/toji/plate/room.js`、`src/studies/toji/plate/room-env.js`、`src/studies/toji/plate/three-pack.js`、`src/studies/toji/plate/three-renderer.js`、`src/studies/toji/backdrop.js`、`scripts/room.test.mjs`
- `docs/plans/2026-12-25-paper-and-light.md`、`docs/adr/0028-plate-room-one-source-environment-drawn-from-it.md`、`docs/adr/0046-still-light-is-traced-ahead-and-baked.md`、`docs/adr/0051-the-boxs-shadow-is-worked-out-on-the-paper.md`
