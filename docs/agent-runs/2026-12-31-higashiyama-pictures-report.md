# 東山盒蓋出圖報告

**成品已齊，像素對位和純色底驗收未通過。** 已存草圖 1 張及四層各 3 張，共 13 張 1536×1024 PNG。第二版草圖補全清水殿右端和左側楓幹，舞台左方的漆地留空。四層已逐張打開並完成疊圖比較。

工作區 `claude/higashiyama-butai`，base `069184f60a98355f7b4b7db002aaaf1892420714`。HANDOFF 記錄的請求設定為 Codex 6.2 Sol high，工具未回報實際設定。圖片只由內建 `image_gen` 產生。Git 提交和推送均為 0。

## 交件檔案

共出圖 38 次。草圖由 `in/draft-flat.png` 生成，四張彩圖引用同一張選定的 `draft2.png`，各高度、法線圖的唯一輸入是該層選定的彩圖。

| 檔案 | 出圖次數 | 採用第幾張 | 實際尺寸 | 選版與剩餘差距 |
| --- | ---: | ---: | --- | --- |
| [draft2.png](../../.shots/higashiyama/in/draft2.png) | 2 | 2 | 1536×1024 | 清水殿右端、右簷和欄杆完整，保留窄漆邊。左端舞台與塔、鳥的相對構圖保留，楓枝接上細幹。舞台左方留漆地，遠山無樹。遠處的金粉與近處的樹冠仍有細粒。 |
| [butai.png](../../.shots/higashiyama/s/butai.png) | 3 | 1 | 1536×1024 | 保留完整殿、舞台與木架。金、銀和深漆可辨，支架格孔可透出黑底。樹後的柱腳為補畫，左側殿內開口保留深色。 第 2 張的右柱腳逐步抬高，第 3 張則讓整列柱腳上移並改了斜撐。兩張左上抽樣仍有非零像素，保留格孔較清楚的第 1 張。 |
| [butai-height.png](../../.shots/higashiyama/s/butai-height.png) | 3 | 3 | 1536×1024 | 第 1 張把多個格孔補灰。第 2、3 張保留黑孔較好，第 3 張的簷與柱對得較準。左側深漆門內仍有高度漏失，個別梁緣、右側立柱仍有差。 |
| [butai-normal.png](../../.shots/higashiyama/s/butai-normal.png) | 3 | 3 | 1536×1024 | 第 3 張最貼近簷線和格架位置。部分格孔邊緣仍溢出，門面和格孔內外仍有少量混淆。底色偏藍紫。 |
| [trees-back.png](../../.shots/higashiyama/s/trees-back.png) | 3 | 3 | 1536×1024 | 第 3 張取回舞台兩側高冠及中央單株，補齊樹幹並分開樹腳。仍重新解讀了草圖下半部的樹冠，右端紅冠有少量像素接觸畫布。 |
| [trees-back-height.png](../../.shots/higashiyama/s/trees-back-height.png) | 3 | 2 | 1536×1024 | 第 2 張比第 1 張少了冠部亮斑，右端冠緣和樹腳也更貼合。暗漆冠已抬出黑底，但局部比鄰冠低，冠緣、樹叉與縫隙仍有差。 |
| [trees-back-normal.png](../../.shots/higashiyama/s/trees-back-normal.png) | 3 | 2 | 1536×1024 | 第 2 張輪廓重疊率最高。樹腳與大冠位置接近，細冠緣和分枝仍偏移。底色偏藍紫。 |
| [trees-front.png](../../.shots/higashiyama/s/trees-front.png) | 3 | 3 | 1536×1024 | 第 3 張移除誤帶的右側高冠，位置較符合前排，紅、金、銀、深漆分得開。冠形仍偏規整簡化，和草圖的手感有差。右端冠緣少量像素碰邊。 |
| [trees-front-height.png](../../.shots/higashiyama/s/trees-front-height.png) | 3 | 2 | 1536×1024 | 第 2 張減少強亮斑，重疊率以三張中最高。暗漆冠仍較低，冠緣與冠下細枝有偏差。 |
| [trees-front-normal.png](../../.shots/higashiyama/s/trees-front-normal.png) | 3 | 3 | 1536×1024 | 第 3 張最接近冠團外形和枝的位置。局部冠面接近底色、個別枝緣和底端仍溢出。底色偏藍紫。 |
| [maple.png](../../.shots/higashiyama/s/maple.png) | 3 | 2 | 1536×1024 | 第 2 張銀幹腳完整、鳥下的橫枝留空，紅金葉可分。姿態大致貼合草圖。左邊有一片葉的尖端仍碰到畫布，最左列有 2 個超過遮罩門檻的像素。 |
| [maple-height.png](../../.shots/higashiyama/s/maple-height.png) | 3 | 1 | 1536×1024 | 第 1 張的遮罩重疊率最高，紅金葉都抬離黑地。部分細枝變細、葉尖變短，樹幹底端比彩圖多 1 px。 |
| [maple-normal.png](../../.shots/higashiyama/s/maple-normal.png) | 3 | 3 | 1536×1024 | 第 3 張少了部分外溢，仍是四層法線中偏差最大的一張。細枝和葉尖周圍有外溢，底色偏藍紫。 |

