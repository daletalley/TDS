const assert = require('node:assert/strict');
const fs = require('node:fs');
const playwright = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = process.env.TDS_PREVIEW_URL || 'http://127.0.0.1:4174';
const out = process.env.TDS_OUTPUT_DIR || 'output/motion';
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const browser = await playwright[process.env.TDS_BROWSER || 'chromium'].launch({ headless: true, ...(process.env.TDS_BROWSER_PATH ? { executablePath: process.env.TDS_BROWSER_PATH } : {}) });
  const context = await browser.newContext({ viewport: { width: 390, height: 700 }, reducedMotion: 'no-preference' });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  try {
    for (const [name, route] of [['home', '/'], ['automate', '/automate/']]) {
      await page.goto(base + route);
      await page.waitForTimeout(500);
      const nav = page.locator('.tds-bar');
      await page.evaluate(() => window.scrollTo(0, Math.min(700, document.documentElement.scrollHeight - innerHeight)));
      await page.waitForFunction(() => document.querySelector('.tds-bar').classList.contains('is-away'));
      await page.waitForTimeout(360);
      const hidden = await nav.boundingBox();
      assert(hidden.y + hidden.height <= 1, `${name}: navigation clears the viewport when scrolling down`);
      if (name === 'home') await page.screenshot({ path: `${out}/nav-down-390.png` });
      await page.evaluate(() => window.scrollBy(0, -120));
      await page.waitForFunction(() => !document.querySelector('.tds-bar').classList.contains('is-away'));
      await page.waitForTimeout(360);
      const visible = await nav.boundingBox();
      assert(visible.y >= 0 && visible.y <= 24, `${name}: navigation returns at the top of the viewport`);
      if (name === 'home') await page.screenshot({ path: `${out}/nav-up-390.png` });
      // Tiny direction changes should not make the bar flicker.
      await page.evaluate(() => window.scrollBy(0, 4));
      await page.waitForTimeout(40);
      assert.equal(await nav.evaluate(el => el.classList.contains('is-away')), false);
      console.log(`PASS ${name}: direction-aware navigation`);
    }
    await page.goto(base);
    await page.evaluate(() => window.scrollTo(0, 1100));
    await page.waitForTimeout(400);
    await page.keyboard.press('Tab');
    await page.locator('.tds-brand').first().focus();
    await page.waitForTimeout(360);
    assert.equal(await page.locator('.tds-bar').evaluate(el => el.classList.contains('is-away')), false);
    await page.evaluate(() => window.scrollBy(0, 200));
    await page.waitForTimeout(360);
    assert.equal(await page.locator('.tds-bar').evaluate(el => el.classList.contains('is-away')), false, 'Keyboard focus keeps navigation available');
    await page.locator('#menu').click();
    await page.evaluate(() => window.scrollBy(0, 200));
    await page.waitForTimeout(360);
    assert.equal(await page.locator('.tds-bar').evaluate(el => el.classList.contains('is-away')), false, 'Open mobile menu remains available');
    await page.keyboard.press('Escape');
    await page.locator('#work').scrollIntoViewIfNeeded();
    await page.waitForTimeout(600);
    await page.waitForTimeout(400);
    assert.equal(await page.locator('#work .work__shot').first().evaluate(el => getComputedStyle(el).opacity), '1', 'The first client picture has revealed');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.waitForFunction(() => document.querySelectorAll('.is-waiting').length === 0);
    assert.equal(await page.locator('.is-waiting').count(), 0, 'Preference changes reveal all pending content');
    assert.deepEqual(errors, []);
    fs.writeFileSync(`${out}/motion-verification.json`, JSON.stringify({ passed: true, checks: ['Both scrolling navs', 'Keyboard focus and mobile menu guards', 'Scroll reveal', 'Live reduced-motion preference'], errors }, null, 2));
    console.log('PASS motion, reduced motion and focus guards');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exit(1); });
