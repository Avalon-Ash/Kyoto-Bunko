# 上京的盒蓋第四包：橘的葉子，春與冬

目標與成果：使用者 12-31 看過秋天的上京，選「可以，接著做完」。這包把橘的葉子修好，再讓春、冬也換成同一個構圖，四季都是同一座院子、同兩棵樹。做完主代理會接著打光，所以這包結束時造形就要定案。

範圍：工作樹 `C:\Git\Kyoto-Bunko\.claude\worktrees\kamigyo-nantei`，分支 `claude/kamigyo-nantei`。可改 `src/studies/toji/plate/kamigyo.js`、`src/studies/toji/plate/reliefs/` 的 `kamigyo.json`、`kamigyo-spring.json`、`kamigyo-winter.json`，以及 `spring.js`、`summer.js` 裡 `W_KAMIGYO` 那一列；`.shots/kamigyo/sheets.json`、`.shots/kamigyo/s/` 的圖。留 diff，不 commit。

## 要做的

1. **橘的葉子（秋、夏、冬共用的 `tachibana`）。** 現在一片葉只有樹高的十五分之一，在盒上縮小後碎成金屑，看不出是葉子。重畫：樹形、樹幹、果子的位置照現在這張，葉子放大到樹高的八到九分之一，看得到的葉子大約六十到八十片，疊成五六團，團與團之間留出暗的空隙。前一輪的第一版太大（五分之一），這次在兩者中間。葉的明暗兩層材質保留，但要讓人先看到「一團團的葉子」再看到金色的亮點。
2. **春：櫻開花，橘沒有果。**
   - `cherry-haru`：同一棵樹，樹幹、分叉、橫枝與每根枝的位置照 `cherry`，葉子換成盛開的花，成團成串，團的大小有大中小，枝在花間看得到。花用純紅當材質代號（`mats` 再對到淡的銀，前一版的花是 `hyomonSilver`），枝幹用銀，剛冒的嫩葉少量用金。
   - `tachibana-ha`：新的 `tachibana` 拿掉果子，補上葉子，其他不動。
   - 落下的是花瓣，散在櫻的樹下；現有的 `sakura-fall` 春季圖可以沿用，位置要跟著新的樹。
3. **冬：櫻落盡，橘常綠有果，屋頂與枝上積雪。**
   - `cherry-kare`：同一棵樹的枯枝，樹幹、分叉、橫枝照 `cherry`，加上原本被葉子遮住的小枝。
   - 雪由烘圖時加上去（`snow`、`roof`），不要畫在圖裡。寫法看現在的 `kamigyo-winter.json` 與 `ukyo-winter.json`；橘現在的雪太碎，像撒鹽，葉子放大後要看得出雪積在葉團上。
   - 地上沒有落葉。
4. **舊構圖已經拿掉**（主代理做的）：四季讀同一個構圖，春、冬現在暫時用秋天的樹，`kamigyo-winter.json` 的屋頂積雪已經調好。你只要把新的樹接到 `kamigyo-spring.json`、`kamigyo-winter.json`（只寫和秋天不同的欄位，其餘沿用）。現在的樣子：`.shots/kamigyo/out/027/seasons.png`。
5. **夏季配色**：櫻是青金的葉子、橘是青的果（真的橘夏天就是青果），照新圖的分色改 `summer.js` 那一列。

每張彩圖各轉一張高度圖與法線圖（`.shots/kamigyo/p/height.txt`、`normal.txt`），共四組。

## 圖怎麼進到盒蓋上

- 前三包的報告在 `docs/agent-runs/2026-12-31-kamigyo-{pictures,lid,fix}-report.md`，出圖的提示詞在 `.shots/kamigyo/p/`，可以沿用。
- 圖放 `.shots/kamigyo/s/<名稱>.png`、`<名稱>-height.png`、`<名稱>-normal.png`，都是 3:2、整面蓋子的畫幅、黑底，位置和秋天那張一樣（把 `s/cherry.png`、`s/tachibana.png` 當參考圖餵進去，枝幹才疊得起來）。
- 在 `sheets.json` 加一列（例 `"go-cherry-haru": {"src": "cherry-haru", ...}`；欄位意思寫在 `.shots/kamigyo/import.py` 開頭），監看會把它轉成 `go-*` 三張一組的代號圖。輸出名一律 `go-` 開頭，不覆寫別的。
- 盒蓋讀哪張由 `reliefs/kamigyo*.json` 的 `sheet` 決定，`box` 是那件在整幅裡的範圍，`perch` 是鳥停的點。新樹的 `box` 改了，畫出來的位置與大小仍要和秋天相同（`place` 不變就會相同）。

## 界線

- 樹不換種（使用者的規則）：同一棵樹四季的腳、枝幹位置與枝幹的金屬都一樣，只換葉、花、果。`scripts/plate.test.mjs` 的「a tree keeps its trunk through the year」就是守這個。
- 每件維持圖上的長寬比，要縮只能等比縮；秋天已定的大殿、迴廊、櫻、砂庭、霞的位置與大小不要動。
- 鶯停的枝四季都要是同一根裸枝，花與葉都不蓋住牠停的地方。
- 不改材質表、著色器、`vocab.js`、其他區、測試檔、`reliefs.js` 的 `UNLIT`。要新材質才做得好的，寫進報告，不自己加。
- 出圖只用內建 `image_gen`，不呼叫其他外部 API。每張最多三次。
- 不要提問；做不了就寫未驗並繼續。缺檔、指令不能跑，寫進報告的「阻礙」。
- 授權、行程與資料照 `AGENTS.md` 的「幫手守則」。

## 看畫面

監看開著：你存檔後它會重建春、秋、冬三份圖集，拍四季，和草圖並排，約一分鐘，結果寫在 `.shots/kamigyo/out/latest.txt`（第一行是輪次與 ok／FAILED）。看 `out/<輪次>/seasons.png`（四季，平放與立起）、`flat.png`（秋天拉正，右邊是草圖）。圖集高度上限 4096，超過會在 `latest.txt` 寫出來。

## 驗收

- `seasons.png` 一眼看得出是同一座院子的四季：春花、夏綠、秋紅、冬雪；兩棵樹的枝幹在四季疊得起來。
- 橘在四季都看得出是葉子濃密的樹，不是金屑。
- `npm run lint` 通過（這台要用 `npm.cmd`）；測試由主代理跑。

時限：約 35 分鐘，到了先交已完成的部分。報告寫 `docs/agent-runs/2026-12-31-kamigyo-seasons-report.md`：改了什麼、每張圖試幾次選哪張、還差什麼、阻礙。
