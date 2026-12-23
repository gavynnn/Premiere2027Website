// Offline rendering checks. Run with the same Playwright setup as check-cosmic-ui.mjs.
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { publicPath } from '../server.mjs';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PACKAGE || 'playwright');
const origin = 'http://premiere.test';
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  const failures = [];
  page.on('pageerror', error => failures.push(error.message));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin === origin && url.pathname.startsWith('/api/')) return route.fulfill({ json: { available: false } });
    const path = url.origin === origin && publicPath(url.pathname);
    if (path) return route.fulfill({ path });
    failures.push(url.pathname);
    return route.abort();
  });
  await page.addInitScript(() => localStorage.setItem('premiere-language-hint-seen', '1'));
  mkdirSync('tmp', { recursive: true });
  const sizes = [[320, 568], [375, 812], [390, 844], [430, 932], [710, 850], [720, 960], [820, 1180], [844, 390], [1024, 768], [1280, 720], [1440, 900]];
  for (const language of ['en', 'id']) {
    await page.goto(origin + '/merch.html?lang=' + language);
    await page.evaluate(() => document.fonts.ready);
    assert.equal(await page.locator('html').getAttribute('lang'), language);
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height });
      const result = await page.evaluate(() => {
        const clipped = [...document.querySelectorAll('main article, main a, main button, main h2, main dl, main dd')]
          .filter(el => el.clientWidth && el.scrollWidth > el.clientWidth + 1).map(el => el.innerText);
        const prices = [...document.querySelectorAll('main dd')].map(el => el.getBoundingClientRect());
        const loaded = [...document.querySelectorAll('.merch-product .merch-shirt use')].every(el => el.getBBox().width > 0);
        return { clipped, loaded, overflow: document.documentElement.scrollWidth > innerWidth,
          priceBottom: Math.max(...prices.map(rect => rect.bottom)) };
      });
      const label = language + ' ' + width + 'x' + height;
      assert.deepEqual(result.clipped, [], label);
      assert.ok(result.loaded && !result.overflow, label);
      if (width >= 1024) assert.ok(result.priceBottom <= height, label + ' prices end at ' + result.priceBottom);
      if ([320, 390, 720, 1280, 1440].includes(width)) {
        await page.screenshot({ path: 'tmp/merch-' + language + '-' + width + '.png', fullPage: true });
      }
    }
  }
  assert.deepEqual(failures, []);
  console.log('Merch layout passed in both languages across ' + sizes.length + ' screen sizes.');
} finally {
  await browser.close();
}
