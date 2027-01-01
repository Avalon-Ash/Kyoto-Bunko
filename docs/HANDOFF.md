# 交接：現在與接下來

更新：2027-01-02 凌晨（第九棒在值）。只寫現在的狀態、接下來做什麼、等使用者回答什麼；做完的進 git，規則進 [`PRD_LIDS.md`](PRD_LIDS.md)、[`adr/`](adr/README.md)、[`DECISIONS.md`](DECISIONS.md)。長度有測試擋（80 行、5000 字）。

## 現在

- **線上**是 `main`，push 就自動部署。右京、上京、東山、北、下京、山科六區的新蓋子都已上線。
- **沒有正在做的**。下一個是左京。
- **手上沒有合併、推送、刪除、花費的同意。**
- Claude 週額度見底，1/3 21:00 重設；查法看 `quota`。

## 接下來

1. 左京：使用者 2027-01-02 選甲案（銀閣與月台），1/3 21:00 額度重設後開工。順序照 [`TOOLING.md`](TOOLING.md)「做一面蓋子」：照原草圖描乾淨、疊圖量過，再拆層出圖；秋天造形給使用者看過才做四季與光。工具從主資料夾 `.shots/yamashina/` 複製（最新的一份）。
2. 再來四區一次一區：中京、南、伏見、西京。動工前先問下面那一區的事。
3. 小維護在 [`TODO.md`](TODO.md)。

## 要使用者回答的

- 其他各區動工前要問的，在 [`PRD_LIDS.md`](PRD_LIDS.md)「十一面」最後一欄；做到那區才問。

## 不能刪的

- 分支 `claude/box-room`、`claude/webgpu-lid`（`b201248`，只有驗證腳本；WebGPU「先不換，金做完再議」時要用）。
- Search Console 的驗證檔 `public/google6f506438711be437.html`。
- 只在本機的：出圖原檔 `C:\Git\_asset_staging\kyoto_reliefs\`（只有一份，重烘圖集要用）；實物參考圖 `.shots/ref/`、`.shots/rebake/ref/`；光的定標圖 `.shots/lacquer/`；光追的線性資料 `.shots/shoin/bake/`（改顯影不必重新追光）；引擎與金線的量測 `.shots/engine-1226/`、`.shots/gold-1226/`、`.shots/box-room-1228/`。
- 各區做蓋子的工具與原圖：主資料夾 `.shots/` 的 `ukyo-build/`、`wards-1231/`、`kamigyo/`、`higashiyama/`、`kita/`、`shimogyo/`、`yamashina/`。
- 別人的工作樹：`box-room`、`gracious-hugle-ba8e8c`、`magical-goldstine-8180e5`。

## 去哪裡找

怎麼開工、怎麼做一面蓋子、工具與坑：[`TOOLING.md`](TOOLING.md)。沒驗的與小毛病：[`KNOWN_ISSUES.md`](KNOWN_ISSUES.md)。產品現況：[`PRODUCT_STATE.md`](PRODUCT_STATE.md)。之前各輪的經過：[封存](archive/README.md)。
