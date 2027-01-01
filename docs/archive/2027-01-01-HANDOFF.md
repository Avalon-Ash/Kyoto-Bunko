# 京都專案交接：現在的狀態與要問使用者的事

更新：2027-01-01（第九棒在值）。新對話依序讀 `../AGENTS.md`、本檔、[`TODO.md`](TODO.md)。做完的各輪經過與數字在[封存的上一份](archive/2026-12-28-HANDOFF.md)，要查才讀。

## 東山的蓋子換成「從奧之院看清水舞台」（1-1 使用者卡片同意，已合併、上線）
- 依據：使用者 12-31 第五張卡片「上京做完再一區區排」、1-1 第八張卡片「可以，接著做完」；四季做完後 1-1 第九張卡片「合併」「推送上線」。在線上版看過秋、冬、春夜與手機的夏。
- **四季**：春、夏和秋是同一批樹，只換葉子的材質（`reliefs/kinds.js` 的 `valley()`，照件名的樹種：`maple-*` 楓、`sakura-*` 櫻、`shii-*` 椎），光也共用秋天那份（各烘一份比過，差別很小，截圖看不出來）。冬天楓與櫻落葉成枝，另有自己的圖與光；每棵照秋天的同一點站，換季不橫移（`.shots/higashiyama/bare.py --write` 算出 `h` 與 `foot`）。
- **改過的檢查**：東山沒有岸也沒有岩，構圖圍欄多一條它自己的（地只有兩座遠山，下限 15% → 3%，量到 4.1%）；退回看 `scripts/plate-fences.test.mjs`、`scripts/lib/plate-test-helpers.mjs`。
- **看得出的不足**：手機寬的冬天，舞台右下那三棵疊在一起偏碎；葉緣放大看有細鋸齒，和右京、上京一樣。圖集瘦身沒有做：秋 0.9 MB 是十一區最大的，冬 0.7 MB。
- **用量**：秋天三包加冬天一包，Codex 週 48% → 35%。
- 再動到位置或大小：先開 3000 的 dev server，重跑 `bash .shots/higashiyama/light.sh higashiyama`（冬天是 `higashiyama-winter`），再重拍備用圖（`DEV_ORIGIN=http://localhost:3000 node scripts/plate-fallback-shots.mjs src/studies/toji/plate/static day,night W_HIGASHIYAMA [季]`）與 `node scripts/og-wards.mjs`。
- 工具在主資料夾 `.shots/higashiyama/`（含提示詞 `p/`）：`watch.mjs` 存檔就重建並拍秋天（`SEASONS=1` 四季）；`daynight.sh <out> <季>…` 拍日夜、躺平與立起；`import.py` 把圖變成 `hy-*`（`trim` 修樹根，`twigs` 沿枝修短細梢）；`shot.mjs` 可加 `AT=15:00`、`PHONE=1`、`WARD=W_KAMIGYO`、`ORIGIN=<網址>`（拍線上版）。`light.sh`、`wait.sh` 的路徑已改成主資料夾，在別的工作樹用要改。上京那套的路徑還寫著已拆掉的工作樹，要重烘上京時用這套改區名。

## 歲時記加「東寺新綠點燈」（1-1 使用者卡片同意，已合併、上線）
- 官方拜觀頁寫 2027 年 4/28～5/9，金堂與講堂夜間拜觀、收費；夜間時段沒有寫，備註照實寫待公告。編號 EV-052，歲時記從 51 項變 52 項。

## 下京的蓋子換成「西本願寺御影堂前的大銀杏」（四季、日夜）
- 依據：使用者 1-1 第十二張卡片「下京銀杏，接著做」、第十三張卡片造形「可以，接著做完」、第十四張卡片「合併」「推送上線」。工具收在主資料夾 `.shots/shimogyo/`，工作樹與分支合併後收掉。
- 比草圖多改的兩處（看過實景照片）：樹改成矮而極寬（高 7 m、枝張 24 m，主幹極粗極短、粗枝橫伸）；御影堂改成從石板道看的正面。給他看造形時要講。
- **秋天造形使用者同意了（1-1 第十三張卡片「可以，接著做完」）。** 四季的造形與光都做完，看過日夜與手機；春夏的葉換青金、拿掉落葉，用自己的光 `shimogyo-summer`。交辦與報告在 `agent-runs/2027-01-01-shimogyo-{pictures,lid,winter}-*.md`。屋面定 `rockLobeOlive`（`roofPowder` 和葉子黏在一起、`silver` 搶過樹）；葉與落葉用 `hyomonGold`。
- **冬天**：銀杏落葉成枝（`nh-ginkgo-fuyu`），站的點和秋天完全一樣（`.shots/shimogyo/feet.mjs` 回算 `foot`）；大殿的雪只落在屋簷以上（`snowTo`）。備用靜態圖八張、分享圖、素材帳都更新了。春夏的葉在白天平放時偏白：試過更深的 `rockCrispOlive`，會和屋頂、樹幹糊在一起，所以留 `hyomonAokin`（各區夏葉共用的那種）。
- **用量**：秋天兩包加冬天一包，Codex 週 100% → 86%（冬天那包 5 小時窗 100% → 92%、週 87% → 86%）。
- **改過的共用程式與檢查**：鳥可以自己帶停處（`reliefBird` 第六欄、`parts.js` 的 `branch`），因為這區只有一棵樹、兩根枝；沒帶的照舊用樹的。下京的圍欄：沒有岩、地 2 片、下限 4%（量到 5.2%）、件數 17 → 9；「換季不換樹幹」多認 `rockLobeOlive`。

