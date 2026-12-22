> 封存 2026-12-22（使用者同意）：內容大半是 Phase 0–3 的歷史。現行派工看 `../../AGENTS.md` 與 `../../CLAUDE.md`。

# 京都專案子代理派工與強度計畫

> **目前狀態以 [交接入口](../HANDOFF.md) 為準**（2026-11-11 更新）。2026-11-04～11-06 各輪（T4.1～T4-M5）都由主代理單獨完成核心渲染與驗收，未外派寫入；細節見 `agent-runs/`。原本逐輪追加在頂端的狀態橫幅已移除，原文留在 Git 歷史。驗收指令包含 `npm test`（呼叫 `scripts/run-tests.mjs`，依序執行 `node --test --test-concurrency=1 "scripts/*.test.mjs"` 與 `tsx --test "src/lib/*.test.ts"`；11-11 舊基準為 67＋6 項，目前確切總數未重跑；CI 也跑 `npm test`）。
>
> **派工以使用者全域合約為準**（2026-11-14 重訂，各模型擅長見 `~/.claude/skills/agy-call/MODELS.md`）：主代理做架構、整合、研究與視覺；Astra 或 Fable 5.2 可派整包設計＋實作；拆得開的包由高階模型拆工、散給 Gemini Helium 蜂群。下方舊表的「Codex 只派美術判讀」「Flash 為實作主力」已失效。

> **2026-11-16（歷史）**：當時使用者升級 Claude Max 5x，主席是 Fable 5.2（開案、派工、終審、整合），實作與資料查核派 Sonnet 5.5 子代理；當時的拆包在 [`plans/2026-11-16-roadmap.md`](../plans/2026-11-16-roadmap.md)（已轉指 [`plans/2026-11-22-health-and-backlog.md`](../plans/2026-11-22-health-and-backlog.md)）。現行分工與派工順位以 [`../AGENTS.md`](../../AGENTS.md) §3（Fable 主席只當主席、開案／終審／顧問走 API、實作與讀檔摘要依額度派 Helium xhigh 蜂群／Neon medium／Claude 子代理）與 [`HANDOFF.md`](../HANDOFF.md)／[`TODO.md`](../TODO.md) 為準。下方各表是 Phase 0–3 的歷史。

入口合約：`../AGENTS.md`；功能與驗收清單：`archive/2026-12-21-PLAN.md`。

## 1. 參考 FFT 的部分與本專案差異

已讀 `C:/Git/Group-Battler-FFT-Final/AGENTS.md`、`CLAUDE.md`、`.codex/agents/{explorer,worker,reviewer}.toml` 及 `.agents/skills/agent-prompt/SKILL.md` 作為參考。
採用角色分級、限定檔案、證據回報、主代理整合、有限重試的方法。
不複製 FFT 的戰鬥／Canvas 不變條件、用量估計、安裝 junction、命令包裝器或 hook。
京都目前沒有這些工具；本文件是代理行為約束，不宣稱存在自動阻擋機制。

## 2. 建議模型與強度（歷史：Phase 0–3）

以下為派工設定表。使用者已授權 Phase 0／1、Phase 2 與 Phase 3 依表指定模型／強度；實際工具請求與限制見執行紀錄。未獲使用者明確指定不同模型時，子代理依目前工具規則沿用主代理模型，不擅自套用表中的模型 override。
本次不建立 `.codex/config.toml`，不覆寫主代理或使用者全域模型偏好。

| 角色 | 任務類型 | 建議模型／強度 | 範圍與限制 |
|---|---|---|---|
| explorer | 定位符號、查引用、找已知差異 | gpt-6-luna／low | 只讀；先精確搜尋，最多兩輪擴大搜尋；找不到就回報 |
| worker | 確定性的標籤／locale 編輯、指定命令驗證 | gpt-6-luna／medium | 每包最多 3 個指定檔案；不得自行做地理或分類決策 |
| researcher | 地標座標、行政區身分、來源交叉核對 | gpt-6.2-sol／medium | 網路與程式只讀；交付來源、日期、候選座標、確信程度 |
| implementer | 界線明確的跨函式實作，例如 loader、投影工具 | gpt-6.2-sol／medium（2026-11-22 起；派工單要求把碰到的阻礙寫進報告） | 指定 write set；不得擴張到整體架構 |
| reviewer | 完成 diff 的獨立審查、回歸情境 | gpt-6.2-sol／medium | 只讀；按指定 base SHA 比較，不能只信代理報告 |
| specialist | 已有證據的座標／React 生命週期疑難 | gpt-6.2-sol／high | 一個問題一包；先記錄失敗原因與升級理由 |
| 主代理 | 分解、核心地圖整合、美術取捨、最終驗收 | 保留使用者設定；一般 medium，複雜整合建議 high | 強度建議不代表主代理已自行切換模型 |