## 疊圖與底色

依原始的 1536×1024 像素位置疊四張高度圖與彩圖。預覽用洋紅標出只有彩圖的區域、青色標出只有貼圖的區域。下表是遮罩交集除以聯集。彩圖以最大通道值大於 23、高度圖大於 13，法線圖以與左上底色眾數相差大於 15 判定有內容。暗漆可能接近黑底，平坦法線也可能接近底色，重疊率只能用來定位差異。交件檔以 SHA-256 與出圖原檔比對，13 張逐一相符。

| 層 | 高度與彩圖 | 法線與彩圖 | 彩圖純黑像素 | 高度圖純黑像素 | 法線底色 RGB 眾數 |
| --- | ---: | ---: | ---: | ---: | --- |
| butai | 97.9% | 92.1% | 29,473 | 27,336 | `124, 131, 253` |
| trees-back | 94.8% | 94.4% | 32,768 | 32,768 | `127, 131, 253` |
| trees-front | 97.4% | 93.4% | 32,767 | 32,767 | `124, 128, 253` |
| maple | 93.0% | 79.5% | 32,768 | 32,768 | `126, 131, 253` |

底色數字為左上無物件的 256×128 區塊，共 32,768 像素。舞台的彩圖和高度圖及前排彩圖和高度圖，抽樣內偏離純黑的像素，通道差至多 1/255。四張法線圖在該區塊符合目標 `(128, 128, 255)` 的像素各為 0。高度圖視覺接近灰階，但原檔是 RGB，局部通道仍不相等，各張通道極差最大 10–14/255。門內與暗漆樹冠的高度仍有跟隨原色明暗的跡象。

## 提示詞異動

每張首次出圖都使用 `.shots/higashiyama/p/` 內對應提示詞原文。後續僅在該次呼叫附加下列條件。採用的提示詞是原文加文末所列對應文字。

- `draft2`。第 2 張鎖定塔、鳥和舞台左端的位置，清空谷中漆地，金粉只留在遠山和塔下短霧帶，拿掉邊線與遠山樹紋，減少前景碎粉。
- `butai`。第 2 張把黑底和格孔指定為 RGB 全零，鎖屋脊、兩處小屋脊、欄杆與踏階。第 3 張再加屋脊及簷端的像素錨點和單獨柱腳的共同底線。
- `butai-height`。第 2 張鎖定樑、格孔和柱腳，讓屋頂減少方向光、牆面平整。第 3 張加左殿深漆位置與正高度、固定右柱、把燈光細紋改成淺高低。
- `butai-normal`。第 2 張鎖欄杆、梁和穿孔，要求均一中性藍與較小坡度。第 3 張用原圖遮罩限制範圍，補上立柱紅通道左右方向與綠通道上下方向。
- `trees-back`。第 2 張加左右高冠與中央樹座標，將腳線改為不可見對齊線，加入深漆冠。第 3 張指定去除低排、只留高處林團與中央樹，分離樹腳並固定在約 y=988。
- `trees-back-height`。第 2 張把深漆冠加入遮罩，以大小和前後決定隆起並弱化葉紋。第 3 張進一步要求冠部置中等向下降、同尺寸同深度使用相同峰值。
- `trees-back-normal`。第 2 張以精確素材邊界和樹腳鎖定範圍，引入圓冠方向規則。第 3 張加空隙完全統一成一個 #8080FF 色碼，限制向外溢出，降低葉面擾動。
- `trees-front`。第 2 張釘住大金冠和紅冠位置，壓掉重複五瓣花樣並加入深漆冠。第 3 張加 y≈825–940 的前排區間、拿掉右方 y≈690 的後排紅冠，指定不規則冠團及底部留黑。
- `trees-front-height`。第 2 張要求深漆、紅和金同尺寸同深度時等高，原位描冠與水平腳線。第 3 張鎖定三處暗冠，移除上亮下暗的照明，指定每個冠瓣各自從圓底隆起。
- `trees-front-normal`。第 2 張鎖住輪廓與底部留白，補紅、綠通道的坡向。第 3 張限制只有原圖形狀裡有法線、背景只留單一 #8080FF 並加強曲面方向。
- `maple`。第 2 張鎖定左上葉與鳥棲橫枝，要求樹腳左側留 8 px 和較多紅葉。第 3 張另外鎖左伸單葉並要求整條左邊留 8 px 黑帶。
- `maple-height`。第 2 張要求細枝與葉尖逐點描邊，同深度紅金葉等高，壓掉方向亮邊。第 3 張鎖樹腳與右端細枝，指定居中的枝截面與沿葉脈的低起伏。
- `maple-normal`。第 2 張釘住葉尖、銀幹腳及縫隙，標明枝條左右方向。第 3 張將背景當作單色樣，限制外緣羽化，補充細枝向量方向。

