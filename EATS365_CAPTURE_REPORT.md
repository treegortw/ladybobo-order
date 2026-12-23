# Eats365（圓圓小姐 Lady Bobo）真實網站捉包與架構偵察報告

> 捉包時間：2026-12-22（香港時間 21:00–21:07）
> 目標網址：`https://app.eats365pos.com/hk/tc/ladybobohk/`
> 測試環境：雲端 Chromium（Playwright）實網實測，涵蓋 **iPhone Safari Mobile (393×852)** 與 **Desktop Chrome (1280×900)** 雙端。
> 封鎖／反爬偵測：**無 Cloudflare Turnstile、無 CAPTCHA、無地域限制、無 `cf_clearance` Cookie**，全流程 HTTP 200 正常通行。

---

## 1. 購物車儲存機制判定

### 核心結論：**前端 `localStorage` 持久化 ＋ 後端無狀態計價 API（`POST /hk/web-api/order/calculate`）**

- **`localStorage` Key（手機版及桌面版共用）**：
  - 購物車 Key：`b466d7a0_773a_496c_8913_ed30c8efb641-3-HK`（命名規則為 `<oemId>-<countryCode>`）
  - 訪客 Session Key：`session`（UUID v4 大寫字串，例如 `9748412A-811B-46C5-B329-FA6135515C1B`）
- **`sessionStorage`**：空（`[]`）
- **`IndexedDB`**：空（`[]`）
- **Cookies**：空（`[]`，冇 `cf_clearance`，冇需 Cookie 維持購物車）

### 關鍵差異：手機版 vs 桌面版 JSON Schema

Eats365 會按 User-Agent 載入兩套完全唔同嘅前端 Bundle（`mobile.min.20240731.css` vs `desktop.min.20261129.css`），雖然讀寫同一個 `localStorage` Key，但根層結構唔同：

#### A. 手機版（iOS Safari / iOS Chrome）JSON Schema
外層包喺 `{ "cart": { ... }, "freeItemList": [] }` 內：
```json
{
  "cart": {
    "o": "pickup",
    "t": 0,
    "bi": { "fp": 66, "df": 0, "tp": 66, "d": 0 },
    "r": { "...完整 restaurant 物件（由 order/calculate 回傳）..." },
    "cutlery": true,
    "partySize": 1,
    "ci": [
      {
        "rid": "2ea1b50a-888f-4951-9ae9-2ac57026e4e9",
        "n": "山嶺烏鮮奶茶",
        "id": 12965881,
        "cid": 1504335,
        "pid": 3,
        "image": {},
        "q": 2,
        "p": 33,
        "iome": true,
        "ia": true,
        "ic": true,
        "b": [
          {
            "ref": 1797944537991,
            "bi": 56497408,
            "n": "山嶺烏鮮奶茶",
            "id": 12968684,
            "q": 1,
            "p": 4,
            "iome": true,
            "pid": 3,
            "m": [
              { "id": 48560560, "n": "凍(L) - 少冰", "p": 0, "q": 1 },
              { "id": 48560686, "n": "走糖", "p": 0, "q": 1 },
              { "id": 48666968, "n": "加 晶球", "p": 4, "q": 1, "mmid": 248611 }
            ]
          }
        ]
      }
    ],
    "pointRedemption": [],
    "coupons": []
  },
  "freeItemList": []
}
```

#### B. 桌面版（Desktop Chrome / Edge）JSON Schema
直接平鋪於根層（無外層 `cart` 包裝）：
```json
{
  "ci": [ "...同上 ci 陣列..." ],
  "freeItems": [],
  "giveAwayProductSelections": [],
  "handledRedemptionTokens": {},
  "o": "pickup",
  "t": 0,
  "bi": { "fp": 66, "df": 0, "tp": 66, "d": 0, "surcharges": [] },
  "r": { "...完整 restaurant 物件..." },
  "pointEquivalentAmount": 0,
  "pointRedemption": [],
  "coupons": []
}
```

