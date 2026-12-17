# 0034 文箱音效只有一張對位表，常開、減少動態時靜音

狀態：採用
日期：2026-12-17

## 背景

網站原本沒有任何聲音，文箱只在拖過換函門檻時讓手機震一下。使用者 2026-12-17 決定音效改用 SFX Kit（CC0），試聽後選定開蓋、合蓋、換函三個音，要求這輪接上播放。原本做了預設關的開關，但頂欄多一個按鈕後，360～375px 的手機標題被擠成兩行；使用者改決定預設開、不設開關（「反正又不是常態撥放」）。SFX Kit 每個音都有 `sync.at`：檔案裡要對準事件的那一點，開始時間是事件時間減去它。

## 決定

- 哪個音在哪一刻播只寫在 `src/studies/toji/sound.js` 的 `CUES`：kit id、`sync`（照抄 `sounds.json` 的 `sync.at`）、`meetMs`（呼叫後多久是事件那一刻）。開始時間由 `cueDelay` 從這三個值算出；`study.js` 只呼叫 `cue('open'|'close'|'armed')`，不寫檔名與時間。
- 開蓋的 `meetMs` 讀 `OPEN_DURATION` 的一半，因為蓋子用 smoothstep 緩動，最快的時候是一半；緩動或時長改了，這一項跟著改。
- 音檔放在 `src/studies/toji/sfx/`，由 Vite 依 `new URL(..., import.meta.url)` 打包；執行時不讀音源庫。來源（id、kit 版本、來源 SHA-256、輸出檔名）記在同資料夾的 `README.md`。
- 音效常開、沒有開關，只在手的操作後響（開蓋、合蓋、拖過換函門檻），不自動播放。減少動態（使用者暫停或系統設定）時不播，因為對位的動作也被跳過。
- 音檔在文箱掛上時就下載，並用 `OfflineAudioContext` 解碼（不需要手勢，第一次開蓋就有音）；第一次在文箱上按下時才建立播放用的 AudioContext；每次按下與放開（`pointerdown`、`pointerup`、`keydown`）都要求恢復，因為觸控要到 `pointerup` 才算使用者手勢。瀏覽器還沒允許出聲時，播放只在使用者手勢內（`navigator.userActivation.isActive`）要求恢復，手勢外的音直接略過，不排隊到下一次點擊才響。
- 沒有 Web Audio 或解不開檔案的瀏覽器保持無聲，不顯示錯誤。

## 放棄的做法

- 每個呼叫點各寫檔名與延遲：同一件事會散在 `study.js` 多處，換音要改好幾個地方。
- 偏好列加開關：手機頂欄放不下第四個 44px 按鈕，標題會換行；使用者決定不設開關。
- `<audio>` 元素播放：無法排程到毫秒，開蓋的延遲對不準。
- 轉成 MP3：開頭多出約 0.035 秒，對位會偏（`sfx-kit` skill）。

## 後果

- 換音或加音：用 `sfx-use` 轉檔放進 `sfx/`，在 `CUES` 加一列、在素材帳加一列。`scripts/sound.test.mjs` 檢查檔案、素材帳與表一致，資料夾沒有用不到的檔，每個音落點最多晚 0.05 秒。
- 想關聲音的人只能用系統或瀏覽器分頁靜音，或開減少動態。
- 從半開狀態再開蓋時，開蓋聲仍照完整開蓋的時間播。

## 證據

- `src/studies/toji/sound.js`、`src/studies/toji/sfx/README.md`、`src/studies/toji/study.js`
- `scripts/sound.test.mjs`、`src/studies/toji/interaction.js`（`OPEN_DURATION`）、`src/studies/toji/plate/three-renderer.js`（`uOpening`）
- `AGENTS.md` §3「音效來源」
