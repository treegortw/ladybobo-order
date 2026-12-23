# Antigravity 雲端 / macOS 本機接手執行指令（Lady Bobo 一鍵落單專案）

> **使用方式**：將成個 `LadyBobo_OneClick_v1_AntigravityPack.zip` 匯入 **網頁版 Antigravity（雲端）** 或 **macOS 本機 Antigravity**，然後直接貼以下 Prompt 俾佢執行。

---

## 可直接複製貼上嘅 Master Prompt

```markdown
你而家接手「圓圓小姐（西九龍中心）一鍵落單套件 v1」專案。請先完整閱讀工作區內的 `DESIGN_LOCK.md`、`index.html`、`ladybobo-auto-order.user.js` 和 `scripts/capture_eats365.mjs`。

### 你嘅核心任務（按先後順序執行）

#### Phase 1：真實網站捉包與架構偵察（Cloud First，Fail-Fast Fallback）
目標網址：`https://app.eats365pos.com/hk/tc/ladybobohk/`
請嘗試用你環境中嘅真實瀏覽器工具（Playwright / Puppeteer / Browser Tool）打開上述網址，並模擬執行 `DESIGN_LOCK.md` 第 3 節嘅點餐流程（**切記：去到購物車頁即停，絕對唔好撳結帳／確認／落實訂單！**）。

你需要收集並寫入一份 `EATS365_CAPTURE_REPORT.md`：
1. **購物車儲存機制判定**：
   - 購物車資料係純前端 `localStorage` / `sessionStorage` / `IndexedDB`（寫低確切 Key 名同完整 JSON Schema），定係打後端 REST/GraphQL API？
   - 如果係 `localStorage` 驅動：驗證如果直接寫入該 Key 再 `location.reload()` 或導向 `/hk/tc/ladybobohk/cart`，購物車會唔會即時顯示該 2 杯飲品？
2. **真實 API Endpoints & IDs（如有）**：
   - 列出取得分店列表、菜單、商品選項、加入購物車、切換餐具嘅實際 HTTP Method、URL、Request Headers（特別留意有冇 `Authorization`、`X-CSRF-Token`、Cloudflare Turnstile / `cf_clearance`）、以及 Request/Response JSON 範例。
   - 擷取以下實體嘅精準 ID：
     - 分店：`圓圓小姐 (西九龍中心)`（Restaurant ID / URL slug）
     - 飲品：`山嶺烏鮮奶茶`（Product ID / Combo/Sub-item ID）
     - 選項：`凍(L) - 少冰`、`走糖`、`加 晶球 (+$4.0)`（Modifier Group ID & Option ID）
     - 餐具開關：`餐具`（Cutlery/Utensils field name）
3. **精準 DOM Selectors 備份**：
   - 記錄每一步實際嘅穩定 DOM Selector（`data-testid`、ARIA role、結構化 Selector），供 DOM 模式使用。

> **⚠️ 雲端環境 Fail-Fast 規則**：
> 如果你而家處於**雲端網頁版 Antigravity**，而環境冇外網存取權、冇瀏覽器工具、或者被 Cloudflare / 地域限制擋住咗 `app.eats365pos.com`：
> 1. **唔好死磨或虛構 API／Selector**。
> 2. 立即將真實錯誤訊息寫入 `EATS365_CAPTURE_REPORT.md`。
> 3. 檢查並優化 `scripts/capture_eats365.mjs`，確保用戶返到 **macOS 本機 Antigravity** 只需執行 `npx playwright install chromium && node scripts/capture_eats365.mjs` 即可自動捉包並輸出 `capture_output.json`。

#### Phase 2：升級 `ladybobo-auto-order.user.js` 與 Bookmarklet（僅在 Phase 1 捉包成功後執行）
- **優先路線（v2 直塞版）**：若確認 `localStorage` 直接寫入或同源 `fetch()` API 可直接塞入 2 杯山嶺烏鮮奶茶＋餐具 ON 並顯示於購物車，請喺 `ladybobo-auto-order.user.js` 實作 `runApiOrStorageInjection()`，將 `INJECTION_MODE` 升級為 `'fast_inject'`，並保留 DOM 模式作 fallback。
- **備援路線（v1.5 精準 DOM 版）**：若後端有嚴格簽章或無法直寫 `localStorage`，請用 Phase 1 捉返嚟嘅真實 Selector 校準 `ladybobo-auto-order.user.js` 內嘅每一步，並實測跑通至「購物車頁顯示 2 杯 $66.00＋餐具 ON」為止。
- 同步更新 `index.html` 內嵌嘅 **iOS Chrome Bookmarklet** 壓縮碼，確保同 `.user.js` 行為一致。
- 嚴格遵守 `DESIGN_LOCK.md` 第 4 節護欄：
  - 購物車原本有舊商品時必須安全暫停提示，唔准亂清車或疊加成 4 杯。
  - 偵測到分店休息／截單／商品或晶球售罄必須安全中止並彈提示。
  - **絕對停喺購物車畫面，禁止自動結帳或付款。**

#### Phase 3：交付驗證報告
完成後請列出：
1. 實測結果（已驗證嘅注入模式、耗時、截圖或 DOM 狀態摘要）。
2. 如果喺雲端被擋，提供 macOS 本機一鍵續跑嘅 3 個步驟。
```
