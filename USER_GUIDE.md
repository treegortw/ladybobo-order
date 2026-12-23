# 圓圓小姐（西九龍中心）一鍵落單套件 v2.1 — 完整使用教學（User Guide）

本套件專為 **圓圓小姐 Lady Bobo（西九龍中心・深水埗欽州街 37K 號 8 樓 80-83 號舖）外賣自取** 設計，採用實網驗證嘅 **v2.1 直塞引擎**，一撳 2 秒內將你揀好嘅單杯／多杯飲品＋餐具設定直接塞入 Eats365 購物車，並**嚴格停喺購物車頁**，由你親手核對、揀優惠券同俾錢（零自動付款）。

> **🚀 已發佈即時使用網址（GitHub Pages）**
> - **手機控制台（加到 iPhone 主畫面）**：https://treegortw.github.io/ladybobo-order/
> - **Userscript 一鍵下載／安裝**：https://treegortw.github.io/ladybobo-order/ladybobo-auto-order.user.js
> - **GitHub 原始碼倉庫**：https://github.com/treegortw/ladybobo-order

---

## 一、套件入面有啲咩？

| 檔案 | 用途 |
| :--- | :--- |
| `index.html` | **手機版一鍵落單控制台**（單檔零依賴，內建 3 組最愛＋西九龍中心全店 45 款飲品自選＋多杯混搭＋自訂最愛＋萬用 Bookmarklet） |
| `ladybobo-auto-order.user.js` | **自動注入腳本（v2.1.0）**，裝喺 iOS Safari *Userscripts* 或桌面 *Tampermonkey*，負責核驗營業／庫存並直塞購物車 |
| `USER_GUIDE.md` | 本使用教學 |
| `EATS365_CAPTURE_REPORT.md` | 技術檔案：Eats365 API、`localStorage` Schema 與 DOM Selector 實測紀錄 |
| `scripts/capture_eats365.mjs` | 日後想擴充新分店或更新菜單時用嘅 Playwright 捉包工具 |

---

## 二、第一步：免費放上 `index.html` 並加到 iPhone 主畫面（只需做一次）

`index.html` 係純靜態單檔網頁，唔使租伺服器，免費放上 **Cloudflare Pages** 或 **GitHub Pages** 即有 HTTPS 網址：