## 北區的蓋子換成「鏡湖池岸看金閣」（1-1 使用者卡片同意，已合併、上線）
- 依據：使用者 1-1 第十張卡片「北區金閣，現在開始」、第十一張卡片造形「可以，接著做完」、第十二張卡片「合併」「推送上線」。在線上版看過秋、冬夜與手機的春。工作樹與分支已收，工具在主資料夾 `.shots/kita/`。
- **四季**：春、夏只換楓葉的材質（`reliefs/kinds.js` 的 `bank()`），光和秋天共用；冬天楓落葉成枝、屋頂與松與島積雪，另有自己的圖與光。四棵楓冬天站的點和秋天完全一樣（`.shots/kita/feet.mjs` 回算）。
- **倒影**不是另外畫的：`.shots/kita/mirror.py` 把金閣圖照水線翻過來。薄粉件的 `rise` 不能設 0，法線會壞、整片變灰。
- **山改名**：金閣正後方是大北山（左大文字山），衣笠山從這個岸邊看在畫面左邊外面（國土地理院高程算的）；件名 `okita`，形沿用。
- **改過的檢查**：北區沒有岩（池裡的石算在兩座島裡）、岸從 4 塊以上改成 2 塊、地的下限 15% → 6%（量到約 7%，池面是空的漆）、件數 16 → 18；量地的腳本不再把水裡的倒影算成山；「換季不換樹幹」的檢查多認一種幹的材質（松幹 `rockLobeGold`）。退回看 `scripts/plate-fences.test.mjs`、`scripts/plate.test.mjs`、`scripts/plate-doha-measure.mjs`、`scripts/lib/plate-test-helpers.mjs`。
- **用量**：秋天兩包加冬天一包，Codex 週 34% → 25%。
- 重烘光要先把主資料夾的 `.shots/shoin/box`（1.1 GB，房間光）複製到工作樹，否則 `light.sh` 會很快結束、只印「run bake-box-room.py first」，光圖沒有變。拆工作樹時那一份是複本，可以一起刪。

## 其餘各區動工前先讀的實景查證（PR 4，1-1 已合併）
- 文件：[`plans/2026-12-31-ward-compositions-sources.md`](plans/2026-12-31-ward-compositions-sources.md)。對過草圖的結果，**構圖以使用者看過的草圖為準，下面這些要改的先問他**：**下京**銀杏在左，要左右對調（正面照確認樹在右前）；**南**金堂在左邊，拿掉；**中京**六棟已是右近左遠，不用動，門邊的樹換成一株里櫻；**伏見**只有一隻狐，改成一對；**西京**左重右空是對的，月移到松琴亭右邊；**山科**門後的垂櫻只露一點。

