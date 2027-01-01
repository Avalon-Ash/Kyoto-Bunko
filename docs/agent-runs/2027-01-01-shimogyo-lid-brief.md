# 交辦：下京的盒蓋，把圖接進 3D（秋天）

給：Codex。主席（Claude）看畫面、審 diff、代為提交。
工作資料夾：`C:\Git\Kyoto-Bunko\.claude\worktrees\shimogyo-ginkgo`（分支 `claude/shimogyo-ginkgo`）。
前一包 `2027-01-01-shimogyo-pictures-brief.md` 的圖已收下，不必再改圖：草圖 `.shots/shimogyo/in/draft2.png`；`.shots/shimogyo/s/` 裡的 `hall`（御影堂）、`ginkgo`（大銀杏）、`court`（燈籠、落葉），都和草圖同一張畫布、同位置，各含高度與法線。

## 目標
京都旅遊網站首頁是一只蒔繪漆盒，每區一面蓋子。手靠近時，蓋上的東西會站起來。下京現在是一件件散在空地上的小東西，要換成「深秋站在西本願寺御影堂前，右前方是那棵矮而極寬的大銀杏」：樹是主角，佔右半面；大殿在左後，安靜；左下與上方留空漆。

右京、上京、東山、北區用同一套做法做完，使用者看過同意並已上線，這一區照那個基準做。

使用者的話：
- 「樹不像樹」「形狀都是複製貼上不行，手感很重要」
- 「太工整看起來很刻意突兀。該是光影效果就不要用畫的」
- 「重點應該不是細碎的是整體氛圍」

## 先讀
- 範例：`src/studies/toji/plate/kita.js` 與 `reliefs/kita.json`（剛做完的一區，`placed`、岸、霞、鶯、同一幕一起立都在裡面）、`docs/adr/0070-*.md`、`docs/adr/0071-*.md`、`reliefs.js` 的 `relief`／`placed`／`reliefInlay`／`reliefMist`／`reliefBird`、`doha.js` 的 `tongues`。
- 現在的下京：`shimogyo.js`、`reliefs/shimogyo.json`。霞、鶯的圖可以沿用。
- `scripts/build-reliefs.py`、`.shots/shimogyo/import.py` 開頭的欄位說明。

## 要做的
1. **`.shots/shimogyo/sheets.json`**：主席放了起點（門檻是從北區抄的，不一定合），正式圖名用 `nh-` 開頭。匯入後畫布四周各多 96 像素（2688×1856），`place` 是 `[-387.692, -267.692, 775.385]`，`box` 以加邊後的畫布計。
2. **`reliefs/shimogyo.json` 與 `shimogyo.js`** 換成新構圖，由遠到近：
   - 兩道淡霞：一道在大殿屋頂上方偏左，一道在右上。沒有山。
   - 大殿腳下一條薄薄的地（`tongues`），邊緣不規則，不是直線。
   - `goeido` 沿用這個 ID：會站。紅碼＝瓦頂，用 `mats` 換成屋面的蒔粉，要沉、安靜，不搶過樹；金碼＝柱、欄、階；銀碼＝白壁與基石；深碼＝格門。柱間要看得出深。
   - 燈籠一件（ID `goeido-lantern`），會站，火箱裡有火（看現在 `goeido-lantern-west` 的 `lamp`／其他區燈籠怎麼做的；做不到就留暗）。
   - 落葉：樹下那一片與空中幾片，貼在漆面、不站、薄。樹下的地可以墊一層淡金粉讓落葉有地可落，邊緣不規則。
   - `great-ginkgo` 沿用這個 ID：會站，在最前面。葉是整面蓋子最亮的金；幹與枝要比葉沉，才看得出枝的走向（各區樹幹用過 `hyomonGold`、`rockLobeGold`、`rockLobeOlive`、`silver`，挑合的）。
   - 鶯停在銀杏左邊那根伸得最長、沒有葉子的橫枝上（草圖的位置）；第二個停處在同一棵樹的另一根枝上。
   - 拿掉：後牆、渡廊、阿彌陀堂、松、兩塊岩、右邊的燈籠、舊的落葉。
   會站的件標同一個 `scene`，一起立起。

## 怎麼看到結果
你的沙箱開不了有顯示卡的瀏覽器，主席在外面開著監看：`s/*.png`、`sheets.json`、`shimogyo.json`、`shimogyo.js` 一存，約一分鐘後 `.shots/shimogyo/out/latest.txt` 會寫出編號與 `ok`（或錯誤全文），圖在 `out/<編號>/`：
- `flat.png`：躺平的蓋面拉正，右邊是草圖，直接比位置與大小。
- `board.png`：躺平、手在大殿右端、手在左邊。
- `autumn-rest.png`、`autumn-hall.png`、`autumn-pine.png`：原圖（檔名是上一區留下的）。
等圖時一次等幾十秒，不要密集輪詢；一次把想改的都改好再存。

## 怎麼算過關
- 躺平時和草圖同一個構圖：銀杏最搶眼，大殿退在後面；維持圖上的長寬比（只能等比縮，不可壓扁）。
- 立起時：樹根踩在落葉上，粗枝橫過大殿右端前面，大殿的正面仍看得到一半以上；沒有東西飄著，不超出畫面，不伸出蓋緣。
- 在盒上的實際大小看得出：這是一棵又老又寬的銀杏，不是圓球；大殿是一座很寬的寺殿；葉團之間有黑。
- 光還是舊構圖烘的，現在看到的影子與色塊不準，不用管；主席之後重烘。可以把 `W_SHIMOGYO` 加進 `reliefs.js` 的 `UNLIT`，看材質比較準。

## 界線
- 只改：`src/studies/toji/plate/shimogyo.js`、`src/studies/toji/plate/reliefs/shimogyo.json`、`reliefs.js` 的 `UNLIT` 那一行、`.shots/shimogyo/sheets.json`、報告。`reliefs/shimogyo.avif`、`reliefs/shimogyo.js` 由監看產生，不要自己寫。
- 不改其他區共用的程式、材質表、測試、監看腳本。需要改才做得到的，寫進「阻礙」並說要改什麼、為什麼。測試裡有固定件數與留白比例的圍欄，會因構圖改變而不過，由主席更新，不用管；不用跑 npm 的檢查。
- 只做秋天。春、夏、冬之後另做；它們會暫時讀不到舊件，不用管。
- 不出新圖，不呼叫任何外部 API。
- 註解照檔案的風格：英文、短、寫為什麼。數字要有名字或一句來由。保持各檔原本的行尾。
- 不提交、不刪檔、不開瀏覽器。不要提問，做不了就寫進「阻礙」並繼續。

## 做完
報告 `docs/agent-runs/2027-01-01-shimogyo-lid-report.md`，一頁內：最後的編號、各檔改了什麼與為什麼（每項一兩句）、你自己看畫面覺得還差在哪、阻礙。約 40 分鐘；到了就停在最好的一版並寫報告。
