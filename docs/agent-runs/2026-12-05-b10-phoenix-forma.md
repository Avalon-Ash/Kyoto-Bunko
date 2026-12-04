# B10 §3 金閣鳳凰建模

工作樹 `C:\Git\_wt_kyoto_phoenix`，分支 `claude/b10-phoenix-1205`，base `8c06f28`。請求 GPT-6.2 Astra medium，實際設定未經工具確認。

## 交付

- `src/studies/toji/plate/models/phoenix.forma` 有方台座、兩腳、連續放樣的胸頸與側頭、切金冠與喙、漆眼、兩翼及四條翹尾。執行 `node scripts/build-plate-models.mjs` 得到 24 件、**1,932 個網頁三角形**；資料在同目錄的 `phoenix-mesh.js`。
- `creature-mesh.js` 的 `meshPhoenix` 依產物建立既有格式的部件。`vocab.js` 的 `phoenix()` 改用每件的投影輪廓做拾取與範圍，刪掉舊浮雕的填色及線條。北區呼叫、材質列與載入流程沿用原設定。
- 架構草案為 `docs/adr/0031-plate-models-generated-from-forma.md`，已加入索引。`npm.cmd run adr:check` 退出 0，共 31 份。

## 看圖

[原尺寸日夜與近景三欄對照](../../.shots/phoenix/final/compare-all.png)（左舊、中新、右實物）。基準在 `.shots/phoenix/before/`；第一版在 `after/`，短尾埋在翼後；保留版在 `final/`，每份均有 `kita-day.png`、`kita-night.png`、`kita-day-z22.png`。看過 `ref/` 的特寫、正面與全景，以及 [Forma 四視圖](../../.shots/phoenix/final/forma.png)。

1 倍日夜均看得到台座上的站鳥和向上勾的尾羽。2.2 倍的頭朝右，喙離開翼面，兩腳間有空隙；翼呈側視薄片。冠只剩幾個亮點，漆眼在盤面近景難以辨識，視覺驗收部分完成。

```powershell
$env:PLATE_CLOCK='60000'
$env:PLATE_CENTER='1'
node --import ./.shots/phoenix/before/no-cache.mjs scripts/plate-shot.mjs .shots/phoenix/final kita-day:kita:day-still:1440x900:1:.4,.28 kita-night:kita:night-still:1440x900:1:.4,.28 kita-day-z22:kita:day-still:1440x900:2.2:.499,.35
node .shots/phoenix/final/compare-all.mjs
node C:/Git/_ext/forma-3d/bin/forma.mjs eval --strict --render .shots/phoenix/final/forma.png src/studies/toji/plate/models/phoenix.forma
```

前兩輪近景焦點為 `.4,.28`。並排圖裁取各自的同一處屋脊，保留各倍數的原像素。合併預覽的布林運算另外切面，CLI 回報 `WT=ok NM=0`。

## 檢查與阻礙

- `node scripts/plate-parts-hash.mjs --check` 基準為 `identical: 11/11 wards`（0）；成品為 `CHANGED: W_KITA`（1）。基準檔未寫入。
- 重跑 `node scripts/build-plate-models.mjs`，前後 `Get-FileHash src/studies/toji/plate/models/phoenix-mesh.js` 的 SHA-256 均為 `CE74E06AC83FAA30A737F162E34B381FBE9B746A651DCFAE51559B00748E8868`。`node --test --test-name-pattern='R2: fox, phoenix' scripts/plate.test.mjs` 通過 1 項。
- `node .shots/phoenix/final/ridge.mjs`：台座底邊 z = −168，同寬度內脊瓦 z 最小 −168.081，接合重疊上限 0.081，小於探針門檻 0.25。屋頂與鳥同由 `kinkaku-wall-2` 帶動。標準探針略過同組配對。
- `node --import ./.shots/phoenix/before/no-cache.mjs scripts/plate-clip.mjs .shots/phoenix/clip.json` 退出 0，11 區齊全，輸出 `findings 0  deepest 0  (ground 0, pairs 0, depth > 0.25)`。較早一次共用分頁切換時只錄到九區，最後獨立跑完。
- 共用 Chrome 首次載入 `static-plate.js` 報 `ERR_CACHE_READ_FAILURE`。重拍時透過上列 preload 在該 CDP 連線停用網路快取。全套矩陣、測試、build 與降級圖依派工由主席整合。

## 回退

審閱 `git diff 8c06f28 -- src/studies/toji/plate/creature-mesh.js src/studies/toji/plate/vocab.js docs/adr/README.md`，還原本輪三個檔的差異。移除本輪新增的兩個模型檔、建置腳本、0031 草稿與本報告即可。未 commit 或 push。
