// Portfolio assets are unaltered browser captures of the real tools with sample data.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
(async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    for (const tool of ['inventory', 'exporter']) {
      const context = await browser.newContext({ viewport: { width: 1264, height: 1200 }, reducedMotion: 'reduce' });
      const page = await context.newPage();
      await page.goto(`${process.env.TDS_PREVIEW_URL || 'http://127.0.0.1:4174'}/tools/${tool}/`);
      await page.locator('#sampleBtn').click();
      await page.waitForTimeout(2500);
      const area = await page.locator('.workspace').boundingBox();
      await page.screenshot({ path: `assets/${tool}.jpg`, type: 'jpeg', quality: 88, clip: { x: area.x, y: area.y, width: 1200, height: 800 } });
      await context.close();
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exit(1); });