### 方法 1：Cloudflare Pages（最簡單，免用 Git）
1. 登入 [Cloudflare Dashboard](https://dash.cloudflare.com/) → 左側選 **Workers & Pages** → **Create** → **Pages** → **Upload assets**。
2. 專案名填 `ladybobo-order`（隨意），將載有 `index.html` 嘅資料夾拖入上傳 → 撳 **Deploy site**。
3. 取得專屬 HTTPS 網址（例如 `https://ladybobo-order.pages.dev`）。

### 方法 2：GitHub Pages
1. 喺 GitHub 開一個新 Repo（例如 `ladybobo-order`），上傳 `index.html`。
2. 入 Repo 的 **Settings → Pages → Build and deployment → Source** 揀 **Deploy from a branch** → 揀 `main` / `/ (root)` → Save。
3. 等 1 分鐘即有網址 `https://<你嘅GitHub名>.github.io/ladybobo-order/`。

### 加到 iPhone 主畫面（變身獨立 App）
1. 用 **iPhone Safari** 打開上述網址。
2. 撳底部中間 **分享按鈕（向上箭嘴）** → 向下碌撳 **「加入主畫面」** → 命名為 `圓圓一鍵` → **加入**。

---

## 三、第二步：設定自動注入（按你常用瀏覽器 3 選 1）

### 🌟 方案 A：iPhone Safari ＋ 免費 Userscripts（推薦・真零點擊）
裝好之後，以後喺主畫面撳 `圓圓一鍵` → 揀飲品一撳，就會自動跳去 Safari 並喺 2 秒內停喺 Eats365 購物車！

1. 喺 iPhone **App Store** 搜尋並下載免費 App：**Userscripts**（開發者 Justin Wasack，開源免費）。
2. 打開 iPhone **設定 → Apps → Safari → 延伸功能 → Userscripts**：
   - 開啟 **允許延伸功能**。
   - 下方權限將 **app.eats365pos.com**（或所有網站）設為 **「允許」**。
3. 將本套件嘅 `ladybobo-auto-order.user.js` 傳到 iPhone（AirDrop／Google Drive／檔案 App），放進 Userscripts 指定嘅腳本資料夾（打開 Userscripts App 可見「Set Userscripts Directory」位置，通常係「我的 iPhone → Userscripts」）。
4. 用 Safari 打開一次 `https://app.eats365pos.com/hk/tc/ladybobohk/`，點網址列左側拼圖圖示 → 確認 **Userscripts** 入面見到 `Lady Bobo One-Click Auto Order (西九龍中心 v2.1)` 已亮燈啟用。
5. 完成！

### ⚡ 方案 B：iOS Chrome（免裝任何擴充功能・萬用書籤）
如果平時習慣用 **iOS Chrome**，可以用內建嘅 **萬用 v2.1 Bookmarklet**——**只需存一次書籤**，就自動支援所有最愛、改杯數、全店自選同多杯混搭！

1. 用 iOS Chrome 打開你嘅 `index.html` 控制台 → 底部切去 **「安裝設定」**。
2. 撳 **「📋 複製萬用 iOS Chrome Bookmarklet」**。
3. 喺 iOS Chrome 隨便將任何一個網頁加做書籤（撳右上／右下選單 → 加入書籤）。
4. 打開書籤清單 → 搵返該書籤 → **編輯**：
   - **名稱**：改為簡短易打嘅字，例如 **`圓圓一鍵`**
   - **網址（URL）**：清空原本網址，**貼上**剛才複製嘅 `javascript:(async function()...` 整段代碼 → 儲存。
5. **日後每次落單只需 2 步**：
   - ① 喺 `index.html` 揀好飲品撳 **「⚡ 一鍵落單」**（會自動跳去帶有訂單參數嘅 Eats365 網址）。
   - ② 頁面載入後，點一下 Chrome 網址列，輸入 **`圓圓一鍵`**，撳下方彈出嘅書籤項目（星號圖示）→ 2 秒自動直塞並跳去購物車！

### 💻 方案 C：Mac / Windows 桌面 Chrome / Edge（Tampermonkey）
1. 喺 Chrome Web Store 安裝 **Tampermonkey** 擴充功能。
2. 撳 Tampermonkey 圖示 → **新增腳本（Create a new script）** → 清空預設內容，貼上 `ladybobo-auto-order.user.js` 全部程式碼 → `Cmd+S` / `Ctrl+S` 儲存。
3. 打開 `index.html`（本機雙擊或開網頁版皆可）一撳落單即自動跑通至桌面版購物車並開好餐具。

---

## 四、日常點餐玩法（3 大功能）

### 1. 「常飲最愛」一鍵落單（內建 3 組）
打開主畫面即見你嘅 3 組最愛（全部已預設西九龍中心精準 ID）：
- **⚡ 最愛 #1：山嶺烏鮮奶茶**（`凍(L) - 少冰 · 走糖 · 加 晶球`，預設 2 杯 `$66`）
- **🧋 最愛 #2：蕎麥紅鮮奶茶（加晶球）**（`凍(L) - 少冰 · 走糖 · 加 晶球`，預設 1 杯 `$33`）
- **🧊 最愛 #3：蕎麥紅鮮奶茶（走冰）**（`凍(L) - 走冰 · 走糖`，預設 1 杯 `$29`）

每張卡都可以：
- 撳 **`− / +`** 即時改杯數（會自動記低你常用嘅杯數）。
- 撳橙色 **`⚡ 一鍵落單`** 即時跳轉直塞該款飲品。
- 撳 **`＋ 混搭`** 加入底部嘅「待送清單」。

### 2. 多杯混搭（例如一次過落單你張單嘅兩杯蕎麥紅 `$62`！）
1. 喺 **最愛 #2（蕎麥紅・加晶球）** 撳 **`＋ 混搭`**。
2. 喺 **最愛 #3（蕎麥紅・走冰）** 撳 **`＋ 混搭`**。
3. 底部會彈出深色浮動條 **「待送清單 · 2 杯 · $62」**（撳左邊可檢視／微調／清空）。
4. 撳右邊橙色 **`一鍵塞入 ($62) →`**，2 秒後兩杯會齊齊出現喺 Eats365 購物車！

### 3. 「全店菜單」自由揀其他 45 款飲品 ＋ 儲存為最愛
1. 底部切去 **「全店菜單」**，支援**關鍵字搜尋**同 **8 大分類篩選**（原葉茶、濃芝士、鮮奶茶、芝士鮮奶茶、鮮果茶、乳酪沙冰、特調茶、經典奶茶）。
2. 點任何一款飲品，會彈出同 Eats365 一致嘅**冰量／甜度／轉燕麥奶／加配料（最多 2 款）／膠袋**選項視窗。
3. 揀好之後可以：
   - **⚡ 立即一鍵落單**（即刻去購物車）
   - **＋ 加入待送清單**（同其他最愛一齊落單）
   - **♡ 儲存為最愛**（以後永久出現喺首頁「常飲最愛」，唔鍾意可隨時按卡右上角 `✕` 刪除，或喺「安裝設定」重置回內建 3 組）

### 4. 餐具開關與優惠券／八達通
- **餐具開關**：主頁右上角有 **`🥢 要餐具 / 免餐具`** 切換掣（預設 ON），落單時會自動幫你同步購物車嘅餐具開關。
- **優惠券／八達通付款**：腳本嚴格停喺購物車頁，你肉眼核對杯數、冰甜配料同餐具後，自行撳 **「結帳」** → 揀折扣／優惠券（例如 `-$5`）→ 用八達通或 Apple Pay 付款即可。

---

## 五、內建安全護欄

1. **防重複落單（非空購物車保護）**：如果 Eats365 購物車原本已經有飲品，腳本會立即彈出黃色提示暫停，**絕唔會清空你舊嘢，亦唔會疊加成雙倍杯數**。請先手動清空或完成舊車再重新一鍵落單。
2. **即時營業／截單核驗**：西九龍中心營業時間為 `12:00–21:30`（截單時間視乎即場繁忙程度）；若分店休息或暫停外賣自取，腳本會喺寫入前即時安全中止並提示原因。
3. **即時庫存核驗**：若任何一款飲品或配料（例如晶球）售罄，會即時安全中止並話你知邊樣售罄。
4. **零自動付款**：任何情況都唔會代你撳「結帳」、「確認」或付款。

---

## 六、常見問題排查（FAQ）

- **Q：跳去 Eats365 後冇自動塞入購物車？**
  - **iPhone Safari**：檢查「設定 → Safari → 延伸功能 → Userscripts」係咪已開啟，以及 `app.eats365pos.com` 權限係咪設咗「允許」。
  - **iOS Chrome**：Chrome 唔支援自動背景腳本，跳轉到 Eats365 後記得喺網址列打書籤名（例如 `圓圓一鍵`）點一下執行。
- **Q：點解顯示「偵測到購物車本身已有 X 件飲品」？**
  - 呢個係防重複落單護欄生效！請打開 Eats365 購物車確認內容，若想重新落單，先喺購物車按 `−` 清空舊商品再試。
- **Q：圓圓小姐日後加咗新飲品或者改咗價錢點算？**
  - 價錢方面，因為 v2.1 每次都會打 Eats365 真實 `order/calculate` 計價，購物車顯示嘅金額永遠以店舖即時售價為準。
  - 若日後有全新飲品想加入全店菜單，喺 macOS 執行 `node scripts/capture_eats365.mjs` 或叫 Antigravity 重新抓取一次菜單即可更新。