## 阻礙與檢查

- `Copy-Item` 首次寫入 `in/draft2.png` 遭拒。確認同一範圍的舞台彩圖可寫後，用相同命令重試成功，交件檔和生成原檔雜湊一致。
- `git status` 首次因工作樹擁有者判定失敗。用單次命令指定安全目錄後成功，仍顯示全域 ignore 檔讀取警告。
- `python` 不在 PATH，`py -0p` 找不到 Python。原有 `check.py` 因此未執行，改用 Node.js 在記憶體讀原始 PNG、算遮罩並目視疊圖。
- 前排第一次準備轉圖時讀取候選路徑早於該批回傳，尚未送出生成。使用工具回傳路徑後成功出圖。
- 13 張逐張解碼，尺寸與長寬比均相符，`.shots/higashiyama/s/` 共有 12 張 PNG。這次的驗收在原圖和疊圖，3D 立起的效果留待接圖後確認。

<details>
<summary>採用版本附加的提示詞原文</summary>

**`draft2.png` 第 2 張**

```text
Preserve the original positions of the pagoda, the bird, and the left corner of the projecting stage. Keep the valley between the maple and stage as an unmistakably quiet field of nearly black lacquer: no visible grains, line, or band across that empty area. Concentrate maki-e gold powder into the far hill and the single short veil immediately under the pagoda. No rim on any edge of the image. Far hills are smooth rolling silhouettes without any tree marks. Reduce the fine flecks on the foreground crowns; keep a few individually shaped, rounded canopies with an uneven, organic skyline.
```

**`butai-height.png` 第 3 張**

```text
Treat the input as a fixed pixel-coordinate stencil. Keep its near-black brown lacquer shape inside the left hall behind the rail around x=685…760, y=510…560 raised at gray 40, and keep the pure black gaps between the lower timber posts and behind the veranda exactly #000000. Do not cast a dark halo onto neighboring black pixels. The rightmost upright and every railing and brace must keep the exact same centerline and width. Replace the golden roof's material sheen with a gently contoured near-even gray depth, with low shingle relief. Use strictly neutral integer gray values with R=G=B, no tint anywhere.
```

**`butai-normal.png` 第 3 張**

```text
First establish a single uniform flat normal canvas of RGB decimal 128,128,255 (hex #8080FF). All original black pixels, especially in the numerous grid holes and near railings, are that exact single pixel code. Confine the normal treatment to a precise stencil traced over the original nonblack motif; no new outlines or change in position, thickness, slant, or count of the girders. Shade the whole geometric region with normal vectors including the roof planes and interior wall panels, with vectors encoded as +X right (red increases to the right of a rounded beam center), +Y up (green increases toward its upper quarter), +Z out. Do not apply a global blue/violet material tint or lighting to the neutral background.
```

**`trees-back.png` 第 3 張**

