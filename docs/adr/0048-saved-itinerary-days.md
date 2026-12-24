# 0048 栞可以分天：分天只另存切點，版本號不變

狀態：採用
日期：2026-12-24

## 背景

GitHub issue 2 的實玩回報說栞缺距離與分天；使用者 2026-12-24 選定做分天，距離交給 Google 地圖（673 處裡只有約 150 處有查證過的位置）。ADR 0038 的儲存格式是一條 ID 清單，分不出天。

## 決定

- 本份修訂 ADR 0038 決定第一點的「只存景點 ID 與順序」：另存分天的切點。版本號 `SAVED_STORAGE_VERSION = 1`、鍵名與 `ids` 不變。
- 格式是 `{ version: 1, ids: string[], dayStarts?: number[] }`。`ids` 是全部收藏的攤平順序；`dayStarts` 記第二天起每一天從 `ids` 的第幾個位置開始，相鄰相等或等於 `ids.length` 表示空的一天；只有一天時不寫。
- 不升版本號：只認版本 1 的舊程式（回退，或還開著的舊分頁）仍讀得到整份清單，不會當成空清單再覆蓋掉。
- 讀取時先照切點切天、再逐天濾掉重複、不存在或退役的 ID。切點不是陣列、不是整數、超出範圍或往回遞減時整組忽略，全部算第一天。
- 編輯（收藏、移動、加天、移除分隔、移動分隔）都是 `src/lib/saved-spots.ts` 的純函式，沒改到東西就回傳原陣列；engine 只經 `editSaved` 套用，`savedIds` 是攤平後的導出值。
- 新收藏的地點排進最後一天；卡片「上移、下移」走到當天邊界就換到相鄰那天；整份清空回到一天。
- 每一天各組一條路線，仍只經 `buildGoogleMapsRoute`，站數上限與提示以天計。分天不寫進網址。

## 放棄的做法

- 升版本號、改存 `days: string[][]`：舊程式會把它當成空清單，再收藏一次就覆蓋原清單。
- 每張卡片加「從這裡分天」：只排一天的人每張卡都多一個控制項。
- 把分天入口放在卷首路線列：手機 375 寬會多出一列；入口放在清單尾，新的一天就出現在那裡。
- 自己顯示距離或時間：位置資料不足，算不出可靠的數字。

## 後果

- 清單被舊版程式重寫後分天會消失，站與順序都還在。
- `ids` 的順序與 `dayStarts` 的位置一起寫入，只由 `serializeSavedSpots` 產生。
- `src/lib/saved-spots.test.ts` 守住舊版讀得到整份清單、分天讀回、壞切點與濾掉 ID 的情況、每天路線只含當天的站。

## 證據

- `src/lib/saved-spots.ts`、`src/lib/saved-spots.test.ts`
- `src/hooks/useKyotoEngine.ts`、`src/components/DetailView.tsx`
- `docs/adr/0038-saved-itinerary-local-scope-and-route-url.md`