## 上京的蓋子換成紫宸殿南庭（12-31 使用者卡片同意，已合併、上線）
- 使用者 12-31 第六張卡片：上京「合併」、夜裡影子從燭火散開「一起帶上」、「推送上線」。第五張卡片的「上京做完再一區區排」仍有效：其他九區一次一區，每區給他看過造形才打光；都用 Codex 內建的出圖，不另外花錢。之後每一區的合併與推送各要重新問。
- **做到哪**：四季同一個構圖，整座院子一起站起來；左近櫻在右、右近橘在左。橘葉重畫過；春天櫻花開滿、砂上有落花，夏天橘結青果，秋天櫻葉轉紅、橘果轉金，冬天櫻剩枯枝、橘與屋頂積雪。四季各有光圖，`UNLIT` 清空，備用圖與分享圖重拍過。
- 打光時查出的：白天站起時砂上原本完全沒有影子，像貼上去的。舊規則（0068）是用細高的塔量的；大殿和蓋子一樣寬，階前實際只剩六成多的光。光圖多烘一塊立起時的蓋面光（ADR [0071](adr/0071-a-lid-that-rises-as-one-has-its-light-traced-standing-too.md)），只有整座同一幕的區才有，其他十區不變。
- **會動到其他十區的一處**：夜裡影子原本當平行光投，大殿前的砂該暗的卻是亮的；改成從燭火的位置散開（ADR [0072](adr/0072-by-candle-shadows-spread-from-the-flame.md)）。十一區夜裡站起時的影子都跟著變，其他十區逐區並排看過，只有方向的小差別。十一區的夜間備用圖都已重拍。
- **看得出的不足**：大殿比草圖窄（照圖的長寬比縮到 .85，躺平才裝得下）；窗光下右半的砂偏冷白；葉緣放大看有細鋸齒，右京也一樣，是浮雕圖的解析度。
- **用量**（6.2 Sol high，四包）：Codex 週 64% → 48%，也就是一區四季造形吃掉約 16 點週額度；打光不用 Codex。只有這一區的樣本。
- 再動到上京零件的位置或大小，要重跑 `bash .shots/kamigyo/light.sh`（近 4 分鐘，先從工作樹開 3000 的 dev server，跑的時候不改 `src/`），再重拍 `plate/static/W_KAMIGYO*.webp` 與 `public/og/kamigyo.jpg`。
- 交辦與報告：`docs/agent-runs/2026-12-31-kamigyo-*.md`。工具備份在主資料夾 `.shots/kamigyo/`：`watch.mjs` 存檔就重建圖集並拍四季（dev server 的輸出導到檔案，不要接 `head`，會把伺服器一起關掉），`import.py` 把圖變成 `go-*`（`rim`、`eaves` 修分色），`check.py` 量對位，`standlight.py` 量立起時蓋面剩多少光。
- 派下一區時交辦要多寫的：每件維持圖上的長寬比、只能等比縮（它第一次把整幕壓扁來對草圖）；葉子要大到在盒上看得出是葉子；白砂上的花不用銀色；換構圖時四季讀同一份構圖，舊的當場拆掉；夏季配色表 `reliefs/summer.js` 跟著新圖的分色改。
- **下一步**：一次一區，剩六區（山科、左京、中京、南、伏見、西京）；**下一區是山科**（使用者 1-1 第十四張卡片「山科，週日晚再開」：等 1-3 21:00 Claude 週額度重設後開工，先做秋天造形給他看，才做四季與光）；做到那區前要先問他的：伏見的鳥居朱紅或金、左京兩案選一（銀閣旁或哲學之道）、南與西京拿掉的東西可不可以（[`plans/2026-12-31-ward-compositions.md`](plans/2026-12-31-ward-compositions.md)「刻意沒放」）。
- **山科：使用者 1-1 晚上改成自己開 Codex 做秋天造形**（「給我提示詞我讓CODEX作」）。交辦 [`agent-runs/2027-01-01-yamashina-lid-brief.md`](agent-runs/2027-01-01-yamashina-lid-brief.md)，分支 `claude/yamashina-approach`、同名工作樹，工具在該處 `.shots/yamashina/`。Codex 寫的時候主席不動這個資料夾；報告出現才審 diff、看圖、給使用者看造形，他點頭才做四季與光。
- **山科草圖**：**構圖就用使用者 12-31 看過的那張**（`.shots/yamashina/in/draft-flat.png`），只描乾淨，不重新構圖。1-1 晚上主席照實景查證加了要求，Codex 重新構圖三輪，使用者全退：「我的問題是構圖去哪了?」。交辦 [`agent-runs/2027-01-01-yamashina-clean-brief.md`](agent-runs/2027-01-01-yamashina-clean-brief.md)。還沒問他的兩個實景出入：石階實際比較緩、垂櫻從坂下看不看得到沒有證據。

## 右京的蓋子換成嵐山（12-31 使用者卡片同意，已合併、上線）
- 起因是使用者 12-31「之前skill不對就改／右京先試看看」。照核准的草圖做：站在嵯峨的竹林裡，隔大堰川看渡月橋與嵐山；四季各一套，竹林、寺、橋、對岸的樹整幕站起來，小舟與落葉（春天是花瓣）順水漂，鶯在竹與對岸的楓之間換枝。
- 做法在 ADR [0070](adr/0070-what-overlaps-in-the-picture-rises-as-one-scene.md)，圖的來源帳在 `src/studies/toji/plate/reliefs/README.md`。和草圖不同的：舊的岩拿掉；竹縮成 .87 倍，躺著時竹梢才留在盒內。
- 順手修的互動，十一區都受益：鶯站在立起的樹上時，指到看得到牠的地方也會換枝（原本只認躺平的位置）。其他十區的造形與動作逐一比過，沒有變。
- 蒔繪 skill 改了（`~/.claude/skills/makie-painting/`，不在 git）：加 R19 整幅構圖，R14「山上無樹」給嵐山例外。改前的整份在本機 `.shots/ukyo-build/makie-painting-before/`，蓋回去就是退回。
- 本機重做的腳本與截圖在 `.shots/ukyo-build/`（別刪；`mkjson.py`、`mkward.py` 會覆寫三份 `ukyo*.json` 與 `ukyo.js`）。圖集高度上限 4096，改右京任何一件的大小後先跑 `fit.py` 試算。
- 岸的材質 `bankGold` 只有右京在用，12-31 改過：原本整片坡映出窗，看起來像奶油色的漆；現在是看得到粉粒的薄粉。山用 `ukyo.json` 的 `thin` 把坡上的粉調薄。先前以為偏白是沒打光，拿南區關掉光圖比過，不是。
- 地標名改成「渡月橋・嵐山與竹林」；題詩「嵐山渡月，禪庭借景。」後半句講的庭園已經不在蓋上，使用者 12-31 選「改成竹林」，同一天合併並上線：「嵐山渡月，竹徑聽風。」「嵐山渡月橋、竹林の小径。」
- 光已經打好（使用者 12-31：「可以，做光影」）。四季各一張光圖，`UNLIT` 清空了；右京零件的位置或大小再動，要重跑 `bash .shots/ukyo-build/light.sh`（約 4 分鐘，先開 3000 的 dev server，跑的時候不改 `src/`），再重拍 `plate/static/W_UKYO*.webp` 與 `public/og/ukyo.jpg`。
- 打光時順手修的影子：小舟會漂、不在光圖裡，水上的暗處另外跟著它走（`rest-shade.js` 的 `AFLOAT`，照光追量的）；渡月橋立起時影子原本離橋墩腳約 7 像素，主要是腳線畫低了（`ukyo.js` 的 `PIERS` 照圖集量過重訂），剩下的一小段靠 `three-pack.js` 的 `CAST_FOOT`。後者對十一區都作用，但伏見開關對照看不出差別。
- 對岸楓的銀樹幹白天躺平時白成一片：它像鏡子照到整面窗，立起或夜裡就有明暗。放大看過四季的白天與秋夜；材質十一區共用，沒有改。