### `localStorage` 直寫還原實測結果（已驗證通過 ✅）

於**全新無 Cookie、無舊 Storage** 嘅隔離瀏覽器實例內：
1. 打開 `https://app.eats365pos.com/hk/tc/ladybobohk/`
2. 呼叫同源 `POST /hk/web-api/order/calculate`（傳入 `q: 2`），耗時僅 **420–899 ms**，取得後端計價結果（`bi.tp = 66`, `bi.fp = 66`）與完整 `r` 物件。
3. 將對應 Schema 寫入 `localStorage['b466d7a0_773a_496c_8913_ed30c8efb641-3-HK']`，然後跳轉至 `https://app.eats365pos.com/hk/tc/ladybobohk/cart`。
4. **結果**：購物車頁即時顯示 `2 × 山嶺烏鮮奶茶（凍(L) - 少冰, 走糖, 加 晶球）`、小計 `$66.00`、合計 `$66.00`。
5. **餐具開關行為注意**：
   - 手機版寫入 `cart.cutlery: true` 後，開關掣會亮橙色（checked），但副標題文字（`即棄餐具將會隨餐附送（視乎餐廳而定）。`）需要觸發 checkbox 嘅 `change`／點擊事件先會由環保提示切換。
   - 桌面版 `餐具` 開關屬 `/cart` 頁面元件狀態，唔寫入 `localStorage`，載入 `/cart` 後會重置為 OFF，須於 `/cart` 掛載後點擊 `label.toggle span.slider.round` 切至 ON。

---

## 2. 真實 API Endpoints、Headers 與精準 IDs

### 共通 Request Headers
所有 `/hk/web-api/*` POST 請求均使用以下同源 Headers（**無** `Authorization`、**無** `X-CSRF-Token`、**無** Cloudflare Turnstile Token）：
- `content-type`: `application/json`
- `session-856842167747d70cb5e4a8aca7150dd9eab674ea`: `<UUID>`（對應 `localStorage.getItem('session')`）
- `info`: Base64 編碼 JSON：
  ```json
  {
    "c": "HK",
    "l": "tc",
    "p": "ladybobohk",
    "o": "b466d7a0_773a_496c_8913_ed30c8efb641-3",
    "t": "multiple",
    "rc": "HK101341",
    "if": false,
    "hm": "app.eats365pos.com",
    "im": true,
    "identifier": "<session-uuid>"
  }
  ```

### API 清單

| 用途 | Method | URL | Request Body | 關鍵 Response 欄位 |
| :--- | :--- | :--- | :--- | :--- |
| 建立訪客 Session | `POST` | `/hk/web-api/user/session/create` | `{}` | `{"session-856842167747d70cb5e4a8aca7150dd9eab674ea": "<UUID>", "status": 0}` |
| 取得分店列表 | `POST` | `/hk/web-api/restaurant/search` | `{}` | `restaurantList[]`（含 `HK101340` 元朗、`HK101341` 西九龍中心） |
| 取得分店詳情、營業狀態與即時庫存 | `POST` | `/hk/web-api/restaurant/details/get` | `{}` | `restaurant.operation.{isOnline, isStarted}`、`restaurant.orderMode.pickup.{enabled, available, estimatedTime}`、`restaurant.remaining_quantity.{product, master_modifier}`、`restaurant.config.cutleryRequest` |
| 取得菜單結構（Mobile） | `GET` | `/hk/tc/ladybobohk/restaurant/圓圓小姐-西九龍中心--5c101341/menu/json` | — | 菜單頁面 JSON |
| 取得商品詳情與自訂選項 | `POST` | `/hk/web-api/restaurant/product` | `{"id":12965881,"option":{"availabilityChecking":true,"isCrossDayPreOrder":false,"targetTimestamp":0,"orderMode":"pickup"}}` | `body.product`（含 `bundledItemList`、`skuOptionList`、`remainingQuantity`） |
| 計算購物車金額與驗證商品 | `POST` | `/hk/web-api/order/calculate` | 見下方範例 | `body.c`（含驗證後 `ci`、`bi.{tp, fp}`、`r`、`updateAmountToken`） |

