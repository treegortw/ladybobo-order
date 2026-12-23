#!/usr/bin/env node
/**
 * Eats365 (圓圓小姐 Lady Bobo) Playwright 捉包偵察腳本 (v2 優化版)
 * 用途：於雲端或 macOS 本機 Antigravity 執行，攔截真實 XHR/Fetch API、localStorage/sessionStorage/IndexedDB 結構與 DOM 狀態。
 *
 * 執行方式：
 *   npm i -D playwright
 *   npx playwright install chromium
 *   node scripts/capture_eats365.mjs
 *
 * 可選環境變數：
 *   HEADLESS=1        無頭快速快照模式
 *   DEVICE=desktop    模擬桌面版 Chrome（預設為 iPhone Safari 手機版）
 *   CHROME_PATH=...   指定本機 Chrome 執行檔路徑（免下載 Playwright Chromium）
 *
 * 注意：半自動觀察模式會持續背景快照 localStorage／sessionStorage（避免關閉視窗後遺失資料），
 * 去到購物車頁＋開餐具後即停（切勿結帳），按 Enter 或直接關閉視窗即可輸出 capture_output.json。
 */

import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { chromium } from 'playwright';

const TARGET_URL = process.env.TARGET_URL || 'https://app.eats365pos.com/hk/tc/ladybobohk/';
const OUT_FILE = path.resolve(process.cwd(), 'capture_output.json');
const HEADLESS = process.env.HEADLESS === '1';
const IS_DESKTOP = process.env.DEVICE === 'desktop';
const CHROME_PATH = process.env.CHROME_PATH || undefined;

const capturedRequests = [];
let latestStorageSnapshot = {
  capturedAt: null,
  finalUrl: null,
  localStorage: {},
  sessionStorage: {},
  cookieNames: [],
  indexedDB: [],
};

async function takeStorageSnapshot(page) {
  if (!page || page.isClosed()) return;
  try {
    const snap = await page.evaluate(async () => {
      const ls = {};
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        ls[k] = localStorage.getItem(k);
      }
      const ss = {};
      for (let i = 0; i < sessionStorage.length; i++) {
        const k = sessionStorage.key(i);
        ss[k] = sessionStorage.getItem(k);
      }
      const cookieNames = document.cookie
        ? document.cookie.split(';').map((c) => c.trim().split('=')[0]).filter(Boolean)
        : [];
      let idb = [];
      if (typeof indexedDB !== 'undefined' && indexedDB.databases) {
        try {
          idb = (await indexedDB.databases()).map((d) => ({ name: d.name, version: d.version }));
        } catch {
          idb = [];
        }
      }
      return {
        finalUrl: location.href,
        localStorage: ls,
        sessionStorage: ss,
        cookieNames,
        indexedDB: idb,
      };
    });
    latestStorageSnapshot = {
      capturedAt: new Date().toISOString(),
      ...snap,
    };
  } catch {
    // Page may be navigating or closing; keep last known good snapshot
  }
}

async function main() {
  console.log(`[Capture] Launching Chromium (headless=${HEADLESS}, device=${IS_DESKTOP ? 'desktop' : 'mobile'})...`);
  const browser = await chromium.launch({
    headless: HEADLESS,
    executablePath: CHROME_PATH,
  });

  const contextOptions = IS_DESKTOP
    ? { viewport: { width: 1280, height: 900 }, locale: 'zh-HK' }
    : {
        viewport: { width: 393, height: 852 },
        userAgent:
          'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
        isMobile: true,
        hasTouch: true,
        locale: 'zh-HK',
      };

  const context = await browser.newContext(contextOptions);
  const page = await context.newPage();

  page.on('response', async (res) => {
    try {
      const req = res.request();
      const type = req.resourceType();
      if (type !== 'xhr' && type !== 'fetch') return;

      const url = res.url();
      // 過濾純靜態圖示與大型語系檔，保留 API 與頁面 JSON
      if (url.endsWith('.svg') || url.includes('/translation/release/')) return;

      const ct = (res.headers()['content-type'] || '').toLowerCase();
      let bodyText = null;
      if (ct.includes('json') || ct.includes('text') || ct === '') {
        bodyText = await res.text().catch(() => null);
      }

      let parsedJson = null;
      if (bodyText) {
        try {
          parsedJson = JSON.parse(bodyText);
        } catch {
          // keep raw preview
        }
      }

      const reqHeaders = { ...req.headers() };
      for (const k of Object.keys(reqHeaders)) {
        if (/cookie|authorization|token|csrf/i.test(k)) {
          reqHeaders[k] = `<PRESENT:${reqHeaders[k].slice(0, 12)}...>`;
        }
      }

      capturedRequests.push({
        ts: new Date().toISOString(),
        method: req.method(),
        url,
        status: res.status(),
        requestHeaders: reqHeaders,
        postData: req.postData() || null,
        responseJson: parsedJson,
        responsePreview: parsedJson ? undefined : bodyText?.slice(0, 1000),
      });

      console.log(`[API] ${res.status()} ${req.method()} ${url}`);
      if (url.includes('order/calculate') || url.includes('restaurant/details')) {
        setTimeout(() => takeStorageSnapshot(page), 350);
      }
    } catch (err) {
      console.warn('[Capture] Response inspect warning:', err.message);
    }
  });

  page.on('framenavigated', () => {
    setTimeout(() => takeStorageSnapshot(page), 500);
  });

  console.log(`[Capture] Opening ${TARGET_URL}`);
  await page.goto(TARGET_URL, { waitUntil: 'networkidle', timeout: 45000 });
  await takeStorageSnapshot(page);

  const pollTimer = setInterval(() => {
    takeStorageSnapshot(page);
  }, 2000);

  if (HEADLESS) {
    console.log('[Capture] Headless snapshot mode: waiting 5s then dumping storage & network...');
    await page.waitForTimeout(5000);
    await takeStorageSnapshot(page);
  } else {
    console.log('');
    console.log('==============================================================');
    console.log('請喺彈出嘅瀏覽器內完成一次正常點餐步驟（去到購物車頁＋開餐具即停，切勿結帳）！');
    console.log('完成後於此終端按 [Enter] 或直接關閉瀏覽器視窗，腳本會自動儲存 capture_output.json。');
    console.log('==============================================================');
    console.log('');

    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    await new Promise((resolve) => {
      const done = () => {
        rl.close();
        resolve();
      };
      rl.once('line', done);
      page.once('close', done);
      browser.once('disconnected', done);
    });
    await takeStorageSnapshot(page);
  }

  clearInterval(pollTimer);

  const output = {
    capturedAt: new Date().toISOString(),
    targetUrl: TARGET_URL,
    device: IS_DESKTOP ? 'desktop' : 'mobile',
    totalApiCalls: capturedRequests.length,
    storageSnapshot: latestStorageSnapshot,
    requests: capturedRequests,
  };

  fs.writeFileSync(OUT_FILE, JSON.stringify(output, null, 2), 'utf-8');
  console.log(`[Capture] Done! Saved ${capturedRequests.length} API calls & ${Object.keys(latestStorageSnapshot.localStorage).length} localStorage keys to ${OUT_FILE}`);

  await browser.close().catch(() => {});
}

main().catch((err) => {
  console.error('[Capture] Fatal error:', err);
  process.exit(1);
});
