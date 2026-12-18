/* Each app installs, opens with the server gone, and says so when it breaks: node tests/app-shell-checks.cjs */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const root = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webmanifest': 'application/manifest+json' };
const serve = () => new Promise(resolve => {
  const server = http.createServer((request, response) => {
    let file = path.join(root, decodeURIComponent(new URL(request.url, 'http://x').pathname));
    if (file.endsWith(path.sep)) file += 'index.html';
    if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { response.writeHead(404).end(); return; }
    response.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'text/plain' }).end(fs.readFileSync(file));
  }).listen(0, '127.0.0.1', () => resolve(server));
});
const stop = server => new Promise(resolve => { server.close(resolve); server.closeAllConnections(); });
const key = (page, name) => page.locator(`[data-key="${name}"]`);

/** Something only a working app can do, so a kept page that cannot run does not count. */
const USE = {
  inventory: async page => { await page.getByPlaceholder('Find a part').fill('rotor'); await page.getByText('Brake rotors').first().waitFor(); },
  'list-cleaner': async page => { await key(page, 'sample').click(); await page.getByText(/We fixed \d+ things/).waitFor(); await page.evaluate(() => import('./xlsx.js')); },
  spaces: async page => { await page.getByText('Email', { exact: true }).first().waitFor(); await key(page, 'find').click(); await page.locator('dialog').waitFor(); },
  cookbook: async page => { await page.locator('.entry').first().click(); await page.locator('.ingredients').waitFor(); }
};

(async () => {
  const browser = await chromium.launch({ headless: true, ...(process.env.TDS_BROWSER_PATH ? { executablePath: process.env.TDS_BROWSER_PATH } : {}) });
  let failed = 0;
  for (const app of Object.keys(USE)) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    let server = await serve();
    try {
      const base = `http://127.0.0.1:${server.address().port}/${app}/`;
      const page = await context.newPage();
      page.setDefaultTimeout(8000);
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));

      const manifest = JSON.parse(fs.readFileSync(path.join(root, app, 'manifest.webmanifest'), 'utf8'));
      assert.equal(manifest.display, 'standalone');
      for (const { src, sizes } of manifest.icons) assert.equal(fs.readFileSync(path.join(root, app, src)).readUInt32BE(16), parseInt(sizes, 10), `${src} is the size it says`);

      await page.goto(base);
      const arrow = page.getByRole('link', { name: 'Talley Digital Studio home' });
      assert.equal(new URL(await arrow.evaluate(link => link.href)).pathname, '/');
      await page.evaluate(() => { const offer = new Event('beforeinstallprompt', { cancelable: true }); offer.prompt = () => { window.asked = true; }; offer.userChoice = Promise.resolve({}); dispatchEvent(offer); });
      if (app === 'spaces') await key(page, 'settings').click();
      await (app === 'spaces' ? page.getByRole('dialog', { name: 'Settings' }) : page).getByRole('button', { name: 'Install app' }).click();
      assert.equal(await page.evaluate(() => window.asked), true, 'Install asks the browser');

      // The files are kept once the page has settled.
      await page.waitForFunction(async () => { const [name] = await caches.keys(); return name && (await (await caches.open(name)).keys()).length > 8; });
      await page.waitForTimeout(800);
      await stop(server); server = null;
      await page.goto(`${base}?from=home`);
      await USE[app](page);
      assert.deepEqual(errors, [], 'No errors without internet');

      await page.evaluate(() => setTimeout(() => { throw new Error('Test failure'); }));
      await page.getByRole('alert').filter({ hasText: 'Something went wrong' }).waitFor();
      await page.getByRole('alert').getByRole('button', { name: 'Reload' }).click();
      await page.waitForLoadState();
      assert.equal(await page.locator('.shell-note').count(), 0);

      // A file that never arrives would otherwise leave a blank page.
      server = await serve();
      const broken = await (await browser.newContext({ serviceWorkers: 'block' })).newPage();
      await broken.route('**/app.js', route => route.fulfill({ status: 500 }));
      await broken.goto(`http://127.0.0.1:${server.address().port}/${app}/`);
      await broken.getByRole('alert').filter({ hasText: 'Something went wrong' }).waitFor({ timeout: 8000 });
      const opening = target => target.evaluate(() => getComputedStyle(document.querySelector('main'), '::after').content);
      assert.doesNotMatch(await opening(broken), /Opening/, 'A failed app stops saying it is opening');
      await broken.unroute('**/app.js');
      await broken.route('**/app.js', async route => { await new Promise(resolve => setTimeout(resolve, 1500)); await route.continue(); });
      await broken.goto(`http://127.0.0.1:${server.address().port}/${app}/`, { waitUntil: 'commit' });
      await broken.waitForTimeout(900);
      assert.match(await opening(broken), /Opening TDS/, 'A slow start says so');
      await broken.waitForFunction(() => !/Opening/.test(getComputedStyle(document.querySelector('main'), '::after').content));
      await broken.context().close();
      console.log(`PASS ${app} installs, works offline and explains failures`);
    } catch (error) { failed++; console.log(`FAIL ${app}: ${error.message.split('\n').slice(0, 8).join(' | ')} ${(error.stack.match(/shell-checks\.cjs:\d+/g) || []).join(' ')}`); }
    if (server) await stop(server);
    await context.close();
  }
  await browser.close();
  process.exitCode = failed ? 1 : 0;
})();