## 剛做完：盒子的影子（12-31，使用者卡片同意合併、推送、盒子平放留著）
- 起因是使用者的 iPhone 截圖（冬、京都 9:24、東寺、放大），圈了盒子右後角：「你不觉得这个角度有点怪？那看起来像是车在外面，太阳很近光，然后其实一直的方向都很奇怪。」主席讀成：盒子像浮著、光像很近的燈、影子方向怪。
- 同一天他在合約總管那邊也說：「真實感來自光。光影很重要～……整體來說影子方向不合理就是破綻，人一眼就會覺得怪但ＡＩ不一定會注意到～這些才是最重要的細節之一」。合約總管據此請主席逐時段畫箭頭查；四季九時段 36 張查完，方向全部一致（它讀圖時以為正午院子的影子往左下，實際往右下，和盒子同邊）。查出並補上一個缺口：站起的塔在日光裡，影子沒有落到盒外的紙上。
- 和光追比出三個原因、都修了（ADR [0068](adr/0068-the-boxs-shadow-comes-from-real-openings-and-the-box-lies-flat.md)）：紙影往右後倒（現在往右前）；塔站起來後，躺平時的暗處還留在蓋面，像一片黑影；盒子會跟著手翹起來。內顯每格 35.8 ms，前後一樣。
- 他同一天定了「只有三個光源」（太陽月亮、燭台、手燭），對照表在 ADR [0069](adr/0069-three-lights-and-everything-else-is-an-opening.md)；夜裡院子石燈籠的火是唯一例外，他看圖後選「留著」。
- 盒子不再跟著手翹（他選「留平放」）。README 圖與預覽圖已跟著重拍；著色器裡的傾斜管線也清掉了。
- 量具在本機 `.shots/shadow-1231/`：手機兩指放大 `hand.mjs`、各時段 `shoot.mjs`、逐區對光追 `zones.py`；四季九時段 `slots.mjs`，箭頭 `arrows.mjs`＋`arrows.py`。

## 剛做完：院子的環境音（12-31 合併、push，使用者卡片同意）
- 起因是使用者 12-31「參考時雨庄的環境音，自己也搞一套」。照季節與時刻：風與葉四季都有，春鶯、夏油蟬與蜩、夏夜鈴蟲與青葉木菟、秋夜閻魔蟋蟀與鉦叩、冬融雪與落雪。全部即時合成，沒有下載錄音。
- 開關在左下季節上方；第一次碰頁面才開始；讀卷、切到別的分頁、暫停動態時安靜。做法在 ADR [0067](adr/0067-the-garden-is-heard-from-one-table.md)，依據在 [`GARDEN_SOUNDS.md`](GARDEN_SOUNDS.md)。
- 使用者試聽後在卡片上選「全部留」「預設開」。試聽頁 `.shots/ambience-1231/audition.html`（本機，`scripts/ambience-audition.mjs` 可重做）；主席聽不到聲音，只看過聲譜與響度。
- 還沒人試的：真 iPhone（靜音鍵按下時會不會跟著靜）。退回：`src/lib/garden-sound.ts` 的 `GARDEN_SOUND_AT_FIRST` 改 `false` 就是預設關。

