/* Run against the static server. See README.md for setup. No production submissions. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const playwright = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browserType = playwright[process.env.TDS_BROWSER || 'chromium'];
const launchOptions = { headless: true, ...(process.env.TDS_BROWSER_PATH ? { executablePath: process.env.TDS_BROWSER_PATH } : {}) };
const base = process.env.TDS_PREVIEW_URL || 'http://127.0.0.1:4174';
const output = process.env.TDS_OUTPUT_DIR || 'output/playwright';
fs.mkdirSync(output, { recursive: true });
(async () => {
  const browser = await browserType.launch(launchOptions);
  const context = await browser.newContext({ reducedMotion: 'reduce' });
  const page = await context.newPage();
  const failures = [];
  page.on('pageerror', error => failures.push(error.message));
  page.on('response', response => {
    if (response.url().startsWith(base) && response.status() >= 400 && !response.url().includes('/api/test-contact')) failures.push(`${response.status()} ${response.url()}`);
  });
  const routes = [['home', '/'], ['automate', '/automate/'], ['spaces', '/spaces/'], ['cookbook', '/tools/cookbook/'], ['inventory', '/tools/inventory/'], ['exporter', '/tools/exporter/']];
  for (const [name, route] of routes) {
    for (const width of [320,375,390,768,1024,1440]) {
      await page.setViewportSize({ width, height: 1000 });
      const response = await page.goto(base + route);
      assert(response.ok(), `Direct route: ${route}`);
      await page.waitForLoadState('networkidle');
      assert.equal(await page.locator('h1').count(), 1, `${name} has one H1`);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      assert(overflow <= 1, `${name} overflows ${overflow}px at ${width}`);
      if (width === 390 || width === 1440) {
        await page.screenshot({ path: `${output}/${name}-${width}.png`, fullPage: true });
        if (name === 'home' || name === 'automate') await page.screenshot({ path: `${output}/${name}-${width === 390 ? 'mobile' : 'desktop'}.png` });
      }
    }
    console.log(`PASS ${route}: direct load and six responsive widths`);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(base + '/');
  await page.locator('#menu').click();
  assert.equal(await page.locator('#menu').getAttribute('aria-expanded'), 'true');
  await page.locator('#nav').getByRole('link', { name: 'Automation', exact: true }).click();
  await page.waitForURL('**/automate/index.html');
  assert.equal(await page.locator('#snake-field').count(), 0, 'Snake stays off automation route');
  await page.locator('#menu').click();
  await page.locator('#nav').getByRole('link', { name: 'Services', exact: true }).click();
  await page.waitForURL('**/index.html#services');
  await page.waitForFunction(() => document.querySelector('#services').getBoundingClientRect().top >= 90);
  assert.equal(await page.locator('#menu').getAttribute('aria-expanded'), 'false');
  await page.locator('#menu').click();
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#menu').getAttribute('aria-expanded'), 'false');
  console.log('PASS cross-route anchors and mobile navigation');

  await page.goto(base + '/?interest=website#contact');
  const form = page.locator('[data-contact-form]');
  assert.equal(await form.locator('[name="interest"]').inputValue(), 'website');
  await form.locator('[type="submit"]').click();
  assert.equal(await form.locator('[aria-invalid="true"]').count(), 3);
  await form.locator('[name="name"]').fill('Sample Visitor');
  await form.locator('[name="email"]').fill('sample@example.test');
  await form.locator('[name="message"]').fill('A fictional website inquiry for local verification.');
  await form.locator('[type="submit"]').click();
  assert.match(await form.locator('[data-contact-status]').innerText(), /No message has been sent/);
  assert.match(await form.locator('[data-open-email]').getAttribute('href'), /^mailto:dale@talleydigitalstudio.com/);
  assert.match(await form.locator('.contact-draft textarea').inputValue(), /Source: \//);
  // Exercise the optional boundary entirely with intercepted local responses.
  await form.evaluate(node => { node.dataset.endpoint = '/api/test-contact'; });
  await page.route('**/api/test-contact', route => route.fulfill({ status: 500, contentType: 'application/json', body: '{"ok":false}' }));
  await form.locator('[type="submit"]').click();
  await page.waitForFunction(() => document.querySelector('[data-contact-status]').dataset.kind === 'error');
  assert.equal(await form.locator('[name="message"]').inputValue(), 'A fictional website inquiry for local verification.');
  await page.unroute('**/api/test-contact');
  await page.route('**/api/test-contact', route => route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":false}' }));
  await form.locator('[type="submit"]').click();
  await page.waitForFunction(() => !document.querySelector('[data-contact-form]').hasAttribute('aria-busy'));
  assert.equal(await form.locator('[data-contact-status]').getAttribute('data-kind'), 'error');
  await page.unroute('**/api/test-contact');
  await page.route('**/api/test-contact', route => route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }));
  await form.locator('[type="submit"]').click();
  await page.waitForFunction(() => document.querySelector('[data-contact-status]').dataset.kind === 'success');
  await page.unroute('**/api/test-contact');
  console.log('PASS contact validation, draft, failure, unconfirmed and confirmed receiving responses (mocked)');

  await page.goto(base + '/automate');
  const automationForm = page.locator('[data-contact-form]');
  for (const [name,value] of Object.entries({name:'Sample Visitor',business:'Fictional Studio',email:'sample@example.test',message:'Handle fictional inquiries',tools:'Sample form'})) await automationForm.locator(`[name="${name}"]`).fill(value);
  await automationForm.locator('[type="submit"]').click();
  assert.match(await automationForm.locator('.contact-draft textarea').inputValue(), /Source: \/automate/);
  assert.match(await automationForm.locator('.contact-draft textarea').inputValue(), /Fictional Studio/);
  const demo = page.locator('#workflow-demo');
  let demoRequests = 0;
  const countRequest = () => demoRequests++;
  page.on('request', countRequest);
  await page.locator('#demo-inquiry').fill('');
  await page.locator('#demo-run').click();
  assert.equal(await page.locator('#demo-inquiry').getAttribute('aria-invalid'), 'true');
  await page.locator('#demo-scenario').selectOption('appointment');
  await page.locator('#demo-run').click();
  assert.equal(await demo.getAttribute('data-state'), 'completed');
  assert.match(await demo.innerText(), /appointment is not confirmed yet/);
  assert.equal(await demo.locator('[data-step][data-state="done"]').count(), 4);
  await page.locator('#demo-run').click();
  assert.equal(await demo.locator('[data-step][data-state="done"]').count(), 4);
  await page.locator('#demo-reset').click();
  assert.equal(await demo.getAttribute('data-state'), 'idle');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.locator('#demo-run').click();
  assert(await page.locator('#demo-run').isDisabled());
  await page.locator('#demo-reset').click();
  await page.waitForTimeout(2800);
  assert.equal(await demo.getAttribute('data-state'), 'idle');
  assert.equal(await demo.locator('[data-step][data-state="done"]').count(), 0);
  assert.equal(demoRequests, 0, 'Simulation has no network activity');
  page.off('request', countRequest);
  await page.locator('#demo-run').click();
  await page.waitForFunction(() => document.querySelector('#workflow-demo').dataset.state === 'completed');
  await page.screenshot({ path: `${output}/automate-completed-390.png`, fullPage: true });
  await page.setViewportSize({width:1440,height:1000});
  await demo.screenshot({path:`${output}/automate-demo-completed.png`});
  await page.setViewportSize({width:390,height:844});
  await page.locator('.faq-list summary').first().click();
  assert(await page.locator('.faq-list details').first().getAttribute('open') !== null);
  await page.locator('#demo-run').click();
  await page.goto(base + '/');
  await page.waitForTimeout(2800);
  assert.equal(await page.locator('#workflow-demo').count(), 0);
  console.log('PASS demo validation, all steps, reduced motion, repeat, reset, cancellation and no network');

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.reload();
  const gameBefore = await page.evaluate(() => JSON.parse(window.render_game_to_text()));
  await page.keyboard.press('ArrowDown');
  const gameAfter = await page.evaluate(() => JSON.parse(window.render_game_to_text()));
  assert.equal(gameBefore.mode, gameAfter.mode, 'Arrow keys do not enter play');
  await page.locator('[name="message"]').fill('wasd r f');
  assert.equal((await page.evaluate(() => JSON.parse(window.render_game_to_text()))).mode, gameBefore.mode);
  await page.locator('[data-snake-open]').click();
  assert(await page.locator('.snake-dialog').isVisible());
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('.snake-dialog').isVisible(), false);
  assert(await page.locator('[data-snake-open]').evaluate(node => node === document.activeElement));
  console.log('PASS snake keyboard isolation, reduced-motion intentional entry, Escape and focus return');

  assert.deepEqual(failures, [], 'No browser exceptions or missing route assets');
  fs.writeFileSync(`${output}/verification.json`, JSON.stringify({ passed: true, routes: routes.map(([,route]) => route), widths: [320,375,390,768,1024,1440], browserErrors: failures }, null, 2));
  await browser.close();
  console.log('All browser checks passed.');
})().catch(error => { console.error(error); process.exit(1); });
