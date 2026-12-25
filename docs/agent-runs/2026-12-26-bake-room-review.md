# `scripts/bake-room.py` 只讀審查（2026-12-26，Gemini 4 Neon high，agy 只讀）

交辦：[2026-12-26-bake-room-review-brief.md](2026-12-26-bake-room-review-brief.md)。以下是它的回覆原文，主席還沒逐條核對。

### 一、審查問題清單（依嚴重度排序）

- [scripts/bake-room.py:565-568](file:///C:/Git/Kyoto-Bunko/scripts/bake-room.py#L565-L568)｜`fence()` 內的 `pole()` 把 `y` 和 `z` 算成同一個三角函式｜`cos(q - π/2)` 恆等於 `sin(q)`，導致四根橫竹（`rail0..3`）與頂部押緣（`tamabuchi`）全部塌成對折的 45 度扁帶，不是圓竹；法線也同時錯亂。｜改回正交圓參數（例如 `y = height + radius * np.cos(q)`、`z = FENCE_Z + out + radius * np.sin(q)`，或與 `fence-snow` 一致的 `sin`/`cos` 配對），並確認外法線朝 `+Z`。｜CONFIRMED
- [scripts/bake-room.py:1017-1018](file:///C:/Git/Kyoto-Bunko/scripts/bake-room.py#L1017-L1018)｜秋景遠山紅樹層 `wood-red` 全區埋在底層 `wood` 下方｜`wood_behind()` 的 `patch` 經 `BL.smooth(.4, .8, ...)` 落在 `[0, 1]`，因此 `420 * (1 - patch) - 424` 恆在 `[-424, -4]` mm，永遠低於 `wood`（高度差 `0`），50 萬個三角形完全不可見卻仍參與光追。｜調高位移常數（例如比照 `wood-gold` 的 `-366` 改成 `-366` 左右）讓 `1 - patch` 高峰處露出於 `wood` 上方。｜CONFIRMED
- [scripts/bake-room.py:586-592](file:///C:/Git/Kyoto-Bunko/scripts/bake-room.py#L586-L592)、[974-996](file:///C:/Git/Kyoto-Bunko/scripts/bake-room.py#L974-L996)｜`ground()` 未傳入手水鉢腳印，`tufts()` 與 `strew()` 卻有傳｜`build_garden()` 在呼叫 `dress_*` 之前就以「景石＋燈籠」建 `ground`；春夏秋的 `dress_*` 才建 `chozubachi` 並把 `feet + [foot]` 傳給 `tufts`/`strew`。因 `ground_height()` 在腳印周圍堆起 `+85 mm` 土丘，苔芽、落葉與花瓣會在手水鉢周圍凌空浮起最高 85 mm；冬雪地面也少了手水鉢旁的積雪堆。｜把 `chozubachi()` 移到 `build_garden()` 的 `ground()` 之前（或預先共用同一份 `feet`），讓地形、苔芽與落葉共用完全一致的 `feet`。｜CONFIRMED
- [scripts/bake-room.py:766-811](file:///C:/Git/Kyoto-Bunko/scripts/bake-room.py#L766-L811)｜`maple()` 讓枝條與葉片共用同一個亂數產生器 `R`｜在 `for ... in enumerate(PADS)` 迴圈裡，每簇先用 `R` 算樹枝與小枝，再依當季 `density` 用同一個 `R` 抽葉片（冬 `looks=()` 直接 `continue` 不耗用，春/夏/秋密度分別為 0.6 / 2.1 / 1.7）。從第 2 簇（`branch1..27`、`twig1..27`）起四季枝幹形狀與位置完全不同，違反 docstring 與 ADR 0053「四季共用同一棵楓」。｜拆成兩支獨立 RNG（枝幹固定 `R_wood = default_rng(91)`，葉片另開 `R_leaf`），或先走完所有枝條再走第二輪長葉。｜CONFIRMED
- [scripts/bake-room.py:1080-1081](file:///C:/Git/Kyoto-Bunko/scripts/bake-room.py#L1080-L1081)、[1193-1201](file:///C:/Git/Kyoto-Bunko/scripts/bake-room.py#L1193-L1201)｜屋內遍把四季院子全塗黑放進場景，再由 `exposure_for` 逐季對紙心定曝光｜夏秋茂密的楓葉與春櫻在屋內遍變成純黑遮蔽體（`diffuse((0,0,0))`），會隨季節不同程度擋住屋內 `envmap` 從窗外射入的光，改變 `sheet_middle` 亮度；`exposure_for(season, time_of)` 再反推整張圖曝光，讓屋內、院子與霧（`air`）的亮度隨季節葉量與日後屋內材質改動一起漂移。｜將屋內遍對院子的遮蔽與季節葉量解耦（或曝光改用固定物理基準／冬景基準，不對單季 `sheet_middle` 反推）。｜CONFIRMED
- [scripts/bake-room.py:297-320](file:///C:/Git/Kyoto-Bunko/scripts/bake-room.py#L297-L320)｜`window()` 多處木構與障子紙共面穿插｜(1) `shoji-closed0`（`[left-2*leaf, left-leaf]`）與 `shoji-slid1`（`[left-leaf-14mm, left-14mm]`）同在 `track=0`，重疊穿插 14 mm；(2) `sill` 與 `post` 在 `z=WINDOW_Z`、`x∈[right, right+post]` 共面重疊；(3) 框的立框/橫框四角、縱橫組子交點，以及 `shoji-paper` 與組子背面（`z=inner[0]`）皆完全共面。目前靠單色 `wood` 掩蓋，一旦加上方向性木紋、和紙貼圖、面取り或輸出 AOV 法線，就會出現明顯 Z-fighting。｜修正 `shoji-slid1` 軌道或滑移量避免同軌重疊；讓 `post` 從 `SILL_Y` 起算（或切開 `sill`）；框件與組子在端點退讓不重疊，並將 `shoji-paper` 往 `-Z` 微移（如 `0.2 mm`）。｜CONFIRMED
- [scripts/bake-room.py:853-864](file:///C:/Git/Kyoto-Bunko/scripts/bake-room.py#L853-L864)｜`strew()` 混用 plate 單位與實尺、平面水面篩選條件脆弱，且依賴 OBJ 物件順序｜`V` 已是 plate 單位，`y + .5` 直接加 0.5 plate 單位而非 `gmm(...)`（換算院子實尺約數 mm～逾 10 mm，讓 30 mm 花瓣懸浮在手水鉢水面與石頭上方；`/ 160` 也是 plate 單位² 魔術數）。另外 `on &= (y > lo[1] + .5 * (hi[1] - lo[1]))` 若 `choz-mizu` 是水平面（`hi[1] == lo[1]`，OBJ 厚度未確認），會退化成 `float32 si.p.y > float64 lo[1]` 導致浮瓣隨機整批被濾掉；`stone, water = basin` 也隱含假設 `chozubachi.obj` 物件順序。｜抬升量改用 `float(gmm(...))`（水面取極小值如 `gmm(1)`）、對水面省略高度下界過濾、`chozubachi()` 改回傳具名 dict。｜CONFIRMED（單位混用與公式；`mizu` 網格是否全平未確認）
- [scripts/bake-room.py:122-125](file:///C:/Git/Kyoto-Bunko/scripts/bake-room.py#L122-L125)、[501-507](file:///C:/Git/Kyoto-Bunko/scripts/bake-room.py#L501-L507)、[559-563](file:///C:/Git/Kyoto-Bunko/scripts/bake-room.py#L559-L563)、[574-577](file:///C:/Git/Kyoto-Bunko/scripts/bake-room.py#L574-L577)｜多個院子網格面法線反向，全靠 `twosided` 硬撐｜`wood_behind()`（`z` 沿軸 1 遞減）、`fence()` 的 `canes`（`t` 由 `+X` 往 `-X`）與 `fence-snow`（`q` 由 `+Z` 往 `-Z`）繞序算出的法線全部朝下或背離相機。現行因 `diffuse`/`principled` 一律包 `two(...)`（連封閉實心盒、石、燈籠、燭台也全包）才沒變黑；但 Mitsuba 的 `sh_normal`/`geo_normal` AOV 不會替 `twosided` 翻轉法線，日後加 AOV 與 `bumpmap` 會直接出錯。｜修正上述三處網格繞序讓法線朝相機／朝上；封閉實心網格移除 `twosided`。｜CONFIRMED
- [scripts/bake-room.py:1177-1182](file:///C:/Git/Kyoto-Bunko/scripts/bake-room.py#L1177-L1182)、[1299-1325](file:///C:/Git/Kyoto-Bunko/scripts/bake-room.py#L1299-L1325)｜`stamp()`、`--resume`、`traced()` 與 `night_garden` 會把舊圖當新圖或重算｜(1) `stamp()` 只雜湊 `bake-room.py`、`SITE['digest']` 與 `spp`，沒算進它匯入並用來算日間天光的 [scripts/bake-light.py](file:///C:/Git/Kyoto-Bunko/scripts/bake-light.py)（參數 `season` 也未用），改 `bake-light.py` 或日後外掛紋理檔時 `--resume` 會誤用舊 `.npy`；(2) `traced()` 只比對 `site` 不比對 `script`/`spp`，改腳本後跑 `--retone` 或單跑 `moon` 會把舊版 `.npy` 當新圖寫進 `manifest.json`；(3) `night` 跑完後若在 `moon` 當機，用 `--resume` 接續時 `night` 被跳過導致 `night_garden` 為空，`moon` 會重追一次 4 倍 spp 的院子，既浪費時間也可能讓降噪結果與 `night` 微幅不一致。｜把 `bake-light.py` 與所有外部貼圖雜湊納入 `stamp()`（外部貼圖也要進 `room-places.mjs` 的 `digest()`）；`traced()` 在非 `--retone` 情境（或 `moon` 借用 `night` 時）一併校驗 `script`；`moon` 若 `night_garden` 缺鍵優先從已存的 `night` `.npy` 讀 `[..., 3:6]`。｜CONFIRMED
- [scripts/bake-room.py:1136-1149](file:///C:/Git/Kyoto-Bunko/scripts/bake-room.py#L1136-L1149)、[1322](file:///C:/Git/Kyoto-Bunko/scripts/bake-room.py#L1322)｜`.npy` 以 `float16` 存儲有溢位／精度不足風險，且 `tone()` 缺邊界防護｜`float16` 上限為 `65504`、正規下限為 `6.1e-5`：夜間燭焰 `flame_radiance()` 屬 `1e4` 量級，若超過 `65504` 會變 `inf`，進 `tone()` 時 `c * min(y, 1) / x` 變成 `inf / inf = NaN`（燭心轉黑）；夜間深色苔地線性光值偏低時也易落入 subnormal 產生色階斷層；另 `tone()` 未防 `white <= bend`（會讓 `math.log1p` 拋 domain error）。日後若把 `depth`（約 `CAMERA_BACK = 4000`）也存 `float16`，步階達 2～4 plate 單位，精度完全不夠。｜`.npy` 改存 `float32`（或在 `tone()` 加上 `np.isfinite` 與 `white > bend` 保護）；AOV 深度務必扣掉參考面或存 `float32`/16-bit。｜PLAUSIBLE（現行 `ROOM.candle` 實際數值在 `room.js` 未確認；`inf/inf → NaN` 與 `depth` 精度為 CONFIRMED）
- [scripts/bake-room.py:123](file:///C:/Git/Kyoto-Bunko/scripts/bake-room.py#L123)｜`picture()` 硬編碼 `'raw': True` 與 `np.clip(a, 0, .98)`｜現行呼叫端都在 `cuda_ad_rgb` 下傳入線性 `float32` RGB，暫未造成雙重 gamma，但違反 Mitsuba 3 `bitmap` 規格（`raw=True` 專給非色彩資料，切 spectral 變體會出錯）；接下來載入外部 8-bit sRGB 木紋／牆面／和紙底色圖時若沿用 `raw=True` 會跳過 sRGB→線性轉換導致底色過亮發白，而沿用 `clip(0, .98)` 則會截斷粗糙度 `1.0` 或有號凹凸貼圖。｜拆成色彩貼圖（`raw=False`，外部 8-bit 圖由 Mitsuba 轉線性，線性 float32 保持不變）與資料貼圖（單通道 float32、`raw=True`、不截斷 `0.98`）。｜CONFIRMED
- [scripts/bake-room.py:934-946](file:///C:/Git/Kyoto-Bunko/scripts/bake-room.py#L934-L946)｜`foliage()` 散布葉片的曲面與 `shrub()` 實心灌木不一致｜`shrub()`（[475-494](file:///C:/Git/Kyoto-Bunko/scripts/bake-room.py#L475-L494)）用隨機 `R.uniform(.75, 1.)` 決定 z 軸扁度、仰角涵蓋 `0..0.62π`、以 3D 方向 `around(1.6, seed)` 起伏；`foliage()` 卻寫死 `.87`、只蓋上半球 `0..0.5π`、改用 2D `noise(a * 2.4, t * 6)`（在 `a = 0/2π` 不連續），會讓部分皐月葉片陷進光面球內或浮在球外。｜讓 `shrub()` 回傳或共用每棵灌木的實際尺寸與起伏函式，供 `foliage()` 在同一表面上長葉。｜CONFIRMED
- [scripts/bake-room.py:1120-1122](file:///C:/Git/Kyoto-Bunko/scripts/bake-room.py#L1120-L1122)｜`seen_through()` 在視線同時未擊中屋內與院子（看見天空）時遮罩與深度反轉｜當 `t_in` 與 `t_out` 皆為 `inf` 時，`out = t_out < t_in` 為 `False`，導致該像素不取院子天空而取屋內 `envmap`，且 `depth` 被設為 `0`（套上前景而非遠景空氣霧）。｜`out` 改為 `(t_out < t_in) | ~np.isfinite(t_in)`，未擊中院子時的 `depth` 改設遠距（如超過 `fence_at + WOOD_BEHIND`）。｜PLAUSIBLE（現行相機俯角是否會看過 `wood_behind` 頂緣取決於 `camera.js`，未確認）
- [scripts/bake-room.py:911-913](file:///C:/Git/Kyoto-Bunko/scripts/bake-room.py#L911-L913)｜`moss()` 字典出現重複鍵 `'type': 'principled'`｜兩次都寫 `'principled'` 目前結果相同，但若日後把第一個 `'type'` 改成 `bumpmap` 或 `diffuse`，會被第二個重複鍵靜默覆蓋。｜刪除第 913 行多餘的 `'type': 'principled'`。｜CONFIRMED
- [scripts/bake-room.py:1015](file:///C:/Git/Kyoto-Bunko/scripts/bake-room.py#L1015)、[1023](file:///C:/Git/Kyoto-Bunko/scripts/bake-room.py#L1023)、[1030](file:///C:/Git/Kyoto-Bunko/scripts/bake-room.py#L1030)｜頂層 `SEASONS` 在模組載入時直接呼叫三次 `moss()`｜不論執行 `--retone`、只烘 `winter` 或 `--help`，都會立刻建三張 1024×1024 多階噪聲貼圖與 `mi.Bitmap`，拖慢啟動且佔用記憶體。｜將 `'ground'` 改成可呼叫工廠（lambda）或延後到 `build_garden()` 依當季建立。｜CONFIRMED

---

### 二、色調與曝光（第 3 題）

- **真正會讓整張圖亮度跟著材質漂的是 `exposure_for()`（[1193-1201](file:///C:/Git/Kyoto-Bunko/scripts/bake-room.py#L1193-L1201)），並連鎖影響 `curve()` 與 `air()`**：
  - `exposure_for()` 把整張圖（含 `wide`/`tall`/`night`/`moon`、屋內與院子）的曝光鎖定在 `wide` 屋內遍 `sheet_middle()`（紙心 13×13 像素）對齊 `paper_target()`。
  - **改動和紙（`washi`）、桌面（`desk`）、木框（`window`）或牆（`wall`）材質時**：透射過障子的窗光與屋內反彈光改變 → 紙心線性亮度 `x` 變動 → `exposure_for()` 自動反向補償 `exposure` → **未改動的院子、空氣霧與其餘屋內物件全部跟著變亮或變暗**。
  - **夜間 `curve()`（[1185-1190](file:///C:/Git/Kyoto-Bunko/scripts/bake-room.py#L1185-L1190)）**：白點 `white = flame_radiance() * exposure` 隨 `exposure` 連動，而轉折點 `bend` 固定在顯示值 `135/255`，因此 `exposure` 漂移會同步改變夜間高光壓縮比例。
  - **`tone()`（[1136-1149](file:///C:/Git/Kyoto-Bunko/scripts/bake-room.py#L1136-L1149)）與 `air()`（[1204-1224](file:///C:/Git/Kyoto-Bunko/scripts/bake-room.py#L1204-L1224)）本身不看材質統計**：`tone()` 是逐像素固定曲線，`air()` 只吃 `SEASONS` 光參數與 `candle_on_sheet()`；但 `shown_as()`（[1227-1232](file:///C:/Git/Kyoto-Bunko/scripts/bake-room.py#L1227-L1232)）把 `air()` 的輸出乘上同一個 `exposure`，所以 `exposure_for()` 一漂，院子與空氣霧仍會跟著整片漂。
  - 另外 `trace()` 的 `FIREFLY = 2.`（[1103](file:///C:/Git/Kyoto-Bunko/scripts/bake-room.py#L1103)）以中位數 2 倍截斷各 pass，改木頭粗糙度／凹凸後若出現尖銳高光，局部高光可能略被壓低，但不會造成全圖曝光漂移。

---

### 三、測試影響（第 4 題：[scripts/room.test.mjs](file:///C:/Git/Kyoto-Bunko/scripts/room.test.mjs)）

- **它守的是什麼**：
  1. `ROOM` 單一事實來源（SSOT）與 `ROOM_GLSL`／`room-env.js`／`three-pack.js`／`three-renderer.js` 一致性（[16-99](file:///C:/Git/Kyoto-Bunko/scripts/room.test.mjs#L16-L99)）。
  2. 夜間單一燭光與「`backdrop.js` 不自己算房間光、只疊夜間預烘圖」的圍欄（[102-115](file:///C:/Git/Kyoto-Bunko/scripts/room.test.mjs#L102-L115)）。
  3. `shokudai.obj` 與 `SHOIN.stand`、`ROOM.candle.at`、`CANDLESTICK` 的幾何吻合與 `candleCatch` 曲線（[117-143](file:///C:/Git/Kyoto-Bunko/scripts/room.test.mjs#L117-L143)）。
  4. `bake-light.py` 產出的文箱浮雕光貼圖 `*-light.avif` 尺寸與 box wall 著色器（[146-168](file:///C:/Git/Kyoto-Bunko/scripts/room.test.mjs#L146-L168)）。
- **改了材質、多了三張 AOV 圖之後**：
  - **一定會紅的斷言**：[scripts/room.test.mjs:108](file:///C:/Git/Kyoto-Bunko/scripts/room.test.mjs#L108) 的 `assert.doesNotMatch(backdrop, /ROOM\.(?:key|amb|shadow|lamp|shelf)|candle\.(?:color|lid|pieces)|createImageData|putImageData/)`。只要網站即時補光讓 `backdrop.js` 讀取 `ROOM.lamp` 或 `ROOM.candle.color` 來打亮 AOV，這條必紅（若連疊圖方式也改掉，[109](file:///C:/Git/Kyoto-Bunko/scripts/room.test.mjs#L109) 的 `images.night.style.opacity` 也會紅；若改把房間補光塞進 `three-renderer.js` 並多叫一次 `patchRoomTint`，[97](file:///C:/Git/Kyoto-Bunko/scripts/room.test.mjs#L97) 的次數 `2` 也會紅）。
  - **不會紅、但該跟著改的地方**：`room.test.mjs` **完全沒測房間烘圖與 `manifest.json`**——依 [docs/adr/0053](file:///C:/Git/Kyoto-Bunko/docs/adr/0053-the-room-behind-the-box-is-traced-ahead.md#L20) 與 [bake-room.py:12](file:///C:/Git/Kyoto-Bunko/scripts/bake-room.py#L12)，那是 `scripts/room-pictures.test.mjs` 的職責（超出本次只讀範圍，內部斷言未確認）；多出三張 AOV 圖後，除了配合新設計調整 `room.test.mjs:108`（並更新 ADR 0053「`backdrop.js` 不自己算光」的條文）與 `room-places.mjs` 摘要（納入新貼圖）之外，也必須同步更新 `manifest.json` 與 `scripts/room-pictures.test.mjs`。只改木頭／牆／和紙材質本身不會讓 `room.test.mjs` 任何現有斷言變紅。

---

### 四、接下來三項改動的下手點與注意事項（第 2 題）

1. **木頭材質（底色／粗糙度／凹凸）、方盒分面 UV、柱與敷居面取り**
   - 從 `picture()`（[123](file:///C:/Git/Kyoto-Bunko/scripts/bake-room.py#L123)）、`boxes()`（[142](file:///C:/Git/Kyoto-Bunko/scripts/bake-room.py#L142)）、`wood_map()`（[259](file:///C:/Git/Kyoto-Bunko/scripts/bake-room.py#L259)）、`desk()`（[267](file:///C:/Git/Kyoto-Bunko/scripts/bake-room.py#L267)）、`window()`（[291](file:///C:/Git/Kyoto-Bunko/scripts/bake-room.py#L291)）下手。
   - 先拆開 `picture()` 的色彩與單通道 `raw` 資料貼圖（凹凸用 Mitsuba `bumpmap` 包 BSDF），並對封閉木構拿掉 `twosided` 以免干擾法線與凹凸。
   - `boxes()` 改每面 4 頂點（24 頂點）並依「長邊方向」配 UV 時，`window()` 裡的 `shoji-frame` 必須拆開直料（立框／縱組子）與橫料（橫框／橫組子），且要先解掉框角、組子交點、`sill`/`post` 與 `shoji-closed0`/`shoji-slid1` 的共面重疊，否則換上方向木紋會整片 Z-fighting。
   - 柱與敷居加面取り不能再用 `boxes()` 的硬邊 AABB（需改倒角斷面或 `edge_split`＋`smooth=True`），且 `sill` 倒角不可侵入 `LEAF_SHY`（2 mm）導致障子下緣漏光，也不能破壞 `sill_v()`／`composed()` 的視距斷言。
   - 桌面保有 `clearcoat`，`bumpmap` 會連清漆層法線一起擾動，凹凸強度需節制，且改木頭反照率後要注意 `exposure_for()` 曝光漂移。

2. **牆（`wall`）與和紙（`thin`）加紋理**
   - 從 `window()` 內的 `quad()`（[301](file:///C:/Git/Kyoto-Bunko/scripts/bake-room.py#L301)）、`thin()`（[126](file:///C:/Git/Kyoto-Bunko/scripts/bake-room.py#L126)）與 `wall`（[321](file:///C:/Git/Kyoto-Bunko/scripts/bake-room.py#L321)）下手。
   - `quad()` 目前沒有 UV（`uv=None`），要補上以 mm 實尺縮放的 UV，否則大面積 `wall` 與小格 `shoji-*-paper` 的顆粒比例會失真。
   - `shoji-paper` 目前位在 `z = inner[0]` 與所有組子背面共面，加和紙紋理前務必往 `-Z` 微移避開重疊；`principledthin` 搭配 `bumpmap` 的透射行為需實測確認。
   - 和紙平均反照率或 `diff_trans` 一改就會改變落到紙心的窗光，經 `exposure_for()` 連帶拉動整張圖（含院子）亮度；新增的外部貼圖也記得寫進 `stamp()` 與 `room-places.mjs` 摘要。

3. **雙遍結構下以 Mitsuba `aov` 積分器輸出底色、法線、深度三張不含光圖**
   - 從 `scenes()`（[1074](file:///C:/Git/Kyoto-Bunko/scripts/bake-room.py#L1074)）、`trace()`（[1099](file:///C:/Git/Kyoto-Bunko/scripts/bake-room.py#L1099)）、`seen_through()`（[1107](file:///C:/Git/Kyoto-Bunko/scripts/bake-room.py#L1107)）、`bake()`（[1304](file:///C:/Git/Kyoto-Bunko/scripts/bake-room.py#L1304)）與 `develop()`/`main()`（[1248](file:///C:/Git/Kyoto-Bunko/scripts/bake-room.py#L1248)）下手。
   - **不可直接對塗黑院子的 `room` 場景取 AOV**：屋內 AOV 必須用「不含黑色院子的純屋內場景（或靠 `seen` 遮罩隔離）」與院子 AOV 分開追再合併；且 `aov` 遍不可經過 `OptixDenoiser` 與 `FIREFLY` 截斷（會毀掉有號法線與深度）。
   - **邊緣合成與尺度陷阱**：法線與深度不可在窗框邊緣用 `seen` 分數做線性混色（會出現半空假深度與非單位法線），應用硬切（如 `mask > 0.5` 或最近命中）；且院子縮小了 `GARDEN_SCALE = 0.071` 緊貼窗後，即時補光若只照屋內（ADR 0053），院子像素深度應填無窮大／遮罩為 0，否則手上燭光會錯誤照亮窗外微縮景。
   - **先修法線再出法線圖**：Mitsuba 的 `sh_normal`/`geo_normal` 不會因 `twosided` 翻正，務必先修 `wood_behind`、`canes`、`fence-snow` 的反向面與 `pole()` 塌陷面；若把深度存進中介檔，不可用 `float16` 直接存 `t ≈ 4000`（步階過粗），要改扣參考面並存 `float32`/16-bit。
   - 依賴驗證與交付：四張 AOV（`albedo`、`sh_normal`、`depth`）要同步納入 `manifest.json`、對應的 `room-pictures.test.mjs`，並檢查 [scripts/room.test.mjs:108](file:///C:/Git/Kyoto-Bunko/scripts/room.test.mjs#L108) 的 `backdrop.js` 圍欄與 ADR 0053。