## 剛做完：小維護（12-31 合併、push，使用者卡片同意）
- 起因是使用者 12-30「可以開工的排長鏈作完，先清垃圾」。
- 日照圖改由自己解檔（模仿 iPhone 的讀圖時，舊讀法把早晨的太陽範圍算成 9%，正確是 1%，只是多做白工；電腦上數字不變，真 iPhone 沒看過）、量速度的工具修好、鶯有沒有陷進松葉收成 `scripts/bird-cover.py`。網站畫面沒有變。
- 沒人讀的四個材質欄與遠山的舊畫法刪了（同一張卡片他選「刪掉」）。待辦原本列五欄，查出 `shinnuri`（黑漆）還在用，留著。
- 清掉 5.9 GB 重複的檔（多半是硬連結，實際只釋出約 0.5 GB）和約 0.5 GB 能重做的建置與截圖。另有大多只有一份的舊數據 11.8 GB，他在卡片上選「先留著」，清單在本機 `.shots/cleanup-2026-12-30.md`，他開口才刪。
- 工作樹 `box-room` 的 `tools/box-trace/tmp/` 有 28 個檔（123 MB）主資料夾沒有同樣的一份，留著沒刪；那個資料夾由桌面 App 收，收的時候會一起消失，要留就先抄出來。

## 接手要知道的
- 沒有在跑的背景行程，沒有幫手，沒有待清的工作資料夾（1-1 查）。
- **還沒推的**：查 `git log origin/main..main`。
- **手上沒有留下任何同意**：合併、push、刪除、花費的同意都用完了，新的提交要重新用卡片問（合併與推送分兩題）。三隻鶯墊高是單次同意，造形與材質照舊鎖住。Gemini API 照 `gemini-api-call` 的既定授權。
- **現在可以開工的**看 [`TODO.md`](TODO.md)，都是小維護；大方向等使用者說。已知的小毛病他沒點名，不自己開工。
- **共用 skill 12-30 分層了**：在這台工作時，載入 skill 後要一併讀同資料夾的 `local.md`；`realtime-rendering` 的參考文件旁邊各有自己的 `.local.md`。
- **派 Codex 留下的背景服務由現任主席收**：`node ~/.claude/skills/codex-call/codex-broker.mjs list`，再 `stop <工作資料夾>`；機器忙時 `list` 可能超過 30 秒。只收京都的，別的專案的不動。
- **指令**：盡量一分鐘內，慢的拆開平行跑；9377 的共用 Chrome 不是我們開的，不關。

## 剛做完：立體件少畫空格、三隻鶯墊高（12-30 合併、push，使用者卡片同意）
- 起因是使用者問「新SKILL看看對畫面和效能優化有沒有幫助」（`model-check`）：把零件拆開量，查出這兩件。
- 空格：三角形少四成多，內顯電腦尺寸每格 48.3 → 42.6 ms、手機尺寸 22.0 → 18.0 ms；做法與畫面比對在 ADR 0066。真手機沒量。
- 鶯：右京、左京、伏見三隻的頭本來陷在松葉裡，往上墊高 2 個單位左右（各區構圖檔停枝點的最後一個數），其他鶯與松沒動。
- 上線後在線上版把十一區走過一遍，沒有錯誤（12-30）。
- 量具在本機 `.shots/model-check/`：`cells-check.py`（有沒有漏掉材質）、`shoot.sh`（前後各 88 張）、`pace2.sh`（內顯速度）。

## 剛做完：電腦上手燭的光被斜線切掉一半（12-30 合併、push，使用者卡片同意）
- 使用者的電腦截圖：「電腦還是一樣耶左半個圈 滑鼠放那邊。光還是錯的」。紙上的光被一條斜線切掉，桌面沒有光。原因是他的螢幕是廣色域，Chrome 換算顏色時會丟掉「有顏色但透明度是 0」的點，而手燭加上去的光大多是這種點（ADR [0054](adr/0054-backdrop-may-light-the-room-with-the-hand-candle.md) 補記）。
- 修好了：加上去的光至少蓋住 1/255（`ground-shadow.js` 的 `ontoPage`）。在他的 Chrome 上看過，斜線消失，紙和桌面都有光；`npm run smoke` 的手燭那步會抓。
- 上線後使用者在自己的 iPhone 上看過，手燭正常（12-30）。電腦版 Safari 沒看過。
- 量具在本機 `.shots/hand-grid/p3.mjs`（一般與廣色域螢幕各拍一次）。