### `POST /hk/web-api/order/calculate` 請求範例（直塞 2 杯）
```json
{
  "cart": {
    "o": "pickup",
    "t": 0,
    "bi": {},
    "r": {},
    "ci": [
      {
        "id": 12965881,
        "rid": "2ea1b50a-888f-4951-9ae9-2ac57026e4e9",
        "cid": 1504335,
        "n": "山嶺烏鮮奶茶",
        "q": 2,
        "r": "",
        "ic": true,
        "b": [
          {
            "ref": 1797944536559,
            "bi": 56497408,
            "id": 12968684,
            "q": 1,
            "r": "",
            "n": "山嶺烏鮮奶茶",
            "m": [
              { "id": 48560560, "p": 0, "n": "凍(L) - 少冰", "q": 1 },
              { "id": 48560686, "p": 0, "n": "走糖", "q": 1 },
              { "id": 48666968, "p": 4, "n": "加 晶球 (+$4.0)", "q": 1 }
            ]
          }
        ],
        "ja": true
      }
    ]
  },
  "option": { "isMenuPage": false, "bundlePromotion": true }
}
```

### 精準擷取 IDs 一覽

| 項目 | 名稱 | 精準 ID / Slug | 備註 |
| :--- | :--- | :--- | :--- |
| OEM ID | Lady Bobo HK | `b466d7a0_773a_496c_8913_ed30c8efb641-3` | `localStorage` Key 前綴 |
| 分店 | 圓圓小姐 (西九龍中心) | Restaurant ID: `HK101341`<br>Slug: `圓圓小姐-西九龍中心--5c101341` | 菜單路徑：`/hk/tc/ladybobohk/restaurant/圓圓小姐-西九龍中心--5c101341/menu` |
| 分類 | 鮮奶茶 | `categoryUID`: `1504335` | — |
| 主商品 | 山嶺烏鮮奶茶 | `productUID`: `12965881` | 外賣底價 `$29.0`；庫存見 `remaining_quantity.product["12965881"]`（`-1` = 無限、`0` = 售罄） |
| 必選子項組 | 山嶺烏鮮奶茶 (可自訂選項) | `bundledUID`: `56497408`<br>Sub-product `productUID`: `12968684` | 庫存見 `remaining_quantity.product["12968684"]` |
| 溫度 & 冰量 | 凍(L) - 少冰 | Group `skuOptionUID`: `7258061`<br>Option `skuOptionValueUID`: `48560560` | `+$0`（預設為 `48560539` 正常冰） |
| 甜度 | 走糖 | Group `skuOptionUID`: `7258062`<br>Option `skuOptionValueUID`: `48560686` | `+$0`（預設為 `48560623` 正常糖） |
| 配料 | 加 晶球 (+$4.0) | Group `skuOptionUID`: `7271463`<br>Option `skuOptionValueUID`: `48666968`<br>`masterSKUOptionValueUID`: `248611` | `+$4.0`；即時庫存見 `remaining_quantity.master_modifier["248611"]`（`-1` = 無限、`0` = 售罄） |
| 餐具開關 | 餐具 | Mobile LS: `cart.cutlery` (`boolean`)<br>Config: `restaurant.config.cutleryRequest` (`true`) | 桌面版僅於 `/cart` DOM 元件內切換 |

---

## 3. 精準 DOM Selectors 備份（供 DOM Fallback 模式使用）

> ⚠️ **重大避坑發現（v1 Bug 修正）**：
> 手機版每個商品卡片及選項 DOM 內都預設存在一個 `<div class="...">售罄</div>` 隱藏節點（正常營業時以 CSS 隱藏，售罄時先顯示）。舊版用 `innerText.includes('售罄')` 會有誤判風險，DOM 模式必須嚴格檢查該「售罄」節點是否真正可見（`offsetParent !== null` 且 `display !== 'none'` 及 `width > 0`）。

