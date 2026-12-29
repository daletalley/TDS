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
      assert.equal(await page.locator('#work .work__tags').count(), 3, 'Each site lists what it does');
      assert.equal(await page.locator('.plan__card').count(), 2, 'Two priced plans');
      assert.deepEqual(await page.locator('.plan__tile').evaluateAll(rows => rows.map(row => row.getAttribute('href'))), ['#contact', 'automate/', '#apps']);
      // "New website" opens the quote form with New website picked.
      assert.equal(await page.locator('.plan__tile[href="#contact"]').getAttribute('data-interest'), 'website');
      assert.equal(await page.locator('.plan__tag', { hasText: /most asked/i }).count(), 0, 'No unsupported "most asked for" claim');
      assert.equal(await page.locator('#services .chips').count(), 0, 'No keyword tag row under Services');
      assert.equal(await page.locator('text=/placeholder/i').count(), 0, 'No placeholders left');
      assert.equal(await page.locator('.apps__grid .app').count(), 5, 'Five apps');
      assert.equal(await page.getByText('Yours is next').count(), 0);

      // One primary action, said the same way everywhere.
      const quote = page.locator('.tds-bar a.btn');
      assert.equal((await quote.innerText()).trim(), 'Get a quote');
      assert.equal(await quote.getAttribute('href'), '#contact');
      assert.equal(await page.locator('a[href="tel:+19139404441"]').first().count(), 1);

      // The apps section is a still, light desk: never pinned, the landed row of icons straight away.
      const live = await page.locator('.scene').evaluate(node => node.classList.contains('is-live'));
      assert.equal(live, false, `scene is not pinned at ${where}`);
      const tilesShown = () => page.locator('.tile').evaluateAll(tiles => tiles.filter(tile => +getComputedStyle(tile).opacity > .95).length);
      if (live) {
        const { top, pin } = await page.locator('.scene').evaluate(node => ({ top: node.getBoundingClientRect().top + scrollY, pin: parseFloat(getComputedStyle(node).getPropertyValue('--pin')) }));
        assert(pin > height * .8 && pin < height * 1.6, `the scene is pinned for about 1.4 screens (${pin})`);
        await page.evaluate(y => scrollTo(0, y), top + pin * .2); await page.waitForTimeout(300);
        assert.equal(await tilesShown(), 0, 'Early on, the scraps are still paper');
        await page.evaluate(y => scrollTo(0, y), top + pin); await page.waitForTimeout(300);
        assert.equal(await tilesShown(), 5, 'At the end, the scraps have landed as five apps');
        // No scrap ever passes over the question, at any point of the pin.
        for (let step = 0; step <= 20; step++) {
          await page.evaluate(y => scrollTo(0, y), top + pin * step / 20); await page.waitForTimeout(60);
          const covered = await page.evaluate(() => {
            const range = document.createRange(); range.selectNodeContents(document.querySelector('.scene__head'));
            const lines = [...range.getClientRects()];
            return [...document.querySelectorAll('.tiles .scrap')].filter(scrap => +getComputedStyle(scrap).opacity > .05).map(scrap => scrap.getBoundingClientRect())
              .some(r => lines.some(l => Math.min(r.right, l.right) > Math.max(r.left, l.left) && Math.min(r.bottom, l.bottom) > Math.max(r.top, l.top)));
          });
          assert(!covered, `a scrap covers the question at ${step * 5}% of the pin, ${where}`);
        }
        await page.evaluate(y => scrollTo(0, y), top + pin); await page.waitForTimeout(300);
        const before = await page.locator('.tiles').evaluate(node => node.innerHTML + [...node.querySelectorAll('.scrap, .tile')].map(n => getComputedStyle(n).translate + getComputedStyle(n).opacity).join());
        await page.waitForTimeout(800);
        const after = await page.locator('.tiles').evaluate(node => node.innerHTML + [...node.querySelectorAll('.scrap, .tile')].map(n => getComputedStyle(n).translate + getComputedStyle(n).opacity).join());
        assert.equal(after, before, 'Nothing moves once the scroll stops');
      } else {
        await page.locator('#apps').scrollIntoViewIfNeeded(); await page.waitForTimeout(200);
        // No separate row of app icons repeating the cards below; Cellwise is reached from its own card.
        assert.equal(await page.locator('#apps .tiles').count(), 0, 'No duplicate app icon row');
        assert.equal(await page.locator('.app--cellwise a[href="https://cellwise.app/"]').count(), 1, 'Cellwise stays reachable');
        // The still picture's props sit whole inside the stage, never cut off by its edge.
        const cropped = await page.locator('.scene__pin').evaluate(pin => {
          const box = pin.getBoundingClientRect();
          return [...pin.querySelectorAll('.scene__deco .scrap')].filter(scrap => scrap.getClientRects().length).map(scrap => scrap.getBoundingClientRect())
            .some(r => r.left < box.left || r.right > box.right || r.top < box.top || r.bottom > box.bottom);
        });
        assert(!cropped, `no half-cut props in the still scene at ${where}`);
      }

      // The contact form: six one-tap choices for what it's for, four fields, three required, and one Send.
      const form = page.locator('form[data-contact-form]');
      assert.equal(await form.locator('input[type=radio][name=interest]').count(), 6);
      assert.equal(await form.locator('input:not([type=hidden]):not([type=radio]):not([name=botcheck]), textarea').count(), 4);
      assert.equal(await form.locator('[required]').count(), 3);
      assert.equal(await form.locator('button[type=submit]').innerText(), 'Send');

      // A Call link sits in the bar at every width, a full tap target, named with the number.
      const call = page.locator('.tds-bar .tds-call');
      assert(await call.isVisible(), `Call is in the bar at ${where}`);
      assert.equal(await call.getAttribute('href'), 'tel:+19139404441');
      assert.match(await call.getAttribute('aria-label'), /^Call 913-940-4441$/);
      const callBox = await call.boundingBox();
      assert(callBox.width >= 44 && callBox.height >= 44, `Call is a 44px target at ${where}`);
      // The footer's snake is a still picture until someone plays.
      await page.locator('.tds-foot').scrollIntoViewIfNeeded(); await page.waitForTimeout(200);
      const footFrame = () => page.locator('#snake-field').evaluate(canvas => canvas.toDataURL());
      const firstFrame = await footFrame(); await page.waitForTimeout(900);
      assert.equal(await footFrame(), firstFrame, `the footer snake stays still at ${where}`);

      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `no sideways scroll at ${where}`);
      assert.deepEqual(errors, []);
      await page.close();
    }
    console.log('PASS homepage sections, paper scene and form at five screen sizes, with and without motion');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exit(1); });
