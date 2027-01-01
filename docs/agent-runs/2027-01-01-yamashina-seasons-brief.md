# 交辦：山科的楓樹落葉之後、門後的垂櫻開花

給：Codex。主席（Claude）收圖、量圖、接進盒蓋。
工作資料夾：`C:\Git\Kyoto-Bunko\.claude\worktrees\yamashina-approach`（分支 `claude/yamashina-approach`）。

## 目標
盒蓋上是山科毘沙門堂的參道。秋天那一面使用者已經點頭。換季時同一個人回到同一個地方，要認得出是同一棵樹：根、幹、粗枝、站的位置、大小都不變，只變那種樹真的會變的。

使用者的話：
- 「樹不像樹」
- 「形狀都是複製貼上不行，手感很重要」
- 「我的問題是構圖去哪了?」（他要的是照看過的那張，不重新構圖）

## 要交的
輸出資料夾 `.shots/yamashina/s2/` 由你自己建（主席先建好的資料夾你會寫不進去）。

| 檔 | 輸入 | 畫什麼 |
| :-- | :-- | :-- |
| `maples-bare.png` | `.shots/yamashina/s/maples.png` | 兩棵楓的冬天：葉全落，只剩枝 |
| `maples-bare-height.png`、`maples-bare-normal.png` | `maples-bare.png` | 高度圖、法線圖 |
| `cherry-bloom.png` | `.shots/yamashina/s/far.png` | 只留門後那棵垂櫻，滿開；山、雲、其他樹全部拿掉 |
| `cherry-bloom-height.png`、`cherry-bloom-normal.png` | `cherry-bloom.png` | 高度圖、法線圖 |

提示詞可以這樣開頭，字可以改：

- 楓：The input is two old Japanese maples in raised maki-e relief on pure black. Redraw the SAME two trees in deep winter: each stands exactly where it stands, same roots, same trunk, same boughs bending the same way, cut by the same picture edge, but every leaf has fallen. Where a clump of leaves was, its bough divides into bare branches and a few finer twigs that fill the same outline the clump had. A Japanese maple branches in pairs, fine and airy, each fork thinner than the last, arching outward and a little down at the tips. Never thinner than five pixels: fewer, firmer twigs rather than a haze of hairs. No leaves, buds, snow, ground, shadow, powder, text. Pure black background. The bough at lower left of the right-hand tree, where a small bird perches, stays exactly as it is. Only colour: the pale gold-brown of the trunk.
- 垂櫻：Keep ONLY the weeping cherry; same trunk, same place, same size, same falling branches, now in full bloom: long cascades of small blossoms hanging along the branches, uneven lengths, dark gaps between the cascades, the trunk and main forks still readable. Blossoms pale pink, trunk and branches gold, everything else pure black.
- 高度圖：灰階，地是純黑，近的、粗的亮，每根枝是自己的一條圓脊，再細的枝也明顯高過地。輪廓和彩圖重合。
- 法線圖：切線空間（Y 朝上），地是 `RGB(128,128,255)`。輪廓和彩圖重合。

## 怎麼算過關
- 和輸入疊起來，根、幹、粗枝重合（差 3 像素以內），枝梢落在原本樹冠的範圍裡。
- 原大小看是枝條分明的老樹，不是灰霧，也不是幾根棍子。
- PNG，1536×1024，每組三張尺寸一樣。
- 自己打開看。不合就重出，每張最多三次，留最好的一次。

## 界線
- 只用內建的出圖工具（`image_gen`）。不用要金鑰的 CLI 模式，也不呼叫 Gemini 或其他外部 API。
- 只寫 `.shots/yamashina/s2/`。不改程式、設定、測試、`docs/`，不提交，不刪檔，不跑 npm 的檢查，不碰 3000 埠的伺服器。
- 不用影像處理把對不上的圖硬拉到對齊。不要提問，做不了就寫進「阻礙」並繼續。

## 做完
報告 `.shots/yamashina/s2/report.md`，半頁以內：各張出了幾次、還差在哪、阻礙。約 15 分鐘，到了就交手上最好的。
