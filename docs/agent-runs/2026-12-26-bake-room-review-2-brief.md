# 交辦：`scripts/bake-room.py` 第二次只讀審查（2026-12-26，金線第 2 步之前）

無人值守：不要寫計畫、不要等確認，現在就讀檔，把完整結果直接輸出在最後的回覆裡。
不要跑任何終端機指令。不載入任何 skill。不讀工作資料夾以外的檔。不改任何檔。全程用繁體中文。

## 目標與成果
`scripts/bake-room.py`（Python、Mitsuba 3）把首頁文箱後面的書院房間預先光追成圖。今天凌晨剛改過木頭、障子紙、窗的木件、垣與楓；主席接著要改「屋內的光從哪來」。動之前要一份獨立的讀法：剛改的部分有沒有錯，下面的改法有沒有洞。

## 範圍
只讀：`scripts/bake-room.py`、`scripts/bake-light.py`、`scripts/room-places.mjs`、`scripts/room-pictures.test.mjs`、`docs/adr/0053-the-room-behind-the-box-is-traced-ahead.md`、`docs/agent-runs/2026-12-26-bake-room-review.md`（上一次的回覆；已修的不要再列）。

## 主席打算怎麼改
1. **拿掉公式環境**：`environment()`（取自 `bake-light.py` 的 `room()`）不再用在屋內那一遍。
2. **房間補成封閉的**：天井、疊、右牆、背牆、左牆、後窗上下左右的壁。左牆在盒心左 900 mm（首頁的圖看不到），相機移到房間裡（現在 `CAMERA_BACK` 是 4000 單位，1 單位約 0.537 mm）。
3. **主光是左牆上一扇高的障子**：紙是面光源，位置由 `ROOM.keyDir` 導出，讓盒心收到的光平均方向等於 `ROOM.keyDir`；亮度讓盒心面朝 `keyDir` 的照度等於網站的方向光（`ROOM.key.day × ROOM.direct.key.day.intensity`）。
4. **屋外是一張方向圖**（envmap：天、雪或苔的地面、竹垣、遠林，數值取 `SEASONS`），光只從後窗的開口與後窗的障子紙進來。日間的天改成薄雲的中性白。屋外照物理比院子圖的數值亮約 6 倍（同一個天光照在左障子上、透過一張紙，要對得上第 3 點的亮度）。
5. **屋內那一遍不再放塗黑的院子**：院子是 0.071 的模型，會擋住照進屋裡的天光。改成：算一次完整的屋內（窗外看得到 envmap），再用 `max_depth=1` 算一次「直接看到的 envmap」，相減，剩下的就是屋內自己的份。
6. 夜與月：燭照舊是 `flame_light()`；屋外用 `night_sky`、`moon`、燈籠畫同一張方向圖；左障子給月光，量照 `ROOM.shadow.night.sky × ROOM.candle.moon`。
7. 院子那一遍（`garden`）、`air()`、`tone()`、`exposure_for()` 不改。

## 要回答的
1. 今天凌晨改的部分（`timber`、`sawn`、`desk`、`washi`、`window`、`fence`、`maple`、`stamp`）有沒有會讓圖算錯的地方。
2. 上面七點各有沒有洞：特別是第 5 點相減的邊緣與降噪、`trace()` 的 `FIREFLY` 截斷、面光源紙的 BSDF、相機近裁面會不會切到東西、`seen_through()` 與 `composed()` 還成不成立、`moon` 沿用 `night_garden`、`exposure_for()` 會不會因為屋外變亮而跑掉。
3. `room-pictures.test.mjs` 與 `room-places.mjs` 的摘要：這樣改之後哪些輸入不再影響圖、該從摘要拿掉；哪些該加。

## 報告格式
每條一列：`檔案:行號｜問題｜會造成什麼｜建議｜CONFIRMED 或 PLAUSIBLE`。行號用搜尋工具查。依嚴重度排序，最多 15 條，沒有把握的不要湊數。最後用十行以內說：七點裡哪一點你會改做法、為什麼。

## 時限
約 15 分鐘；到了先交已完成的部分。
