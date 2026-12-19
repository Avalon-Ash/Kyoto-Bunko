# 京都專案交接：現在的狀態與要問使用者的事

更新：2026-12-19（盤面換型已回 `main`；12-15 字型預熱與展卷新節奏已回 `main`；12-14 收尾、歲時記複查、長幀歸因、銜接重評）。新對話依序讀 `../AGENTS.md`、本檔、[`TODO.md`](TODO.md)、[本輪紀錄](agent-runs/2026-12-13-cabinet.md)。

## 現在的狀態
- **12-19 深夜 梨子地的金粉依自己的傾角與深度受光（分支 `claude/nashiji-chip-light`；使用者看過南區三版後選「漆膜加厚一倍」）**：`three-pack.js` 的 `mChipAt` 不再用固定亂數定每片明暗，改照該片的傾角對主光、游標光受光（除以全部片的平均朝向，所以整體亮度不變）；每片的身與閃光都被它上面的漆（`COAT.sunk`）染色，深層閃紅橙、淺層閃亮金。旋鈕是 `M_CHIP_*` 與 `M_LAYER_SINK`。
  - 真正看得見的是閃光帶深度：光照處閃光比片身亮，只改片身幾乎看不出差別。視差沒做（盒子最多傾斜約 3°）。整盒不放大時差別含蓄，手機尺寸幾乎看不出來。
  - 十一區日夜：三層亮度中位數最多差 1 階、順序沒有新的顛倒；地的色相往紅 0.7–1.8 度。地著色器冷編譯 9.2→9.8 秒（中位數，新舊交錯各 5 次，量的是漆膜較薄的那版，兩版只差常數）。靜態圖 22 張已重拍；README 與 OG 圖沒重拍。沒有手機實機。量具在本機 `.shots/chip-light/`。
- **12-19 夜 第一次展卷的停頓（使用者同意合併與 push）**：每次開瀏覽器後第一次展卷停約 0.45 秒，原因是瀏覽器的繪圖行程第一次畫卷面的漸層、混合、遮罩時要編譯繪圖管線（Chrome 的 Skia Graphite，追蹤檔裡每組最久約 180ms，合計約 690ms）。`VolumePaintWarmup`（`DetailView.tsx`）把一小塊卷面墊在頁面底下，載入時就畫一次；它用卷面自己的 class，改卷面會跟著改。不能用 `visibility` 或 `opacity:0` 藏，那樣不會畫。
  - RTX 4070、build 版、每次全新瀏覽器、新舊交錯，展卷最長停頓中位數（新／舊）：375×812 冷 54／492ms、重開瀏覽器 58／450ms（各 5 次）。日間 54／508。CPU 4 倍 225／450（各 1 次，剩 CPU 排版）。1440×900 四次是 104、104、46、308，舊版 404–500；308 那次另錄 6 次沒重現（79–129ms），原因不明。
  - 文箱就緒時間（冷啟動中位數 14.1／13.5 秒，重開 11.0／12.9 秒）同版之間就差 3–4 秒，看不出新舊差異，不能說完全沒有代價。沒量 Safari、Firefox、手機實機；別的瀏覽器引擎不一定有這個停頓。
  - 量具在本機 `.shots/first-unroll/`：`trace.mjs`（追蹤）、`ab.mjs`（全新瀏覽器新舊對照）。
- **12-19 晚 展卷銜接（使用者看對照圖後同意合併與 push）**：起飛那支改用文箱當下畫出的中卷（剪下、轉平），不再是平面紙帶；夜間的象牙色紙層拿掉。做法見 [ADR 0036](adr/0036-the-roll-leaves-the-box-in-its-own-picture.md)。使用者提議用 NB3 出圖，沒用：盒裡的捲軸型本來就對，錯在交接。
  - 版面數字不變；375×812、CPU 4 倍、build 版新舊交錯各 5 次，展卷最長幀中位數 192／188ms，捲動都是 20.9ms。標籤入口、減少動態不出現卷；中途「歸、」會清掉。
  - 盲評 R6（同一份提示與錨點，取低分）：連續／紙／軸與表紙／可讀／晝夜＝**2／3／3／5／4**（連續感 Neon 2、Carbon 3），連續感沒升。兩位扣在進度 0.5→0.75 的「硬切」，那張板在這段沒有中間幀；加密取 7 格（本機 `.shots/volume-roll/late-*.png`）是連續的。花費約 NT$23。
