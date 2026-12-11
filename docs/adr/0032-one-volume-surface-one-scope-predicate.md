# 0032 景點列表只有一個畫面、範圍判斷只有一處

狀態：採用
日期：2026-12-12

## 背景

景點列表現在有兩套畫面：區的卷（`src/components/DetailView.tsx`）與御秘帖點標籤後的首頁蓋板（`src/components/HomeView.tsx` 的 `catalog-overlay`）。「景點在不在範圍內」的判斷在 `src/hooks/useKyotoEngine.ts` 寫了三次（`mode === 'area' ? areaId : wardId`），全京都依標籤看又是另一條路徑。使用者 2026-12-12 指出名所目録、御秘帖是同一份景點的不同顆粒度，名所目録拿掉、御秘帖（全京都依標籤）保留（`docs/plans/2026-12-12-volume-ia.md` §1）。

## 決定

- 範圍只有兩種：一個區（ward）或全京都的一個標籤（tag）。判斷寫在 `src/lib/spot-scope.ts` 一處（`inScope`），篩選、類型計數、範圍內標籤都讀它；engine 不再自己判斷。
- 所有景點列表都用 `DetailView` 一個畫面；御秘帖的結果與卡片標籤點開的結果都是「標籤範圍的卷」，不另設蓋板。
- 卷的範圍放在 engine 一格狀態（ward 或 tag），卷裡選的類型與標籤只管篩選；「歸、」回到進入點，不做多層堆疊（`docs/plans/2026-12-12-volume-ia.md` §3）。

## 放棄的做法

- 標籤範圍繼續用首頁蓋板、和卷各自一套列表：兩套畫面、兩條篩選路徑，正是這次要拆的重複。
- 保留地區（area）範圍：名所目録拿掉後沒有入口，留著只增加分支。
- 首頁四入口等大並列：使用者否決，文箱是主體（issue #1 留言 2026-12-12）。

## 後果

- `src/lib/nav-modes.ts` 少了 `area`；`WARD_BY_AREA` 少一個呼叫者，`src/data/areas.ts` 不動。
- 新增範圍種類時只改 `spot-scope.ts` 與它的測試。
- `ClusterMap` 的區界只在 ward 範圍畫。

## 證據

- `docs/plans/2026-12-12-volume-ia.md`
- `src/hooks/useKyotoEngine.ts`（改前三處範圍判斷）
- `src/components/HomeView.tsx`（改前的 `catalog-overlay`）
- `docs/adr/0008-bunko-controller-decoupling-and-zoom.md`（開蓋直接進入 `DetailView`）
