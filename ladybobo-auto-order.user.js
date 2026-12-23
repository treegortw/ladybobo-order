// ==UserScript==
// @name         Lady Bobo One-Click Auto Order (西九龍中心 v2.1 全菜單支援)
// @namespace    https://ladybobo.oneclick.local/
// @version      2.1.0
// @description  一鍵直塞單杯或多杯圓圓小姐（西九龍中心）自選飲品＋餐具 ON 至 Eats365 購物車並停於購物車核對（支援最愛組合、全店菜單及雙端 DOM Fallback）。
// @author       LadyBobo OneClick
// @match        https://app.eats365pos.com/hk/tc/ladybobohk*
// @grant        none
// @run-at       document-idle
// ==/UserScript==

(function () {
  'use strict';

  /**
   * 注入模式（經實網捉包驗證）：
   * - 'fast_inject': v2.1 同源 API 即時營業／庫存核驗 + order/calculate（支援多杯唔同配搭）+ localStorage 直寫
   * - 'dom': v1.5 校準後之手機／桌面雙端 DOM 自動點擊流（單品異常時自動作 fallback）
   */
  const INJECTION_MODE = 'fast_inject';

  const EATS365_CONFIG = {
    oemId: 'b466d7a0_773a_496c_8913_ed30c8efb641-3',
    lsKey: 'b466d7a0_773a_496c_8913_ed30c8efb641-3-HK',
    sessionHeader: 'session-856842167747d70cb5e4a8aca7150dd9eab674ea',
    cartPath: '/hk/tc/ladybobohk/cart',
    postCartFlagKey: '__ladybobo_post_cart_task__',
  };

  const DEFAULT_PRESET = {
    id: 'ladybobo-wkc-oolong-x2',
    label: '常飲最愛・山嶺烏鮮奶茶',
    storeName: '圓圓小姐 (西九龍中心)',
    storeKeyword: '西九龍中心',
    restaurantId: 'HK101341',
    utensils: true,
    stopAt: 'cart', // 嚴格停於購物車，禁止自動結帳／付款
    items: [
      {
        searchKeyword: '山嶺烏',
        productName: '山嶺烏鮮奶茶',
        subItemName: '山嶺烏鮮奶茶',
        categoryId: 1504335,
        productId: 12965881,
        bundledUid: 56497408,
        subProductId: 12968684,
        unitPrice: 33,
        quantity: 2,
        iceOption: '凍(L) - 少冰',
        sweetnessOption: '走糖',
        toppingKeyword: '晶球',
        modifiers: [
          { groupId: 7258061, id: 48560560, p: 0, n: '凍(L) - 少冰', q: 1 },
          { groupId: 7258062, id: 48560686, p: 0, n: '走糖', q: 1 },
          { groupId: 7271463, id: 48666968, p: 4, n: '加 晶球 (+$4.0)', q: 1, mmid: 248611 },
        ],
      },
    ],
  };

  // ---------- Liquid Glass HUD Toast ----------
  function ensureHud() {
    let el = document.getElementById('lb-oneclick-hud');
    if (el) return el;
    el = document.createElement('div');
    el.id = 'lb-oneclick-hud';
    Object.assign(el.style, {
      position: 'fixed',
      left: '50%',
      top: '14px',
      transform: 'translateX(-50%)',
      zIndex: '2147483647',
      maxWidth: '92vw',
      width: '360px',
      padding: '12px 16px',
      borderRadius: '18px',
      background: 'rgba(255, 255, 255, 0.90)',
      backdropFilter: 'blur(18px) saturate(180%)',
      WebkitBackdropFilter: 'blur(18px) saturate(180%)',
      border: '1px solid rgba(255, 255, 255, 0.80)',
      boxShadow: '0 12px 32px rgba(15, 23, 42, 0.16)',
      color: '#0F172A',
      fontFamily: '-apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang HK", sans-serif',
      fontSize: '13.5px',
      lineHeight: '1.45',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: '10px',
    });
    document.body.appendChild(el);
    return el;
  }

  function showHud(message, tone = 'info', autoHideMs = 0) {
    const hud = ensureHud();
    hud.dataset.tone = tone;
    const dotColor =
      tone === 'ok' ? '#10B981' : tone === 'warn' ? '#F59E0B' : tone === 'err' ? '#EF4444' : '#007AFF';
    hud.innerHTML = `
      <div style="display:flex;align-items:center;gap:9px;min-width:0;">
        <span style="width:9px;height:9px;border-radius:50%;background:${dotColor};flex-shrink:0;box-shadow:0 0 0 3px ${dotColor}26;"></span>
        <span style="font-weight:600;word-break:break-word;">${message}</span>
      </div>
      <button id="lb-hud-close" style="border:none;background:rgba(15,23,42,0.08);color:#334155;border-radius:999px;width:24px;height:24px;font-size:13px;cursor:pointer;flex-shrink:0;">✕</button>
    `;
    hud.querySelector('#lb-hud-close').onclick = () => hud.remove();
    if (autoHideMs > 0) {
      setTimeout(() => {
        if (document.body.contains(hud)) hud.remove();
      }, autoHideMs);
    }
  }

  // ---------- Common Helpers ----------
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  function genUuid() {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') {
      return window.crypto.randomUUID();
    }
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0;
      return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
    });
  }

  function isMobileLayout() {
    if (document.querySelector('link[href*="mobile.min."]') || document.querySelector('div[view]')) {
      return true;
    }
    if (document.querySelector('link[href*="desktop.min."]') || document.querySelector('.c-top-bar')) {
      return false;
    }
    return /iPhone|iPad|iPod|Android|Mobile/i.test(navigator.userAgent);
  }

  function readExistingCartItems() {
    try {
      const raw = localStorage.getItem(EATS365_CONFIG.lsKey);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      const ci = parsed?.cart?.ci || parsed?.ci;
      return Array.isArray(ci) ? ci : [];
    } catch {
      return [];
    }
  }

  /**
   * 統一將 v2.1 多杯格式（preset.items[]）及舊版 v1/v2.0 單杯格式（preset.eats365）標準化為 items 陣列
   */
  function normalizeOrderPayload(rawPreset) {
    const base = rawPreset || DEFAULT_PRESET;
    const storeName = base.storeName || DEFAULT_PRESET.storeName;
    const restaurantId = base.restaurantId || base.eats365?.restaurantId || 'HK101341';
    const utensils = base.utensils !== undefined ? Boolean(base.utensils) : true;

    if (Array.isArray(base.items) && base.items.length > 0) {
      const items = base.items
        .map((it) => ({
          productId: Number(it.productId || it.id),
          categoryId: Number(it.categoryId || it.cid || 1504335),
          productName: it.productName || it.n || '飲品',
          bundledUid: Number(it.bundledUid || it.bi || 0),
          subProductId: Number(it.subProductId || it.subId || 0),
          subItemName: it.subItemName || it.subName || it.productName || it.n || '飲品',
          unitPrice: Number(it.unitPrice || it.p || 0),
          quantity: Math.max(1, Number(it.quantity || it.q || 1)),
          searchKeyword: it.searchKeyword || (it.productName || it.n || '').slice(0, 3),
          iceOption: it.iceOption || '',
          sweetnessOption: it.sweetnessOption || '',
          toppingKeyword: it.toppingKeyword || '',
          modifiers: Array.isArray(it.modifiers)
            ? it.modifiers.map((m) => ({
                id: Number(m.id),
                p: Number(m.p || 0),
                n: m.n || '',
                q: Math.max(1, Number(m.q || 1)),
                ...(m.mmid != null ? { mmid: Number(m.mmid) } : {}),
              }))
            : [],
        }))
        .filter((it) => it.productId > 0);
      if (items.length > 0) {
        return { storeName, storeKeyword: base.storeKeyword || '西九龍中心', restaurantId, utensils, items };
      }
    }

    // 向下相容 v1 / v2.0 單杯格式
    const legacy = base.eats365 || DEFAULT_PRESET.items[0];
    return {
      storeName,
      storeKeyword: base.storeKeyword || '西九龍中心',
      restaurantId: legacy.restaurantId || restaurantId,
      utensils,
      items: [
        {
          productId: Number(legacy.productId || 12965881),
          categoryId: Number(legacy.categoryId || 1504335),
          productName: base.productName || '山嶺烏鮮奶茶',
          bundledUid: Number(legacy.bundledUid || 56497408),
          subProductId: Number(legacy.subProductId || 12968684),
          subItemName: base.subItemName || base.productName || '山嶺烏鮮奶茶',
          unitPrice: Number(base.unitPrice || 33),
          quantity: Math.max(1, Number(base.quantity || 2)),
          searchKeyword: base.searchKeyword || '山嶺烏',
          iceOption: base.iceOption || '凍(L) - 少冰',
          sweetnessOption: base.sweetnessOption || '走糖',
          toppingKeyword: base.toppingKeyword || '晶球',
          modifiers: Array.isArray(legacy.modifiers) ? legacy.modifiers : DEFAULT_PRESET.items[0].modifiers,
        },
      ],
    };
  }

  function isVisible(el) {
    if (!el) return false;
    const rect = el.getBoundingClientRect();
    const style = window.getComputedStyle(el);
    return (
      rect.width > 0 &&
      rect.height > 0 &&
      style.visibility !== 'hidden' &&
      style.display !== 'none' &&
      parseFloat(style.opacity || '1') > 0
    );
  }

  function hasVisibleSoldOutBadge(container) {
    if (!container) return false;
    const badges = Array.from(container.querySelectorAll('div, span, p')).filter((el) => {
      if (!isVisible(el)) return false;
      const t = (el.textContent || '').trim();
      return /^(售罄|賣晒|Sold\s*out)$/i.test(t);
    });
    return badges.length > 0;
  }

  function getActiveScope() {
    const views = Array.from(document.querySelectorAll('[view]')).filter(isVisible);
    if (views.length > 0) return views[views.length - 1];
    const dialogs = Array.from(document.querySelectorAll('[role="dialog"]')).filter(isVisible);
    if (dialogs.length > 0) return dialogs[dialogs.length - 1];
    return document;
  }

  function findClickableByText(text, exact = false, root = document) {
    const candidates = Array.from(
      root.querySelectorAll('button, a, label, [role="button"], [role="radio"], [role="checkbox"], li, div, span')
    ).filter(isVisible);

    const matched = candidates.filter((el) => {
      const t = (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim();
      if (!t) return false;
      return exact ? t === text : t.includes(text);
    });

    if (!matched.length) return null;
    matched.sort((a, b) => (a.innerText || '').length - (b.innerText || '').length);
    return matched[0];
  }

  async function waitFor(fn, label, timeoutMs = 9000, intervalMs = 220) {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      const res = fn();
      if (res) return res;
      await sleep(intervalMs);
    }
    throw new Error(`逾時找不到元素：${label}`);
  }

  function setInputValue(input, value) {
    const nativeSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')?.set;
    if (nativeSetter) {
      nativeSetter.call(input, value);
    } else {
      input.value = value;
    }
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function checkSoldOutOrClosedDom() {
    const bodyText = document.body.innerText || '';
    if (/休息中|暫停營業|已截單|目前不接受訂購/.test(bodyText)) {
      return '分店目前休息中或暫停接單，已安全中止。';
    }
    return null;
  }

  function hasExistingCartItemsDom() {
    if (readExistingCartItems().length > 0) return true;
    const cartBar = Array.from(document.querySelectorAll('button, div, a')).find((el) => {
      if (!isVisible(el)) return false;
      const rect = el.getBoundingClientRect();
      const txt = (el.innerText || '').trim();
      return rect.bottom > window.innerHeight - 130 && /^\$\d+(\.\d+)?$/.test(txt);
    });
    return Boolean(cartBar);
  }

  // ---------- v2.1 Multi-Item Fast Injection (Same-Origin API + localStorage) ----------
  async function ensureSession(isMobile) {
    let session = localStorage.getItem('session');
    if (session && session.length >= 16) return session;
    if (isMobile) {
      try {
        const res = await fetch('/hk/web-api/user/session/create', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: '{}',
        });
        if (res.ok) {
          const data = await res.json();
          session = data?.[EATS365_CONFIG.sessionHeader] || data?.body?.session || data?.session;
        }
      } catch {
        // ignore and generate local UUID
      }
    }
    if (!session) session = genUuid().toUpperCase();
    localStorage.setItem('session', session);
    return session;
  }

  function buildApiHeaders(session, restaurantId, isMobile) {
    const infoObj = {
      c: 'HK',
      l: 'tc',
      p: 'ladybobohk',
      o: EATS365_CONFIG.oemId,
      t: 'multiple',
      rc: restaurantId,
      if: false,
      hm: location.hostname || 'app.eats365pos.com',
      im: Boolean(isMobile),
      identifier: session,
    };
    return {
      'content-type': 'application/json',
      info: btoa(JSON.stringify(infoObj)),
      [EATS365_CONFIG.sessionHeader]: session,
    };
  }

  async function runApiOrStorageInjection(rawPreset) {
    const order = normalizeOrderPayload(rawPreset);
    if (!order.items.length) return 'fallback';

    const t0 = performance.now();
    const totalCups = order.items.reduce((sum, it) => sum + it.quantity, 0);

    // Guardrail 1: 非空購物車防護（0ms 檢查 localStorage）
    const existingItems = readExistingCartItems();
    if (existingItems.length > 0) {
      const existingQty = existingItems.reduce((sum, item) => sum + (Number(item.q) || 1), 0);
      showHud(
        `偵測到購物車本身已有 ${existingQty} 件飲品，為免重複落單已安全暫停，請先檢查購物車。`,
        'warn'
      );
      return 'done';
    }

    showHud(`v2 直塞：核驗 ${order.storeName} 營業狀態與庫存…`, 'info');
    const isMobile = isMobileLayout();
    const session = await ensureSession(isMobile);
    const headers = buildApiHeaders(session, order.restaurantId, isMobile);

    // Guardrail 2: 單次 API 核驗分店營業狀態＋所有飲品與配料合計庫存
    const detailsRes = await fetch('/hk/web-api/restaurant/details/get', {
      method: 'POST',
      headers,
      body: '{}',
    });
    if (!detailsRes.ok) {
      throw new Error(`restaurant/details/get HTTP ${detailsRes.status}`);
    }
    const detailsJson = await detailsRes.json();
    const restaurant = detailsJson?.restaurant;
    if (!restaurant) {
      throw new Error('restaurant/details/get 缺少 restaurant 欄位');
    }

    const op = restaurant.operation || {};
    const pickup = restaurant.orderMode?.pickup || {};
    if (
      restaurant.isLicenseActive === false ||
      op.isOnline === false ||
      op.isStarted === false ||
      pickup.enabled === false ||
      pickup.available === false
    ) {
      showHud(`${order.storeName} 目前休息中或暫停外賣自取，已安全中止。`, 'warn');
      return 'done';
    }

    // 核對香港時區當日營業時間（Eats365 非營業時段 isOnline 仍可能為 true，須比對 operationPeriod）
    if (Array.isArray(op.operationPeriod) && op.operationPeriod.length > 0) {
      try {
        const tz = restaurant.timezone || 'Asia/Hong_Kong';
        const parts = new Intl.DateTimeFormat('en-GB', {
          timeZone: tz,
          weekday: 'short',
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
        }).formatToParts(new Date());
        const wkMap = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 };
        const dayNum = wkMap[parts.find((p) => p.type === 'weekday')?.value];
        const hh = Number(parts.find((p) => p.type === 'hour')?.value || 0);
        const mm = Number(parts.find((p) => p.type === 'minute')?.value || 0);
        const nowMin = (hh === 24 ? 0 : hh) * 60 + mm;
        const todaySpec = op.operationPeriod.find((d) => Number(d.dayOfWeek) === dayNum);
        const periods = todaySpec?.period || [];
        if (periods.length > 0) {
          const isOpenNow = periods.some((p) => {
            const [oh, om] = String(p.openingTime || '00:00').split(':').map(Number);
            const [ch, cm] = String(p.closingTime || '23:59').split(':').map(Number);
            return nowMin >= oh * 60 + om && nowMin < ch * 60 + cm;
          });
          if (!isOpenNow) {
            const hoursStr = periods.map((p) => `${p.openingTime}-${p.closingTime}`).join(' / ');
            showHud(`${order.storeName} 現為非營業時段（今日營業：${hoursStr}），已安全中止。`, 'warn');
            return 'done';
          }
        }
      } catch {
        // 若瀏覽器不支援 timeZone 檢查則交由 Eats365 自行判斷
      }
    }

    // 匯總每款商品與配料所需總數並對照即時庫存
    const remProd = restaurant.remaining_quantity?.product || {};
    const remMod = restaurant.remaining_quantity?.master_modifier || {};
    const prodNeed = new Map();
    const modNeed = new Map();

    for (const it of order.items) {
      const pKey = String(it.productId);
      prodNeed.set(pKey, { name: it.productName, need: (prodNeed.get(pKey)?.need || 0) + it.quantity });
      if (it.subProductId) {
        const sKey = String(it.subProductId);
        prodNeed.set(sKey, { name: it.productName, need: (prodNeed.get(sKey)?.need || 0) + it.quantity });
      }
      for (const m of it.modifiers || []) {
        if (m.mmid != null) {
          const mKey = String(m.mmid);
          const addNeed = (Number(m.q) || 1) * it.quantity;
          modNeed.set(mKey, { name: m.n, need: (modNeed.get(mKey)?.need || 0) + addNeed });
        }
      }
    }

    for (const [pKey, info] of prodNeed.entries()) {
      const rem = remProd[pKey];
      if (typeof rem === 'number' && rem >= 0 && rem < info.need) {
        showHud(`${info.name} 目前售罄或庫存不足（餘 ${rem}），已安全中止。`, 'warn');
        return 'done';
      }
    }

    for (const [mKey, info] of modNeed.entries()) {
      const rem = remMod[mKey];
      if (typeof rem === 'number' && rem >= 0 && rem < info.need) {
        showHud(`配料「${info.name}」目前售罄或庫存不足（餘 ${rem}），已安全中止。`, 'warn');
        return 'done';
      }
    }

    // Step 2: 呼叫 order/calculate 組裝單杯或多杯購物車
    showHud(`v2 直塞：組裝 ${totalCups} 杯飲品…`, 'info');
    const nowRef = Date.now();
    const ciPayload = order.items.map((it, idx) => {
      const mods = (it.modifiers || []).map((m) => ({
        id: m.id,
        p: m.p,
        n: m.n,
        q: m.q || 1,
      }));
      const baseItem = {
        id: it.productId,
        rid: genUuid(),
        cid: it.categoryId,
        n: it.productName,
        q: it.quantity,
        r: '',
        ja: true,
      };
      if (it.bundledUid && it.subProductId) {
        baseItem.ic = true;
        baseItem.b = [
          {
            ref: nowRef + idx,
            bi: it.bundledUid,
            id: it.subProductId,
            q: 1,
            r: '',
            n: it.subItemName || it.productName,
            m: mods,
          },
        ];
      } else {
        baseItem.ic = false;
        baseItem.m = mods;
      }
      return baseItem;
    });

    const calcRes = await fetch('/hk/web-api/order/calculate', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        cart: { o: 'pickup', t: 0, bi: {}, r: {}, ci: ciPayload },
        option: { isMenuPage: false, bundlePromotion: true },
      }),
    });
    if (!calcRes.ok) {
      throw new Error(`order/calculate HTTP ${calcRes.status}`);
    }
    const calcJson = await calcRes.json();
    const c = calcJson?.body?.c;
    if (!c || !Array.isArray(c.ci) || c.ci.length === 0) {
      throw new Error('order/calculate 回傳購物車異常');
    }

    const unavailable = c.ci.find((x) => x.ia === false);
    if (unavailable) {
      showHud(`${unavailable.n || '部分飲品'} 目前無法供應，已安全中止。`, 'warn');
      return 'done';
    }

    // Step 3: 按手機／桌面寫入原生 localStorage Schema
    // 桌面版 /cart 元件會驗證完整分店物件（含 operation、details、info），須讓 details/get 優先於 order/calculate 精簡版 c.r
    const desktopRestaurant = { ...(c.r || {}), ...restaurant };
    const storageValue = isMobile
      ? {
          cart: {
            o: c.o || 'pickup',
            t: 0,
            bi: {
              fp: c.bi.fp,
              df: c.bi.df || 0,
              tp: c.bi.tp,
              d: c.bi.d || 0,
            },
            r: c.r,
            cutlery: false, // 跳轉 /cart 後以點擊事件切為 ON，確保「即棄餐具將會隨餐附送」同步顯示
            partySize: c.partySize || 1,
            ci: c.ci,
            pointRedemption: [],
            coupons: [],
          },
          freeItemList: [],
        }
      : {
          ci: c.ci,
          freeItems: c.freeItems || [],
          giveAwayProductSelections: [],
          handledRedemptionTokens: {},
          o: c.o || 'pickup',
          t: 0,
          bi: {
            fp: c.bi.fp,
            df: c.bi.df || 0,
            tp: c.bi.tp,
            d: c.bi.d || 0,
            surcharges: [],
          },
          r: desktopRestaurant,
          pointEquivalentAmount: 0,
          pointRedemption: [],
          coupons: [],
        };

    localStorage.setItem(EATS365_CONFIG.lsKey, JSON.stringify(storageValue));

    const apiMs = Math.round(performance.now() - t0);
    const firstName = order.items[0].productName;
    const summaryName =
      order.items.length === 1 ? `${totalCups} 杯${firstName}` : `${totalCups} 杯飲品（${order.items.length} 款）`;

    sessionStorage.setItem(
      EATS365_CONFIG.postCartFlagKey,
      JSON.stringify({
        utensils: Boolean(order.utensils),
        quantity: totalCups,
        productName: firstName,
        summaryName,
        total: c.bi.tp,
        apiMs,
        startedAt: Date.now(),
      })
    );

    showHud(`已寫入 ${summaryName}（$${Number(c.bi.tp).toFixed(2)}），正在前往購物車…`, 'info');
    if (window.location.pathname === EATS365_CONFIG.cartPath) {
      window.location.reload();
    } else {
      window.location.href = EATS365_CONFIG.cartPath;
    }
    return 'done';
  }

  // ---------- Post-Cart Finalizer (Ensure Utensils ON & Hard Stop) ----------
  async function ensureUtensilsOnInCart() {
    const cb = await waitFor(
      () =>
        document.querySelector('label.toggle input[type="checkbox"]') ||
        document.querySelector('div[view="cart"] input[type="checkbox"]') ||
        document.querySelector('input[type="checkbox"]'),
      '餐具開關',
      7000
    ).catch(() => null);

    if (!cb) return false;

    const clickToggle = () => {
      const slider = cb.closest('label.toggle')?.querySelector('span.slider');
      if (slider) {
        slider.click();
        return;
      }
      const wrapper = cb.closest('label') || cb.parentElement;
      if (wrapper) {
        wrapper.click();
      } else {
        cb.click();
      }
    };

    if (!cb.checked) {
      clickToggle();
      await sleep(280);
    }
    if (!cb.checked) {
      cb.click();
      await sleep(280);
    }
    return Boolean(cb.checked);
  }

  async function runPostCartFinalize() {
    if (!window.location.pathname.includes('/cart')) return false;
    const raw = sessionStorage.getItem(EATS365_CONFIG.postCartFlagKey);
    if (!raw) return false;

    sessionStorage.removeItem(EATS365_CONFIG.postCartFlagKey);
    let task;
    try {
      task = JSON.parse(raw);
    } catch {
      return false;
    }

    if (Date.now() - (task.startedAt || 0) > 60000) return false;

    showHud('正在核對購物車並設定餐具…', 'info');
    await waitFor(
      () => (document.body.innerText || '').includes(task.productName || '鮮奶茶'),
      '購物車飲品項目',
      9000
    );

    let utensilsOk = true;
    if (task.utensils) {
      utensilsOk = await ensureUtensilsOnInCart();
    }

    const totalStr = Number(task.total || 0).toFixed(2);
    const totalSec = ((Date.now() - (task.startedAt || Date.now()) + (task.apiMs || 0)) / 1000).toFixed(1);
    const utensilsLabel = task.utensils ? (utensilsOk ? '＋餐具 ON' : '（請手動確認餐具開關）') : '（無需餐具）';
    const summaryLabel = task.summaryName || `${task.quantity} 杯${task.productName}`;

    // 嚴格停喺購物車畫面，絕對唔撳「結帳」或付款
    showHud(
      `v2 直塞完成（${totalSec}s）！已備妥 ${summaryLabel}（$${totalStr}）${utensilsLabel}，請核對後手動結帳。`,
      'ok'
    );
    return true;
  }

  // ---------- v1.5 Calibrated DOM Fallback Automation (Single-Item Fallback) ----------
  async function runDomAutomation(rawPreset) {
    const order = normalizeOrderPayload(rawPreset);
    const first = order.items[0];
    if (!first) return;
    const isMobile = isMobileLayout();
    showHud('啟動 DOM 備援模式…', 'info');
    await sleep(500);

    const closedErr = checkSoldOutOrClosedDom();
    if (closedErr) {
      showHud(closedErr, 'warn');
      return;
    }
    if (hasExistingCartItemsDom()) {
      showHud('偵測到購物車本身已有飲品，為免重複落單已安全暫停，請先檢查購物車。', 'warn');
      return;
    }

    if (!window.location.pathname.includes('/menu')) {
      showHud(`步驟 1/7：揀選 ${order.storeName}…`, 'info');
      const storeLink = await waitFor(
        () => document.querySelector('a[href*="5c101341"]') || findClickableByText(order.storeKeyword),
        order.storeName
      );
      storeLink.click();
      await waitFor(() => window.location.pathname.includes('/menu'), '進入分店菜單頁', 10000);
      await sleep(800);
    }

    const storeClosedErr = checkSoldOutOrClosedDom();
    if (storeClosedErr) {
      showHud(storeClosedErr, 'warn');
      return;
    }
    if (hasExistingCartItemsDom()) {
      showHud('偵測到購物車本身已有飲品，為免重複落單已安全暫停，請先檢查購物車。', 'warn');
      return;
    }

    showHud(`步驟 2/7：搜尋「${first.searchKeyword}」…`, 'info');
    if (isMobile) {
      const searchBtn = await waitFor(() => findClickableByText('在菜單中搜索'), '在菜單中搜索');
      searchBtn.click();
      await sleep(400);
      const searchInp = await waitFor(() => document.querySelector('div[view="item-search"] input'), '手機搜尋輸入框');
      searchInp.focus();
      setInputValue(searchInp, first.searchKeyword);
      await sleep(800);
    } else {
      const searchInp = await waitFor(
        () => document.querySelector('input[type="text"][placeholder="在菜單中搜索"], input[placeholder*="搜索"]'),
        '桌面搜尋輸入框'
      );
      searchInp.focus();
      setInputValue(searchInp, first.searchKeyword);
      searchInp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true }));
      searchInp.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', code: 'Enter', bubbles: true }));
      await sleep(800);
    }

    showHud(`步驟 3/7：揀選 ${first.productName}…`, 'info');
    const searchScope = document.querySelector('div[view="item-search"]') || document;
    const productEl = await waitFor(
      () =>
        document.querySelector(`#menu_product_${first.productId}`) ||
        searchScope.querySelector(`span[id="${first.productId}"]`)?.closest('div')?.parentElement ||
        findClickableByText(first.productName, true, searchScope) ||
        findClickableByText(first.productName, false, searchScope),
      first.productName
    );
    if (hasVisibleSoldOutBadge(productEl)) {
      showHud(`${first.productName} 目前售罄，已安全中止。`, 'warn');
      return;
    }
    productEl.click();
    await sleep(900);

    showHud('步驟 4/7：開啟自訂選項…', 'info');
    const customOptionBtn = await waitFor(() => {
      const scope = getActiveScope();
      return (
        Array.from(scope.querySelectorAll('.c-food-option')).find((el) =>
          (el.innerText || '').includes('可自訂選項')
        ) || findClickableByText('可自訂選項', false, scope)
      );
    }, '可自訂選項');
    customOptionBtn.click();
    await sleep(900);

    showHud('步驟 5/7：套用自訂選項…', 'info');
    const modScope = getActiveScope();
    for (const m of first.modifiers || []) {
      const el = await waitFor(
        () =>
          modScope.querySelector(`[sku-option-value-id="${m.id}"]`) ||
          findClickableByText(m.n, true, modScope) ||
          findClickableByText(m.n.replace(/\s*\(.*\)/, ''), false, modScope),
        m.n
      );
      if (hasVisibleSoldOutBadge(el)) {
        showHud(`選項「${m.n}」目前售罄，已安全中止。`, 'warn');
        return;
      }
      el.click();
      await sleep(250);
    }

    const saveBtn = await waitFor(
      () =>
        modScope.querySelector('.c-modal__bottom .c-add-to-cart-btn') ||
        findClickableByText('儲存', true, modScope) ||
        findClickableByText('儲存', false, modScope),
      '儲存按鈕'
    );
    saveBtn.click();
    await sleep(800);

    showHud('步驟 6/7：加入購物車…', 'info');
    const addScope = getActiveScope();
    const addBtn = await waitFor(
      () =>
        addScope.querySelector('.c-add-to-cart-btn.c-btn--primary') ||
        findClickableByText('加入 $', false, addScope) ||
        findClickableByText('加入', false, addScope),
      '加入購物車按鈕'
    );
    addBtn.click();
    await sleep(1100);

    showHud(`步驟 7/7：調整數量並前往購物車…`, 'info');
    const clicksNeeded = Math.max(0, first.quantity - 1);
    if (!isMobile && clicksNeeded > 0) {
      for (let i = 0; i < clicksNeeded; i++) {
        const plusBtn = await waitFor(() => document.querySelector('.c-qty-control__btn--plus'), '桌面側欄 + 按鈕');
        plusBtn.click();
        await sleep(500);
      }
    } else if (isMobile && clicksNeeded > 0) {
      try {
        const raw = localStorage.getItem(EATS365_CONFIG.lsKey);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed?.cart?.ci?.[0]) {
            parsed.cart.ci[0].q = first.quantity;
            localStorage.setItem(EATS365_CONFIG.lsKey, JSON.stringify(parsed));
          }
        }
      } catch {
        // ignore
      }
    }

    sessionStorage.setItem(
      EATS365_CONFIG.postCartFlagKey,
      JSON.stringify({
        utensils: Boolean(order.utensils),
        quantity: first.quantity,
        productName: first.productName,
        summaryName: `${first.quantity} 杯${first.productName}`,
        total: first.unitPrice * first.quantity,
        apiMs: 0,
        startedAt: Date.now(),
      })
    );
    window.location.href = EATS365_CONFIG.cartPath;
  }

  // ---------- Entrypoint: Parse URL Query (?lb_order=) or Hash (#ladybobo_order=) ----------
  function parseOrderFromUrl() {
    const params = new URLSearchParams(window.location.search || '');
    const qVal = params.get('lb_order');
    if (qVal) {
      try {
        return JSON.parse(decodeURIComponent(atob(qVal)));
      } catch {
        return DEFAULT_PRESET;
      }
    }
    const hash = window.location.hash || '';
    const match = hash.match(/ladybobo_order=([^&]+)/);
    if (!match) return null;
    try {
      return JSON.parse(decodeURIComponent(atob(decodeURIComponent(match[1]))));
    } catch {
      return DEFAULT_PRESET;
    }
  }

  function cleanOrderParamsFromUrl() {
    const url = new URL(window.location.href);
    let changed = false;
    if (url.searchParams.has('lb_order')) {
      url.searchParams.delete('lb_order');
      changed = true;
    }
    if (url.hash.includes('ladybobo_order=')) {
      url.hash = '';
      changed = true;
    }
    if (changed) {
      history.replaceState(null, '', url.pathname + url.search + url.hash);
    }
  }

  async function boot(manualPreset = null) {
    if (!manualPreset) {
      const finalized = await runPostCartFinalize().catch((err) => {
        console.error('[LadyBobo OneClick PostCart]', err);
        showHud(`購物車核對異常：${err.message}`, 'err');
        return true;
      });
      if (finalized) return;
    }

    const preset = manualPreset || parseOrderFromUrl();
    if (!preset) return;

    if (!manualPreset) {
      cleanOrderParamsFromUrl();
    }

    try {
      if (INJECTION_MODE === 'fast_inject') {
        try {
          const outcome = await runApiOrStorageInjection(preset);
          if (outcome === 'done') return;
        } catch (apiErr) {
          console.warn('[LadyBobo OneClick] fast_inject 失敗，自動切換 DOM 備援模式：', apiErr);
          showHud('直塞模式遇異常，自動切換 DOM 備援…', 'info');
        }
      }
      await runDomAutomation(preset);
    } catch (err) {
      console.error('[LadyBobo OneClick]', err);
      showHud(`自動落單已安全停手：${err.message}`, 'err');
    }
  }

  window.__LADYBOBO_RUN__ = (customPreset) => boot(customPreset || DEFAULT_PRESET);
  boot();
})();
