# 書房材質定調｜2026-12-28

**選 006，保留真鍮。** 對照 `C:\Git\Kyoto-Bunko\.shots\rebake\out\` 下的 `001\board.png` 與 `006\board.png`。006 的舊漆在紙旁露出斷續的紅棕木理，窗光仍映得出框。托盤邊、立桿和底座在日夜都有明暗轉折。005 的凹點受日照時太閃，006 把它們收回局部磨耗處。

**建議 `SHOIN.desk` 用線性 RGB `[.035, .015, .0085]`。** 這輪只在 `desk()` 試色。採用後請把數值移回 `room.js`，讓 `desk()` 恢復讀 `SHOIN['desk']`。

## scripts/bake-room.py

- `timber`、`joinery`、`window` 依各根木料的實際截面展開貼圖。敷居、框、組子、柱與鴨居的刨邊較常磨亮，接榫處保留深色。
- `clouds`、`rubbed`、`scuffs` 依毫米尺度分布大片擦痕與成組淺刮痕。手臂常靠的區域由書寫位置推算，亂數種子固定。
- `sawn`、`desk` 讓年輪繞過埋節，磨亮、磨穿和小凹痕同時改變底色、起伏、粗糙度與纖維反光占比。光和倒影交給 Mitsuba 算。
- `washi`、`plaster` 讓障子紙局部泛黃、小壁有砂粒和深淺差。桌上和紙照舊。
- `brass`、`candlestick` 順著燭台原本的車製輪廓算磨耗，凹處保留氧化色，握柄和凸緣較亮。只平滑金屬曲面的法線，保留銳角，未改 OBJ。真鍮反射率依參考圖估色。

## 交接與阻礙

- 手燭的 `--bare` 留給主席。桌面 `blendbsdf.a` 已換成 `principled`，讀 `base_color` 和 `roughness`（平方為 GGX α），`weight` 是纖維占比，外層 `bumpmap.arbitrary` 是毫米高度。窗材只有 `principled` 和凹凸，纖維占比為零。
- 算圖端回報 `006 ok`，冬季預覽整組 82 秒，001 為 96 秒。算圖端會快取院子，不能據此推算正式全幅耗時。本輪材質貼圖按單通道與 RGBA 各通道 32 位元、四扇紙分開算，約 785 MB。未實測顯存峰值。
- 沙箱的 Git 因工作樹擁有者不同，拒絕讀取狀態。未改信任設定，分支與基準取自工作樹 HEAD 及本機分支參照。未提交、未推送。

工作樹 `C:\Git\Kyoto-Bunko\.claude\worktrees\room-materials`，分支 `claude/room-materials`，基準 `06ea31e53e76685cf5787245efb9e58ae53edbf7`。006 的腳本 SHA-256 為 `11fae557e877f4681b1107e1437b6bfa40a97707129fcfb67d1340a85532f4da`。交辦指定 Codex 6.3 Astra，實際設定未確認。
