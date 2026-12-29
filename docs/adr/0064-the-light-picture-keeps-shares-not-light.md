# 0064 光圖只存份額，光的亮度與顏色由頁面自己的房間給

狀態：採用
日期：2026-12-29

## 背景

0046 的光圖存的是「某一種固定的光之下，每一點送回相機的光」，以秋天正午前後的書院為準。0058 之後盒子映的是光追的書院，一季九個時刻各不相同，光圖裡卻還帶著那一種光：頁面只能把它當成比例去除，除數又不是同一個東西。三個症狀：黃昏與夜裡部件偏亮；部件底下的影子靠一張另外畫的接觸陰影場補；季節只少了部件的區沿用秋天的圖，落葉的影子留在沒有落葉的盒上（`docs/plans/2026-12-29-shape-material-then-one-bake.md` 第 3、5 條）。

修訂 0046「決定」第一條的「每一點朝相機送回的反射光、看得到多少天空」與「後果」的「春夏沿用秋天的光」；修訂 0050「決定」裡盒身兩面牆的窗那一層。其餘不變。

## 決定

- **存份額**：有這些東西在時送回相機的光，除以什麼都沒有時送回的。沒有時刻、季節與顏色的光在裡面，頁面拿自己當下的光去乘。
- **部件**：每色一個份額，在四面一樣亮的光下算。
- **蓋面**：分四個——別的東西投來的光（RGB）、還看得到多少房間、照得到多少高窗、照得到多少燭火。前兩個在這間房真正的光下算：`room_light()` 取 `bake-box-room.py` 秋天九個時刻的全景，各自調成同樣的照度再平均。高窗與燭火大而近，影子也一起光追，光源的形狀從 `bake-room.py` 借。
- **牆**：投光照舊是佔蓋面受光的比例；天空與高窗各存份額。
- **頁面只有一處算「反射還剩多少」**：`kyotoSeen()` 與 `kyotoThrown()`（`room-env.js`），磨金、金片、漆膜都讀它。
- 盒子靜止時蓋面不用接觸陰影場，影子以光圖為準；部件被撥動時淡回即時的陰影圖與接觸陰影場。太陽的影子照舊用陰影圖，部件腳邊由「還看得到多少房間」補（`LID_FOOT_GLSL`）。
- **只拿掉部件的季節有自己的光圖**：檔名寫在季節檔的 `light`（`season.js`），型的圖集仍共用。
- 金屬件外面那層薄漆照樣乘金屬的份額當遮蔽，它映到的蓋面另外乘 `LID_SENDS`（十一區蓋面反射率的平均）：金屬從四面收光，份額裡蓋面的深色被攤淡了，薄漆卻幾乎只映到蓋面。只乘份額時，夜裡金閣屋面那層是 .100，加上之後 .046，光追約 .02。整件是黑漆的照舊。
- 盒內不烘：`BOX_INNER_SENDS` 改用光追量到的值。

## 放棄的做法

- 部件也在房間的光下算：北區四個時刻的各區平均差在 4% 內，不值得多綁一個輸入。
- 蓋面也用四面一樣亮的光：光有五到九成從庭窗那一側來，正午部件前的影子會亮成光追的 1.9 倍（用房間的光是 1.5 倍）。
- 一個時刻一張光圖：九個時刻四季，下載量是現在的三十幾倍。

## 後果

- 重烘的順序固定：房間圖 → `bake-box-room.py` → `bake-light.py`。沒有全景圖時 `bake-light.py` 會停下來說要先跑哪一支。
- 光圖從 24 張變 29 張，一次來訪仍只抓一張；一張約 75 秒烘好。
- 改了庭窗、高窗或燭火的位置，光圖要重烘；只改時刻的亮度與顏色不必。
- 還差的（`docs/KNOWN_ISSUES.md`「書院台」）：正午部件前的影子仍比光追亮；部件的法線是抹平的那一份（0063）。

## 證據

- `scripts/bake-light.py`、`scripts/bake-box-room.py`、`scripts/relief-places.mjs`、`scripts/room.test.mjs`
- `src/studies/toji/plate/room-env.js`、`src/studies/toji/plate/three-pack.js`、`src/studies/toji/plate/three-renderer.js`、`src/studies/toji/plate/season.js`
- `tools/box-trace/lid.py`、`tools/box-trace/compare.py`、`tools/box-trace/inside.py`
- `docs/adr/0046-still-light-is-traced-ahead-and-baked.md`、`docs/adr/0050-baked-light-takes-materials-from-the-site.md`、`docs/adr/0058-the-box-mirrors-the-traced-room.md`
