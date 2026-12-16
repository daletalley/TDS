/* The recipe library in a real browser: search, open, save, offline, and TheMealDB slow or down. Exits non-zero on any failure. */
const assert = require('node:assert/strict');
const path = require('node:path');
const playwright = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = `${process.env.TDS_PREVIEW_URL || 'http://127.0.0.1:4174'}/cookbook/`;
const shots = process.env.TDS_OUTPUT_DIR;
const key = (root, name) => root.locator(`[data-key="${name}"]`);
const open = async (page, hash = '') => { await page.evaluate(next => { location.hash = next; }, hash); await page.waitForTimeout(60); };
const start = async page => { await page.goto(base); await page.locator('h1').waitFor(); };
const saved = page => page.evaluate(() => window.TDSStorage.get('tds:cookbook:recipes:v1').then(list => (list ?? []).map(recipe => recipe.id)));
const firstFound = page => page.locator('.library-list .entry strong').first().innerText();
/** Type into the search, and wait until the library has answered for exactly that. */
const search = async (page, query) => { await key(page, 'search').fill(query); await page.locator(`.library[data-for="${query}"]`).waitFor(); };

const PLAIN = [['banana bread', 'Banana Bread'], ['meatloaf', 'Meatloaf'], ['lasagna', 'Basic Lasagna'], ['chocolate chip cookies', 'Chocolate Chip Cookies'],
  ['pancakes', 'Pancakes (North American)'], ['beef stew', 'Beef Stew'], ['apple pie', 'Apple Pie'], ['mac and cheese', 'Macaroni and Cheese'],
  ['coleslaw', 'Coleslaw'], ['guacamole', 'Guacamole'], ['pumpkin pie', 'Pumpkin Pie'], ['french toast', 'French Toast'], ['pot roast', 'Classic Pot Roast'],
  ['sloppy joes', 'Sloppy Joes'], ['green bean casserole', 'Green Bean Casserole'], ['eggnog', 'Eggnog'], ['meatlof', 'Meatloaf'], ['banana breads', 'Banana Bread']];

async function searching(page, size) {
  await start(page);
  for (const [query, title] of PLAIN) {
    await search(page, query);
    assert.equal(await firstFound(page), title, query);
  }
  assert.match(await page.locator('.library-list .entry').first().innerText(), /Not saved yet/);
  await search(page, 'chili');
  const chili = await page.locator('.library-list .entry strong').allInnerTexts();
  assert(chili.slice(0, 4).every(title => /chili/i.test(title) && !/oil|powder|mix/i.test(title)), chili.slice(0, 4).join('; '));
  assert.equal(chili.length, 12, 'A long list shows twelve, then a way to see the rest');
  await key(page, 'more-search-chili').click();
  assert(await page.locator('.library-list .entry').count() > 100);
  await search(page, 'chicken noodle soup');
  await page.locator('.library .library-note', { hasText: 'closest' }).waitFor();
  await key(page, 'search').fill('feta');
  assert.equal(await page.locator('.recipe-list .entry').count(), 2, 'The cook’s own come first');
  await page.locator('.library-list .entry').first().waitFor();
  assert(await page.locator('.library-list .entry').count() > 0, 'then the library');
  await key(page, 'search').fill('zzzqqq');
  await key(page, 'clear-search').waitFor();
  if (shots) {
    for (const query of ['banana bread', 'chili']) {
      await search(page, query);
      await key(page, 'search').evaluate(node => node.scrollIntoView({ block: 'start' }));
      await page.waitForTimeout(300);
      await page.screenshot({ path: path.join(shots, `library-${query.replace(/ /g, '-')}-${size}.png`) });
    }
  }
}

