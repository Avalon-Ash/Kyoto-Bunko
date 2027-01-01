# 交接：現在與接下來

更新：2027-01-01 深夜（第九棒在值）。只寫現在的狀態、接下來做什麼、等使用者回答什麼；做完的進 git，規則進 [`PRD_LIDS.md`](PRD_LIDS.md)、[`adr/`](adr/README.md)、[`DECISIONS.md`](DECISIONS.md)。長度有測試擋（80 行、5000 字）。

## 現在

- **線上**是 `main`，push 就自動部署。右京、上京、東山、北、下京五區的新蓋子都已上線。
- **正在做山科**，分支與工作樹 `claude/yamashina-approach`（`.claude/worktrees/yamashina-approach`）：
  - 構圖照使用者看過的草圖，描乾淨的圖已對過位置（`.shots/yamashina/in/draft2.png`）。
  - 秋天的造形使用者已點頭（2027-01-01，牆用白壁）。四季的造形做完（春天垂櫻開花、夏天青金葉、冬天落葉成枝與積雪），蓋子的測試全過。
  - 正在烘光：`bash .shots/yamashina/light.sh`，log 在 `.shots/yamashina/light-*.log`。烘的時候不動 `src/`；烘完清空 `UNLIT`。
  - 素材設定：`.shots/yamashina/sheets.json`（`import.py` 讀）；四季的樹腳用 `feet.py` 對齊。3000 的 dev server 是主席開的，做完關。
- **手上沒有合併、推送、刪除、花費的同意。**
- Claude 週額度見底，1/3 21:00 重設；查法看 `quota`。

## 接下來

1. 山科：接上春、夏、冬，光一次烘完（`.shots/yamashina/light.sh`），清空 `UNLIT`，更新圍欄、備用圖、分享圖、素材帳。
2. 完整檢查後用卡片分兩題問合併、推送。
3. 剩下五區一次一區：左京、中京、南、伏見、西京。動工前先問下面那一區的事。
4. 小維護在 [`TODO.md`](TODO.md)。

## 要使用者回答的

- 山科：合併、推送（四季與光做完再問）。
- 其他各區動工前要問的，在 [`PRD_LIDS.md`](PRD_LIDS.md)「十一面」最後一欄；做到那區才問。

## 不能刪的

- 分支 `claude/box-room`、`claude/webgpu-lid`（`b201248`，只有驗證腳本；WebGPU「先不換，金做完再議」時要用）。
- Search Console 的驗證檔 `public/google6f506438711be437.html`。
- 只在本機的：出圖原檔 `C:\Git\_asset_staging\kyoto_reliefs\`（只有一份，重烘圖集要用）；實物參考圖 `.shots/ref/`、`.shots/rebake/ref/`；光的定標圖 `.shots/lacquer/`；光追的線性資料 `.shots/shoin/bake/`（改顯影不必重新追光）；引擎與金線的量測 `.shots/engine-1226/`、`.shots/gold-1226/`、`.shots/box-room-1228/`。
- 各區做蓋子的工具與原圖：主資料夾 `.shots/` 的 `ukyo-build/`、`wards-1231/`、`kamigyo/`、`higashiyama/`、`kita/`、`shimogyo/`。
- 別人的工作樹：`box-room`、`gracious-hugle-ba8e8c`、`magical-goldstine-8180e5`。

## 去哪裡找

怎麼開工、怎麼做一面蓋子、工具與坑：[`TOOLING.md`](TOOLING.md)。沒驗的與小毛病：[`KNOWN_ISSUES.md`](KNOWN_ISSUES.md)。產品現況：[`PRODUCT_STATE.md`](PRODUCT_STATE.md)。之前各輪的經過：[封存](archive/README.md)。