- **12-19 換班時**：新盤面與刪舊造形程式都已合併、push、部署（`ba38f22`）。沒有進行中的工作、分支、工作樹或開著的伺服器，也沒有等使用者回答的事。
  - 還沒驗：手機實機；新盤面沒有第二家審過圖（送 Codex 或 Gemini 看盤面截圖前要先問使用者）；刪舊程式後沒有再做本機速度的新舊比較，線上各量一輪，冷啟動 10.1 秒、後來 13.5 秒，受網路影響，不能下結論。
  - 看得到的小毛病：左京「大」字偏小、草叢偏小、建築窗格偏碎、西京燈籠與窗板交界有鋸齒。使用者看過對照圖後接受，沒有要求修。
  - 出圖原檔只有一份，在本機 `C:\Git\_asset_staging\kyoto_reliefs\`（382 MB），重烘圖集要用，不要清。
- **12-19 盤面換型（使用者看過新舊對照後同意合併與 push）**：使用者判定材質對、型錯，要求用 Nano Banana 3 出圖轉高度與法線，全面換掉程式捏的型。十一區的樹、岩、建築、鳥居、狐狸、鳳凰、鶯、燈籠、山、霞、落葉、石階都換了，材質與動作沿用。做法見 [ADR 0035](adr/0035-plate-forms-from-generated-relief-maps.md)，來源圖與提示詞見 `src/studies/toji/plate/reliefs/README.md`。
  - 速度（RTX 4070，build 版新舊交錯各 3 輪，文箱就緒中位數，新／舊）：桌機冷啟動 9.73／10.12 秒、熱 0.67／0.76 秒；375px、CPU 4 倍冷 10.59／11.35 秒、熱 1.63／2.01 秒。換函最長停頓與閒置幀時間相同。降速只作用在 CPU，不代表手機 GPU；沒有實機。
  - 隨換型拿掉的：左京銀沙灘旁沙堆上的月缽、狐狸的寶珠、燈籠旁的散落金片。建築是浮雕，側面比以前薄。
  - 舊造形模組已刪（使用者同意合併與 push）：九個造形模組、鳳凰原稿與產生腳本、穿插量測，以及渲染器的網格、樹枝、戳印、舊霞四條路。十一區部件雜湊不變；日夜與手機共 23 張停格圖，和刪除前最多差 1 個色階（同一份程式重拍也有這個雜訊）。舊版在 commit `9995e38`。
- **12-14 四包長鏈（已回 `main`）**：
  - 收尾：19 條已在 `main` 的本機分支刪除；`.agent/`（11 月底的舊交接）、`.codex/`（Codex 設定）加進 `.gitignore`，來歷不明先留。
  - 歲時記：EV-003、022、032、035、046 的官方頁 12-14 都還沒有 2027 年日期（清水寺、東寺仍列 2026 年；仁和寺、伏見稲荷、吉田神社沒寫年份），維持待公告，查核日改 12-14。吉田神社頁是 Shift_JIS，一般抓取會亂碼。
  - **第一次展卷長幀的歸因**（`scripts/perf-volume.mjs` 新增 `--css`，同一個 build 注入樣式；375×812、CPU 4 倍、各 5 次冷啟動的最長幀中位數，原始輸出在本機 `.shots/perf-font-*.log`）：基準 617／633ms（前後各量一次）；標題字族換 `serif` 350；內文字族換 `serif` 283；兩個都換 250；**卡片標題字重改回 500 是 583，幾乎沒差**。結論：成本是 Shippori Mincho B1 與 Noto Serif TC 兩個網路字型第一次排版，兩者重疊（不是相加），和字重無關，所以不必動美術（字型連結只載 Shippori 400、600，改回 500 一樣是第一次用到的切片）。**退步來源還沒查**：卷美術輪前後字型成本從約 140ms 變成約 350ms，是什麼讓它變大不明。
  - **字型預熱（`CardFontWarmup`，12-14 下午）**：首頁閒置時用卡片自己的 class 在看不見的元素裡排一次該區全部景點的名稱與說明。同一瀏覽器內新分頁、4 倍降速、與改前交錯各 5 次：第一次展卷最長幀 **610→162ms**（兩輪都重現）。這是繞過，不是解釋。代價：文箱就緒時間不變，但 4 倍降速載入時，就緒後 0.1–1.2 秒首頁多兩個長幀（約 410、470ms，是那段文字的排版，一次在文箱的 rAF 內被強制排版、一次在字型換上後重排）；不降速時 `perf-volume` 新增的 `homeSettleMaxGapMs` 兩版都是 17–18ms。試過「先 `fonts.load` 再排版」：首頁剩一個長幀，但展卷回到 660ms，沒有預熱效果，原因不明，已撤回。只量了預設區、中文；換區後、日文沒量。
  - **另一個卡頓：每次開瀏覽器後的第一次展卷**（不是字型）。卷掛上後約 30ms 起有一幀約 310ms、接著一幀約 190ms（RTX 4070、不降速；4 倍降速也差不多，Long Animation Frames 沒有任何腳本，是合成／GPU 端），動畫時鐘照跑，所以轉平段整段看不到；同一個瀏覽器裡第二次以後最長 18ms。正常關閉後重開仍會再出現。注入樣式二分：拿掉卷內所有 `background-image` 剩約 60ms，只拿掉紙面（`.detail-header, .detail-content`）剩約 240ms，只拿掉其他元素的剩約 180ms，各處相加。試過「動畫暫停兩個影格再播」，六次只有一次對到那一幀，已撤回。量具在本機 `.shots/volume-art/realspeed.mjs`（實速錄影、逐幀時間軸、LoAF、可注入樣式與重用設定檔）、`.shots/ready-time.mjs`。還沒修。
  - **開蓋到展卷的銜接重評**（12-13 文箱修訂之後；同一份提示與錨點，Gemini 4 Neon、Carbon，取低分，花費約 US$0.39）：連續／紙／軸與表紙／可讀／晝夜＝**2／3／3／4／4**，連續感仍是 2（Carbon 給 3.5）。兩位都說：盒內中卷有亮起、夜間轉紺，但平紙直接以正面出現，沒有從盒內的位置與斜角轉正。加密取幀（進度 0.28–0.5 取 8 格）確認 0.28→0.31 之間紙就已是正面、展開約四分之一（幀條只把頁面動畫放慢到十分之一，文箱 3D 照常速；寫美術輪交辦前用實速幀再確認）。對照板與原文在本機 `.shots/volume-art/`（`board-r4.png`、`strip-r4-dense.png`、`review-r4-*.json`）。
  - **銜接美術輪第一輪（12-14 下午，Fable）**：現有動畫本來就從中卷的投影轉平再展開，只是紙帶原地轉平、只有捲軸粗細、展開又起步很快，看不到。只改 `src/lib/unroll.ts` 的數字（ADR 0033 的「等厚水平紙帶再上下展開」不變）：紙帶轉平時往畫面中央移六成（`LEVEL_LIFT_SHARE`）、寬度補到一半（`LEVEL_WIDTH_SHARE` .12→.5）、轉平段 .28→.38、展開改慢起步、全長 620→780ms。十格幀條（本機 `.shots/volume-art/strip-r5-375.png`、`strip-r5-1440.png`）看得到卷離開盒子、轉平、變寬再展開。**盲評沒動**：同一把尺 R5 仍是 2／3／3／4／4（花費約 US$0.65）；兩位的描述有一部分與圖不符（把盒裡剩下的前後兩卷當成中卷沒消失），有效的意見是夜間象牙轉紺的跳色，以及平面紙帶不像一支有厚度、有金帶紅繩的卷。照停損不再磨：下一步是讓起飛的那一段是「一支卷」而不是紙帶（要動盤面或加一個卷的 DOM 形體），等 12/19 Codex 週池重設交 Astra。新節奏使用者 12-15 看對照圖後採用；沒用實速錄影確認過。
- **12-13 夜 金閣鳳凰換成 Neon 版（`9e9cd5d`，已在 `main` 並部署）**：使用者在合約線看三版對照後選 Gemini 4 Neon high 做的鳳凰（左右展翼的立體雕件，不再是側面圖），對照圖與交辦在 `C:\Git\_contracts\model-watch\2026-12-13-neon-phoenix\`。以 Neon 的 `scripts/phoenix-forma.gen.mjs` 為準接回 main 的三件台座（含 cap）。原版 41,670 個三角形會把 3D 程式包 gzip 從 273 KB 撐到 742 KB，產生器加了一張細節表 `LOD`（每圈段數、沿長取樣比例），降到 10,020 個三角形、程式包 362 KB；`.40` 與原版四視角看不出差別，`.30` 尾羽開始出折角（本機 `.shots/neon-lod/compare-lod.png`、`compare-lod2.png`）。盤面日夜近照 `.shots/neon-plate/neon-closeup.png`；W_KITA 日夜靜態圖已重出。
- **12-13 晚 展卷效能補驗（已合併、已 push，`1f9c9d8`）**：新增 `scripts/perf-volume.mjs`（375×812、DPR 2、CPU 4 倍、RTX 4070，每次新分頁＝冷路徑；`--compare` 交錯量另一個 build），共用部分在 `scripts/lib/perf-common.mjs`。量法：兩個 `vite preview`（目前 `dist` 與 `.shots/volume-art/_base-ba24357/dist`，即卷美術輪之前），`node scripts/perf-volume.mjs --runs 5 --compare <舊版網址>`；原始輸出在本機 `.shots/perf-volume-r*.log`，逐幀歸因工具 `.shots/perf-loaf.mjs`（Long Animation Frames，`NOFONT=1` 把兩個字型變數換成 `serif`）。
  - 盒子在卷下 inert 期間原本每幀都在畫（光的緩動跑一秒多），已改成被卷蓋住就不排下一幀：卷下重畫 8→0 幀，停格無破圖。中途返回會掛新首頁、舊的卸下，不會凍住。
  - **還沒解：冷路徑第一次展卷的長幀**（12-14 已量完三種對照，字重已排除，見最上面那條）。4 倍降速中位數約 750ms，改前約 370ms；不降速的桌機 129ms 對 67ms（一次性）。**主因是字型，不是卡片數量**（清單本來就分批，首批 12 張）：把 `--title-font`、`--font-serif` 都換成 `serif` 後，改後 250–300ms、改前 210–240ms，與字型無關的退步只剩約 50ms。卷美術輪把卡片標題從 500 改成 600（`.spot-entry h3`），字型是 Google Fonts 的 Shippori Mincho B1／Noto Serif TC，切成上百個字元範圍切片。
  - 試過沒用的：首頁閒置時 `document.fonts.load` 預載該區卡片字（已撤回）——切片在首頁載入時就已全部是 loaded（Shippori 600 有 93 片），成本像是第一次用這些切片排版時在渲染行程裡建字型資料。但「點蓋子當下 `fonts.load` 卡片全文」那次實驗確實把長幀壓到 310–350ms（代價是開蓋第一幀卡 133ms），兩者差在哪還沒查清（時機、字型字串含不含後備字族、文字含不含標籤與地名列）。
  - 捲動 312 張的「打卡」卷與改前無差（乾淨的幾次 20–29ms，兩版都偶有 180–300ms 尖峰，原因未查）；無頭 Chrome 不吃合成觸控捲動，改用滾輪手勢。
- **12-13 橫向指示、伏見白狐及十區岩石**　首頁 `b0d40a7` 已部署。矮視窗在箭頭之間保留十一枚菱形。白狐改用單片銀地浮雕，隨台座同步起落。南區三簇岩與上版網格雜湊相同，其他十區二十簇共 88 片，逐片指定稜線和落坡，沿用南區的肩形、法線與金粉。描圖輪廓來源在本機 `.shots/ref/rock3/`，另參照 `.shots/ref/rock/rock-front.jpg`。新資料的 `rise.ridge` 必填，`paleRim` 只管紋樣。舊版的法線六倍放大和近緣增高已移除。
  - 基準 `b0d40a7`，分支 `codex/inari-rocks`。使用者已同意合併並推送。主代理直接處理，未派子代理。`npm run lint`、資料驗證、`npm test`（218 + 104）及 `npm run build` 通過。Chrome 中逐簇驗收日夜、左右光和法線，更新十區共 20 張備用圖。修訂前後切換頁在本機 `.shots/inari-review.html`，不提交。
- `main`＝`origin/main`（12-13 晚推送 `1f9c9d8`，部署成功；實際以 `git log -1 main` 為準），GitHub Pages 已部署：https://avalon-ash.github.io/Kyoto-Bunko/ 。push `main` 自動部署，結果用 `gh run list --workflow deploy.yml --limit 3` 查。
- B10 做完。12-06 視覺收尾（已回 `main`）：金閣鳳凰重畫成日本絵型的側面立鳥（細頸、放射飛羽、五條長尾；形由 `scripts/phoenix-forma.gen.mjs` 寫出 `.forma`，ADR 0031 的流程不變），身翼比例與肩、腳接點經三方會談定案、使用者說對了；南區岸草放大；README 與 OG 圖重拍。岩與岸草的現行規格見[開案書 §5.2](plans/2026-12-06-rocks-v4.md#52-規格)。
- **文箱 V4** 於 12-11 完成 P4、P5 並推送（`9cc8307`），已退役 `crag-mesh.js`。南區三簇沿用 `LOBE_FACE` 與寬葉草，北區等十區共二十簇使用 `EDGE.crisp`、`CRISP_FACE`。南區舊輪紀錄在[封存檔](archive/2026-12-10-v4-minami-log.md)，十一區原始照描與打光板保存在本機 `.shots/v4-rocks-line/`、`.shots/p4-packA-lit.png` 和 `.shots/p4-packB-lit.png`。
- **12-13 文箱修訂 `codex/cabinet-finish`** 從 `33ea2fa` 接續。依使用者指定的 [#1](https://github.com/avalon-ash/Kyoto-Bunko/issues/1) 移除另設的開卷按鈕，換函箭頭與景點數保留。校正遠山、霞、流水、岸岩、切金與銀蘆，補做 30 ms 合成驗收、重新輸出 22 張備用圖。詳見[本輪紀錄](agent-runs/2026-12-13-cabinet.md)。使用者已授權合併並推送。
  - 對照板在本機 `.shots/v4/`（`fleck-tune3.png` 是定案版），不提交。
- 量測腳本與 agy 原文在本機 `.shots/vc/v4/`（不提交）。
- 12-12 起新工作階段多兩個 MCP：`threejs-devtools`（只在 Kyoto 主資料夾，橋接頁 `http://localhost:9231`，代理 3000 埠；FFT 也用 3000，試改前先 `scene_tree` 確認是 Kyoto）與 `sculta`（全域）。細節 `C:\Git\_art_study\threejs-devtools-mcp.md` §5。
- **開卷之後的資訊架構（12-12）已回 `main` 並 push**：名所目録拿掉；御秘帖結果與區的卷共用 `DetailView`；卡片標籤開全京都；「歸、」回進入點（ADR 0032，提案 [`plans/2026-12-12-volume-ia.md`](plans/2026-12-12-volume-ia.md)）。受保護檔 `src/data/areas.ts` 檔頭「雙軌檢索模式」已過時，照規定沒改；首頁介紹仍寫「十九區」。切版排版也已回 `main`（12-12，375px 卷頂 266→199、一畫面 4 張卡，數字在計畫 §4）。剩下：開蓋銜接與質感（美術輪）、375px 操作逐項量。原型在本機 `.shots/proto-*`（不提交）。
- **卷的美術輪（12-12 夜，Opus 主席當路由；Codex Sol 實作、Gemini API 盲評、Fable API 終審）**：分支 `claude/volume-art`，**12-12 合併進 `main`（`01d3597`，使用者「合併」），12-12 push 並部署成功**。開蓋後卷從盒中那卷的螢幕位置轉平再展開，首頁留在下面到動畫結束（inert）；晝象牙料紙／夜紺紙、天地切箔成群、低頻抄紙紋、卷頭八双（紅繩）＋表紙包住標題與 Tab、卷尾圓軸（ADR 0033）。終審五條必改已改，全套檢查過。美術目標「和文箱接上」未達標（盲評連續感 2），下一輪要動盤面：展卷時把盒內中間那卷從 3D 場景拿掉、紙帶承接卷的斜角。結果與數字在 [`plans/2026-12-12-volume-art.md`](plans/2026-12-12-volume-art.md) §6；對照板與盲評原文在本機 `.shots/volume-art/`（`board-r3-chair.png`）。第二段（375 操作逐項量）還沒開始。
  - **後續** 已在 `33ea2fa` 做過 375px 操作驗收，見[整站紀錄](agent-runs/2026-12-12-site-ui.md)。本輪已修正中卷移交和全開時的漆面透底，近照與停格見本機 `.shots/cabinet-review.html`。
  - **工具（本機 `.shots/volume-art/`，不提交）**：`cap.mjs`（全套靜態圖與序列，`node .shots/volume-art/cap.mjs <out> all|still|seq`）、`strip.mjs`（固定進度幀條＋版面數字，`node .shots/volume-art/strip.mjs <out> 375 812 night`）、`board3.py`（對照板）、`review-prompt-r3.md`（盲評提示，用 `gemini-ledger.mjs run -- generate -m gemini-4-neon|carbon -i <板> --stdin`）、`boxhash.mjs`（`buildBox()` 雜湊）。效能腳本已重寫進 repo：`scripts/perf-volume.mjs`。
  - **還沒驗**：實機 Safari 紙紋混合模式的捲動成本。（inert 期間繪製、捲動最長幀已於 12-13 晚補驗，見上方 `claude/volume-perf`。）
  - **額度（12-12 夜）**：使用者說 Claude 週額度快沒了，這條線 Claude 只當路由；實作派 Codex（週剩約 15%，12/17 重設）、盲評走 Gemini API（抵免額約 NT$2100）、終審走 Fable API（Console 點數約 US$22，12/17 發放）。
- 資料 733 筆。11-16 之後上線的畫面沒有人在手機實機看過。

## 要使用者回答的
（目前沒有。12-15 使用者看對照圖後決定：展卷新節奏留著、字型預熱留著，已合併並 push。）


## 怎麼開工
```powershell
Set-Location C:\Git\Kyoto-Bunko
git fetch --prune; git status -sb; git log --oneline -5
Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue
# 3000 沒有 listener 時才啟動：
npm run dev -- --host 127.0.0.1 --strictPort
```

動結構先查 [`adr/`](adr/README.md)；動盤面先讀 skill `makie-painting`，參考圖在本機 `.shots/ref/`。ThreeRT 在 `C:\Git\_ext`。`.claude/`、`.shots/`、`dist/` 不提交。

## 其他檔案
[`TODO.md`](TODO.md) 排隊中的事；[`adr/`](adr/README.md) 架構決策；[`DECISIONS.md`](DECISIONS.md) 小決定；[`PRODUCT_STATE.md`](PRODUCT_STATE.md) 產品現況；[`TOOLING.md`](TOOLING.md) 工具與坑；`plans/`、`agent-runs/` 是各輪的開案書與紀錄，裡面的待辦都不算數；[`archive/`](archive/README.md) 不再有效的紀錄。
