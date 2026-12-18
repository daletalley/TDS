/* The homepage's working parts: the sample website, the paperwork and the note. Nothing is sent. */
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = process.env.TDS_PREVIEW_URL || 'http://127.0.0.1:4174';
(async () => {
  const browser = await chromium.launch({ headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', ...(process.platform === 'darwin' ? ['--use-angle=metal'] : [])], ...(process.env.TDS_BROWSER_PATH ? { executablePath: process.env.TDS_BROWSER_PATH } : {}) });
  try {
    for (const width of [320, 390, 768, 1440]) for (const reducedMotion of ['reduce', 'no-preference']) {
      const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion });
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.route('https://api.web3forms.com/**', route => route.abort());
      await page.goto(base);
      const input = page.locator('#try-name'), look = () => page.evaluate(() => document.body.dataset.look);
      await input.click();
      assert.equal(await input.inputValue(), '', 'The example clears so a name can be typed');
      for (const [name, kind] of [['Joe’s Auto Repair', 'auto'], ['Vine Street Barbers', 'salon'], ['ABC Plumbing', 'home'], ['Taco Town', 'food']]) { await input.fill(name); assert.equal(await look(), kind, name); }
      for (const name of ['<img src=x onerror=alert(1)>', 'Wolfeschlegelsteinhausenberg', 'Q', 'A & B Heating and Cooling Co']) {
        await input.fill(name);
        await page.waitForTimeout(reducedMotion === 'reduce' ? 60 : 1300);
        const result = await page.evaluate(() => [...document.querySelectorAll('.sample')].filter(sample => sample.clientWidth).map(sample => { const node = sample.querySelector('.s-name'); const line = sample.querySelector('.s-line').getBoundingClientRect(); return { text: node.textContent, fits: node.scrollWidth <= node.clientWidth + 2, inside: line.bottom <= sample.getBoundingClientRect().bottom, markup: node.children.length }; }));
        for (const { text, fits, inside, markup } of result) { assert.equal(text, name.slice(0, 28)); assert(fits && inside, `${name} fits at ${width}`); assert.equal(markup, 0); }
      }
      await page.waitForTimeout(3000);
      assert.equal(await input.inputValue(), 'A & B Heating and Cooling Co', 'The example never types over a visitor');
      await page.locator('[data-real]').click();
      assert.equal(await page.locator('#contact-business').inputValue(), 'A & B Heating and Cooling Co');
      assert.equal(await page.locator('#contact-interest').inputValue(), 'website');

      const live = await page.locator('#tools').evaluate(node => node.classList.contains('is-live'));
      if (reducedMotion === 'reduce') {
        assert.equal(live, false, 'No motion, no storm');
        assert.equal(await page.locator('.flip-still:visible').count(), 6, 'The apps are a plain list instead');
        assert.equal(await page.locator('.flip-open:visible').count(), 7);
      } else {
        assert.equal(live, true);
        // Every app has its turn, and only the one on show can be clicked.
        for (const [index, name] of ['TDS Inventory', 'TDS Spaces', 'TDS List Cleaner', 'TDS Cookbook', 'Cellwise', 'Gumption', 'Yours is next'].entries()) {
          await page.evaluate(step => { const node = document.querySelector('#tools'), box = node.getBoundingClientRect(); scrollTo({ top: scrollY + box.top + (step + 1.15) / 7.55 * (box.height - innerHeight), behavior: 'instant' }); }, index);
          await page.waitForFunction(words => document.querySelector('.flip-step.is-on')?.innerText.includes(words), name);
          await page.waitForFunction(() => [...document.querySelectorAll('.flip-step')].filter(node => getComputedStyle(node).opacity !== '0').length === 1);
          await page.waitForTimeout(1100);
          const copy = await page.locator('.flip-step.is-on').boundingBox(), frame = await page.locator('.flip-frame').boundingBox();
          assert(copy.x + copy.width <= frame.x + 1 || copy.y + copy.height <= frame.y + 1, `${name}: words clear the picture at ${width}`);
        }
        assert.equal(await page.locator('.flip-frame').getAttribute('href'), `${base}/#contact`);
      }
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      assert.deepEqual(errors, []);
      await page.close();
    }
    console.log('PASS homepage sample, paperwork and note at four widths, with and without motion');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exit(1); });
