# 0061 首頁先放載入頁，第一個畫面到齊才開

狀態：採用
日期：2026-12-28

## 背景

第一次打開時，頁面先用靜態圖墊著（0018），介面、字、房間、盒子各自到、各自換上，Google 字型的樣式表（解開 829 KB）又擋住第一個畫面。使用者的 iPhone（加到主畫面當 App）第一次打開 7 秒多，含下載。使用者 2026-12-28 說：「不用刻意去壓。正確做法應該是做一個loading頁東西都到才開頁面吧。這樣可進可退～你優化得好就秒開，網路不好也可以當緩衝」。

## 決定

- **載入頁寫在 `index.html` 裡**：樣式、標題的四個字（子集字檔）、印章圖都內嵌，不等任何檔。字型樣式表先標成 `media="print"`，到了才生效；`vite.config.ts` 的 `sheetsAfterOpening()` 把網站自己的樣式檔排到載入頁之後，載入頁先畫，主程式仍然等樣式到齊才跑。
- **「到齊」只在 `src/lib/opening.ts` 判斷**：`openWith()` 說這次要等哪幾項，各部分到了呼叫 `arrived()`。首頁等四項：字、房間的圖、畫盒子的程式、盒子（含它映的全景圖）。直接打開某一卷只等字。新的東西要列入等待，就加一個 `Part`，不在別處另外判斷。
- **失敗也算到了**：圖、字型、盒子程式載不到時照原本的備援（0010 的靜態圖、系統字），回報到了。各部分自己回報：`backdrop.js` 的 `settled()`、`room-probe.js` 的 `settled()`、`renderer.js` 的 `arrived()`。
- **最多等 20 秒**（`index.html` 的 `data-longest-wait`，只有這一份），之後用手上有的先開，沒到的照 0018 的方式補上。主程式 20 秒還沒來或載不到，載入頁說明並給「重新整理」。
- 載入頁的顏色由 `vite.config.ts` 從 `theme.css` 寫進去。0.8 秒內開好就只看到底色，不閃記號。進度線畫的是到了幾項。開之前 `#root` 是 `inert`；夜裡的燭在開頁那一刻才點。卷裡卡片的字開頁後才抓。
- 修訂 0018 的「期間顯示降級圖」：第一次打開的那一段改看載入頁。換區、換季、逾時先開、跑不動 three.js 時的靜態圖照舊。

## 放棄的做法

- 先縮短下載或換 WebGPU：使用者說不用刻意壓；手機不用 D3D 編譯器，拖動也順。
- 只等盒子編好：字與房間仍會在眼前換一次。
- 等到全部來、不設上限：某個網站不回應時（例如字型），整頁就打不開。

## 後果

- 著色器快取是空的 Windows 桌機第一次約 11 秒才開，以前這段看得到靜態圖、也能先按；第二次起約 0.5 秒。
- 字型網站不回應（不是連不上）時每次都等滿 20 秒。
- 網路約 1.6 Mbps 以下時，20 秒到了盒子還沒好，先看到靜態圖；約 0.4 Mbps 時房間的圖也還沒到。
- 超過 0.8 秒時，報讀器會聽到「載入中」與「載入完成」（`#opening-said`）；沒有用真的報讀器試過。
- 換標題要重取 `src/opening/title.woff2`（四個字的子集），`scripts/opening.test.mjs` 會擋。
- 拍圖與煙霧測試要等載入頁離開（`scripts/lib/plate-env.mjs` 的 `PAGE_OPEN`）。
- Safari 與手機實機沒有驗過。

## 證據

- `docs/plans/2026-12-28-loading-page.md`「結果」（各種網路的秒數）
- `index.html`、`src/lib/opening.ts`、`vite.config.ts`、`src/App.tsx`、`src/components/CardFontWarmup.tsx`
- `scripts/opening.test.mjs`、`scripts/backdrop-room.test.mjs`、`scripts/bunko-integration.test.mjs`
- `docs/adr/0018-plate-precompile-with-still-placeholder.md`、`docs/adr/0010-makie-plate-threejs-and-static-fallback.md`