```text
Remove the entire low row: keep only the high left slope cluster with the tallest gold canopy at x≈555 y≈700, one intermediate golden cluster under the stage at x≈1000 y≈805, and the original high slope on the right near x≈1450 y≈690. Leave clean spaces between clusters. Finish their silver trunks separately on the same invisible y≈988 baseline, with no horizontal line, roots, or platform between feet. Reuse existing irregular crown locations and shapes, and keep the largest clearly different from each other. Color the occasional dark crown warm dark lacquer and make the remaining crowns red and gold. Pure digital RGB 0,0,0 through every empty part.
```

**`trees-back-height.png` 第 2 張**

```text
Use every existing colored pixel as a shape stencil, including the darkest lacquer crowns. Keep each crown's perimeter and gap and each foot in the exact original coordinates. All ground, cluster gaps and pinholes are exact RGB(0,0,0). The crowns' center heights are defined by their size and front/back position. Do not lower the dark brown trees just because their material was dark, and do not raise gold for being bright. Make each canopy a symmetric low geometric dome free of directional illumination. Make leaf texture only very low relief, and keep the silver trunk and fork rounded and positive. Strict neutral grayscale R=G=B.
```

**`trees-back-normal.png` 第 2 張**

```text
Constrain modifications to the existing silhouette pixels, including every fine leaf, gap, and tree foot; keep all shapes at exactly their source positions and widths. Every originally empty black pixel becomes the same solid digital value #8080FF, including gaps between crowns and tree feet. Avoid halos or texture in blue space. Keep normal changes broad and smooth across each canopy and small on surface texture. R goes down on outward left and up on outward right on a tubular trunk, and G goes up on crown tops.
```

**`trees-front.png` 第 3 張**

```text
Trace only the lowest crowns that meet the bottom of the draft. The high red crown on the far right at y≈690 and the upper gold behind it belong to another layer; erase those and the raised crowns by the lattice completely. The retained top outline sits around y=825…940 on a 1536×1024 canvas, retaining the broad gold crown near x≈590 and the red crowns below x≈810 and x≈1300. Make solid canopies with asymmetrical shapes, varied arcs and a few recognizable leaf accents, no floral rosette texture. Include dark lacquer crowns with a few individually angled silver branches. Keep pure #000000 empty space and a short black margin below the level base.
```

**`trees-front-height.png` 第 2 張**

```text
Use the input's exact silhouette as a pixel stencil and recolor in place only. The six material families of patches in the input do not determine heights: red, yellow and almost-black crowns at the same depth and size have the same peak height. Dark lacquer canopies also rise at their centers. Model broad rounded crowns, with the farther visible crown behind the neighboring nearer crown. Use strictly single-value neutral grays with R=G=B and a perfectly pure black #000000 outside all motifs. Keep the x and y position, widths, gaps, branches, leaf tips, and the exact straight bottom cutoff.
```

**`trees-front-normal.png` 第 3 張**

```text
Match the source outline as a locked exact stencil. Use a flat unlit, completely uniform swatch #8080FF for the background almost everywhere in this image, and insert technical tangent-space normals only inside the source nonblack stencil. There is no background gradient or mottling. Maintain every original tree edge and its internal branch location. Supplied dark lacquer and bright colored crowns must receive the same normal treatment for the same geometry. G above 128 on crown tops, G below 128 toward the base; R below 128 outward left and R above 128 outward right. Smooth ±X and ±Y transitions with no further painted color.
```

**`maple.png` 第 2 張**

```text
Trace the existing top gold maple leaves around x≈100,y≈490 and the horizontal bird perch through the fork at the same coordinates. Keep the outline's outer extent within x=8…347 and end the silver trunk just above the bottom, with its whole foot visible and at least 8 px of uninterrupted #000000 left of it. Keep the branch that ran under the bird bare. Match the drawing's leaf positions, minimally trim only a leaf tip that would hit the left border, and use mostly vivid flat red leaves with warm yellow gold accents and varied lobes and angles.
```

**`maple-normal.png` 第 3 張**

```text
Start with an absolutely uniform technical neutral normal swatch (red value 128, green value 128, blue value 255). Leave that exact single code unchanged in every pixel outside the maple stencil. Paint normal directions only into the reference silhouette reaching the original leaf tips, trunk foot, and slim twigs. Tight boundary with zero feather or shadow beyond the source edge. Keep slope encoding enough to show the full geometry, including the thinnest twigs. Red goes cyan on the left of each rounded twig and pink on the right, and green brighter above a rounded form than below.
```

</details>