async function openingAndSaving(page) {
  await start(page);
  await open(page, '#recipe/wb-banana-bread');
  await page.locator('h1', { hasText: 'Banana Bread' }).waitFor();
  assert.match(await page.locator('.kicker').innerText(), /From the recipe library/);
  assert(await page.locator('.ingredients li').count() >= 8, 'Every ingredient');
  assert(await page.locator('.method li').count() >= 5, 'and every step');
  assert.match(await page.locator('.source-credit a').first().getAttribute('href'), /^https:\/\/en\.wikibooks\.org\/wiki\/Cookbook:Banana_Bread/);
  assert.equal(await page.locator('.source-credit a').nth(1).getAttribute('href'), 'https://creativecommons.org/licenses/by-sa/4.0/');
  assert.equal(await key(page, 'edit').count(), 0, 'Not saved, so nothing to edit yet');
  assert(!(await saved(page)).includes('wb-banana-bread'));
  await key(page, 'save').click();
  await page.locator('.toast', { hasText: 'saved to your cookbook' }).waitFor();
  await page.reload();
  await page.locator('h1', { hasText: 'Banana Bread' }).waitFor();
  assert(!/From the recipe library/.test(await page.locator('.kicker').innerText()), 'Saved, it is the cook’s own');
  assert.equal(await key(page, 'save').count(), 0);
  assert.equal(await page.locator('.source-credit').count(), 1, 'The credit stays after saving');
  await page.emulateMedia({ media: 'print' });
  assert(await page.locator('.source-credit').isVisible(), 'and in print');
  await page.emulateMedia({ media: 'screen' });
  await open(page, '');
  await key(page, 'recipe-wb-banana-bread').waitFor();

  await open(page, '#recipe/wb-pancakes-north-american');
  await page.locator('h1', { hasText: 'Pancakes' }).waitFor();
  await key(page, 'shop').click();
  await page.locator('.toast', { hasText: 'saved to your cookbook' }).waitFor();
  assert((await saved(page)).includes('wb-pancakes-north-american'), 'Shopping for it saves it');
  await page.getByRole('button', { name: 'Undo' }).click();
  await page.waitForTimeout(200);
  assert(!(await saved(page)).includes('wb-pancakes-north-american'), 'One Undo takes both back');
  assert.equal(await page.evaluate(() => window.TDSStorage.get('tds:cookbook:shopping:v1').then(list => (list?.recipes ?? []).length)), 0);

  await key(page, 'more-menu').click();
  await key(page, 'plan').click();
  await key(page, 'day-0').click();
  await page.locator('.toast', { hasText: 'saved to your cookbook' }).waitFor();
  assert((await saved(page)).includes('wb-pancakes-north-american'), 'Planning it saves it');
}

async function offline(page) {
  await start(page);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await page.locator('h1').waitFor();
  await search(page, 'coleslaw');
  await open(page, '#recipe/wb-coleslaw');
  await page.locator('h1', { hasText: 'Coleslaw' }).waitFor();
  await page.waitForTimeout(300);
  await page.context().setOffline(true);
  await page.reload();
  await page.locator('h1').first().waitFor();
  await page.locator('h1', { hasText: 'Coleslaw' }).waitFor();
  assert(await page.locator('.method li').count() > 0, 'A recipe opened once opens offline');
  await open(page, '');
  await search(page, 'coleslaw');
  await page.locator('.library-list .entry').first().click();
  await page.locator('h1', { hasText: 'Coleslaw' }).waitFor();
  await key(page, 'save').click();
  await page.locator('.toast', { hasText: 'saved to your cookbook' }).waitFor();
  await page.context().setOffline(false);
}

async function notHereYet(page) {
  await start(page);
  await page.context().setOffline(true);
  await open(page, '#recipe/wb-zambian-beef-stew');
  await page.locator('h1', { hasText: 'isn’t on this device yet' }).waitFor();
  await page.context().setOffline(false);
  await key(page, 'open-again').click();
  await page.locator('h1', { hasText: 'Zambian Beef Stew' }).waitFor();
}