## 剛做完：手燭的網格、主畫面全畫面（12-30 合併、push，使用者卡片同意）
- **手燭在桌面照出網格**（使用者 12-29 的兩張 iPhone 截圖：「手燭的光在桌面有奇怪的網格」）：記著「這一點是桌面還是紙」的編號圖，經過 iPhone 的瀏覽器讀圖時被加了細點，差 1 就認錯。改成自己解檔，不經瀏覽器讀圖（ADR [0054](adr/0054-backdrop-may-light-the-room-with-the-hand-candle.md) 補記）。在電腦上模仿那種細點，線上版重現同樣的網格，修好版乾淨；一般 Chrome 修前修後一樣。使用者 12-30 在自己的 iPhone 上看過，網格沒有了。
- **從主畫面圖示點開像 App 全畫面**（使用者 12-29 卡片）：`public/manifest.webmanifest` 改 `standalone`。沒有網址列就沒有重新整理，所以資料讀不到的訊息旁邊加了「重新整理」按鈕。同一輪補上一個舊的洞：網站上線新版後，還開著的舊頁面點歲時記或地圖會整頁空白（程式檔換名了），現在出現訊息和按鈕（`LatePart.tsx`；以後延後載入的頁面都包它，測試會擋）。退回：把 `display` 改回 `browser`。
- 量具在本機 `.shots/hand-grid/`：`hand.mjs`（手機手燭，`safari` 模仿 iPhone 的細點）、`desk.mjs`（電腦）、`app.mjs`（全畫面走查）、`chunk.mjs`（程式檔讀不到時的畫面）、`end.mjs`（卷滑到底）；使用者的截圖是 `user-1.jpg`、`user-2.jpg`。

## 剛做完（都已合併、push、在線上版看過）：造形與材質先定、光一次烘完
使用者 12-29 定的順序，[開案書](plans/2026-12-29-shape-material-then-one-bake.md)有原話、第一關他選的、第二關的結果與驗收。合併與 push 都是他 12-29 在卡片上同意的。
- **造形與材質鎖住了**（12-29 下午卡片，以提交 `6b50135` 的樣子為準；之後只有 12-30 三隻鶯墊高是他同意改的）：要改先停下來問他。
- 光和光追還差多少寫在 [`KNOWN_ISSUES.md`](KNOWN_ISSUES.md)「書院台」。

