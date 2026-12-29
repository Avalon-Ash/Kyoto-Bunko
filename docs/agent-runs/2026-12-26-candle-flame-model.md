# 燭火的物理模型（2026-12-26，Gemini 4 Neon high 寫的，2026-12-29 上網核對過，見下一節）

## 核對結果（2026-12-29，上網查，原文讀不到的標二手）

會進房間圖的光的數字都不必改：室內有多亮由 `ROOM.candle.lid`、顏色由 `ROOM.candle.color` 決定，不讀這張表的燭光。

- **相符**：石蠟 0.105 g/min、77 W、42 mm、輻射分數 17%（二手，Hamins 2005 的 NIST 檔案回 503）；E(m) .26 等於折射率 1.57 − .56i 代入的 .260；煤煙波長指數 1.39／.95（二手）；燭火色溫常列 1850～2000 K。燃燒熱另有 43.6 kJ/g 的版本（Sunderland 2011 表 1）。
- **和蝋燭仍是估計**：光度沒有燭光值，只有[松井本和蝋燭工房的照度](https://www.matsuirousoku.com/luminosity/)，換算 5 匁約 1.1～2.4 cd，和 2.0 同量級；燃燒速率由[燃燒時間](https://www.kyorousoku.jp/time/)推算 .19～.21 g/min，和 .18 相近；高度與寬度查不到，照石蠟粗芯類推，發光寬可能偏寬 1.2～1.5 倍，芯不同，不據此改。
- **出處掛錯**：下表把 Sunderland 2011 列為溫度與煤煙量的「確定」出處，那篇沒有量溫度，也沒有明確模擬煤煙；峰值 5.5 ppm 查不到。「1 cd 標準燭」掛 BIPM 沒有查證。
- **晃動不完整**：[旭、明石 2009](https://www.jstage.jst.go.jp/article/ieijac/42/0/42_0_30/_article/-char/ja/)量六支和蝋燭，無風暗室裡除了 1/f 的慢晃，約 10 Hz 處火焰會像彈簧一樣大幅伸縮。`flame-sim.py` 用 `BURNS` 壓掉振盪，理由（單支不振盪）只對石蠟成立。

交辦：[2026-12-26-candle-flame-brief.md](2026-12-26-candle-flame-brief.md)。以下是回覆原文（程式另存）。

# 燭火發光物理模型與資料產生器

## 1. 物理模型

### 1.1 火焰面形狀與高度
靜止空氣中的燭火屬於低雷諾數（$\mathrm{Re}\sim 10^1\text{–}10^2$）的**浮力層流擴散火焰**，燃燒速率由氧氣與燃料蒸氣的分子擴散控制，而非亂流混合。本模型採用 **Burke–Schumann（1928）** 擴散火焰面框架，並以 **Roper（1977）** 圓形層流擴散火焰高度關係定火焰高度：

$$H_{\text{Roper}} = \frac{Q_0}{4\pi D_0 \ln(1 + 1/S)}\left(\frac{T_0}{T_f}\right)^{0.67}$$

其中 $Q_0$ 為折算至環境溫壓（$T_0 = 298.15\,\text{K}$）的燃料蒸氣體積流率，$S$ 為化學計量空氣／燃料莫耳比，$D_0$ 為有效擴散係數，$T_f \approx 1500\,\text{K}$ 為特徵溫度。

- **為何適用**：Roper 計入了高溫膨脹與浮力加速下的連續方程，證明軸對稱圓形火焰高度幾乎不依賴浮力加速度，主要決定於總燃料流量與化學計量比，正好符合燭火尺度。
- **何處不適用**：（1）Roper 假設燃料自平面圓口噴出，但蠟燭燃料自圓柱燈芯側面與頂端蒸發（Sunderland et al., 2011），故總高度須加上有效燈芯偏移 $h_{\text{base}}$，即 $H = H_{\text{Roper}} + h_{\text{base}}$；（2）無限快化學反應假設給不出有限厚度的反應區、煤煙生成／氧化動力學與底部熄火間隙，因此僅用 Roper 定 $H$ 與軸對稱淚滴輪廓 $r_f(\zeta) \propto \zeta^{0.45}(1-\zeta)^{1.15}$（$\zeta = z/H$），再以半解析場填入四個物理區域。

### 1.2 燭火四區結構、溫度與煤煙場
1. **暗區（Dark zone）**：包圍燈芯並向上延伸至約 $z \approx 0.35 H$，為缺氧燃料蒸氣與熱裂解區。溫度自燈芯表面約 $750\,\text{K}$ 升至 $1300\,\text{K}$，煤煙尚未大量成核（$f_v \approx 0$），幾乎不發光。
2. **底部藍邊（Blue veil）**：位於反應面底部與下緣（$\zeta \approx 0.02\text{–}0.35$、$r \approx r_f(z)$），空氣由下方捲入並與蠟蒸氣直接反應，煤煙尚未形成，發光來自激發態自由基 $\text{CH}^*$（$431\,\text{nm}$）與 $\text{C}_2^*$ Swan 帶（$470, 516\,\text{nm}$）的化學發光。
3. **發光煤煙區（Luminous zone）**：位在反應面內側（$r \lesssim 0.80\,r_f$）。下中段呈環狀（中空殼），往上隨熱傳導與熱泳向中心軸匯合。煤煙層溫度約 $1450\text{–}1720\,\text{K}$，峰值體積分率 $f_v \approx 5.5\,\text{ppm}$（石蠟）；外緣化學計量反應面峰值溫度約 $1980\,\text{K}$。
4. **頂端氧化收尖（Tip burnout）**：$\zeta \approx 0.75 \to 1.0$ 隨氧氣擴散抵達軸心，煤煙完全氧化（$f_v \to 0$），火焰收束為尖頂而不冒黑煙。

發光計算嚴格走輻射傳輸：煤煙光譜吸收係數採瑞利小粒子極限結合 Hottel–Broughton（1932）色散律，

$$\kappa_\lambda(r,z) = \frac{6\pi E(m)}{\lambda_0} f_v(r,z) \left(\frac{\lambda_0}{\lambda}\right)^{\alpha(\lambda)}$$

其中 $\lambda_0 = 550\,\text{nm}$、$E(m)=0.26$，可見光（$\lambda \le 800\,\text{nm}$）取 $\alpha = 1.39$，紅外（$\lambda > 800\,\text{nm}$）連續銜接 $\alpha = 0.95$。依 Kirchhoff 定律，單位體積光譜發射係數為 $j_\lambda = \kappa_\lambda B_\lambda(T) + j_{\lambda,\text{chem}}$，再與 CIE 1931 觀察者（Wyman et al., 2013 多高斯近似）積分並轉換至線性 Rec.709 RGB（單位 $\text{W}\cdot\text{m}^{-3}\cdot\text{sr}^{-1}$）。

### 1.3 總量對照（標準石蠟蠟燭）
實測基準取自 Hamins, Bundy & Dillon（2005）對直徑 $21\,\text{mm}$ 標準石蠟蠟燭的量測與 SI 燭光基準：放熱量 $\dot{Q} \approx 77 \pm 9\,\text{W}$（燃燒速率 $0.105\,\text{g/min}$、有效燃燒熱 $43.8\,\text{kJ/g}$）、輻射分數 $\chi_r \approx 0.17$（總輻射功率約 $13.1\,\text{W}$）、火焰高度 $42 \pm 1\,\text{mm}$、最大火焰直徑約 $10\text{–}12\,\text{mm}$、水平發光強度約 $1.0\,\text{cd}$、總光通量約 $12.6\,\text{lm}$。

### 1.4 和蝋燭與石蠟蠟燭的差異
- **有把握**：（1）原料為植物性木蝋（主成分棕櫚酸甘油酯等三酸甘油酯，含氧，燃燒熱約 $38\text{–}39\,\text{kJ/g}$，低於石蠟 $43.8\,\text{kJ/g}$）；（2）燈芯由和紙捲燈芯草髓製成，粗且中空（常見直徑 $3\text{–}5\,\text{mm}$，遠粗於西洋編織棉芯的 $1.5\text{–}2\,\text{mm}$），毛細抽吸強、蠟液供給快，火焰明顯更高更寬，且燃燒中不會自彎燒盡而需剪芯；（3）單支洋蠟燭在靜止空氣裡幾乎不晃（多支並列才因氧氣消耗與浮力耦合產生 $\sim 10\,\text{Hz}$ 振盪，Kitahata et al., 2009），而和蝋燭即使單支在無風環境仍有明顯緩慢的低頻搖曳（相關時間數秒級），源於中空粗芯的抽吸脈動與較大浮力羽流不穩定性。
- **沒把握（屬估計）**：未找到對和蝋燭進行 LII／光消光斷層的權威實測，故中等號數（約 3–5 號）和蝋燭的精確燃燒速率（估 $0.18\,\text{g/min}$）、峰值 $f_v$（因含氧酯類產煙傾向略低，估 $4.6\,\text{ppm}$）、輻射分數（估 $0.20$）與水平燭光（估 $2.0\,\text{cd}$）皆標為估計。

---

## 2. 數值來源與把握表

| 數值 | 用在哪 | 來源（作者、年份、題名） | 把握 |
| :--- | :--- | :--- | :--- |
| $h, c, k_B, K_m = 683\,\text{lm/W}$ | 普朗克光譜與光度轉換 | BIPM (2019), *The International System of Units (SI)*, 9th ed. | 確定 |
| 圓形擴散火焰高度公式、指數 $0.67$ | Roper 火焰高度計算 | Roper, F. G. (1977), *The Prediction of Laminar Jet Diffusion Flame Sizes: Part I. Theoretical Model*, Combust. Flame 29, 219–226 | 確定 |
| 無限快擴散火焰面框架 | 反應面輪廓基礎 | Burke, S. P. & Schumann, T. E. W. (1928), *Diffusion Flames*, Ind. Eng. Chem. 20(10), 998–1004 | 確定 |
| $0.105\,\text{g/min}$、$43.8\,\text{kJ/g}$、$77\pm 9\,\text{W}$、$H=42\pm 1\,\text{mm}$、$\chi_r\approx 0.17$ | 石蠟基準與自我檢查目標（總輻射 $13.1\,\text{W}$） | Hamins, A., Bundy, M. & Dillon, S. E. (2005), *Characterization of Candle Flames*, J. Fire Prot. Eng. 15(4), 265–285 | 確定 |
| $\alpha_{\text{vis}} = 1.39$、$\alpha_{\text{IR}} = 0.95$ | 煤煙光譜吸收波長指數 | Hottel, H. C. & Broughton, F. P. (1932), *Determination of True Temperature and Total Radiation from Luminous Gas Flames*, Ind. Eng. Chem. Anal. Ed. 4(2), 166–175 | 確定 |
| $E(m) = 0.26$（$550\,\text{nm}$ 附近） | 瑞利煤煙吸收係數 $\kappa_0$ | Krishnan et al. (2000)／Snelling et al. (2004)（確切卷頁記不清，需查證；$0.26$ 為可見光 LII 常用基準） | 記憶中、需查證 |
| CIE 1931 多高斯係數（7 個不對稱高斯） | 光譜轉 CIE XYZ | Wyman, C., Sloan, P.-P. & Shirley, P. (2013), *Simple Analytic Approximations to the CIE XYZ Color Matching Functions*, JCGT 2(2), 1–11 | 確定 |
| CIE XYZ $\to$ 線性 Rec.709 (D65) 矩陣 | XYZ 轉線性 RGB | IEC 61966-2-1 (1999) / ITU-R BT.709 | 確定 |
| $\text{CH}^*$ $431\,\text{nm}$、$\text{C}_2^*$ $470, 516\,\text{nm}$ | 火根藍邊發射譜線 | Gaydon, A. G. (1974), *The Spectroscopy of Flames* | 確定 |
| 水平發光強度 $\approx 1.0\,\text{cd}$、光通量 $\approx 12.6\,\text{lm}$ | 石蠟光度自我檢查目標 | BIPM SI 燭光歷史實物基準（$4\pi\,\text{sr}\times 1\,\text{cd}$） | 確定 |
| 峰值 $T \approx 1950\text{–}2050\,\text{K}$、煤煙區 $1400\text{–}1750\,\text{K}$、$f_v \sim 1\text{–}10\,\text{ppm}$ | 溫度與煤煙場範圍（石蠟取 $5.5\,\text{ppm}$） | Hamins et al. (2005)；Sunderland et al. (2011), *Analysis and measurement of candle flame shapes*, Proc. Combust. Inst. 33 | 確定（範圍）／估計（定點值） |
| 石蠟火焰寬 $10\text{–}12\,\text{mm}$、燈芯高 $8\,\text{mm}$／徑 $1.5\,\text{mm}$ | 幾何尺寸參數 | 常見 21 mm 石蠟蠟燭幾何（Sunderland et al. 2011 燈芯範圍 $1\text{–}9\,\text{mm}$） | 記憶中、需查證 |
| 化學發光功率比 $4\times 10^{-5}\dot{Q}$ | 藍邊絕對亮度定量 | 依烴類火焰化學發光量級（$10^{-5}\text{–}10^{-4}$）與視覺對比推估 | 估計 |
| 多支洋蠟燭 $\sim 10\,\text{Hz}$ 振盪 | 晃動機制對照 | Kitahata, H. et al. (2009), *Oscillation and Synchronization in the Combustion of Candles*, J. Phys. Chem. A 113 | 確定 |
| 和蝋燭無風相關時間數秒級晃動 | 和蝋燭晃動特性 | 照明學會／大同大・名大相關發表（確切年份與題名記不清，需查證） | 記憶中、需查證 |
| 和蝋燭 $0.18\,\text{g/min}$、$38.5\,\text{kJ/g}$、芯徑 $4\,\text{mm}$／高 $12\,\text{mm}$、$H\approx 60\,\text{mm}$、$f_v=4.6\,\text{ppm}$、目標 $2.0\,\text{cd}/25\,\text{lm}/23\,\text{W}$ | `WAROSOKU` 參數與自檢目標 | 依棕櫚酸甘油酯 $\text{C}_{51}\text{H}_{98}\text{O}_6$ 性質與中等號數和蝋燭構造推估 | 估計 |

---

## 3. 完整 Python 程式（`scripts/candle-flame.py`）

（程式見 `scripts/candle-flame.py`）

---

## 4. 怎麼接

### 4.1 接進 Mitsuba 3 的房間（`scripts/bake-room.py`）
- **發光體積（`heterogeneous` 介質 + `volpath`）**：物理上最直接（自吸收、各方向視角、對燭台與桌面軟陰影一次到位），但需把軸對稱場旋成 3D `.vol` 並把整間房切到 `volpath`，雜訊收斂慢數倍且更容易觸發註解提到的 CUDA 記憶體錯誤。
- **等效發光網格（依高度分帶貼圖的 `area` 光源）**：保留現有 `path` 積分器與 `flame.ply` 結構，只把原本單色 `radiance` 換成由 `ortho_radiance_rgb` 導出的軸向漸變發光貼圖（底部藍、中上黃白、總強度鎖定本程式算出的水平燭光與方向修正），對書院桌面與漆盒的照明與軟陰影幾乎無差異，代價是近距離俯視少了體積自吸收，但本場景為固定正交側視角、影響極微。

### 4.2 接進網頁（WebGL 正交相機，畫面高僅數十像素）
- **沿視線積分圖當貼圖**：完全足夠。正交相機視線方向固定，而且火焰只有數十像素高，把 `ortho_radiance_rgb`（線性 HDR 紋理、加色疊在燭芯上）直接貼在面向相機的軸對稱公告板即可精確呈現暗區、藍邊與漸層亮度，不必在瀏覽器跑體積步進。
- **物理晃動處理**：若是西洋石蠟蠟燭，靜止室內幾乎不晃，應保持近乎靜止；但本場景是**和蝋燭**，無風室內仍有相關時間數秒級（約 $0.2\text{–}1\,\text{Hz}$）的緩慢呼吸與微擺，可在著色器中以低頻 1/f 雜訊微調貼圖的頂端橫向彎曲（振幅僅約寬度 5–10%）與 3–8% 亮度呼吸，並同步微調即時漆盒點光源強度，避免高頻亂閃。