async function addWindow(page, size) {
  let answer = 'down';
  await page.route('https://www.themealdb.com/**', async route => {
    if (answer === 'down') return route.abort();
    await new Promise(done => setTimeout(done, 2500));
    return route.fulfill({ json: { meals: [{ idMeal: '1', strMeal: 'Meatloaf from TheMealDB', strCategory: 'Beef', strArea: 'American', strMealThumb: '' }] }, headers: { 'access-control-allow-origin': '*' } }).catch(() => {});
  });
  await start(page);
  await key(page, 'new').click();
  const dialog = page.locator('dialog[open]');
  await dialog.locator('textarea, input[type=text]').first().fill('meatloaf');
  await page.keyboard.press('Enter');
  await dialog.locator('.found-list strong').first().waitFor();
  assert.equal(await dialog.locator('.found-list strong').first().innerText(), 'Meatloaf');
  await page.waitForTimeout(400);
  assert.equal(await dialog.locator('.add-help').count(), 0, 'TheMealDB being down shows no error');
  if (shots) await page.screenshot({ path: path.join(shots, `library-add-${size}.png`) });
  answer = 'slow';
  await dialog.locator('textarea, input[type=text]').first().fill('beef stew');
  await page.keyboard.press('Enter');
  await dialog.locator('.found-list strong', { hasText: 'Beef Stew' }).first().waitFor({ timeout: 1500 });
  await dialog.locator('.credit', { hasText: 'TheMealDB' }).waitFor({ timeout: 5000 });
  await key(dialog, 'more-meals').click();
  const titles = await dialog.locator('.found-list strong').allInnerTexts();
  assert.equal(titles[0], 'Beef Stew', 'The library stays first');
  assert.equal(titles.at(-1), 'Meatloaf from TheMealDB', 'and TheMealDB only adds to it');
  await dialog.locator('.found-list button').first().click();
  await page.locator('h1', { hasText: 'Beef Stew' }).waitFor();
  assert.equal(page.url().split('#')[1], 'recipe/wb-beef-stew');
}

/** Each key in the search redraws quickly even on a phone four times slower than this machine. */
async function typing(page) {
  await start(page);
  await search(page, 'a');
  await key(page, 'search').fill('');
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const times = await page.evaluate(async word => {
    const input = document.querySelector('[data-key=search]');
    const out = [];
    for (let n = 1; n <= word.length; n++) {
      const started = performance.now();
      input.value = word.slice(0, n);
      input.dispatchEvent(new Event('input', { bubbles: true }));
      document.body.offsetHeight;
      await new Promise(done => requestAnimationFrame(() => setTimeout(done)));
      out.push(performance.now() - started);
    }
    return out.sort((a, b) => a - b);
  }, 'chicken noodle soup');
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  assert(times[Math.floor(times.length / 2)] < 50, `Typing takes ${Math.round(times[Math.floor(times.length / 2)])} ms a key`);
  await page.locator('.library[data-for="chicken noodle soup"]').waitFor();
}

async function browsing(page) {
  await start(page);
  await key(page, 'remove-samples').click();
  await key(page, 'first').waitFor();
  await key(page, 'browse-Soups').click();
  await page.locator('.library-list .entry').first().waitFor();
  assert.match(await page.locator('.library-list .entry').first().innerText(), /Soups/);
  await key(page, 'have').fill('chicken, rice, lemon');
  await page.locator('.library-list .entry', { hasText: 'uses 3' }).first().waitFor();
}

(async () => {
  const browser = await playwright[process.env.TDS_BROWSER || 'chromium'].launch({ headless: true, ...(process.env.TDS_BROWSER_PATH ? { executablePath: process.env.TDS_BROWSER_PATH } : {}) });
  let failed = 0;
  for (const [size, viewport] of [['desktop', { width: 1440, height: 900 }], ['phone', { width: 390, height: 844 }]]) {
    for (const run of [searching, openingAndSaving, offline, notHereYet, addWindow, browsing, ...(size === 'phone' ? [typing] : [])]) {
      const context = await browser.newContext({ viewport, hasTouch: true, reducedMotion: 'reduce', serviceWorkers: run === offline ? 'allow' : 'block' });
      const page = await context.newPage();
      page.setDefaultTimeout(8000);
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      page.on('request', request => { const url = request.url(); if (!url.startsWith(new URL(base).origin) && !/^(blob|data):/.test(url) && !(run === addWindow && url.startsWith('https://www.themealdb.com/'))) errors.push(`Outside request: ${url}`); });
      await page.route(/api\.web3forms\.com/, route => route.abort());
      try { await run(page, size); assert.deepEqual(errors, []); console.log(`PASS ${run.name} on ${size}`); }
      catch (error) { failed++; console.log(`FAIL ${run.name} on ${size}: ${error.message.split('\n').slice(0, 12).join(' | ')} ${(error.stack.match(/cookbook-library\.cjs:\d+/g) || []).join(' ')} ${errors.join('; ')}`); }
      await context.close();
    }
  }
  await browser.close();
  process.exitCode = failed ? 1 : 0;
})();
