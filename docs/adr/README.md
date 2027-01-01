# 架構決策紀錄（ADR）

本資料夾放 Kyoto Bunko 的架構級決策，一個決策一個檔：記下限制之後程式怎麼寫的選擇、理由、放棄的做法、後果與出處。動某個結構之前先查這裡；要做的事和「採用」的 ADR 衝突時停下來回報，不直接改。

## 什麼時候寫

符合任一條就新增一份：

1. 會限制之後程式怎麼寫的決策：模組邊界、資料所有權、單一事實來源放哪、資料格式與相容承諾、渲染規則、驗證流程。
2. 寫進開案書（`docs/plans/`）「契約」的架構決策。
3. 推翻或取代既有 ADR。

產品範圍、素材與授權、視覺口味、單次小取捨不寫 ADR，照舊寫在計畫書（`docs/plans/`、`docs/*_PLAN.md`）或 `docs/DECISIONS.md`。

## 編號與檔名

- `NNNN-<英文小寫連字號>.md`，從 `0001` 連續遞增，不跳號、不重複、不重編。
- 每新增一份，在本檔最下面的「索引」加一行：一句話摘要＋相對連結。

## 格式

- 第一行 `# NNNN <繁體中文標題>`（編號與檔名一致）。
- 狀態行只有三種寫法：`狀態：採用`、`狀態：提議`、`狀態：已取代（由 NNNN）`。
- `日期：YYYY-MM-DD`（決定的日期）。只有取代別份時才在下一行寫 `取代：NNNN`。
- 五個章節，標題固定：`## 背景`、`## 決定`、`## 放棄的做法`、`## 後果`、`## 證據`。
- 20～50 行，只寫事實與理由，不寫效果形容詞。
- 查不到的欄位寫「原紀錄沒有寫。」，不補編。
- `## 證據` 只列查得到的出處：repo 內存在的檔案路徑（用反引號包起來，檢查腳本會確認存在）、文件章節、commit SHA。

## 推翻既有決策

不改原檔的決定內容，新開一份並雙向標註：

1. 舊檔狀態行改成 `狀態：已取代（由 <新編號>）`。
2. 新檔在 `日期：` 下一行寫 `取代：<舊編號>`。
3. 兩份都留在本資料夾與索引。

## 檢查

`npm run adr:check`（`scripts/check-adr.mjs`，只用 node 內建模組）：編號連續、標題、狀態、日期、五節、取代鏈雙向、索引與資料夾一致、證據路徑存在。腳本不判斷決策內容對不對。

## 範本

```markdown
# NNNN 標題

狀態：採用
日期：YYYY-MM-DD

## 背景

觸發這個決策的問題、限制或量測數據。

## 決定

實際採行的規則、邊界、誰是唯一寫入者、落在哪個檔。

## 放棄的做法

評估過但沒採用的方案與原因；原紀錄沒有記載時寫「原紀錄沒有寫。」。

## 後果

遵守這個決定換來的保證、由什麼檢查守門、付出的代價。

## 證據

- 出處文件、程式路徑、測試檔或 commit SHA。
```

## 索引

