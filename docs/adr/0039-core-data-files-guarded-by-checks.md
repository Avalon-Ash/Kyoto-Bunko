# 0039 核心資料檔由檢查把關，鍵值異動才問使用者

狀態：採用
日期：2026-12-22
取代：0003

## 背景

0003 把六個核心資料檔列為代理人禁改，防的是鍵值改動讓下游靜默失效。現在有型別檢查、`validate_data.js` 與測試會擋；凍結反而讓檔頭的過期說明改不了，例如 `src/data/areas.ts` 仍寫著 0032 已拿掉的雙軌檢索模式。使用者 2026-12-22 同意改寫。

## 決定

- 六個檔不變：`src/data/tags.ts`、`src/data/types.ts`、`src/data/areas.ts`、`src/data/wards.ts`、`src/data/index.ts`、`src/types.ts`。
- 代理人可以改註解、顯示文字、排序與不影響鍵值的程式；交件前 `npx --no-install tsx validate_data.js --strict`、`npm run lint`、`npm test` 都要過。
- 新增、刪除或改名任何標籤、類型、地區、行政區鍵值，或型別欄位，仍要先問使用者（0002 的標籤白名單不變）。
- 沿用 0003 的 `municipalityId`：省略表示京都市，周邊市域登記在 `src/data/municipalities.ts`。

## 放棄的做法

- 維持全面禁改：過期說明與排序這類小事也要停下來問。
- 完全開放：檢查擋得住不一致，擋不住「一致但不該有」的新標籤或新分類。

## 後果

- 修註解與排序不再需要另外授權。
- 檢查通過不代表分類合理，鍵值異動的判斷仍在使用者。

## 證據

- `AGENTS.md`（§2）、`docs/DEVELOPMENT.md`（資料錄入規範 §1）
- `validate_data.js`、`src/types.ts`、`src/data/areas.ts`
- `docs/adr/0002-spot-id-and-tag-registry.md`、`docs/adr/0003-protected-metadata-files.md`、`docs/adr/0032-one-volume-surface-one-scope-predicate.md`
