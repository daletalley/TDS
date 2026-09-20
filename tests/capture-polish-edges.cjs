/* Fresh review evidence for contact, data replacement, and game view changes. */
const fs = require('node:fs');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = process.env.TDS_PREVIEW_URL || 'http://127.0.0.1:4174';
const out = process.env.TDS_OUTPUT_DIR || 'output/polish/current';
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch();
  try {
    for (const width of [1440, 390]) {
      const context = await browser.newContext({ viewport: { width, height: 900 }, hasTouch: width === 390, reducedMotion: 'reduce' });
      const page = await context.newPage();
      await page.goto(base);
      await page.screenshot({ path: `${out}/home-refined-${width}.png` });
      await page.locator('[data-snake-open]').click();
      await page.locator('[data-snake-pause]').click();
      await page.screenshot({ path: `${out}/snake-compact-${width}.png` });
      await page.locator('[data-snake-fullscreen]').click();
      await page.waitForTimeout(250);
      await page.screenshot({ path: `${out}/snake-expanded-${width}.png` });
      await page.keyboard.press('Escape');
      await page.keyboard.press('Escape');
      await page.goto(`${base}/automate/`);
      for (const [name, value] of Object.entries({ name: 'Morgan Taylor', business: 'Sample studio', email: 'morgan@example.com', tools: 'A website form and calendar', message: 'I would like to make it easier to respond to new appointment requests.' })) await page.locator(`[name="${name}"]`).fill(value);
      await page.locator('[data-contact-form] [type="submit"]').click();
      await page.screenshot({ path: `${out}/automation-draft-${width}.png` });
      await page.goto(`${base}/tools/inventory/`);
      await page.locator('#sampleBtn').click();
      await page.waitForFunction(() => document.querySelectorAll('.inventory-card').length > 0);
      const items = await page.evaluate(() => window.TDSStorage.get('tds:inventory:v1', []));
      items[0].name = 'Updated sample item';
      await page.locator('#importInput').setInputFiles({ name: 'sample.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(items)) });
      await page.locator('#confirmModal').waitFor({ state: 'visible' });
      await page.screenshot({ path: `${out}/inventory-replace-${width}.png` });
      await page.keyboard.press('Escape');
      await page.goto(`${base}/tools/exporter/`);
      await page.locator('#sourceInput').fill('a,b,c\none,two,three');
      if (!await page.locator('#columnEditor').evaluate(node => node.open)) await page.locator('#columnEditor > summary').click();
      for (const [field, label] of [['a', 'name'], ['b', 'name'], ['c', 'name_2']]) await page.locator(`[data-rename="${field}"]`).fill(label);
      await page.locator('#columnEditor').screenshot({ path: `${out}/exporter-resolved-names-${width}.png` });
      await context.close();
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exit(1); });
