# 交辦：上京的盒蓋，補齊圖並接進 3D（秋天）

給：Codex。主席（Claude）看畫面、審 diff、代為提交。
工作資料夾：`C:\Git\Kyoto-Bunko\.claude\worktrees\kamigyo-nantei`（分支 `claude/kamigyo-nantei`）。
前一包 `2026-12-31-kamigyo-pictures-brief.md` 的四張圖已收下：`.shots/kamigyo/s/` 的 `hall`（三張）與 `cherry`（彩圖）。

## 目標
京都旅遊網站首頁是一只蒔繪漆盒，每區一面蓋子。手靠近時，蓋上的東西會站起來。上京現在是一件件散在空地上的小東西，要換成「站在紫宸殿南庭看大殿」：近處左邊是橘、右邊是櫻，中間白砂直通階梯，大殿橫過畫面，兩側迴廊往後退。
草圖 `.shots/kamigyo/in/draft-flat.png`；使用者看過說「會想全換」。右京用同一套做法做完，他看過同意，這一區照那個基準做。

使用者的話：
- 「樹不像樹」「形狀都是複製貼上不行，手感很重要」
- 「太工整看起來很刻意突兀。該是光影效果就不要用畫的」
- 「重點應該不是細碎的是整體氛圍」

## 先讀
- `docs/adr/0070-*.md`（相疊的東西同一幕一起立、腳線、`place`）、`src/studies/toji/plate/ukyo.js` 與 `reliefs/ukyo.json`（範例）、`src/studies/toji/plate/reliefs.js` 的 `relief`／`placed`／`reliefMist`／`reliefBird`、`vocab.js` 的 `KIND` 與 `sandGarden`、`scripts/build-reliefs.py` 開頭的說明。
- 現在的上京：`kamigyo.js`、`reliefs/kamigyo.json`。大殿、霞、落葉、鶯的材質對應可以沿用。

## 要做的
1. **圖**（放 `.shots/kamigyo/s/`，1536×1024 PNG，做法與過關條件同前一包）
   - `galleries`：兩側的低迴廊，左右各一段，被樹與大殿擋住的地方補完整。金的屋瓦與柱、銀的壁、漆黑的內部。
   - `tachibana`：近左的橘，圓而低，葉金、果用純紅當標記色、枝幹銀。樹形要有大中小的葉團，不是一顆球。
   - `cherry` 重畫一張：位置、樹幹、橫枝照現在這張，葉子不對。現在五片一簇排成星形，像楓不像櫻。櫻葉是一片片互生在小枝兩側、微微下垂的尖橢圓，疊成幾團疏密不同的葉叢；葉叢要有大中小，不要一簇簇一樣。右端的葉尖離邊框留 15 像素。
   - `galleries`、`tachibana`、新的 `cherry` 各轉一張高度圖與法線圖（`p/height.txt`、`p/normal.txt`）。
   - 內建工具固定回 1536×1024，不用再要求更大。你的沙箱沒有 `python`，不用自己寫程式量：監看會替每張圖量對位，寫在 `latest.txt`（`iou`；高度圖 0.95 以上就好，法線圖 0.6 以上就好，底色差一兩階不用管）。
2. **`.shots/kamigyo/sheets.json`**：哪張圖變成哪張正式圖、分色的門檻。格式與欄位在 `.shots/kamigyo/import.py` 開頭；正式正式圖名用 `go-` 開頭；`go-hall` 那一列已經調好，可以照抄。匯入後畫布四周各多 96 像素（2688×1856），所以 `place` 和右京一樣是 `[-387.692, -267.692, 775.385]`，`box` 以加邊後的畫布計。
3. **`reliefs/kamigyo.json` 與 `kamigyo.js`**：換成新構圖。`shishinden`、`sakon-sakura`、`ukon-tachibana` 的 ID 沿用；櫻在右、橘在左（現在放反了）。拿掉承明門、南側迴廊、兩棵松、兩塊岩、草。留三道霞、一隻鶯（兩個停處，一處在櫻的橫枝上）、櫻下幾片落葉。白砂鋪滿殿前，往階梯收。

## 怎麼看到結果
你的沙箱開不了有顯示卡的瀏覽器，主席在外面開著監看：`s/*.png`、`sheets.json`、`kamigyo.json`、`kamigyo.js` 一存，約一分鐘後 `.shots/kamigyo/out/latest.txt` 會寫出編號與 `ok`（或錯誤全文），圖在 `out/<編號>/`：
- `flat.png`：躺平的蓋面拉正，右邊是草圖，直接比位置與大小。
- `board.png`：躺平、手在大殿、手在櫻。
- `autumn-rest.png`、`autumn-hall.png`、`autumn-cherry.png`：原圖。
等圖時一次等幾十秒，不要密集輪詢；一次把想改的都改好再存。`out/000` 是現在的樣子。

## 怎麼算過關
- 躺平時和草圖同一個構圖：大殿是主角，兩棵樹被邊框切到，白砂空著，上方留一大片漆地。
- 立起時：腳踩在該在的地方，前面的東西不被後面的穿過，沒有東西飄著，不超出畫面。
- 認得出是紫宸殿、櫻、橘；同一片葉形不要整齊重複。
- 光影還是舊構圖烘的，現在看到的影子不準，不用管；主席之後重烘。

## 界線
- 只改：`src/studies/toji/plate/kamigyo.js`、`src/studies/toji/plate/reliefs/kamigyo.json`、`.shots/kamigyo/s/`、`.shots/kamigyo/sheets.json`、報告。`reliefs/kamigyo.avif`、`kamigyo.js`（reliefs 資料夾裡那份）由監看產生，不要自己寫。
- 不改其他區共用的程式、材質表、測試、監看腳本。需要改才做得到的，寫進「阻礙」並說要改什麼、為什麼。測試裡有固定件數與留白比例的圍欄，會因構圖改變而不過，由主席更新，不用管。
- 只做秋天。春、冬之後另做。
- 出圖只用內建工具；不用要金鑰的 CLI 模式，不呼叫 Gemini 或其他外部 API。每張最多兩次，用眼睛看過就選。
- 註解照檔案的風格：英文、短、寫為什麼。數字要有名字或一句來由。保持各檔原本的行尾。
- 不提交、不刪檔、不開瀏覽器。不要提問，做不了就寫進「阻礙」並繼續。

## 做完
報告 `docs/agent-runs/2026-12-31-kamigyo-lid-report.md`：最後的編號、各檔改了什麼與為什麼（每項一兩句）、各圖出了幾次、你自己看畫面覺得還差在哪、阻礙。約 40 分鐘；到了就停在最好的一版並寫報告。
