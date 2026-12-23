# Design Lock — 圓圓小姐（西九龍中心）一鍵落單套件 v1

> 本文件為 3 輪 `@grill-me` 需求與架構審查後鎖定之正式規格書，供雲端／macOS 本機 Antigravity 接手開發與驗證使用。

## 1. 目標與非目標（Goal & Non-Goals）

### Goal
- 建立一套 **雙軌手機一鍵落單方案**：
  1. **前端控制台（`index.html`）**：單檔、零外部依賴、PWA 就緒嘅 **AppleStyle / iOS Liquid Glass** 手機版 WebApp（可部署至 GitHub Pages / Cloudflare Pages 並加到 iPhone 主畫面）。
  2. **同源自動注入腳本（`ladybobo-auto-order.user.js` ＋ iOS Chrome Bookmarklet）**：當用戶喺控制台一撳「一鍵落單」，透過 URL Hash (`#ladybobo_order=...`) 跳轉至 `https://app.eats365pos.com/hk/tc/ladybobohk/`，於同源環境內自動完成點餐步驟並**停喺購物車畫面**，等待用戶肉眼核對後手動「結帳 → 確認 → 俾錢」。
  3. **v2 升級路徑**：由 Antigravity（優先雲端網頁版，若被 Cloudflare／地域攔截則轉 macOS 本機）捉包分析 `app.eats365pos.com` 嘅真實 XHR/Fetch API 或 `localStorage` 購物車結構，將注入層從 v1 DOM 自動點擊無縫升級為毫秒級直塞版。

### Non-Goals（v1 明確唔做）
- 唔自建後端 Proxy 伺服器（零伺服器維護成本）。
- 唔自動撳「結帳」、「確認詳情」或處理任何付款流程。
- 唔處理 Eats365 會員登入 Token / 密碼（沿用瀏覽器現有訪客或已登入 Session）。
- v1 介面先鎖死單一預設飲品組合（但底層資料結構保留 `PRESETS` 陣列，跑順即擴展多款常飲組合）。

---

## 2. 鎖定訂單規格（Target Order Spec）

根據用戶實機操作 10 張截圖鎖定：

```json
{
  "id": "ladybobo-wkc-oolong-x2",
  "label": "常飲預設・西九龍 2 杯",
  "storeUrl": "https://app.eats365pos.com/hk/tc/ladybobohk/",
  "storeName": "圓圓小姐 (西九龍中心)",
  "storeAddress": "深水埗欽州街37K號西九龍中心8樓80-83號舖",
  "orderType": "外賣自取",
  "items": [
    {
      "searchKeyword": "山嶺烏",
      "category": "鮮奶茶",
      "productName": "山嶺烏鮮奶茶",
      "basePrice": 29.0,
      "subItemSelection": "山嶺烏鮮奶茶",
      "modifiers": {
        "temperatureAndIce": "凍(L) - 少冰",
        "sweetness": "走糖",
        "milkSwap": null,
        "toppings": [
          { "name": "晶球", "qty": 1, "price": 4.0 }
        ],
        "plasticBag": false,
        "notes": ""
      },
      "unitPrice": 33.0,
      "quantity": 2
    }
  ],
  "utensils": true,
  "expectedTotal": 66.0,
  "stopAt": "cart"
}
```

---

## 3. 操作步驟對照（10 張截圖實測流程）

1. 進入 `https://app.eats365pos.com/hk/tc/ladybobohk/` → 餐廳列表揀 **圓圓小姐 (西九龍中心)**。
2. 進入分店頁 → 點擊底部／上方 **在菜單中搜索**。
3. 輸入 `山嶺烏` → 喺 **鮮奶茶** 分類點選 **山嶺烏鮮奶茶（$29.0 起）**。
4. 進入商品頁 → 點選必選單選掣 **山嶺烏鮮奶茶（可自訂選項）**。
5. 進入自訂選項頁：
   - 溫度 & 冰量選項 (1)*：選 **凍(L) - 少冰**
   - 甜度選項*：選 **走糖**
   - 配料選項 2 (可選兩款)：選 **加 晶球 (+$4.0)** 數量 `1`
   - 點擊底部橙色按鈕 **儲存**。
6. 返回商品頁 → 點擊底部 **加入 $33.0**。
7. 返回分店頁 → 點擊底部橙色購物車條 **$33.0 >** 進入購物車。
8. 於購物車頁：
   - 將「山嶺烏鮮奶茶」數量由 `1` 按 `+` 改為 `2`（小計變 `$66.00`）。
   - 開啟 **餐具** 開關（Switch ON，提示變「即棄餐具將會隨餐附送」）。
9. **【v1 停機點】** 停留於購物車頁，顯示成功 Toast 提示，由用戶自行點擊「結帳」→「確認」→ 付款。

---

## 4. 邊界情況與安全護欄（Guardrails）

1. **非空購物車防護（必做）**：開始自動化前，先檢查購物車係咪已經有舊飲品（例如底部橙條已存在或購物車 badge > 0）。若有舊商品，**立即暫停並彈出提示**，絕唔擅自清空或盲目追加（避免連撳兩次變 4 杯）。
2. **休息／截單／售罄防護（必做）**：若分店顯示「休息中 / 暫停接單」、或「山嶺烏鮮奶茶」／「晶球」顯示售罄或按鈕 disabled，立即中止並彈出清晰原因 Toast。
3. **超時防呆**：每步 DOM 等待設明確 Timeout（預設 8 秒），逾時即安全停止並報告卡喺邊一步，方便除錯。
4. **零自動付款**：任何版本都禁止自動點擊「結帳」後嘅「確認」或付款按鈕。

---

## 5. 瀏覽器兼容性與部署策略

- **優先目標**：Chromium-based（桌面 Chrome / Edge / AI Agent 瀏覽器裝 Tampermonkey；iOS Chrome 使用 Bookmarklet 書籤小工具手動點擊觸發）。
- **iPhone 最佳零點擊方案**：iOS Safari ＋ 免費 Userscripts / Stay 擴充功能（由 PWA 一撳即跳去 Safari 自動跑完停喺購物車）。
- **PWA 部署**：單檔 `index.html` 可直接放 GitHub Pages / Cloudflare Pages（免費 HTTPS），用 iPhone「加入主畫面」即成獨立 App。

---

## 6. 驗收標準（Verification Criteria）

- [ ] `index.html` 於 390–430px 手機視窗零橫向溢位，符合 AppleStyle Liquid Glass 視覺，支援 PWA `apple-mobile-web-app-capable`。
- [ ] 一鍵落單按鈕能正確編碼 `PRESET` payload 至 URL Hash 並跳轉 `https://app.eats365pos.com/hk/tc/ladybobohk/`。
- [ ] `ladybobo-auto-order.user.js` 經過真實頁面 Selector 驗證（或升級為 API / `localStorage` 直塞版），能穩定將 2 杯指定山嶺烏鮮奶茶＋餐具 ON 加入購物車並停於購物車頁。
- [ ] 觸發「非空購物車」或「商品售罄」時能正確安全中止並顯示繁體中文／廣東話提示。
