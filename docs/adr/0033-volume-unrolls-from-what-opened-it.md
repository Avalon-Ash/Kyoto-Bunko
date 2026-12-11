# 0033 卷從開啟它的捲軸或標籤展開

狀態：採用
日期：2026-12-12

## 背景

開蓋後，文箱先退場，區卷再淡入。中間那卷在投影中已有可用的螢幕位置。御秘帖索引與卡片標籤也有可量測的位置，三個入口共用 ADR 0032 的卷面。

## 決定

- 文箱控制器以 `onOpenVolume(ward, roll)` 回傳行政區與中間卷的螢幕軸線及半厚度。沒有即時投影、渲染失敗或啟用減少動態時，`roll` 為 `null`。控制器維持 ADR 0008 的分工，由 React 接手導覽。
- `src/lib/unroll.ts` 定義起點四邊形、展卷關鍵幀與時間。捲軸用投影，標籤用按鈕矩形。開啟者把起點寫進模組內一格，卷在 layout effect 讀取並清空。
- 卷先轉成等厚的水平紙帶，再上下展開。外框、兩軸與文字使用同一展卷時間，分別播放 `clip-path`、`transform`、`opacity`。
- 展卷期間，首頁保持掛載於卷下方並設為 `inert`。卷的入場動畫結束才卸下首頁。歸來時掛上新首頁，沿用既有的焦點回位。
- 無可用起點或裁切時，新掛載的卷淡入。同一卷面歸回上一範圍時沿用靜態切換。減少動態或沒有 Web Animations 時直接顯示。

## 放棄的做法

- 固定延遲首頁退場。延遲與卷的播放狀態各自運作，暫停或取消時可能先失去底圖。
- 全站自訂 spring、以版面動畫追蹤來源。ADR 0008 記錄版面動畫在手機降速量測中的長幀成本，展卷沿用合成器可處理的屬性。

## 後果

- 展卷與瀏覽器動畫完結同步。沒有動態的路徑在同一次提交內卸下首頁。
- 首頁保留原來的索引捲動位置或開蓋畫布，展卷後釋放畫布資源。返回的卷面重用原有範圍和焦點規則。
- Node 測試檢查起點只消費一次、等厚紙帶與兩軸的關鍵幀同步。

## 證據

- `docs/adr/0008-bunko-controller-decoupling-and-zoom.md`、`docs/adr/0032-one-volume-surface-one-scope-predicate.md`
- `docs/plans/2026-12-12-volume-art.md` §1、§3–4
- `src/studies/toji/study.js`、`src/components/BunkoEntrance.tsx`、`src/App.tsx`、`src/components/DetailView.tsx`
- `src/lib/unroll.ts`、`src/lib/unroll.test.ts`
