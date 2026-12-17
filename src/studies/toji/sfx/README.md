# 文箱音效素材帳

本資料夾的音檔取自 **SFX Kit 1.0.0**（[wyzowl/sfx-kit](https://github.com/wyzowl/sfx-kit)，提交 `92780e7`），授權 **CC0 1.0**，不需署名。用全域 skill `sfx-kit` 的 `sfx-use` 轉成 OGG Vorbis（品質 4，取樣率、聲道、音量不變）。執行時只讀本資料夾，不讀音源庫。

哪個音在哪一刻播、怎麼對位，只寫在 `../sound.js` 的 `CUES`；本帳只記來源。新增、換掉或刪除音檔時同步改兩處，`scripts/sound.test.mjs` 檢查兩邊一致、資料夾裡沒有用不到的檔。

| id | kit 版本 | 來源 SHA-256（WAV） | 輸出檔名 | 用在 | 定案 |
| --- | --- | --- | --- | --- | --- |
| whoosh-slow-soft | 1.0.0 | 9eadf61f7476f2ca0a6d6acd95a7be26a2ac57ed6c0ea7e76473051a926a2baa | whoosh-slow-soft.ogg | 開蓋 | 使用者 2026-12-17 試聽選定 |
| impact-light-firm | 1.0.0 | 751a1ec3b67f4f11a90e410d0ada78c0f0e64859fb06352994181abe737725c5 | impact-light-firm.ogg | 合蓋落定 | 使用者 2026-12-17 試聽選定 |
| data-tick | 1.0.0 | a60916f54e990d5c67be412e5791e889f6b82d96dcf9a9b8d6e91f20b01517ab | data-tick.ogg | 換函拖過切換門檻 | 使用者 2026-12-17 試聽選定 |