### A. 手機版（`mobile.min.css` — 分層 `div[view="..."]` 架構）
手機版 class name 經混淆（每次 build 可能變動），應以穩定屬性與語意節點定位：
1. **分店連結**：`a[href*="5c101341"]`
2. **搜尋觸發**：`div[view="menu"]` 內含文字 `在菜單中搜索`
3. **搜尋輸入框**：`div[view="item-search"] input`
4. **搜尋結果商品**：`div[view="item-search"]` 內含 `span[id="12965881"]` 之商品卡（必須限定於 `div[view="item-search"]` 內，避免點到被遮蓋嘅背景 `div[view="menu"]`）
5. **可自訂子項**：最上層 `[view]` 內含 `可自訂選項`
6. **自訂選項（穩定屬性）**：
   - 溫度／冰量組：`[sku-option-id="7258061"] [sku-option-value-id="48560560"]`
   - 甜度組：`[sku-option-id="7258062"] [sku-option-value-id="48560686"]`
   - 晶球配料：`[sku-option-id="7271463"] [sku-option-value-id="48666968"]`
7. **儲存與加入按鈕**：最上層 `[view]` 內 `儲存` / `加入 $33.0`
8. **購物車頁**：直接導向 `/hk/tc/ladybobohk/cart`（`div[view="cart"]`）
9. **餐具開關**：`div[view="cart"] input[type="checkbox"]`（點擊其父節點或本身可同時切換開關及「即棄餐具將會隨餐附送」文案）

### B. 桌面版（`desktop.min.css` — 穩定 `.c-*` class）
1. **分店連結**：`div.c-mkp-gallery-card a[href*="5c101341"]`
2. **搜尋輸入框**：`input[type="text"][placeholder="在菜單中搜索"]`（須觸發 `Enter` 鍵才會篩選）
3. **商品卡**：`div#menu_product_12965881.c-menu__food.c-card`
4. **商品 Modal 子項**：`[role="dialog"] div.c-food-option`（含 `可自訂選項`）
5. **自訂選項 Modal**：`div.c-food-option.mb--m`（按文字匹配 `凍(L) - 少冰`、`走糖`、`加 晶球`）＋ `div.c-modal__bottom div.c-add-to-cart-btn.c-btn.c-btn--primary`（`儲存`）
6. **加入購物車**：`div.c-add-to-cart-btn.c-btn.c-btn--primary`（`加入 $33.00`）
7. **加數量至 2 杯**：桌面版 `/cart` 項目列無 `+` 掣，需於 `/menu` 右側欄點擊 `div.c-qty-control__btn.c-qty-control__btn--plus`
8. **前往購物車**：`div.c-top-bar__btn a[href="/hk/tc/ladybobohk/cart"]`
9. **餐具開關**：`label.toggle span.slider.round`（對應隱藏 `label.toggle input[type="checkbox"]`，直接點 `label.toggle` 會被 `span.slider.round` 攔截）

---

## 4. 架構升級決策（進入 Phase 2）

由於已 100% 證實 Eats365 採用「無狀態 `order/calculate` 計價 API ＋ 前端 `localStorage` 持久化」，而且 `restaurant/details/get` 單一請求即可檢查即時營業狀態與商品／晶球庫存，因此直接採納 **優先路線：v2 直塞版（`INJECTION_MODE = 'fast_inject'`）**：
- 全流程從跳轉到停喺購物車頁僅需 **~1–2 秒**（免去 7 步逐頁 DOM 點擊等待），並保留校準後嘅雙端 DOM 模式作自動 fallback。
- 同步將 `index.html` 內嵌嘅 **iOS Chrome Bookmarklet** 升級為自包含 v2 直塞版，無需安裝任何擴充功能亦可一撳塞入 2 杯＋餐具 ON。