- （2026-11-13 補註：蒔繪浮雕盤工作線上，使用者當天兩次指名用 `gpt-6-astra`／high 做八區實作與驗收，理由是 Codex 額度較多；做法與教訓在 `archive/2026-12-21-MAKIE_PLATE_HANDOFF.md` §8.7。下一條的一般原則不變，是否再用以使用者當次指示為準。）
- （2026-11-22：Codex 6.2 上線，實作改 `gpt-6.2-sol`；researcher、reviewer、specialist 當時留 `gpt-6.1-sol`；使用者 2026-12-04 改成一律 6.2 世代，不再派 6.1。上面補註的 Astra 現在是 `gpt-6.2-astra`。）
- **2026-12-13 起**：現行順位見 `AGENTS.md` §3 分層表：建模定調（造形、雕件）第一順位為 **agy Neon high**（Codex `gpt-6.3-astra` 第二）；最難的美術定調（蒔繪材質、打光、畫面調子）與 UI/UX 定調整包第一順位為 Codex `gpt-6.3-astra`，額度見底才照表降順位或主代理自己做。xhigh、max、ultra 仍要先提交問題、已嘗試方法與升級理由。
- 高強度不能補足無來源資料；來源不足標為阻塞，不以更換模型推測答案。
- 名冊與席位上限已於 2026-12-13 取消（新憲法）；開幾個幫手看工作與額度。機械任務只有幾行時主代理直接完成。禁止子代理遞迴派工。
- 這是本專案成本與風險配置，並非對不同模型能力或用量的官方保證。

## 3. 任務對照表（依 T 編號整合）

| 任務 | 主責／強度 | 可並行的子任務 | 驗收與依賴 |
|---|---|---|---|
| 執行前校正 | 主代理／medium | 無 | 確認分支與未提交變更、修正計畫矛盾；不改 D1–D5 |
| T0.1 安裝與鎖檔 | 主代理／medium | 無 | 安裝、ci、三項檢查，記錄 811／0／91 基準 |
| T1.1 中文標籤 | worker／medium，或主代理 | researcher 查 T1.3 座標；食處依 README 查核 | 按 ward 拆為最多 3 檔的小包，主代理整合成一個 T commit |
| T1.2 schema 標籤 | worker／medium，或主代理 | researcher 延續查核 | 等 T1.1 完成；KG-029 過渡警告有明確紀錄 |
| T1.3 地標座標 | 主代理／medium | researcher 交來源表 | 修 NK-006→NK-004；未確認座標不寫入當作完成 |
| T1.4 二条城標籤 | 主代理或 worker／medium | 無須另開代理 | 三檔同步；僅採用 D3 已核准變更 |
| T1.5 括號規則 | 主代理／medium | reviewer 可於整輪後檢查 | 依 D2，保留對純裝飾後綴的規範 |
| T1.6 刪除 YS-031 | 主代理或 worker／medium | 無 | 引用檢查；保留 NS-010；依 D6 為 810／0／1；strict 預期 exit 1，僅 SK-078 |
| T2.1 面板狀態 | 主代理／high 建議 | researcher 查邊界來源 | 同一 UI 檔不派多人寫入 |
| T2.2 靜態區界 | 主代理／high 建議 | researcher／medium 核對 11 區身分、資料授權 | 不只看京都市字樣；需核對各區名稱、邊界類型與地理範圍 |
| T2.3 延遲載入 | 主代理／medium | 無，通常直接做較快 | 與同階段前一版比較包大小；首次開地圖有 fallback |
| T2.4 loader | implementer／medium | 主代理處理不重疊的驗收規劃 | 不動受保護 metadata；schema 靜態、locale lazy |
| T2.5 i18n | 主代理／medium | 無 | 涉及兩個地圖元件，避免和美術工作並行寫入 |
| T2.6 README | 主代理／medium | reviewer／medium 審 Phase 2 程式 diff | 文件不能把尚未完成的 Phase 3 寫成已完成 |
| T3.1 幾何工具 | implementer／medium | 主代理準備構圖與測試情境 | 僅 geo-svg.ts；有意義地檢查座標順序、Polygon／MultiPolygon、holes |
| T3.2 首頁輪廓 | 主代理／high 建議 | reviewer 審幾何工具 | 等靜態區界與工具完成，人工確認每區點擊與標籤 |
| T3.3 屏風美術 | 主代理／high 建議 | 無需第二位美術寫入者 | 固定 seed、圖層、pointer events、reduced-motion、手機實測 |
| T3.4 詳細地圖 | 主代理／high 建議 | reviewer 檢查已完成首頁 diff | 處理區外遮罩、洞與多邊形；日夜皆清晰 |
| T3.5 朱印標記 | 主代理／medium | 無 | 同地點、相鄰地標與縮放後的碰撞；不改真實座標來搬動圖示 |
| T3.6 收尾 | 主代理／high 建議 | reviewer／medium 做一次獨立回歸審查 | 三項檢查＋桌機／手機截圖＋效能比較；不可測項如實標示 |

