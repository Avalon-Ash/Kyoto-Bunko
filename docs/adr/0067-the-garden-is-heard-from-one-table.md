# 0067 院子的環境音由一張表決定，全部現場合成，開關放在季節旁

狀態：採用
日期：2026-12-31

## 背景

使用者 2026-12-31：「參考時雨庄的環境音，自己也搞一套」。時雨庄（`C:\Git\shi-yu`，`client/src/ambience.ts`）是整段即時合成、分層、頁面不在前面就安靜；它的雨、茶釜、鹿威し是它的場景，這裡的圖沒有。0034 寫音效「只在手的操作後響、不自動播放」，不設開關的理由是使用者說的「反正又不是常態撥放」；環境音正好是常態播放，兩句都要重談。

## 決定

- **誰在什麼時候叫只寫在 `src/studies/toji/ambience.js` 的 `GARDEN`**：季節 → 葉子的樣子、每種聲音在哪幾格天光（`SKY_SLOTS`）。驅動只有窗外看得到的三樣：季節、日夜鈕、天光格；不接天氣、不分區。每個聲音在畫面或季節上要有來由，圖裡沒有的（雨、鹿威し、風鈴、鐘）不加。
- **全部由程式即時合成，沒有錄音**：不下載、沒有授權帳、不會聽出循環。`createAmbience(ctx, out)` 是純模組，不碰 DOM、沒有自己的時鐘，由 `step({season, slot})` 每 100 ms 叫一次；網站、算成檔案的 `scripts/ambience-render.mjs`、試聽頁 `scripts/ambience-audition.mjs` 跑同一份。
- **整頁一個 `AudioContext`**（`src/studies/toji/sound.js`）：第一次按下頁面時建立，之後不關只暫停；哪個文箱在畫面上記在模組的 `near`，都不在（讀卷、別的分頁、頁面藏起）2.5 秒後才暫停：院子關著時手的聲音仍隨時會來，按住很久才拖過門檻時不會有新的按下。讀卷回來不必再按一次就有聲。手的三個音照舊直出，院子走自己的一條 gain。
- **第一次按下之前什麼都不做**：不下載環境音的程式、不算雜訊、不建 context，所以開頁不受影響。
- **該靜的時候只在 `study.js` 的 `syncGarden` 判斷**：開關關著、減少動態或暫停、文箱不在畫面上、分頁藏起、正在讀卷。
- **開關在左下的季節上方**（`src/components/GardenSwitch.tsx`）：聽的就是那個季節的院子，頂欄在 360 px 放不下第四顆鈕。選擇記在這個瀏覽器（`src/lib/garden-sound.ts`）；沒碰過開關的人照 `GARDEN_SOUND_AT_FIRST`。
- **音量**：以手的三個音裡最輕的一個（瞬間 −35.8 LUFS）為上限調。12-31 量 11 個場景各 3 段、每段 40 秒：平均 −41～−51 LUFS，瞬間最大 −36.1；每次抽到的風不同，差 1～5 dB，這是量到的範圍，不是保證。
- 修訂 0034 的「沒有開關、只在手的操作後響、不自動播放」：只對手的三個音成立。0034 其餘照舊，包括減少動態時靜音。

## 放棄的做法

- 照搬時雨庄的聲音：雨、鹿威し、茶釜在這張圖裡沒有來由。
- 用錄音：要下載、要記授權，短的聽得出循環，長的讓頁面變重；SFX Kit 沒有自然音。
- 每次掛文箱各建一個 `AudioContext`（0034 的做法）：讀卷回來要再按一次才有聲。
- 不設開關：會一直響的聲音，使用者要關得掉。

## 後果

- 加或拿掉一種聲音：改 `GARDEN` 一格，新的聲音在 `VOICES` 加一項。`scripts/ambience.test.mjs` 檢查格名與聲音都有效、沒有多餘的，以及離開的文箱不會把後來的關掉、院子關著時裝置仍留給手。
- 改了接線要跑 `scripts/ambience-live.mjs`（對 `vite preview`），它在真頁面驗何時有聲、何時安靜。
- 主席聽不到聲音，只看聲譜與響度；像不像要靠人聽。

## 證據

- `src/studies/toji/ambience.js`、`src/studies/toji/sound.js`、`src/studies/toji/study.js`、`src/components/GardenSwitch.tsx`、`src/lib/garden-sound.ts`
- `scripts/ambience.test.mjs`、`scripts/ambience-render.mjs`、`scripts/ambience-live.mjs`、`scripts/ambience-audition.mjs`、`docs/GARDEN_SOUNDS.md`（各種聲音的季節、時刻、音高與出處）
