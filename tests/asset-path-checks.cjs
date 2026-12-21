/* Verify the complete static site at a web root and a nested web mount. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const playwright = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = fs.realpathSync(path.resolve(__dirname, '..'));
const output = process.env.TDS_OUTPUT_DIR || 'output/playwright';
const pages = [['home', ''], ['automate', 'automate/'], ['privacy', 'privacy/'], ['kansas-city', 'kansas-city-web-design/'], ['auto-shops', 'auto-shop-websites/'], ['inventory', 'inventory/'], ['list-cleaner', 'list-cleaner/'], ['spaces', 'spaces/'], ['cookbook', 'cookbook/']];
const mime = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.png': 'image/png' };
async function serve(prefix) {
  // A nested mount deliberately rejects root requests: /shared.css must fail there.
  const server = http.createServer(async (request, response) => {
    try {
      const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
      if (!pathname.startsWith(prefix)) { response.writeHead(404).end(); return; }
      let target = path.resolve(root, pathname.slice(prefix.length));
      if (target !== root && !target.startsWith(root + path.sep)) { response.writeHead(403).end(); return; }
      if ((await fs.promises.stat(target)).isDirectory()) target = path.join(target, 'index.html');
      target = await fs.promises.realpath(target);
      if (!target.startsWith(root + path.sep)) { response.writeHead(403).end(); return; }
      const content = await fs.promises.readFile(target);
      response.writeHead(200, { 'Content-Type': mime[path.extname(target)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      response.end(content);
    } catch { response.writeHead(404).end(); }
  });
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  return { server, base: `http://127.0.0.1:${server.address().port}${prefix}` };
}

(async () => {
  fs.mkdirSync(output, { recursive: true });
  const fixtures = [];
  let browser;
  const results = [];
  try {
    fixtures.push(await serve('/'), await serve('/preview/tds/'));
    browser = await playwright[process.env.TDS_BROWSER || 'chromium'].launch({ headless: true, ...(process.env.TDS_BROWSER_PATH ? { executablePath: process.env.TDS_BROWSER_PATH } : {}) });
    const modes = [
      ['http-root', fixtures[0].base], ['http-nested', fixtures[1].base]
    ];
    for (const [mode, base] of modes) {
      const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      // Leaving a page cancels whatever it was still loading; that isn't a missing file.
      page.on('requestfailed', request => request.failure()?.errorText !== 'net::ERR_ABORTED' && errors.push(`${request.failure()?.errorText}: ${request.url()}`));
      page.on('response', response => { if (response.status() >= 400) errors.push(`${response.status()}: ${response.url()}`); });
      for (const [name, relative] of pages) {
        const url = new URL(relative, base).href;
        await page.goto(url);
        const sheets = await page.evaluate(() => [...document.querySelectorAll('link[rel="stylesheet"]')].map(link => ({ href: link.href, loaded: !!link.sheet })));
        assert(sheets.length >= 2 && sheets.every(sheet => sheet.loaded), `${mode}/${name}: every stylesheet loaded`);
        await page.locator('h1').waitFor();
        if (name === 'home') {
          await page.locator('main img').evaluateAll(images => images.forEach(image => { image.loading = 'eager'; }));
          await page.waitForFunction(() => [...document.images].every(image => image.complete && image.naturalWidth > 0));
          assert.equal(await page.locator('#work .work').count(), 3, 'three client sites');
        } else if (name === 'automate') {
          await page.locator('#demo-run').click();
          await page.waitForFunction(() => document.querySelector('#workflow-demo').dataset.state === 'completed');
        }
        const home = page.locator(name === 'home' ? 'a[href="./"]' : 'a[href="../"], a[href="../#work"], a[href^="../#app-"]').locator('visible=true').first();
        await home.click();
        await page.waitForURL(url => url.origin + url.pathname === base);
        results.push({ mode, page: relative, passed: true });
        console.log(`PASS ${mode}/${relative}: styles, scripts, interactions, navigation`);
      }
      assert.deepEqual(errors, [], `${mode}: no missing assets or browser exceptions`);
      await context.close();
    }
    fs.writeFileSync(path.join(output, 'asset-path-verification.json'), JSON.stringify({ passed: true, browser: process.env.TDS_BROWSER || 'chromium', results }, null, 2));
  } finally {
    if (browser) await browser.close();
    await Promise.all(fixtures.map(({ server }) => new Promise(resolve => server.close(resolve))));
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
