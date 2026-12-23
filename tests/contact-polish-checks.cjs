/* Local-only contact drafts and primary-button hover transition regressions. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const playwright = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = process.env.TDS_PREVIEW_URL || 'http://127.0.0.1:4174';
const out = process.env.TDS_OUTPUT_DIR || 'output/polish/contact';

async function keyboardSubmit(page, form) {
  await form.locator('[type="submit"]').focus();
  await page.keyboard.press('Enter');
}

async function contactCheck(page, route, width) {
  const automation = route === '/automate/';
  await page.setViewportSize({ width, height: width < 600 ? 844 : 1000 });
  await page.goto(base + route);
  await page.route('https://api.web3forms.com/**', route => route.abort());
  const form = page.locator('[data-contact-form]');
  await form.evaluate(node => { delete node.dataset.endpoint; });
  const name = form.locator('[name="name"]');
  const email = form.locator('[name="email"]');
  const message = form.locator('[name="message"]');
  const status = form.locator('[data-contact-status]');
  await page.waitForFunction(() => !document.querySelector('[data-contact-form] [type="submit"]').disabled);

  await keyboardSubmit(page, form);
  assert.equal(await name.evaluate(element => element === document.activeElement), true, 'Empty submission focuses the first invalid field.');
  assert.equal(await name.getAttribute('aria-invalid'), 'true');
  const errorId = await name.getAttribute('aria-describedby');
  assert(errorId, 'Invalid field explains its error.');
  assert.match(await page.locator(`[id="${errorId}"]`).innerText(), /^Tell me your name\.$/);
  assert.equal(await form.locator('.contact-draft').count(), 0);

  await name.fill('Morgan O’Neil & Co');
  assert.equal(await name.getAttribute('aria-invalid'), null);
  assert.equal(await name.evaluate(element => element.validity.customError), false);
  if (automation) {
    await form.locator('[name="business"]').fill('Fictional & Co');
    await form.locator('[name="tools"]').fill('Example calendar + email');
  } else {
    // The homepage asks less: the refresh card's "Get a quote" picks Website refresh for you, and the business name is optional.
    await page.locator('a.btn[data-interest="refresh"]').click();
    assert.equal(await form.locator('[name="interest"]:checked').inputValue(), 'refresh');
    assert.match(await form.locator('[data-need-note]').innerText(), /\$950/);
    await form.locator('[name="business"]').fill('Fictional & Co');
  }
  await email.fill('not-an-email');
  const originalMessage = 'A website & a follow-up.\nKeep + signs, a question mark? and <sample> literal.';
  await message.fill(originalMessage);
  await keyboardSubmit(page, form);
  assert.equal(await email.evaluate(element => element === document.activeElement), true);
  assert.equal(await email.getAttribute('aria-invalid'), 'true');
  assert.match(await status.innerText(), /highlighted fields/i);

  if (!automation) {
    // One field takes an email or a phone number.
    await email.fill('(913) 555-0100');
    assert.equal(await email.evaluate(element => element.checkValidity()), true, 'A phone number is a fine way to be reached');
  }
  await email.fill('morgan@example.com');
  assert.equal(await email.getAttribute('aria-invalid'), null);
  await keyboardSubmit(page, form);
  const draft = form.locator('.contact-draft');
  const heading = draft.locator('h3');
  const openEmail = draft.locator('[data-open-email]');
  assert.equal(await draft.isVisible(), true);
  assert.equal(await draft.getAttribute('role'), 'region');
  assert.equal(await draft.getAttribute('aria-labelledby'), await heading.getAttribute('id'));
  assert.equal(await heading.evaluate(element => element === document.activeElement), true, 'Prepared result receives focus.');
  assert.match(await status.innerText(), /No message has been sent/i);
  assert.equal(await draft.locator('textarea').evaluate(element => element.readOnly), true);
  const resultPosition = await openEmail.evaluate(element => {
    const box = element.getBoundingClientRect();
    return { top: box.top, bottom: box.bottom, left: box.left, right: box.right, viewportHeight: innerHeight, viewportWidth: innerWidth };
  });
  assert(resultPosition.top >= 0 && resultPosition.bottom <= resultPosition.viewportHeight,
    `Next email action is visible after preparing at ${width}px: ${JSON.stringify(resultPosition)}`);
  assert(resultPosition.left >= 0 && resultPosition.right <= resultPosition.viewportWidth);

  // Inspect the generated URL; never launch the email app or send a message.
  const mailto = new URL(await openEmail.getAttribute('href'));
  assert.equal(mailto.protocol, 'mailto:');
  assert.equal(mailto.pathname, 'dale@talleydigitalstudio.com');
  assert.equal(mailto.searchParams.get('subject'), automation ? 'Automation workflow inquiry' : 'Project inquiry — Talley Digital Studio');
  const body = mailto.searchParams.get('body');
  assert(body.includes(originalMessage));
  assert(body.includes('Name: Morgan O’Neil & Co'));
  assert(body.includes('Reply to: morgan@example.com'));
  assert(body.includes(automation ? 'Source: /automate' : 'Source: /'));
  if (automation) {
    assert(body.includes('Business: Fictional & Co'));
    assert(body.includes('Current tools: Example calendar + email'));
    assert(body.includes('Project interest: Business automation'));
  } else assert(body.includes('Project interest: Website'));
  assert.equal(await draft.locator('sample').count(), 0, 'Form text is never rendered as markup.');
  assert((await draft.locator('textarea').inputValue()).includes(body));
  await page.screenshot({ path: `${out}/${automation ? 'automation' : 'home'}-draft-${width}.png` });

  // Editing with the keyboard invalidates the prepared snapshot immediately.
  await message.focus();
  await page.keyboard.press('End');
  await page.keyboard.type(' Revised.');
  assert.equal(await draft.isVisible(), false);
  assert.equal(await status.innerText(), '');
  await keyboardSubmit(page, form);
  assert.equal(await draft.isVisible(), true);
  assert.equal(await form.locator('.contact-draft').count(), 1, 'Preparing again updates the single result.');
  assert(new URL(await openEmail.getAttribute('href')).searchParams.get('body').includes(' Revised.'));
  assert.equal(await heading.evaluate(element => element === document.activeElement), true);
  if (!automation) {
    await form.locator('[name="business"]').fill('Fictional Garage');
    assert.equal(await draft.isVisible(), false, 'Changing the business also invalidates the snapshot.');
    await keyboardSubmit(page, form);
    assert(new URL(await openEmail.getAttribute('href')).searchParams.get('body').includes('Business: Fictional Garage'));
  }
  console.log(`PASS ${automation ? 'Automation' : 'Home'} ${width}px: validation, result focus/action, exact mailto, and edit invalidation.`);
}

function contrast(foreground, background) {
  const luminance = rgb => rgb.slice(0, 3).map(value => value / 255)
    .map(value => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4)
    .reduce((total, value, index) => total + value * [.2126, .7152, .0722][index], 0);
  const first = luminance(foreground), second = luminance(background);
  return (Math.max(first, second) + .05) / (Math.min(first, second) + .05);
}

async function hoverCheck(page, route, selector) {
  await page.goto(base + route);
  const control = page.locator(selector).first();
  await control.scrollIntoViewIfNeeded();
  await page.mouse.move(0, 0);
  await page.waitForTimeout(250);
  await control.evaluate(element => {
    const sample = () => {
      const style = getComputedStyle(element);
      return { background: style.backgroundColor, foreground: style.color, image: style.backgroundImage };
    };
    window.__primaryHoverSamples = new Promise(resolve => {
      const frames = [sample()];
      element.addEventListener('mouseenter', () => {
        frames.push(sample());
        const next = () => {
          frames.push(sample());
          if (frames.length < 22) requestAnimationFrame(next);
          else resolve(frames);
        };
        requestAnimationFrame(next);
      }, { once: true });
    });
  });
  await control.hover();
  const samples = await page.evaluate(() => window.__primaryHoverSamples);
  for (const [index, sample] of samples.entries()) {
    const background = sample.background.match(/[\d.]+/g).map(Number);
    const foreground = sample.foreground.match(/[\d.]+/g).map(Number);
    assert(background.length === 3 || background[3] === 1,
      `${route} primary frame ${index} has transparent backing: ${sample.background}`);
    assert(contrast(foreground, background) >= 4.5,
      `${route} primary frame ${index} contrast is ${contrast(foreground, background).toFixed(2)}:1`);
  }
  // The solid backing is a guard against the gradient disappearing before the
  // background-color transition catches up; visual gradient review is separate.
  console.log(`PASS ${route} primary button retains opaque, readable backing through ${samples.length} hover samples.`);
}

(async () => {
  fs.mkdirSync(out, { recursive: true });
  const browser = await playwright[process.env.TDS_BROWSER || 'chromium'].launch({
    headless: true,
    ...(process.env.TDS_BROWSER_PATH ? { executablePath: process.env.TDS_BROWSER_PATH } : {})
  });
  try {
    const context = await browser.newContext({ reducedMotion: 'reduce' });
    const page = await context.newPage();
    const errors = [], writes = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', route => {
      if (!['GET', 'HEAD'].includes(route.request().method())) {
        writes.push(`${route.request().method()} ${route.request().url()}`);
        return route.abort();
      }
      return route.continue();
    });
    for (const width of [390, 1440]) {
      for (const route of ['/', '/automate/']) await contactCheck(page, route, width);
    }
    assert.deepEqual(writes, [], 'Preparing drafts must make no write requests.');
    await context.close();

    const motionContext = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'no-preference' });
    const motionPage = await motionContext.newPage();
    motionPage.on('pageerror', error => errors.push(error.message));
    for (const [route, selector] of [
      ['/', '.hero .actions .btn'],
      ['/automate/', '.hero-actions .button-primary']
    ]) await hoverCheck(motionPage, route, selector);
    await motionContext.close();
    assert.deepEqual(errors, []);
    fs.writeFileSync(`${out}/verification.json`, JSON.stringify({ passed: true, checks: ['contact keyboard flows', 'draft focus and visible action', 'encoded mailto only', 'edit invalidation', 'two-route hover backing'], errors, writes }, null, 2));
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exit(1); });