## 4. 工作包與同時寫入規則

- Phase 0–1：最多一個資料 worker 加一個只讀 researcher。主代理不寫 worker 正在編輯的檔案；資料按 T 順序驗收，不能把 T1.1 與 T1.2 互相依賴的修改同時交付。
- Phase 2：最多一個有明確 write set 的 implementer 加一個 reviewer／researcher。若主代理下一步就依賴其結果，主代理自行做，不為了開代理而等待。
- Phase 3：美術由主代理統一寫入。幾何工具可先委派；審查者只讀已完成版本，不操作主代理正在使用的瀏覽器。
- 在開始前記錄 owner 表：任務、代理 ID、工作區、base SHA、可寫檔案、狀態。表放在該輪 `docs/agent-runs/<round>.md`；現在不建立虛構的執行紀錄。
- 子代理提交未 commit diff。主代理檢查來源與差異、整合、跑完整驗收、依授權 commit。一個 T 任務可以有多個小派工包，但不因此產生混合任務的 commit。
- 不和 Gemini 對同一 checkout 同時寫入。若使用者仍選 Gemini，這些角色可作為它的任務類型，不能宣稱已由本機工具啟動 Gemini。

## 5. 啟動前修正與停止點

1. T1.1 的 UK-075 警告允許延至 T1.2；精確警告清單比只看總數更重要。
2. T1.3 先查實際 locale 名稱再對座標，附來源。峰定寺、常照皇寺未核實時不得採用計畫估計值宣稱通過。單純已有國寶標籤也不能當作該標籤正確的證據。
3. T2.2 抓取腳本核對回傳行政區身分、合理範圍、幾何完整性與授權，不只取第一個 relation；遵守供應服務當時政策。
4. T3.2 市中心裁切是藝術版面，不聲稱完整行政區全圖；保留所有 11 區入口。手機點不到時調整命中範圍或提供可操作的區域清單，不以縮小字體作為唯一解法。
5. 程式片段是實作參考；允許在指定範圍修正型別、生命週期及平台語法，需記錄理由。功能範圍或資料決策變更則交主代理處理。
6. Windows 終端用 PowerShell 語法；例如環境變數用 `$env:GEO_THRESHOLD = '0.001'`，不照抄 Bash 的前綴賦值。
7. 每輪到 Phase 1、Phase 2、Phase 3 結尾交付一次完整驗收。使用者只授權某一輪時，不越界開始下一輪。

## 6. 回報與費用界線

- 派工前公布角色、指定或繼承的模型／強度、工作包及理由；不要把繼承設定說成已確認的特定模型。
- 任務兩次失敗後不繼續燒額度；交主代理縮小問題。未完成的必要查核或視覺驗收列為未完成。
- 審查以確切錯誤、重現條件和檔案位置為準，不做無限多輪「再審一次」。新修改影響哪些證據，只重驗相關部分及必要整合檢查。
- 合約與 Markdown 不會自動鎖模型或阻擋指令。Phase 2／3 依表派工，未建立模型設定檔；若之後要可載入的 `.codex/agents/*.toml`，須按核准模型表另行落地與驗證，不能宣稱現在已生效。