- [0001 景點結構層與雙語內容層分離](0001-schema-locale-separation.md)：`src/data/spots/` 只存機器可讀結構，名稱與描述放中日 locale，由 `spots-loader.ts` 裝配。
- [0002 景點 ID 穩定與標籤登記表雙層機制](0002-spot-id-and-tag-registry.md)：`XX-NNN` 穩定不重編，篩選標籤限用 `TAG_REGISTRY`（上限 6 個），主副標籤白名單集中於 `type-tag-groups.ts`。
- [0003 核心元數據與全域型別列為受保護檔案](0003-protected-metadata-files.md)：`tags.ts`、`types.ts`、`areas.ts`、`wards.ts`、`index.ts`、`src/types.ts` 未獲授權不可修改，跨市例外採 `municipalityId`（已由 0039 取代）。
- [0004 地圖座標集中管理、經緯度順序與禁止假座標](0004-map-coordinates-ssot-and-order.md)：座標集中於 `map-centers.ts`，GeoJSON `[lng, lat]` 與 Leaflet `[lat, lng]` 不混用，刪除假座標散射並以螢幕空間避讓標記。
- [0005 導航網址共用 buildGoogleMapsUrl 與日文名錨點](0005-shared-google-maps-navigation.md)：全站共用 `buildGoogleMapsUrl`，以 `spot.jaName` 為唯一地理錨點並固定輸出 `maps/search/`。
- [0006 靜態行政區邊界與詳細地圖維持 Leaflet 及 OSM 圖磚](0006-static-ward-boundaries-and-leaflet-tiles.md)：十一區 GeoJSON 由離線腳本靜態產出（前端與 CI 不呼叫 Nominatim），詳細地圖維持 Leaflet＋OSM 不導入 MapLibre。
- [0007 全站色票集中於 theme.css 與單一視覺寫入線](0007-single-theme-token-ssot.md)：`src/theme.css` 為唯一色票來源，樣式依邊界分檔、文案集中於 `i18n.ts`，視覺工作線限單一寫入者。
- [0008 文箱控制器解耦、純函式縮放與背景動畫邊界](0008-bunko-controller-decoupling-and-zoom.md)：`mountBunko` 與 React／展示頁解耦，縮放抽離為 `view.js` 並以觸控手勢優先，背景離屏烘焙並以 Web Animations 驅動，大列表採分批渲染。
- [0009 禁止新增大型繪圖依賴並以原生 WebGL2 繪製蒔繪盤](0009-no-large-graphics-deps-custom-webgl2.md)：原規則禁止引入 3D 繪圖依賴並以自寫 WebGL2 繪製蒔繪盤（已由 0010 取代）。
- [0010 蒔繪盤改用 three.js 單一管線與靜態圖降級](0010-makie-plate-threejs-and-static-fallback.md)：僅 `plate/` 例外改用 three.js 單一管線（刪除舊 WebGL2 管線）並以預渲染 webp 降級，其餘頁面仍不加大型繪圖依賴。
- [0011 蒔繪盤技法分層、透漆包漿與三層亮度結構](0011-makie-technique-stack-and-coat-layers.md)：透漆包漿於材質內依沉漆／研出／漆上三類計算，大面積採刑部地／平目地並嚴守三層亮度順序與禁混暗色規則。
- [0012 蒔繪盤地形採手寫疊坡組件、依附小景與逐點貼地](0012-makie-doha-terrain-and-attached-scenes.md)：拆除 `hill()`／`gardenGround()` 改由 `doha.js` 手寫控制點構成，小景須帶 `on` 依附主體，部件躺平時逐點貼地零穿插（部分由 0035 修訂）。
- [0013 禁止架構耦合與蒔繪盤材質表單一事實來源](0013-no-coupling-ssot-and-material-table.md)：採 ECS＋SSOT 原則，材質性質集中於無 import 的 `mat.js`（`MAT_LOOK`、`DOHA_TONE`、`ROCK_LOOK`），地著色器以常數陣列讀表並保留主體分支避免冷編譯逾時（已由 0017 取代）。
- [0014 測試區分行為測試與範圍圍欄並採統一驗收管線](0014-behavior-tests-and-scope-fences.md)：區分不可改弱的行為測試與可階段更新的範圍圍欄，整合一律跑 lint、validate、test、build 四閘門。
- [0015 主代理整合、Git 權限邊界與定調工作歸屬](0015-agent-authority-and-git-integration-boundary.md)：子代理不執行 Git 操作且限於派工單範圍，主代理負責整合與前後相依的定調視覺工作，架構決策記錄於 `docs/adr/`。
- [0016 材質表併表：網格參數與烘焙畫法也是材質表的欄](0016-material-table-mesh-and-bake-columns.md)：`MATERIALS` 成為 `MAT_LOOK` 的 `mesh` 欄，renderer 讀網格欄不比名字（包漿與光澤下限分兩欄），bake 依 `fine` 欄選畫法，參考圖顏色是 `refColour` 欄。
- [0017 禁止架構耦合與蒔繪盤的一張材質表](0017-no-coupling-one-material-table.md)：沿用 0013 的不做耦合原則與著色器做法，材質性質全在 `mat.js` 的一張 `MAT_LOOK`（`lookOf` 讀列），不以名字、編號或填色旗標判斷材質（取代 0013）。
- [0018 蒔繪盤先非同步編譯完再畫，期間顯示降級圖](0018-plate-precompile-with-still-placeholder.md)：第一塊盤先 `compileAsync` 整個場景，編譯中不畫、canvas 鋪降級圖，避免冷快取時整頁卡十幾秒；`data-renderer` 第一幀實景才變 `three`（第一次打開的那一段由 0061 修訂）。
- [0019 著色器先用 mSetLightAt 設好光與位置，再呼叫 mNashiji、mMetal](0019-shaders-set-light-and-position-once.md)：兩者只跟位置與光有關的部分每個像素算一次，地著色器冷編譯 9–11 秒 → 約 5 秒。
- [0020 鄰盒的預覽只畫背景已建好的區，沒好就淡出淡入](0020-neighbour-pictures-only-from-prefetch.md)：畫預覽圖不再同步建鄰區（換函後 285–600 ms 的卡頓 → ≤77 ms），來不及預建時換函改淡出淡入。
- [0021 JavaScript 也做型別檢查，ESLint 只管正確性](0021-javascript-type-check-and-correctness-lint.md)：`tsconfig.js.json` 用 JSDoc 檢查全部 JavaScript、關卡是 0 個錯誤、只用 JSDoc 修；ESLint 只開正確性規則，兩者都接在 `npm run lint`。
- [0022 著色器編譯或連結失敗時退回降級圖](0022-shader-failure-falls-back-to-still-picture.md)：`three-renderer.js` 的 `reportFailure` 是唯一的失敗通知，`renderer.js` 的 `fallback` 換成同區同日夜的降級圖；`?plate=shaderfail`（只在開發時）可重現。
- [0023 歲時記活動資料：主檔、年度場次與雙語內容分離](0023-seasonal-events-catalog-occurrences-locales.md)：活動放 `src/data/events/`，主檔、年度場次、中日 locale 分開，和地點的關係只在 `venues`，畫面只經 `loader.ts`，不改受保護檔。
- [0024 歲時記的日期語意：東京曆日、場次展開與狀態規則](0024-seasonal-dates-tokyo-sessions-status.md)：東京曆日字串、多筆 session、日期判斷只在 `seasonal-query.ts`、狀態規則一張表、例年日期算已確認但要標示。
- [0025 首盤在第一次編譯前分步建造，步與步之間讓出主執行緒](0025-first-plate-builds-in-tasks.md)：`ward-build.js` 是唯一的讓出工具，`setWard` 回傳布林或 Promise，換區取消建造；溫快取首盤最長任務約 1.3 秒 → 330 ms（已由 0026 取代）。
- [0026 首盤分步建造；任何一次建造失敗都退回降級圖](0026-ward-builds-in-tasks-and-failed-builds-fall-back.md)：沿用 0025 的分步建造，換函時同步建造丟錯也交 `fallback`，顯示該區降級圖（取代 0025；已由 0027 取代）。
- [0027 首頁第一次載入全程分步：渲染器啟動、構圖與每一次建造都依同一個切片預算讓出](0027-first-load-in-steps-one-slice-budget.md)：`TASK_SLICE_MS`／`taskSlice` 只在 `ward-build.js`；渲染器啟動是生成器；構圖是 `composition(steps)`；預建依 idle deadline 跑細步（取代 0026）。
- [0028 蒔繪盤的房間只定義在 room.js，環境貼圖由公式畫出](0028-plate-room-one-source-environment-drawn-from-it.md)：房間正本在 `room.js`，`roomLightGlsl` 供蓋面與球面環境共用；單張日色貼圖加 `uRoomTint` 與每材質 `roomGain` 接縫；窗只留環境裡，蓋面 0 差異。
- [0029 蓋的幾何與部件的姿勢數字只定義在 lid.js](0029-plate-lid-geometry-and-pose-one-source.md)：畫面與蓋頂範圍、穹、軟隆起與淡出、離地高度、站起區間、開蓋位移與傾斜樞紐只在 `lid.js`；GLSL 讀 `LID_GLSL` 的具名常數，開蓋與傾斜用文字樣板 `lidPoseGlsl` 展開，CPU 鏡像與盒繩讀同一張表。
- [0030 部件的環境圖可在窗旁加黑旗](0030-plate-room-env-negative-flag.md)：0028 之外第二個偏離房間的旋鈕 `ROOM_ENV.flag`；部件金的環境反射可沿物件軸彎折（`brushBend`），不用 three 內建 anisotropy。
- [0031 金閣鳳凰由 Forma 原稿離線產生盤面網格](0031-plate-models-generated-from-forma.md)：建置時轉換 OBJ，網頁沿用盤面的材質與部件動作（已由 0035 取代）。
- [0032 景點列表只有一個畫面、範圍判斷只有一處](0032-one-volume-surface-one-scope-predicate.md)：範圍只有區或全京都的一個標籤，判斷在 `src/lib/spot-scope.ts`；御秘帖結果與卡片標籤都開 `DetailView`，不另設蓋板；卷的範圍一格狀態、「歸、」回進入點。
- [0033 卷從開啟它的捲軸或標籤展開](0033-volume-unrolls-from-what-opened-it.md)：記錄起點交接與展卷關鍵幀，以及首頁隨入場完成才卸載的規則（部分由 0036 修訂）。
- [0034 文箱音效只有一張對位表，常開、減少動態時靜音](0034-bunko-sounds-one-cue-table.md)：哪個 SFX Kit 音在哪一刻播、怎麼對位只寫在 `sound.js` 的 `CUES`；音檔與素材帳在 `src/studies/toji/sfx/`；沒有開關，只在手的操作後響。
- [0035 盤上的造形取自生成圖的高度與法線，材質與動作仍由盤面決定](0035-plate-forms-from-generated-relief-maps.md)：站著的東西都是 `reliefs.js` 的浮雕件，由 `build-reliefs.py` 烘成每區一張圖集；材質只讀 `mat.js`，山與霞是貼平的粉（取代 0031）。
- [0036 從盒裡飛出的卷用盒子自己畫的那一支](0036-the-roll-leaves-the-box-in-its-own-picture.md)：開卷時剪下文箱畫面裡的中卷，由 `unroll.ts` 轉平、放大、讓給尾軸；修訂 0033 的紙帶與夜間象牙色紙層。
- [0037 地圖群聚排不下時在螢幕空間合併，標記不離錨點超過一個印高](0037-crowded-map-clusters-merge-in-screen-space.md)：`placeMapLabels` 只在 `MAP_FULL_MAX_SHIFT` 內避讓，排不下的群聚由 `map-merge.ts` 合併成合計印（位置是螢幕重心，不是座標），點了放大拆開；地標讓位（補充 0004）。
- [0038 收藏存在本機、卷範圍新增收藏、路線網址共用查詢規則](0038-saved-itinerary-local-scope-and-route-url.md)：收藏僅存本機 ID 與順序（`saved-spots.ts`），`SpotScope` 新增 `saved` 重用 `DetailView`，多站路線（`google-maps.ts`）與 `buildGoogleMapsUrl` 共用查詢規則並明示站數上限（補充 0005、0032）（部分由 0048 修訂）。
- [0039 核心資料檔由檢查把關，鍵值異動才問使用者](0039-core-data-files-guarded-by-checks.md)：六個核心資料檔可以改，但嚴格驗證、lint、測試要過；新增、刪除、改名鍵值或型別欄位仍要問（取代 0003）。
- [0040 盤面隨京都的季節變，物件本身不變](0040-a-ward-may-have-a-relief-atlas-per-season.md)：樹種、位置、枝幹與幹的材質四季不變；每季改什麼在 `reliefs/<季>.js`，只下載當季；雪由 `build-reliefs.py` 從形算出（修訂 0035 的「一區一張」）。
- [0041 季節可以在畫面上切換，不必重新載入](0041-the-visitor-may-change-the-season.md)：換季走 `renderer.js` 的 `prepare`，新盤在背後建好、圖到齊才換，後選的蓋過先選的，載不到就留在原來那一季；快取只有手上這一季（修訂 0040 的「建 renderer 前寫一次」）。
- [0042 蓋子一點就動，卷升到頁首再往下展開](0042-the-volume-is-let-down-like-a-hanging-scroll.md)：雙擊的第二下把蓋子放回去；掀到 `FEEL.handOverAt` 卷就起飛；卷升到頁首、展到全寬，紙再由上往下放，字不會被左右切掉（修訂 0033 的展開方式）。
- [0043 開一卷是一筆瀏覽紀錄，網址寫出目前的區或卷](0043-a-volume-is-one-history-entry.md)：網址參數只由 `page-address.ts` 讀寫、紀錄只由 `useKyotoEngine` 同步；開卷新增一筆，「歸、」就是上一頁（補充 0032、0033）。
- [0044 地標圖示不移動，分區印是一行的題簽、畫在區界內](0044-landmarks-stay-put-seals-are-one-line.md)：地標釘在實際座標（只改大小、名稱方位或不畫）且可點，印一行並盡量留在區內，OSM 署名在左上（修訂 0037 的地標讓位）。
- [0045 高蒔繪的造形照工序分層，原圖的線烘進圖集](0045-raised-pieces-are-built-in-layers.md)：圖集第一層的 B 通道是線（亮的是付描、暗的是描割），層只在 `three-pack.js` 的 `STACK`，哪種做法寫在 `mat.js` 的 `stack` 欄；琥珀色漆膜只給肉合研出。
- [0046 不動的光用光追算好烘進圖集，跟手的燈即時算](0046-still-light-is-traced-ahead-and-baked.md)：`scripts/bake-light.py` 離線算反射光與看得到的天空，存成 `reliefs/<圖集名>-light.avif`；房間、相機、擺放只從網站讀，改了就重烘；窗的亮度只給一次。（後果最後一條由 0050 補充）
- [0047 各區靜態入口頁由資料在建置時產生](0047-ward-entry-pages-built-from-data.md)：`<站根>/<區代稱>/` 與 `ja/` 版、sitemap 與首頁 noscript 連結由 `scripts/lib/entry-pages.ts` 產生，不跑 app 程式；站網址只定義在那裡，app 的網址規則（0043）不變。
- [0048 栞可以分天：分天只另存切點，版本號不變](0048-saved-itinerary-days.md)：版本 1 的 `ids` 之外另存 `dayStarts`，舊版仍讀得到整份清單；編輯是 `saved-spots.ts` 的純函式，每天一條路線（修訂 0038 的儲存格式）。
- [0049 地標分兩層，後一層只填空位](0049-new-landmarks-only-fill-free-room.md)：寺社塔形、其他用類別圖示；寺社、世遺、國寶、「地標」和分區印一起排，其餘只填剩下的空位（修訂 0044 的相撞順序與圖示）。
- [0050 烘光用的材質由網站自己的著色器交出來，盒身的光也烘](0050-baked-light-takes-materials-from-the-site.md)：光追的反射率只從開發模式 `?ground` 取，不在 Python 重畫；光圖版面在 `room.js` 的 `BAKED_LIGHT`、手燈落差在 `ROOM.lamp`；盒身的光存成佔蓋面受光的比例（補充 0046）。
- [0051 盒子的影子由盒子的尺寸與房間的光逐點算出，不存圖](0051-the-boxs-shadow-is-worked-out-on-the-paper.md)：紙平面的著色器讀 `BOX_WALLS`、`keyDir`、`ROOM.shadow` 與開蓋進度；靜態圖用同一個著色器輸出日夜各一張共用的影子；背景不再畫暗池（天光的分法由 0060 修訂）。
- [0052 夜間的主光是一支燭：蓋面、造形、影子與紙讀同一個位置](0052-by-night-one-candle-lights-everything.md)：`ROOM.candle` 是唯一來源，窗光降成月光；燭在左後方讓金片閃；手燈夜間從觀者側照造形；不另烘夜間光圖（取代 0028、0046 裡「夜間用日間的光調色」的做法）。
- [0053 盒子後面的房間用光追預先算成圖，盒子照舊即時畫](0053-the-room-behind-the-box-is-traced-ahead.md)：`scripts/bake-room.py` 把書院的桌、紙、窗、院子算成每季六張圖，和盒子同一台相機鋪在畫布後面；範圍在 `ROOM_REF`、房間尺寸在 `SHOIN`，背景不再自己畫紙與光（補充 0008、0052；院子的尺寸與每季幾張由 0062 修訂）。
- [0054 背景可以算一種光：手上的燭](0054-backdrop-may-light-the-room-with-the-hand-candle.md)：房間那一層只即時算手燭；資料由 `bake-room.py --bare` 輸出（反射率、平面索引、平面表與漆膜），加在夜間圖還原成的光上再顯影；算式的正本是 `tools/box-trace/hand_model.py`（修訂 0053）。
- [0055 房間圖的光照物理算，顯影用局部適應](0055-the-rooms-light-is-physical-and-shown-as-an-eye-adapts.md)：障子與院子吃同一片天，沒有校準倍數；`adapted()` 只收攏比白紙亮兩倍以上的大塊亮度，一組參數用在 24 張；給盒子映的資料不經過它（顯影曲線由 0060 修訂）。
- [0056 蓋緣的邊框是自己的一支著色器程式](0056-the-lids-border-is-a-program-of-its-own.md)：盤面與邊框兩支程式、共用一個界線條件；蓋面著色器的迴圈裡不用隱含 LOD 的取樣，一個 `if` 的兩邊不各放一套金片。
- [0057 蓋面的高度與光由片段逐點算，網格只負責輪廓](0057-the-lids-surface-is-worked-out-per-pixel.md)：格數從 `LID.rim` 導出；盤面上的東西讀片段算的 `kp`、`lidN`、`lidW`，不讀內插的頂點值。
- [0058 盒子映光追的書院，和房間圖用同一個曝光與顯影](0058-the-box-mirrors-the-traced-room.md)：全景圖、球諧與顯影的數字都在 `box.json`，`room-probe.js` 唯一載入；`kyotoShown()` 是盒子唯一的曲線；金收燭光用金屬的瓣；沒載到圖時退回 0028 的公式房間（取代 0055 裡盒子色調映射那一段）（顯影曲線由 0060 修訂）。
- [0059 燭火是事先算好的流體，頁面只播放](0059-the-flame-is-a-flow-worked-out-ahead-and-played.md)：`flame.json` 存 288 格的光心，火和盒上的光讀同一份光心、同一個時鐘。
- [0060 白天的太陽從開著的窗照進來，盒子另有一盞日光](0060-the-sun-comes-in-at-the-window.md)：`ROOM.sun` 是唯一的太陽；日光在盒子附近只有一條邊界，寫在 `box.json`；即時盒子多一盞有影子的方向光；顯影曲線改成分色版（固定的太陽與一條邊界由 0062 修訂）。
- [0061 首頁先放載入頁，第一個畫面到齊才開](0061-the-page-opens-once-its-first-view-is-here.md)：載入頁內嵌在 `index.html`；到齊只在 `src/lib/opening.ts` 判斷，失敗也算到了，最多等 20 秒；修訂 0018「期間顯示降級圖」。
- [0062 院子只有一個、真尺寸，太陽與月亮照京都的時刻走](0062-one-garden-of-real-size-under-kyotos-own-sky.md)：看到的、映到的、擋光的是同一個院子，書房在二樓，窗景從坐在桌前的眼睛看；每季五個日格四種月，格名只在 `room-sky.js`；一天只有一個白（修訂 0053 的縮小院子與 0060 的固定太陽、一條邊界）。
- [0063 浮雕件自己的影子，從銳利的高度逐像素算](0063-a-raised-piece-shades-itself-from-its-sharp-height.md)：光圖天空層的 G 存沒抹平的高度；太陽、月亮、燭火照不照得到，由像素沿視線與沿光各找一次決定，造形不動。
- [0064 光圖只存份額，光的亮度與顏色由頁面自己的房間給](0064-the-light-picture-keeps-shares-not-light.md)：有東西時送回相機的光除以沒有時的，頁面拿當下的光去乘；蓋面在書院真正的光下算；烘的順序固定為房間圖 → `bake-box-room.py` → `bake-light.py`；修訂 0046、0050。
- [0065 紙上盒影擋掉多少光，由每個時段自己的房間算](0065-each-hours-own-room-says-what-the-box-keeps-off-the-paper.md)：窗光、餘光與高障子的比例、紙面的落差、桌面的日光比例都在 `box.json`，從烘好的圖算，不必重追；修訂 0060 的那組常數。
- [0066 立體件的格子網只留有材質的格子](0066-a-relief-grid-has-only-the-cells-its-material-lies-in.md)：哪些格子有材質由 `build-reliefs.py` 產圖集時一起寫進 `<區>.js` 的 `cells`，`reliefs.js` 照它鋪；少了資料就報錯，粉末件照舊整張。
- [0067 院子的環境音由一張表決定，全部現場合成，開關放在季節旁](0067-the-garden-is-heard-from-one-table.md)：誰在什麼時候叫只寫在 `ambience.js` 的 `GARDEN`，驅動只有季節、日夜、天光；整頁一個 `AudioContext`；第一次按下前什麼都不做；修訂 0034「沒有開關、不自動播放」只對手的三個音成立。
- [0068 盒影的光照真實的窗算，站起的造形帶走自己的暗處，盒子平放](0068-the-boxs-shadow-comes-from-real-openings-and-the-box-lies-flat.md)：窗與障子的位置只寫在 `room.js` 的 `DAYLIGHT`，屋外的光分四份；`rest-shade.js` 讓蓋面的暗處跟著造形走；白天站起的造形不畫影子；修訂 0060、0065 的三份
- [0069 會發光的只有三個：太陽或月亮、燭台、手燭；窗與障子是開口](0069-three-lights-and-everything-else-is-an-opening.md)：使用者定的前提；烘焙端與即時端每個發光的東西屬於誰，新的光一律歸到三個之一；院子石燈籠的火是使用者留下的唯一例外
- [0070 相疊的景同一幕一起立，各站各的腳線；立起有封頂；漂的零件自成一種](0070-what-overlaps-in-the-picture-rises-as-one-scene.md)：構圖檔標 `scene` 的件一起醒，不同幕的仍不可重疊；腳在哪只由 `footAt` 回答；`MAX_RISE` 封頂；`UNLIT` 記還沒烘光的區，上線前要是空的
- [0071 整座一起立的蓋子，光圖多烘一份「立起時」的蓋面光](0071-a-lid-that-rises-as-one-has-its-light-traced-standing-too.md)：0068 的「白天站起不畫影子」只適用於窄的件；一區的件全在同一幕時，`rest-shade.js` 的 `risesAsOne` 讓烘光與網頁都多一塊立起時的蓋面光。
- [0072 燭光的影子從燭火散開：陰影圖的相機站在火裡](0072-by-candle-shadows-spread-from-the-flame.md)：0052 的平行光影子在大殿這種寬的件上方向是錯的；改用一台站在燭火的透視相機，範圍由 `flameCamera` 從燭的位置算。
- [0073 蓋子的構圖以使用者看過的草圖為準，每張圖都要疊得回去](0073-the-approved-draft-is-the-composition.md)：實景查證是提問的材料，不是修改單；各區定案只寫在 `PRD_LIDS.md`；對位用 `scripts/lid-on-draft.py`，超過 3 像素就重出。
