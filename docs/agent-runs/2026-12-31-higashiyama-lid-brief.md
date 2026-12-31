# 交辦：東山的盒蓋，把圖接進 3D（秋天）

給：Codex。主席（Claude）看畫面、審 diff、代為提交。
工作資料夾：`C:\Git\Kyoto-Bunko\.claude\worktrees\higashiyama-butai`（分支 `claude/higashiyama-butai`）。
前一包 `2026-12-31-higashiyama-pictures-brief.md` 的圖已收下：草圖 `.shots/higashiyama/in/draft2.png`，圖在 `.shots/higashiyama/s/`：`butai`、`maple`（和草圖同一張畫布、同位置），`trees-red`、`trees-gold`（各六棵分開的樹，位置由你擺），各含高度與法線。

## 目標
京都旅遊網站首頁是一只蒔繪漆盒，每區一面蓋子。手靠近時，蓋上的東西會站起來。東山現在是一件件散在空地上的小東西，要換成「站在奧之院，隔著山谷看清水舞台懸在樹海上」：近處下方一片樹海、左邊一棵楓，舞台從右邊伸出來懸在樹上，左邊空著，遠處是西山與八坂塔。

右京、上京用同一套做法做完，使用者看過同意並已上線，這一區照那個基準做。

使用者的話：
- 「樹不像樹」「形狀都是複製貼上不行，手感很重要」
- 「太工整看起來很刻意突兀。該是光影效果就不要用畫的」
- 「重點應該不是細碎的是整體氛圍」
- 「遠山上不用畫樹啦」

## 先讀
- 範例：`src/studies/toji/plate/kamigyo.js` 與 `reliefs/kamigyo.json`（剛做完的一區）、`docs/adr/0070-*.md`（相疊的東西同一幕一起立、腳線、`place`、`over`）、`src/studies/toji/plate/reliefs.js` 的 `relief`／`placed`／`reliefHill`／`reliefMist`／`reliefBird`。
- 現在的東山：`higashiyama.js`、`reliefs/higashiyama.json`。遠山、八坂塔、霞、鶯的圖可以沿用。
- `scripts/build-reliefs.py` 開頭的說明；`.shots/higashiyama/import.py` 開頭的欄位說明；`.shots/kamigyo/sheets.json` 是上京的分色門檻，可當起點。`trees-gold` 裡兩棵深橄欖色的是常綠樹：不用在分色時硬分出深色，照金色收進來，再用那一件自己的 `mats` 把 `gold` 換成 `rockLobeOlive` 之類的現有深色材質就好。

## 要做的
1. **`.shots/higashiyama/sheets.json`**：四張圖變成正式圖，正式圖名用 `hy-` 開頭。匯入後畫布四周各多 96 像素（2688×1856），所以 `butai`、`maple` 的 `place` 和上京一樣是 `[-387.692, -267.692, 775.385]`，`box` 以加邊後的畫布計。樹不用 `place`，每棵一個 `box`，用 `relief` 給腳的位置與大小。
2. **`reliefs/higashiyama.json` 與 `higashiyama.js`** 換成新構圖，由遠到近：
   - 西山（沿用 `nishiyama`）與舞台後面的山（沿用 `otowa`，縮小、只露在殿的左後方）：貼在漆面、不站，山上不放樹。
   - 八坂塔（沿用 `yasaka-tower`，可以放大一些）立在西山前。
   - 三道霞：一道蓋住塔腳，一道在舞台左側的空處，一道在殿後。
   - `butai` 沿用這個 ID：殿、舞台、木架是一整件，懸在樹海上。木架的格子要通，看得到後面的漆地。
   - 樹海：十二棵各一件，各有自己的腳，前後大約三列錯開，前面的蓋住後面的樹幹。躺平時的輪廓照草圖：從左往右一路爬高到舞台左腳，舞台前低一點讓木架露出來，右端再高起。立起時像浪一樣前後錯開，不是一道牆。可以等比縮放、可以左右翻面（`mirror`）；同一棵不要用兩次。相鄰的不要同色同高。前列可以有幾棵的腳伸到盒緣，但不要被切掉。
   - 左邊近處的楓（沿用 ID `maple-a`），鶯停在橫枝上；第二個停處在樹海右側一棵櫻的枝上。件名用樹種開頭（`maple-b`、`sakura-a`、`shii-a`…），換季時靠名字換材質。
   - 拿掉：音羽之瀧的水、岸、貝、岩石、舊的楓與櫻、落葉。
   全部會站的件標同一個 `scene`，一起立起（ADR 0071 靠這個決定要不要多烘一份光）。
3. 殿很高（約 330 單位），`parts.js` 的 `MAX_RISE` 會自動讓它往後倒一些；主席先用草圖試過，看起來是對的，不用改上限。

## 怎麼看到結果
你的沙箱開不了有顯示卡的瀏覽器，主席在外面開著監看：`s/*.png`、`sheets.json`、`higashiyama.json`、`higashiyama.js` 一存，約一分鐘後 `.shots/higashiyama/out/latest.txt` 會寫出編號與 `ok`（或錯誤全文），圖在 `out/<編號>/`：
- `flat.png`：躺平的蓋面拉正，右邊是草圖，直接比位置與大小。
- `board.png`：躺平、手在殿、手在楓。
- `autumn-rest.png`、`autumn-hall.png`、`autumn-maple.png`：原圖。
等圖時一次等幾十秒，不要密集輪詢；一次把想改的都改好再存。

## 怎麼算過關
- 躺平時和草圖同一個構圖：殿與舞台是主角，維持圖上的長寬比（只能等比縮，不可壓扁）；舞台左邊那片漆地空著。
- 立起時：舞台看起來是懸著的，木架的腳落在樹海裡；前面的東西不被後面的穿過，沒有東西飄著，不超出畫面；右端看不到一刀切的邊。
- 在盒上的實際大小看得出：這是清水舞台；樹是一棵棵大小不同的樹，不是一排圓球；木架至少一半露得出來。
- 光還是舊構圖烘的，現在看到的影子不準，不用管；主席之後重烘。

## 界線
- 只改：`src/studies/toji/plate/higashiyama.js`、`src/studies/toji/plate/reliefs/higashiyama.json`、`.shots/higashiyama/sheets.json`、`.shots/higashiyama/s/`、報告。`reliefs/higashiyama.avif`、`reliefs/higashiyama.js` 由監看產生，不要自己寫。
- 不改其他區共用的程式、材質表、測試、監看腳本。需要改才做得到的，寫進「阻礙」並說要改什麼、為什麼。測試裡有固定件數與留白比例的圍欄，會因構圖改變而不過，由主席更新，不用管。
- 只做秋天。春、夏、冬之後另做；它們會暫時讀不到舊件，不用管。
- 圖不夠好可以重出，只用內建的出圖工具，每張最多兩次；不用要金鑰的 CLI 模式，不呼叫 Gemini 或其他外部 API。
- 註解照檔案的風格：英文、短、寫為什麼。數字要有名字或一句來由。保持各檔原本的行尾。
- 不提交、不刪檔、不開瀏覽器。不要提問，做不了就寫進「阻礙」並繼續。

## 做完
報告 `docs/agent-runs/2026-12-31-higashiyama-lid-report.md`：最後的編號、各檔改了什麼與為什麼（每項一兩句）、你自己看畫面覺得還差在哪、阻礙。約 40 分鐘；到了就停在最好的一版並寫報告。
