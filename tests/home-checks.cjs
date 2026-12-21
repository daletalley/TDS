/* The homepage: every section is there, the paper scene follows the scroll and lands as five app icons, and nothing overflows. Nothing is sent. */
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = process.env.TDS_PREVIEW_URL || 'http://127.0.0.1:4174';
(async () => {
  const browser = await chromium.launch({ headless: true, ...(process.env.TDS_BROWSER_PATH ? { executablePath: process.env.TDS_BROWSER_PATH } : {}) });
  try {
    for (const [width, height] of [[320, 640], [393, 852], [820, 1180], [1440, 900], [852, 393]]) for (const reducedMotion of ['reduce', 'no-preference']) {
      const page = await browser.newPage({ viewport: { width, height }, reducedMotion });
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.route('https://api.web3forms.com/**', route => route.abort());
      await page.goto(base, { waitUntil: 'load' });
      const where = `${width}x${height} ${reducedMotion}`;

      assert.equal(await page.locator('h1').count(), 1, 'One headline');
      assert.match(await page.locator('h1').innerText(), /Websites\s+for\s+Kansas\s+City\s+businesses/);
      for (const id of ['work', 'services', 'apps', 'about', 'contact']) assert.equal(await page.locator(`#${id}`).count(), 1, `#${id} is on the page`);
      assert.equal(await page.locator('#work .work').count(), 3, 'Three client sites');
      assert.equal(await page.locator('#work .ph').count(), 3, 'Quotes stay labelled placeholders until the owners write them');
      assert.equal(await page.locator('.offer__row').count(), 3, 'Three services with prices');
      assert.deepEqual(await page.locator('.offer__row').evaluateAll(rows => rows.map(row => row.getAttribute('href'))), ['kansas-city-web-design/', 'automate/', '#apps']);
      assert.equal(await page.locator('.apps__grid .app').count(), 5, 'Five apps');
      assert.equal(await page.getByText('Yours is next').count(), 0);

      // One primary action, said the same way everywhere.
      const quote = page.locator('.tds-bar a.btn');
      assert.equal((await quote.innerText()).trim(), 'Get a quote');
      assert.equal(await quote.getAttribute('href'), '#contact');
      assert.equal(await page.locator('a[href="tel:+19139404441"]').first().count(), 1);

      // The paper scene: pinned and moving only with motion and room; otherwise the landed row of icons.
      const short = height <= 500;
      const live = await page.locator('.scene').evaluate(node => node.classList.contains('is-live'));
      assert.equal(live, reducedMotion !== 'reduce' && !short, `scene live at ${where}`);
      const tilesShown = () => page.locator('.tile').evaluateAll(tiles => tiles.filter(tile => +getComputedStyle(tile).opacity > .95).length);
      if (live) {
        const { top, pin } = await page.locator('.scene').evaluate(node => ({ top: node.getBoundingClientRect().top + scrollY, pin: parseFloat(getComputedStyle(node).getPropertyValue('--pin')) }));
        assert(pin > height * .8 && pin < height * 1.6, `the scene is pinned for about 1.4 screens (${pin})`);
        await page.evaluate(y => scrollTo(0, y), top + pin * .2); await page.waitForTimeout(300);
        assert.equal(await tilesShown(), 0, 'Early on, the scraps are still paper');
        await page.evaluate(y => scrollTo(0, y), top + pin); await page.waitForTimeout(300);
        assert.equal(await tilesShown(), 5, 'At the end, the scraps have landed as five apps');
        const before = await page.locator('.tiles').evaluate(node => node.innerHTML + [...node.querySelectorAll('.scrap, .tile')].map(n => getComputedStyle(n).translate + getComputedStyle(n).opacity).join());
        await page.waitForTimeout(800);
        const after = await page.locator('.tiles').evaluate(node => node.innerHTML + [...node.querySelectorAll('.scrap, .tile')].map(n => getComputedStyle(n).translate + getComputedStyle(n).opacity).join());
        assert.equal(after, before, 'Nothing moves once the scroll stops');
      } else {
        await page.locator('#apps').scrollIntoViewIfNeeded(); await page.waitForTimeout(200);
        assert.equal(await tilesShown(), 5, 'Without motion the icons are simply there');
      }

      // The contact form: four fields, three required, and one Send.
      const form = page.locator('form[data-contact-form]');
      assert.equal(await form.locator('input:not([type=hidden]):not([name=botcheck]), textarea').count(), 4);
      assert.equal(await form.locator('[required]').count(), 3);
      assert.equal(await form.locator('button[type=submit]').innerText(), 'Send');

      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `no sideways scroll at ${where}`);
      assert.deepEqual(errors, []);
      await page.close();
    }
    console.log('PASS homepage sections, paper scene and form at five screen sizes, with and without motion');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exit(1); });
