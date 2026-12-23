# 圓圓小姐（西九龍中心）一鍵落單套件 v2.1

本套件已於真實 `app.eats365pos.com` 完成捉包偵察與雙端（iOS 手機＋桌面）端到端實測驗證，升級為 **v2.1 `fast_inject` 全菜單直塞版**：2 秒內核驗營業狀態與庫存、直塞單杯或多杯自選飲品＋餐具 ON 至購物車，並嚴格停於購物車由用戶手動結帳。

## 檔案清單

- [`USER_GUIDE.md`](./USER_GUIDE.md)：**完整新手使用教學**（GitHub Pages / Cloudflare Pages 部署、iPhone 主畫面、iOS Safari Userscripts／iOS Chrome 萬用 Bookmarklet／桌面 Tampermonkey 安裝與日常玩法）。
- [`index.html`](./index.html)：**AppleStyle Liquid Glass 手機版 PWA 控制台（單檔零依賴）**：
  - 內建 **3 組獨立最愛**（山嶺烏鮮奶茶、蕎麥紅鮮奶茶・少冰加晶球、蕎麥紅鮮奶茶・走冰），支援直接加減杯數、一鍵落單與 **多杯混搭（待送清單）**。
  - 內建西九龍中心 **全店 8 大分類、45 款飲品** 與真實選項 IDs，支援自由選配並一鍵 **「儲存為最愛」**。
  - 內建 **萬用 v2.1 iOS Chrome Bookmarklet**（存一次書籤即支援全部最愛與自選混搭）。
- [`ladybobo-auto-order.user.js`](./ladybobo-auto-order.user.js)：**同源自動注入腳本（v2.1.0）**，支援單杯／多杯直塞、非空購物車防護、即時營業與飲品／配料庫存核驗，並保留雙端校準 DOM Fallback。
- [`EATS365_CAPTURE_REPORT.md`](./EATS365_CAPTURE_REPORT.md)：實網捉包報告（API Endpoints、精準 IDs、手機／桌面 `localStorage` Schema 與 DOM Selectors）。
- [`DESIGN_LOCK.md`](./DESIGN_LOCK.md)：原始規格書與安全護欄定義。
- [`scripts/capture_eats365.mjs`](./scripts/capture_eats365.mjs)：Playwright 捉包腳本（供日後新增分店或更新菜單使用）。

## 快速開始

詳細圖文步驟請直接閱讀 [`USER_GUIDE.md`](./USER_GUIDE.md)：
1. 將 `index.html` 放上 **Cloudflare Pages** 或 **GitHub Pages**，喺 iPhone Safari「加入主畫面」。
2. **iPhone Safari** 安裝免費 *Userscripts* 並匯入 `ladybobo-auto-order.user.js`（零點擊體驗）；**iOS Chrome** 則複製「安裝設定」頁嘅萬用 Bookmarklet 存為書籤即可。
