# 交辦：東山的盒蓋，改一版草圖並拆出四層圖

給：Codex。主席（Claude）收圖、量圖、接進 3D。
工作資料夾：`C:\Git\Kyoto-Bunko\.claude\worktrees\higashiyama-butai`（分支 `claude/higashiyama-butai`）。

## 目標
京都旅遊網站的首頁是一只蒔繪漆盒，每區一面蓋子；手靠近時蓋上的東西會站起來。東山這面要換成「站在奧之院，隔著山谷看清水舞台懸在樹海上」。這一包先把草圖改一版，再拆成 3D 用的浮雕圖：一張彩圖決定形，再各轉一張高度圖與法線圖。成品只有手掌大，由程式把高度圖立成浮雕，所以**同一層的三張要逐像素對齊**，比漂亮更要緊。

右京、上京用同樣做法做完，使用者看過同意並已上線。這一包照那個基準做，不是重新定方向。

使用者的話：
- 「樹不像樹」「形狀都是複製貼上不行，手感很重要」
- 「重點應該不是細碎的是整體氛圍」
- 「遠山上不用畫樹啦」

## 要交的
輸入 `.shots/higashiyama/in/draft-flat.png`（攤平的蓋面，3:2）。提示詞在 `.shots/higashiyama/p/`。先照原文；結果不合「怎麼算過關」時可以改字，改了什麼寫進報告。

| 檔（放 `.shots/higashiyama/s/`） | 輸入 | 提示詞 |
| :-- | :-- | :-- |
| `draft2.png`（放 `.shots/higashiyama/in/`） | `draft-flat.png` | `draft2.txt` |
| `butai.png` | `draft2.png` | `butai.txt` |
| `trees-back.png` | `draft2.png` | `trees-back.txt` |
| `trees-front.png` | `draft2.png` | `trees-front.txt` |
| `maple.png` | `draft2.png` | `maple.txt` |
| 上面四張各一張 `<名>-height.png`、`<名>-normal.png` | 該張彩圖 | `height.txt`、`normal.txt` |

為什麼要改草圖：站起來時，原稿的殿右端被盒邊一刀切掉，會像厚紙板；左邊的楓枝沒有樹幹，會浮在空中。

## 怎麼算過關
- `draft2`：和原稿是同一個構圖。殿是主角，右端完整；舞台左邊那片漆地空著。
- PNG，3:2 橫幅，同一層的三張像素尺寸一樣（內建工具固定回 1536×1024，不用再要求更大）。
- 彩圖裡的東西和 `draft2` 同位置、同大小。舞台底下的木架看得出一格一格是通的。
- 地是純黑，沒有雜點、光暈、框線。顏色只有提示詞寫的那幾種，彼此分得開。
- 高度圖與法線圖的輪廓和彩圖重合；高度圖沒有把畫面的明暗當成高低。
自己打開看，把高度圖疊在彩圖上比一次。不合就重出，每張最多出三次，留最好的一次；還差在哪寫進報告。

## 界線
- 只用內建的出圖工具（`image_gen`）。不用要金鑰的 CLI 模式，也不呼叫 Gemini 或其他外部 API。
- 只寫 `.shots/higashiyama/in/draft2.png`、`.shots/higashiyama/s/` 和下面那份報告。不改程式、設定、測試，不提交，不刪檔。
- 不用影像處理把對不上的圖硬拉到對齊。
- 不要提問。做不了、指令失敗、缺檔就寫進報告的「阻礙」並繼續。

## 做完
報告 `docs/agent-runs/2026-12-31-higashiyama-pictures-report.md`：各張出了幾次、實際像素尺寸、改了哪些提示詞、還差在哪、阻礙。約 35 分鐘，到了就交手上最好的。
