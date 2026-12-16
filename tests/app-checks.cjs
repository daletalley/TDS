/* Real use of the four apps, on desktop and phone: create, change, undo, reload, recover from mistakes. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const playwright = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = process.env.TDS_PREVIEW_URL || 'http://127.0.0.1:4174';

const key = (scope, name) => scope.locator(`[data-key="${name}"]`);
const file = (name, text) => ({ name, mimeType: 'text/plain', buffer: Buffer.from(text) });
async function saved(page, name) {
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('dialog, body').getByRole('button', { name, exact: true }).last().click()]);
  return { name: download.suggestedFilename(), text: fs.readFileSync(await download.path(), 'utf8') };
}

async function inventory(page) {
  await page.goto(`${base}/inventory/#/items`);
  const dialog = page.locator('dialog');
  await key(page, 'add').click();
  await dialog.getByRole('button', { name: 'Add item', exact: true }).click();
  assert(await dialog.isVisible(), 'A blank item is not saved');
  await dialog.locator('[name=name]').fill('Test clamp');
  await dialog.locator('[name=sku]').fill('TST-1');
  await dialog.locator('[name=quantity]').fill('10');
  await dialog.locator('[name=minimum]').fill('4');
  await dialog.getByRole('button', { name: 'Add item', exact: true }).click();
  await dialog.waitFor({ state: 'detached' });
  await page.reload();
  const row = page.locator('.item-name', { hasText: 'Test clamp' }).getByRole('button');
  await row.click();
  await dialog.locator('[name=quantity]').fill('999');
  await dialog.getByRole('button', { name: 'Update stock' }).click();
  assert.match(await dialog.innerText(), /10\s*each on hand/, 'Stock cannot go below zero');
  await dialog.locator('[name=quantity]').fill('7');
  await dialog.getByRole('button', { name: 'Update stock' }).click();
  await page.waitForFunction(() => /3\s*each on hand/.test(document.querySelector('dialog').innerText));
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'detached' });
  await page.goto(`${base}/inventory/#/activity`);
  assert.match(await page.locator('main').innerText(), /Test clamp/);
  await page.goto(`${base}/inventory/#/orders`);
  await page.getByRole('button', { name: 'Order low stock' }).click();
  assert.match(await page.locator('main').innerText(), /Draft/);
}

async function listCleaner(page) {
  await page.goto(`${base}/list-cleaner/`);
  const dialog = page.locator('dialog');
  await key(page, 'open').click();
  await dialog.getByRole('button', { name: 'Clean rows' }).click();
  assert(await dialog.getByRole('alert').isVisible(), 'Empty input is explained');
  await dialog.locator('textarea').fill('Name,Email,Phone\n ADA STONE ,ADA@EXAMPLE.COM,9135550100\nADA STONE,ada@example.com,(913) 555-0100\n=cmd,bad,12');
  await dialog.getByRole('button', { name: 'Clean rows' }).click();
  await dialog.waitFor({ state: 'detached' });
  assert.match(await page.locator('.page-head').innerText(), /3 rows in, 2 out/);
  await key(page, 'fix-duplicates').uncheck().catch(() => {});
  await page.locator('.cell.problem').first().click();
  await dialog.locator('[name=value]').fill('fixed@example.com');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await key(page, 'download').click();
  const csv = await saved(page, 'Download');
  assert.equal(csv.name, 'pasted-data-clean.csv');
  assert.match(csv.text, /Ada Stone,ada@example\.com,\(913\) 555-0100/);
  assert.match(csv.text, /fixed@example\.com/);
  assert.doesNotMatch(csv.text, /(^|,)"?=cmd/m, 'Formulas are neutralized');
  await key(page, 'open').click();
  await dialog.locator('input[type=file]').setInputFiles(file('people.json', '[{"Name":"Lee","City":"Olathe"}]'));
  await dialog.waitFor({ state: 'detached' });
  assert.equal(await page.locator('h1').innerText(), 'people.json');
}

async function spaces(page) {
  await page.goto(`${base}/spaces/`);
  const dialog = page.locator('dialog');
  await key(page, 'add-link').click();
  await dialog.locator('[name=url]').fill('javascript:alert(1)');
  await dialog.getByRole('button', { name: 'Add link' }).click();
  assert(await dialog.getByRole('alert').isVisible(), 'Unsafe addresses are refused');
  await dialog.locator('[name=url]').fill('weather.gov');
  await dialog.locator('[name=title]').fill('Forecast');
  await dialog.getByRole('button', { name: 'Add link' }).click();
  await dialog.waitFor({ state: 'detached' });
  await page.reload();
  const link = page.getByRole('link', { name: 'Forecast' });
  assert.equal(await link.getAttribute('href'), 'https://weather.gov/');
  await page.getByRole('button', { name: 'Edit Forecast' }).click();
  await dialog.getByRole('button', { name: 'Delete' }).click();
  await link.waitFor({ state: 'detached' });
  await page.getByRole('button', { name: 'Undo' }).click();
  await link.waitFor();
  await page.goto(`${base}/spaces/?capture=1&addUrl=${encodeURIComponent('https://example.com/page')}&addTitle=Captured`);
  await page.getByRole('link', { name: 'Captured' }).waitFor();
  assert.equal(new URL(page.url()).search, '');
  await page.locator('#backup').click();
  const backup = await saved(page, 'Download a backup');
  await dialog.locator('input[type=file]').setInputFiles(file('broken.json', 'nope'));
  await page.waitForTimeout(150);
  assert(await dialog.getByRole('button', { name: 'Restore', exact: true }).isDisabled(), 'A broken backup cannot be restored');
  await dialog.locator('input[type=file]').setInputFiles(file('backup.json', backup.text));
  await dialog.getByRole('button', { name: 'Restore', exact: true }).click();
  await page.getByRole('link', { name: 'Captured' }).waitFor();
}

async function cookbook(page) {
  await page.goto(`${base}/cookbook/`);
  const dialog = page.locator('dialog');
  await key(page, 'new').click();
  await dialog.getByRole('button', { name: 'Save recipe' }).click();
  assert(await dialog.getByRole('alert').isVisible(), 'A blank recipe is explained');
  for (const [name, value] of Object.entries({ title: 'Test toast', servings: '2 servings', ingredients: '2 slices bread\n1/2 tsp butter', steps: 'Toast for 2 minutes.\nButter it.' })) await dialog.locator(`[name=${name}]`).fill(value);
  await dialog.getByRole('button', { name: 'Save recipe' }).click();
  await dialog.waitFor({ state: 'detached' });
  await page.reload();
  await page.locator('.recipe-list button', { hasText: 'Test toast' }).click();
  assert.equal(await page.locator('h1').innerText(), 'Test toast');
  await key(page, 'scale-2').click();
  assert.match(await page.locator('.ingredients').innerText(), /4 slices bread\s+1 tsp butter/);
  await key(page, 'cook').click();
  await dialog.getByRole('button', { name: 'Start 2-minute timer' }).click();
  assert.match(await key(dialog, 'timer').innerText(), /left/);
  await page.keyboard.press('ArrowRight');
  assert.match(await dialog.innerText(), /Step 2 of 2/);
  await dialog.getByRole('button', { name: 'Finish' }).click();
  await dialog.waitFor({ state: 'detached' });
  await key(page, 'edit').click();
  await dialog.getByRole('button', { name: 'Delete' }).click();
  await page.getByRole('button', { name: 'Undo' }).click();
  await page.locator('.recipe-list button', { hasText: 'Test toast' }).waitFor();
}

/** If the browser refuses to save, say so and keep what was typed. */
async function refusedSave(page) {
  await page.goto(`${base}/cookbook/`);
  await page.locator('h1').waitFor();
  await page.evaluate(() => { window.TDSStorage.set = async () => { throw new Error('blocked'); }; });
  await key(page, 'new').click();
  const dialog = page.locator('dialog');
  await dialog.locator('[name=title]').fill('Keep me');
  await dialog.locator('[name=ingredients]').fill('1 egg');
  await dialog.locator('[name=steps]').fill('Boil it.');
  await dialog.getByRole('button', { name: 'Save recipe' }).click();
  await page.waitForTimeout(400);
  assert(await dialog.isVisible());
  assert.equal(await dialog.locator('[name=title]').inputValue(), 'Keep me');
  assert.notEqual((await page.locator('.toast, [role=status]').allInnerTexts()).join('').trim(), '');
}

(async () => {
  const browser = await playwright[process.env.TDS_BROWSER || 'chromium'].launch({ headless: true, ...(process.env.TDS_BROWSER_PATH ? { executablePath: process.env.TDS_BROWSER_PATH } : {}) });
  let failed = 0;
  for (const [size, viewport] of [['desktop', { width: 1280, height: 860 }], ['phone', { width: 390, height: 844 }]]) {
    for (const run of [inventory, listCleaner, spaces, cookbook, refusedSave]) {
      const context = await browser.newContext({ viewport, reducedMotion: 'reduce', acceptDownloads: true });
      const page = await context.newPage();
      page.setDefaultTimeout(5000);
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      try { await run(page); assert.deepEqual(errors, []); console.log(`PASS ${run.name} on ${size}`); }
      catch (error) { failed++; console.log(`FAIL ${run.name} on ${size}: ${error.message.split('\n').slice(0, 6).join(' | ')} ${(error.stack.match(/app-checks\.cjs:\d+/g) || []).join(' ')}`); }
      await context.close();
    }
  }
  await browser.close();
  process.exitCode = failed ? 1 : 0;
})();
