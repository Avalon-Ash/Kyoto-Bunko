# 0031 金閣鳳凰由 Forma 原稿離線產生盤面網格

狀態：已取代（由 0035）
日期：2026-12-05

## 背景

北區的鳳凰以平面輪廓擠出頭頸。前一輪改了兩次輪廓位置，斜視時喙仍與翼重疊。實物有獨立的腳、胸頸和向上翻起的尾羽，需要從不同方向控制厚度。

## 決定

鳳凰的形體與各件使用的材質名稱寫在 `.forma` 原稿。以 Forma 0.4.2 在本機逐件輸出 OBJ，再由建置腳本轉換成帶索引、法線與投影輪廓的 JS 資料。
網頁匯入產物，沿用盤面的材質表、部件網格與屋頂動作。重建指令為 `node scripts/build-plate-models.mjs`，可用第一個參數指定 Forma CLI。

## 放棄的做法

繼續調整平面填色無法控制側壁遮擋。執行期載入外部模型則需要另外安排非同步讀取。

## 後果

原稿修改後須重建並一起提交產物。使用相同版本的 Forma 可用檔案雜湊檢查重建結果。沿用既有網格的場景可直接取得幾何，放置位置仍由北區構圖持有。

## 證據

- `docs/agent-runs/2026-12-04-b10-astra-s3.md`
- `src/studies/toji/plate/models/phoenix.forma`、`scripts/build-plate-models.mjs`
- `src/studies/toji/plate/creature-mesh.js`、`src/studies/toji/plate/kita.js`
