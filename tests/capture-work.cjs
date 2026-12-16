/* Refreshes the portfolio images: real captures of the apps with sample data, and of the live sites. */
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = process.env.TDS_PREVIEW_URL || 'http://127.0.0.1:4174';
const captures = {
  inventory: `${base}/inventory/`, 'list-cleaner': `${base}/list-cleaner/`, spaces: `${base}/spaces/`, cookbook: `${base}/cookbook/`,
  ...(process.env.TDS_CAPTURE_SITES && { cellwise: 'https://cellwise.app/', 'cms-kansas': 'https://www.cmskansas.com/', 'nicole-meeker': 'https://www.nicolemeeker.com/' })
};
(async () => {
  const browser = await chromium.launch({ headless: true, ...(process.env.TDS_BROWSER_PATH ? { executablePath: process.env.TDS_BROWSER_PATH } : {}) });
  try {
    for (const [name, url] of Object.entries(captures)) {
      // Apps are captured closer in, so they stay readable at card size.
      const own = url.startsWith(base);
      const page = await browser.newPage({ viewport: own ? { width: 1005, height: 670 } : { width: 1200, height: 800 }, deviceScaleFactor: own ? 1.6 : 1, reducedMotion: 'reduce' });
      await page.goto(url, { waitUntil: 'load' });
      await page.waitForTimeout(own ? 600 : 3500);
      await page.screenshot({ path: `assets/${name}.jpg`, type: 'jpeg', quality: 86 });
      await page.close();
    }
    if (process.env.TDS_CAPTURE_SITES) {
      const phone = await browser.newPage({ viewport: { width: 390, height: 780 }, deviceScaleFactor: 2, isMobile: true, reducedMotion: 'reduce' });
      await phone.goto('https://daleskc.com/', { waitUntil: 'load' });
      await phone.waitForTimeout(3500);
      await phone.screenshot({ path: 'assets/dales-auto-body-phone.jpg', type: 'jpeg', quality: 84 });
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exit(1); });
