<div align="center">

# Kyoto Bunko 京洛文庫

**以漆器文箱收納的京都導覽：十一區、十一函、710 處。**

[English](README.md) · 繁體中文 · [日本語](README.ja.md)

[**開啟網站 →**](https://avalon-ash.github.io/Kyoto-Bunko/)

<img src="docs/images/home-night.webp" alt="月光下的左京區文箱：銀閣、銀沙灘與向月台的蒔繪浮雕" width="100%">

</div>

京洛文庫把京都的觀光索引做成一櫃漆器文箱。京都市十一個行政區各有一函，蓋面是該區名所的蒔繪浮雕，以 three.js（WebGL2）即時繪製；無法執行的裝置顯示盒面靜態圖。撫過盒面，金粉隨光流轉；左右拖動，換下一函；開蓋，就是這一區的名所之卷。

介面提供繁體中文與日文。

## 三種檢索

| | |
|---|---|
| **京洛文庫** | 一區一函。開蓋讀卷：依類型、標籤篩選，以卡片或地圖瀏覽。點卡片上的標籤，就能看全京都同一主題的景點。 |
| **御秘帖** | 用名稱找地點，或依主題跨區尋訪：抹茶、拉麵、世界遺產、紅葉、隱密老舖、ACG 聖地巡禮。 |
| **歲時記** | 一年的祭典與季節活動，按月瀏覽；點場地就翻開那張卡。 |

每個景點都能一鍵開啟 Google Maps。

<table>
<tr>
<td width="50%"><img src="docs/images/lid.webp" alt="掀開蓋子，函內收著三軸卷"></td>
<td width="50%"><img src="docs/images/home-day.webp" alt="暖日主題：北區文箱，金閣倒映鏡湖池"></td>
</tr>
<tr>
<td>開蓋</td>
<td>暖日主題・北區金閣</td>
</tr>
<tr>
<td><img src="docs/images/volume.webp" alt="左京區名所卡片，上方是類型分頁與標籤"></td>
<td><img src="docs/images/volume-map.webp" alt="左京區名所地圖，金線描出區界"></td>
</tr>
<tr>
<td>區卷：類型 → 標籤 → 卡片</td>
<td>同一批名所的地圖</td>
</tr>
</table>

<p align="center">
<img src="docs/images/mobile-home.webp" alt="手機上的左京區文箱" width="30%">
&nbsp;
<img src="docs/images/mobile-volume.webp" alt="手機上的左京區名所" width="30%">
</p>

## 特色

- **十一函蒔繪。** 每一函的構圖都是人工編排：立起的大形是由生成高度與法線圖烘成的浮雕件，細節用平嵌的切金、切銀與青貝表現。光跟著手指或滑鼠走，部品隨光立起。蓋面依京都當天的季節變化，也可以在盒子旁自己選春夏秋冬。
- **月光／暖日兩種主題**、語系切換；減少動態時部品全部躺平，光仍跟手。
- **710 處名所**，分七類：交通要津、寺社名所、商肆茶寮、近代設施、山水風雅、口福食處、幻夢繪草子（ACG）。食處新增或修改時以 Tabelog 查核。
- **手機優先。** 單指撫光、左右滑動換函、雙指放大，也能全程用鍵盤（方向鍵、Enter、`+`／`−`）。

## 本機執行

```bash
npm install
npm run dev        # http://127.0.0.1:3000
```

CI 每次部署前跑的檢查：

```bash
npm run lint && npx --no-install tsx validate_data.js --strict && npm test && npm run build
```

技術：React 19、Vite、TypeScript、Tailwind CSS 4、Leaflet、three.js。

## 參與開發

- [開發文件](docs/DEVELOPMENT.md)：架構、資料 schema、標籤登記與資料錄入規範
- [目前狀態與交接](docs/HANDOFF.md)
- [代理執行合約](AGENTS.md)

## 致謝

行政區界與地圖圖磚 © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors（ODbL 1.0）。字體：Shippori Mincho B1、Noto Serif TC、Noto Serif JP（Google Fonts）。

文箱是寫意的蒔繪構圖，不是精確的建築復原或導航圖。