## 剛做完：手燭、金框、入口圖示、影子切邊（12-29 深夜合併、push，使用者卡片同意）
- **手燭照不到紙**（他的錄影）：換區、拖動或視窗失焦後，手其實還在場景上，程式卻當它離開了，紙和桌子的燭光就全關。修好了，`npm run smoke` 有一步會抓。
- **手停著時燭不自己走開**（主席提的，使用者 12-29 卡片「留著」）：滑鼠停在場景上就不自走，離開 12 秒後才走，盒子的微動與自動漆齡跟著停；觸控照舊約 2 秒。不要的話：`interaction.js` 的 `idlePlaybackAllowed` 只回傳 `sceneLeftAlone(scene)`，改測試就好。
- **拖動時多出一圈金框**（他的截圖）：那是鍵盤焦點框，點過文箱後按任何鍵（連 Shift）瀏覽器就亮起來、不會熄。現在只有用鍵盤操作時才亮。
- **入口圖示**（「入口ICON作一張~網頁的 APP的這種」）：黑漆五重塔配金月（12-29 卡片選的）。原圖 `scripts/icon/app-icon.webp`，各尺寸由 `scripts/make-icons.py` 產生；無損原圖、另外的候選（金閣 `f`、京印 `stamp`）與提示詞在本機 `C:\Git\_asset_staging\kyoto_icon\`。
- **夜裡拖動時影子的直切邊**（同一張截圖裡的另一件，12-29 卡片「接著修」，合併與 push 也是卡片同意）：盒子離開原位時，圖的右緣到盒角之間淡出，寬度跟著離開的距離長（`study.js` 的 `edgeFade`）。電腦與模擬手機的順暢度和改前一樣；真手機的顯示卡沒量過。

## 現在的狀態
- **線上的是 `main`**（push 就自動部署到 https://avalon-ash.github.io/Kyoto-Bunko/ ；查法 `git log -3 main origin/main`、`gh run list --workflow deploy.yml --limit 3`）。書房重烘、盤面部件的影子（ADR 0063）與光的整套重烘（ADR 0064、0065）都是 12-29 合併並 push。
- **首頁的樣子**：文箱放在書院的桌上，後面是光追預先算好的房間圖（ADR [0053](adr/0053-the-room-behind-the-box-is-traced-ahead.md)），夜裡一支燭加手上的第二支燭（[0052](adr/0052-by-night-one-candle-lights-everything.md)、[0054](adr/0054-backdrop-may-light-the-room-with-the-hand-candle.md)）；東西到齊才開頁（[0061](adr/0061-the-page-opens-once-its-first-view-is-here.md)）。介面是江戶切子玻璃，標題「雅遊 手帖」配單色朱肉的「京」印。
- **資料**：673 處，中京剛好 100，十一區都不超過 100；資料驗證 ERROR 0、WARN 0。歲時記待公告的 17 筆 12-31 全部查過官方頁（EV-003、025、032 已有 2027 日期）；90 天內剩 EV-035（仁和寺頁沒標年份、前後日期不一致）與 EV-046（伏見稻荷只寫「初午の日」）；吉田神社頁是 Shift_JIS，一般抓取會亂碼。
- 還沒驗的與已知的小毛病在 [`KNOWN_ISSUES.md`](KNOWN_ISSUES.md)，動到那一塊才讀。沒人看過的：手機實機（含 12-29 新加的主畫面圖示、夜裡拖動文箱順不順）、實機輸入法、Safari、Firefox。

## 書房重烘（12-29 合併、push，使用者卡片同意）
桌子與障子作舊、燭台換成黃銅，院子是一個真尺寸的院子，日月照京都當下的時刻走。[開案書](plans/2026-12-28-room-rebake.md)有使用者的原話、定標與結果；院子與日月的決定在 ADR [0062](adr/0062-one-garden-of-real-size-under-kyotos-own-sky.md)。
- **使用者選的**（12-28、12-29 卡片）：書房在二樓、材質「可以，照這樣」、網頁一打開照京都現在的日夜、「照這樣重烘」四季。
- **驗過的**：真頁面 36 格 × 桌機與手機、字的對比、鍵盤、中日文、減少動態、日夜鈕、換季、跨時段、開蓋；盒子與手燭都和光追比過。還差的寫在 [`KNOWN_ISSUES.md`](KNOWN_ISSUES.md)「書院台」。
- **下午部件正面太亮已修**（12-29 合併、push，使用者卡片同意）：屋簷的影子改由每個像素自己查，太陽、月亮、燭火都用。做法與放棄的做法在 ADR [0063](adr/0063-a-raised-piece-shades-itself-from-its-sharp-height.md)，25 張光圖全部重烘。備用的靜態圖與預覽圖沒有重拍：試拍兩區日夜，和現用的並排看不出差別。
- 兩個 12-26 的舊工作樹 `gracious-hugle-ba8e8c`、`magical-goldstine-8180e5` 裡沒進 git 的 8.6 GB，12-30 使用者同意後刪了（只有一份的數字與對照圖先抄到 `.shots/engine-1226/from-worktree/`、`.shots/gold-1226/from-worktree/`）；剩下的空殼是桌面 App 留著給新工作階段重用的，由它自己收，不手動拆。

## 不能刪的
- 分支 `claude/box-room`、`claude/webgpu-lid`（`b201248`，只有驗證腳本；WebGPU「先不換，金做完再議」時要用）。
- Search Console 的驗證檔 `public/google6f506438711be437.html`。
- 只在本機的：出圖原檔 `C:\Git\_asset_staging\kyoto_reliefs\`（只有一份，重烘圖集要用）；實物參考圖 `.shots/ref/`、`.shots/rebake/ref/`；光的定標圖 `.shots/lacquer/`；光追的線性資料 `.shots/shoin/bake/`（改顯影不必重新追光）；引擎與金線的量測 `.shots/engine-1226/`、`.shots/gold-1226/`、`.shots/box-room-1228/`。

## 使用者說過的（動之前先看）
- **準則**（12-26）：「我要真實物理。所以不用再問我這些吧?」光、反射、材質照光追或物理模型算出來的做，不為好看另外調，也不為這個開卡片。會改變他已接受的構圖、造形、季節樣子的事，以及合併、push、花錢，才問。
- **派工**（12-28）：實作、盤點、補測試、看圖審查先外派，主席寫交辦、驗收、整合（`dispatch`、`quota`）。整個京都同時最多 2 個重行程，都用 `C:/Git/_contracts/tools/lo.cmd <指令>` 啟動，臨時的小腳本也算；規則在 `C:\Git\_contracts\MACHINE-SCHEDULE.md`。使用者的 Wallpaper Engine 桌布不要關。
- **盤面**（12-23）：「現在3D還是太假，目標是"真實"」「人眼的真實感來源是光」。漆藝技法要先學仔細再動手。
- **金粉**：很喜歡大片的，嫌大小形狀單一；要「大片再多一點」時先調小 `M_CELL_B` 出圖給他看。圓粒是我們自己的設計，沒有史料根據。
- **首頁介面**（12-25）：「Ui一整個色塊在哪很慘」「不要藍色 太搶眼 莫蘭迪色系去找」「單色 真的用印感」。壓在房間上的東西不要實心色塊，不能比文箱搶眼；樣張與做法在 `.shots/kiriko/README.md`（本機），定的事在 [`DECISIONS.md`](DECISIONS.md)。
- 「出處」這個詞，使用者會讀成收錄數量；講來源時寫「資料來源」。

## 要使用者回答的
- **其他十區要不要照同樣標準換**（12-31，草圖已給他看，都還沒動）。他看右京草圖後：「同樣構圖標準 妳看其他區 會想全換耶 妳這版大概有90分」，之後說「右京先試看看」。標準、各區定案、草圖、要他決定的事在 [`docs/plans/2026-12-31-ward-compositions.md`](plans/2026-12-31-ward-compositions.md)。他 12-31 再問：「可以，做光影，其他區也排長鏈跑完額度夠嗎？」。算過（12-31 下午查）：Claude 每區約吃週額度 1～1.5%，十區 10～15%；出圖每區約 NT$99，十區約 NT$990。這週剩 13%、別的專案每天也用 6～7%，所以十區一次跑完不夠：1/3 21:00 重設前最多先做 3 區左右，其餘重設後接著跑；出圖要等 1/1 新的月額（餘額約 NT$1,053，十區會用掉九成多，別的專案也共用這個錢包；每區 NT$99 只有右京一個樣本）。他在卡片上回「用codex跑看看呢」：先讓 Codex 試做一區，看成果與用量再決定其餘怎麼排（出圖 NT$990 還沒有同意）。

## 怎麼開工
```powershell
Set-Location C:\Git\Kyoto-Bunko
git fetch --prune; git status -sb; git log --oneline -5
npm run audit:events
Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue
# 3000 沒有 listener 時才啟動：
npm run dev -- --host 127.0.0.1 --strictPort
```

- 動結構先查 [`adr/`](adr/README.md)；動盤面先讀 skill `makie-painting`；派工前讀 `dispatch` 與 `quota`。`.claude/`、`.shots/`、`dist/` 不提交。
- 首頁照京都當下的日夜與日月選圖。截圖與測試要釘住：`?at=<ISO 時間或 ms>`、`?at=steady`（正午與月在南）、`?night=1|0`、`?season=`；腳本用 `scripts/lib/plate-env.mjs` 的 `homeUrl()`、`studyUrl()`。
- 同時開多條線：每條線自己的埠，腳本吃 `DEV_ORIGIN`。工作樹的 `node_modules` 是連到主資料夾的，vite 快取共用，兩個 dev server 會互相清快取，`npm test` 也會（開著的 dev server 之後讀 three.js 得到 504，重開就好；拍圖時不要跑測試）；各線用自己的 `cacheDir`，或改看 `vite preview`。
- 首頁手感的本機量具在 `.shots/icon/`（腳本自己連共用 Chrome，`DEV_ORIGIN` 選本機或線上）：拖動後紙有沒有亮 `drag.mjs`、金框 `ring.mjs`、閒置 `idle.mjs`、觸控 `touch.mjs`、影子切邊 `seam.mjs`、拖動順暢度 `glide.mjs`。整套測試可分兩組平行跑，約 20 秒；測試紅了行程不會自己結束，加逾時。
- 本機量具在 `.shots/`：走查與開卷計時 `uiux/`、地圖 `issue2/repro.mjs`、金粉 `chip-light/`、第一次展卷 `first-unroll/`、卷的美術 `volume-art/`。十一區比對用 `scripts/plate-matrix.sh`，拍圖時不可改 `src/`。地圖的計數、截圖、鍵盤用 `scripts/map-landmarks.mjs`。
- 盒子和光追比：`tools/box-trace/live.mjs [day,night,day.afternoon…] [near,whole]` → `trace.py` → `compare.py`。手燭和光追比：`hand.py` → `hand-live.mjs`（對 `vite preview`，對 dev server 會讀圖失敗）→ `hand_model.py --live`。
- 重烘盤面的光要 Mitsuba 3，而且要先開 dev server 與 Chrome（反射率從網站自己的著色器取，ADR 0050）；指令在盤面報告「怎麼重烘」。烘的時候不要用同一個 dev server 拍圖：每烘完一張頁面就重新整理，取蓋面那一步會失敗，或取到錯的蓋面卻不報錯（12-29 遇過）；烘完和舊圖比一次，蓋與牆那半的差應該只有約 1／255。Python 用 `.shots/wt-1224/plate/venv/Scripts/python.exe`。
- 重烘房間圖：`scripts/bake-room.py <season>`（一季約 25 分鐘，烘的時候腳本不能改：圖記著它的雜湊；只改顯影用 `--retone`）→ `scripts/bake-box-room.py`（約 20 分鐘）；改了取景、`SHOIN`、`ROOM`、紙色、日月或 `scripts/room/` 的模型都要重烘，測試會紅著提醒。顯示卡一次只跑一個有樹葉的場景，兩個會慢幾十倍。
- 重拍靜態圖先拍到 `.shots/` 再搬進 `static/`；README 截圖用 `scripts/readme-shots.mjs`，照當天季節拍。
- 資料檔與 `three-pack.js` 有些是 CRLF，用 `sed -i` 會弄壞行尾。MCP `threejs-devtools` 代理 3000 埠，FFT 也用 3000：試改前先用 `scene_tree` 確認是 Kyoto。

## 其他檔案
[`TODO.md`](TODO.md) 排隊中的事；[`adr/`](adr/README.md) 架構決策；[`DECISIONS.md`](DECISIONS.md) 小決定；[`KNOWN_ISSUES.md`](KNOWN_ISSUES.md) 沒驗的與小毛病；[`PRODUCT_STATE.md`](PRODUCT_STATE.md) 產品現況；[`TOOLING.md`](TOOLING.md) 工具與坑；`plans/`、`agent-runs/` 是各輪的開案書與紀錄，裡面的待辦都不算數（上面點名的除外）；[`archive/`](archive/README.md) 不再有效的紀錄。
