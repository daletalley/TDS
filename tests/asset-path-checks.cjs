const { reveal } = require('./ui-helpers.cjs');
/* Verify the complete static site from disk, a web root, and a nested web mount. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const playwright = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = fs.realpathSync(path.resolve(__dirname, '..'));
const output = process.env.TDS_OUTPUT_DIR || 'output/playwright';
const pages = [
  ['home', 'index.html'], ['automate', 'automate/index.html'],
  ['spaces', 'spaces/index.html'], ['cookbook', 'tools/cookbook/index.html'],
  ['inventory', 'tools/inventory/index.html'], ['exporter', 'tools/exporter/index.html']
];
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
      ['file', pathToFileURL(root + path.sep).href],
      ['http-root', fixtures[0].base], ['http-nested', fixtures[1].base]
    ];
    for (const [mode, base] of modes) {
      const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      page.on('requestfailed', request => errors.push(`${request.failure()?.errorText}: ${request.url()}`));
      page.on('response', response => { if (response.status() >= 400) errors.push(`${response.status()}: ${response.url()}`); });
      for (const [name, relative] of pages) {
        const url = new URL(relative, base).href;
        await page.goto(url);
        const styles = await page.evaluate(() => {
          const body = getComputedStyle(document.body);
          return {
            sheets: [...document.querySelectorAll('link[rel="stylesheet"]')].map(link => ({ href: link.href, loaded: !!link.sheet })),
            background: body.backgroundImage, font: body.fontFamily, margin: body.margin,
            header: getComputedStyle(document.querySelector('.topbar')).display
          };
        });
        assert(styles.sheets.length >= 2 && styles.sheets.every(sheet => sheet.loaded), `${mode}/${name}: every stylesheet loaded: ${JSON.stringify(styles.sheets)}`);
        assert.notEqual(styles.background, 'none', `${mode}/${name}: shared background applied`);
        assert.match(styles.font, /sans-serif/i, `${mode}/${name}: system font applied`);
        assert.equal(styles.margin, '0px', `${mode}/${name}: browser default margin removed`);
        assert.equal(styles.header, 'flex', `${mode}/${name}: page layout stylesheet applied`);
        if (name === 'home' || name === 'automate') {
          assert(await page.locator('body').evaluate(el => el.classList.contains('nav-ready')), `${mode}/${name}: navigation script initialized`);
          assert.equal(await page.locator('[data-contact-form] [type="submit"]').isDisabled(), false, `${mode}/${name}: contact script initialized`);
        }
        if (name === 'home') {
          await page.locator('#work').scrollIntoViewIfNeeded();
          await page.waitForFunction(() => [...document.querySelectorAll('#work img')].every(img => img.complete && img.naturalWidth > 0));
          assert.equal(await page.locator('#work img').count(), 2, 'Both studio project images decoded');
          await page.locator('[data-snake-open]').click();
          assert(await page.locator('.snake-dialog').isVisible(), `${mode}: Snake opens`);
          assert.equal(typeof await page.evaluate(() => window.render_game_to_text()), 'string');
          await page.keyboard.press('Escape');
          await page.evaluate(() => window.scrollTo(0, 0));
          await page.screenshot({ path: `${output}/asset-path-${mode}-home.png` });
          await page.getByRole('link', { name: 'Automation', exact: true }).first().click();
          await page.waitForURL(new URL('automate/index.html', base).href);
          await page.getByRole('link', { name: 'Services', exact: true }).first().click();
        } else if (name === 'automate') {
          await page.locator('#demo-run').click();
          await page.waitForFunction(() => document.querySelector('#workflow-demo').dataset.state === 'completed');
          assert.equal(await page.locator('[data-step][data-state="done"]').count(), 4, `${mode}: demo completes`);
          await page.getByRole('link', { name: 'Services', exact: true }).first().click();
        } else {
          assert.equal(await page.evaluate(() => typeof window.TDSStorage?.get), 'function', `${mode}/${name}: storage script initialized`);
          if (name === 'spaces') {
            await reveal(page.locator('#btnNewFolder')); await page.locator('#btnNewFolder').click();
            await page.locator('#modalBg[data-open="true"]').waitFor({ state: 'visible' });
            await page.keyboard.press('Escape');
          } else if (name === 'cookbook') {
            await page.locator('#newRecipe').click();
            await page.locator('#editorModal').waitFor({ state: 'visible' });
            await page.keyboard.press('Escape');
          } else {
            await page.locator('#sampleBtn').click();
            await page.waitForFunction(id => Number(document.getElementById(id).textContent) > 0, name === 'inventory' ? 'itemCount' : 'rowCount');
          }
          await page.locator('.tool-nav-brand').click();
        }
        const destination = new URL(page.url());
        assert.equal(destination.origin + destination.pathname, new URL('index.html', base).origin + new URL('index.html', base).pathname, `${mode}/${name}: navigation returns to this site's home`);
        await page.locator('h1').waitFor();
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
