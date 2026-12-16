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
  const routes = [['home', '/'], ['automate', '/automate/'], ['privacy', '/privacy/'], ['kansas-city', '/kansas-city-web-design/'], ['auto-shops', '/auto-shop-websites/'], ['inventory', '/inventory/'], ['list-cleaner', '/list-cleaner/'], ['spaces', '/spaces/'], ['cookbook', '/cookbook/']];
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
  await page.locator('#nav').getByRole('button', { name: 'Automation', exact: true }).click();
  assert.equal(await page.locator('#nav .nav-group-auto .nav-more').getAttribute('aria-expanded'), 'true');
  await page.locator('#nav').getByRole('link', { name: 'See how it works' }).click();
  await page.waitForURL('**/automate/');
  await page.locator('#menu').click();
  await page.locator('#nav').getByRole('link', { name: 'Services', exact: true }).click();
  await page.waitForURL('**/#services');
  await page.waitForFunction(() => document.querySelector('#services').getBoundingClientRect().top >= 90);
  assert.equal(await page.locator('#menu').getAttribute('aria-expanded'), 'false');
  await page.locator('#menu').click();
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#menu').getAttribute('aria-expanded'), 'false');
  console.log('PASS cross-route anchors and mobile navigation');

  await page.goto(base + '/?interest=website#contact');
  const form = page.locator('[data-contact-form]');
  const relay = 'https://api.web3forms.com/**';
  const relayReply = body => page.route(relay, route => route.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' }, body }));
  await page.route(relay, route => route.abort());
  assert.equal(await form.locator('[name="interest"]').inputValue(), 'website');
  await form.evaluate(node => { node.dataset.savedEndpoint = node.dataset.endpoint; delete node.dataset.endpoint; });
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
  await form.getByRole('button', { name: 'Send another message' }).click();
  assert.equal(await form.locator('[name="name"]').evaluate(node => node === document.activeElement), true);
  await page.unroute('**/api/test-contact');
  // The live relay, always intercepted: an unconfirmed send keeps the details as a draft; a confirmed one clears the form.
  await form.evaluate(node => { node.dataset.endpoint = node.dataset.savedEndpoint; });
  const fillForm = async () => { await form.locator('[name="name"]').fill('Sample Visitor'); await form.locator('[name="email"]').fill('sample@example.test'); await form.locator('[name="interest"]').selectOption('website'); await form.locator('[name="message"]').fill('Relay check.'); };
  await fillForm();
  await page.unroute(relay);
  await relayReply('{"success":false,"message":"Not accepted"}');
  await form.locator('[type="submit"]').click();
  await page.waitForFunction(() => document.querySelector('[data-contact-status]').dataset.kind === 'error');
  assert.match(await form.locator('.contact-draft textarea').inputValue(), /Relay check/);
  assert.equal(await form.locator('[name="message"]').inputValue(), 'Relay check.');
  await page.unroute(relay);
  await relayReply('{"success":true,"message":"Email sent successfully!"}');
  const relayRequest = page.waitForRequest(request => request.url().startsWith('https://api.web3forms.com/') && request.method() === 'POST');
  await form.locator('[type="submit"]').click();
  const sent = await relayRequest;
  const sentBody = Object.fromEntries([...sent.postData().matchAll(/name="([^"]+)"\r\n\r\n([\s\S]*?)\r\n--/g)].map(match => [match[1], match[2]]));
  assert.match(sentBody.access_key, /^[0-9a-f-]{36}$/);
  assert.deepEqual([sentBody.interest, sentBody.email, sentBody.name, sentBody.message, sentBody.source], ['Website', 'sample@example.test', 'Sample Visitor', 'Relay check.', '/']);
  assert(sentBody.subject && !('botcheck' in sentBody), 'A person never trips the spam trap');
  await page.waitForFunction(() => document.querySelector('[data-contact-status]').dataset.kind === 'success');
  assert.equal(await form.locator('.contact-sent h3').evaluate(node => node === document.activeElement), true, 'The confirmation is announced');
  assert.match(await form.locator('.contact-sent').innerText(), /Message sent[\s\S]*Thanks, Sample\.[\s\S]*sample@example\.test/);
  assert.equal(await form.locator('[type="submit"]').isVisible(), false);
  assert.equal(await form.locator('[name="message"]').inputValue(), '');
  assert.equal(await form.locator('.contact-draft').isVisible(), false);
  console.log('PASS contact validation, draft, failure, unconfirmed and confirmed receiving responses (mocked)');

  await page.goto(base + '/automate');
  const automationForm = page.locator('[data-contact-form]');
  await automationForm.evaluate(node => { delete node.dataset.endpoint; });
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
  assert.equal(await page.locator('#demo-reset').isVisible(), false, 'Only Run again is shown after completion');
  await page.locator('#demo-scenario').selectOption('order');
  assert.equal(await demo.getAttribute('data-state'), 'idle');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.locator('#demo-run').click();
  assert(await page.locator('#demo-run').isDisabled());
  assert.equal(await page.locator('#demo-reset').innerText(), 'Cancel');
  await page.locator('#demo-reset').click();
  assert.equal(await page.evaluate(() => document.activeElement.id), 'demo-run');
  assert.equal(await page.locator('#demo-reset').isVisible(), false);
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
  // Every link on the marketing pages goes somewhere real. Other sites are listed, not requested.
  const links = new Set();
  for (const route of ['/', '/automate/', '/privacy/', '/404.html']) {
    await page.goto(base + route);
    for (const href of await page.locator('a[href]').evaluateAll(nodes => nodes.map(node => node.href))) links.add(href);
  }
  for (const href of links) {
    if (!href.startsWith(base)) { assert.match(href, /^(https|mailto|tel):/); continue; }
    const response = await page.goto(href);
    assert(!response || response.ok(), `Link works: ${href}`);
    const { hash } = new URL(href);
    if (hash) assert.equal(await page.locator(hash).count(), 1, `Anchor exists: ${href}`);
    assert.doesNotMatch(new URL(href).pathname, /index\.html/, `Clean address: ${href}`);
  }
  for (const [from, to] of [['tools/cookbook', 'cookbook'], ['tools/inventory', 'inventory'], ['tools/exporter', 'list-cleaner']]) {
    await page.goto(`${base}/${from}/?a=1#b`);
    await page.waitForURL(`${base}/${to}/?a=1#b`);
  }
  console.log(`PASS ${links.size} links and the three old app addresses`);

  assert.deepEqual(failures, [], 'No browser exceptions or missing route assets');
  fs.writeFileSync(`${output}/verification.json`, JSON.stringify({ passed: true, routes: routes.map(([,route]) => route), widths: [320,375,390,768,1024,1440], browserErrors: failures }, null, 2));
  await browser.close();
  console.log('All browser checks passed.');
})().catch(error => { console.error(error); process.exit(1); });
