# 院子裡的聲音：誰、什麼時候、音高與出處

首頁環境音（ADR [0067](adr/0067-the-garden-is-heard-from-one-table.md)）的依據。哪一季哪一格有誰，正本是 `src/studies/toji/ambience.js` 的 `GARDEN`，這裡只記為什麼。2026-12-31 查；月份與時刻是本州的一般資料，沒有找到京都專屬的逐月紀錄。

參考：使用者 2026-12-31「參考時雨庄的環境音，自己也搞一套」。學的是做法（即時合成、分層、該靜就靜），聲音照這張圖自己選。

| 聲音 | 查到的 | 我們用的 | 沒有來源、自己定的 |
| :-- | :-- | :-- | :-- |
| 鶯（春，白天） | 2 月初～8 月下旬；開頭的長哨音約 2 kHz 或更低，整首約 0.6～4 kHz [1][2][3] | 哨音 1.45／1.7／1.95 kHz，後三音 2.1～4.5 kHz | 每音的長短、隔 9～22 秒一聲；來源沒寫時刻 |
| 油蟬（夏，上午到下午） | 京都 7～9 月 [4]；上午與 15 時到傍晚 [5]；「ジ」的主頻 5.7 kHz [6] | 5.7 kHz 的雜訊帶，每秒 12～15 下起伏 | 一次 11～17 秒；正午也有（來源只列上午與 15 時後） |
| 蜩（夏，清晨與黃昏） | 6 月下旬～9 月中旬，日出前與日落後的薄明 [7]；每秒 200～500 個脈衝 [8] | 約 4 kHz，每秒 270 個脈衝，越叫越慢 | 音高只查到不可靠的 2～5 kHz |
| 鈴蟲（夏夜） | 7 月下旬～9 月，4.2～4.6 kHz [9][10] | 4.25～4.5 kHz，每秒 44 下 | 每聲長短與間隔 |
| 青葉木菟（夏夜） | 5 月到的夏候鳥，京都御苑有繁殖 [11][12]；約 0.8～0.88 kHz [13] | 0.8～0.88 kHz，兩聲一組 | [13] 的文字抽出來是亂碼，數字沒有再核對 |
| 閻魔蟋蟀（秋夜） | 8～11 月 [14]；約 3.77 kHz，脈衝約 0.035 秒，長鳴最多 12 個脈衝再接短鳴 [15] | 照 [15] | 間隔 |
| 鉦叩（秋，黃昏到夜） | 8～12 月，住庭木，天涼後日夜都叫；6～7 kHz，「チン・チン・チン」[16][17] | 6.5～6.9 kHz | 每聲 0.52～0.66 秒；白天沒放 |
| 風與葉、融雪、落雪 | 沒有查數字 | 風先到樹林、0.9 秒後到窗前的楓；楓只在風夠強時響；雪天只剩低沉的風；中午與下午雪水才滴 | 全部 |

秋天的白天只有風與葉。燭不出聲。圖裡沒有的（雨、鹿威し、風鈴、鐘）不放。

## 出處

1. https://ja.wikipedia.org/wiki/ウグイス
2. https://birdsoftheworld.org/bow/ornith-notes/JN100254
3. https://xeno-canto.org/species/horornis-diphone
4. https://www.city.kyoto.lg.jp/templates/shingikai_kekka/cmsfiles/contents/0000289/289501/07siryo23.pdf （搜尋摘要，沒有讀原檔）
5. https://www.city.meguro.tokyo.jp/midori/kurashi/kankyou/semi.html （東京目黑區；搜尋摘要）
6. https://www.jstage.jst.go.jp/article/ast/46/2/46_e24.100/_article （東京 2024 年實測 large brown cicada；搜尋摘要）
7. https://ja.wikipedia.org/wiki/ヒグラシ
8. https://www.sciencedirect.com/science/article/abs/pii/0022191060900093
9. https://ja.wikipedia.org/wiki/スズムシ
10. http://syrinxmm.cocolog-nifty.com/syrinx/2010/10/post-7755.html
11. https://ja.wikipedia.org/wiki/アオバズク
12. https://www.env.go.jp/garden/kyotogyoen/1_intro/nature.html
13. https://www.chiba-muse.or.jp/NATURAL/cms/wp-content/uploads/2024/01/nhrsp_02_01oba.pdf
14. https://ja.wikipedia.org/wiki/エンマコオロギ
15. https://www.researchgate.net/publication/324126933_A_taxonomic_study_of_genus_Teleogryllus_from_East_Asia_Insect_Orthoptera_Gryllidae
16. https://ja.wikipedia.org/wiki/カネタタキ
17. http://syrinxmm.cocolog-nifty.com/syrinx/2022/11/post-e83a09.html
