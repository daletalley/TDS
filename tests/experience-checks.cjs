/* Keyboard, progressive-enhancement and enlarged-text regressions. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const playwright = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = process.env.TDS_PREVIEW_URL || 'http://127.0.0.1:4174';
const output = process.env.TDS_OUTPUT_DIR || 'output/playwright';
fs.mkdirSync(output, { recursive: true });
(async () => {
  const browser = await playwright[process.env.TDS_BROWSER || 'chromium'].launch({ headless: true, ...(process.env.TDS_BROWSER_PATH ? { executablePath: process.env.TDS_BROWSER_PATH } : {}) });
  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(base + '/');
    await page.locator('#menu').focus();
    await page.keyboard.press('Enter');
    // Safari's OS setting controls whether Tab visits links; test their native
    // keyboard activation independently of that external preference.
    await page.locator('#nav').getByRole('link', { name: 'Contact', exact: true }).focus();
    await page.keyboard.press('Enter');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'contact');
    assert.equal(await page.locator('#nav').isVisible(), false);
    await page.locator('[data-contact-form] [type="submit"]').click();
    await page.locator('[name="name"]').fill('Sample Visitor');
    assert.equal(await page.locator('[name="name"]').evaluate(el => el.validity.customError), false);
    await page.goto(base + '/automate/');
    await page.locator('#demo-run').click();
    assert.equal(await page.locator('#workflow-demo').getAttribute('data-state'), 'completed');
    await page.locator('#demo-inquiry').fill('A new fictional inquiry for the local example.');
    assert.equal(await page.locator('#workflow-demo').getAttribute('data-state'), 'idle');
    assert.equal(await page.locator('.activity-result:visible').count(), 0);
    await page.locator('#demo-run').click();
    assert.match(await page.locator('.activity-result').first().innerText(), /A new fictional inquiry/);

    for (const width of [390, 768, 1440]) {
      for (const [name, route] of [['home', '/'], ['automate', '/automate/'], ['spaces', '/spaces/'], ['cookbook', '/tools/cookbook/'], ['inventory', '/tools/inventory/'], ['exporter', '/tools/exporter/']]) {
        await page.setViewportSize({ width, height: 1000 });
        await page.goto(base + route);
        await page.waitForTimeout(150);
        if (name === 'cookbook' && await page.locator('#recipeCount').innerText() === '0') await page.getByRole('button', { name: 'Load Sample', exact: true }).first().click();
        if (name === 'inventory' && await page.locator('#itemCount').innerText() === '0') await page.locator('#sampleBtn').click();
        if (name === 'exporter') await page.locator('#sampleBtn').click();
        await page.waitForTimeout(200);
        // Stress text alone, leaving geometry unchanged; this is not browser zoom.
        await page.evaluate(() => {
          const sizes = [...document.querySelectorAll('body, body *')].map(el => [el, parseFloat(getComputedStyle(el).fontSize)]);
          sizes.forEach(([el, size]) => { el.style.fontSize = `${size * 2}px`; });
        });
        await page.waitForTimeout(200);
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        assert(overflow <= 1, `${name} with 200% text overflows ${overflow}px at ${width}`);
        if ((name === 'home' || name === 'automate') && width === 390) await page.screenshot({ path: `${output}/${name}-text-200.png` });
      }
      console.log(`PASS all six populated routes at ${width}px with 200% text`);
    }
    console.log('PASS keyboard menu destination, corrected validation, demo edit invalidation, six routes with 200% text.');
    const noScript = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
    const fallback = await noScript.newPage();
    for (const route of ['/', '/automate/']) {
      await fallback.goto(base + route);
      assert.equal(await fallback.locator('#menu').isVisible(), false);
      assert.equal(await fallback.locator('#nav a:visible').count(), 4);
      assert.equal(await fallback.locator('a[href="mailto:dale@talleydigitalstudio.com"]:visible').count() > 0, true);
      assert.equal(await fallback.locator('[data-contact-form] [type="submit"]').isDisabled(), true);
      assert.equal(await fallback.locator('[data-snake-open]:visible').count(), 0);
    }
    await fallback.getByRole('link', { name: 'Services', exact: true }).first().click();
    await fallback.waitForURL('**/index.html#services');
    assert.deepEqual(errors, []);
    console.log('PASS no-JavaScript mobile navigation and honest contact fallback.');
    fs.writeFileSync(`${output}/experience-verification.json`, JSON.stringify({ passed: true, checks: ['Keyboard navigation destination focus', 'Corrected field validation', 'Demo edits invalidate prior results', '200% text at 390/768/1440 on six populated routes', 'No-JavaScript navigation/contact fallback'], errors }, null, 2));
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exit(1); });
