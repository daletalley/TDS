const { reveal } = require('./ui-helpers.cjs');
/* Browser-local persistence failures only; no external services or user data. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const playwright = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browserType = playwright[process.env.TDS_BROWSER || 'chromium'];
const launchOptions = { headless: true, ...(process.env.TDS_BROWSER_PATH ? { executablePath: process.env.TDS_BROWSER_PATH } : {}) };
const base = process.env.TDS_PREVIEW_URL || 'http://127.0.0.1:4174';
const output = process.env.TDS_OUTPUT_DIR || 'output/playwright';
fs.mkdirSync(output, { recursive: true });

async function installFaults(page) {
  await page.evaluate(() => {
    const original = window.TDSStorage.set.bind(window.TDSStorage);
    const test = window.__persistenceTest = { mode: 'pass', attempts: 0, settled: 0, release: null };
    window.TDSStorage.set = async (...args) => {
      test.attempts += 1;
      try {
        if (test.mode === 'false') return false;
        if (test.mode === 'reject') throw new Error('Simulated device storage rejection');
        if (test.mode === 'hold') {
          await new Promise(resolve => { test.release = resolve; });
          test.release = null;
        }
        return await original(...args);
      } finally {
        test.settled += 1;
      }
    };
  });
}

const stored = (page, key) => page.evaluate(key => window.TDSStorage.get(key, []), key);
const setMode = (page, mode) => page.evaluate(mode => { window.__persistenceTest.mode = mode; }, mode);

async function writeAttempt(page, action, formSelector) {
  const settled = await page.evaluate(() => window.__persistenceTest.settled);
  await action();
  await page.waitForFunction(expected => window.__persistenceTest.settled === expected, settled + 1);
  if (formSelector) await page.waitForFunction(selector => !document.querySelector(selector).hasAttribute('aria-busy'), formSelector);
}

async function rejectedWrite(page, key, mode, action, formSelector) {
  const before = await stored(page, key);
  await setMode(page, mode);
  await writeAttempt(page, action, formSelector);
  assert.match(await page.locator('#toast').innerText(), /Unable to save/, `${mode}: failure stays visible`);
  assert.deepEqual(await stored(page, key), before, `${mode}: rejected write preserves stored collection`);
  if (formSelector) assert.match(await page.locator('#formStatus').innerText(), /entries are kept/, `${mode}: form explains retry`);
}

async function successfulWrite(page, action, formSelector) {
  await setMode(page, 'pass');
  await writeAttempt(page, action, formSelector);
}

async function checkOverlappingForm(page, key, formSelector, action) {
  const before = await stored(page, key);
  const attempts = await page.evaluate(() => window.__persistenceTest.attempts);
  await setMode(page, 'hold');
  await action();
  await page.waitForFunction(() => Boolean(window.__persistenceTest.release));
  assert.equal(await page.locator(`${formSelector} [type="submit"]`).isDisabled(), true, 'Save is disabled while pending');
  assert.equal(await page.locator(formSelector).getAttribute('aria-busy'), 'true');
  // A second submission can also arrive from keyboard/script integrations.
  await page.locator(formSelector).evaluate(form => form.requestSubmit());
  assert.equal(await page.evaluate(() => window.__persistenceTest.attempts), attempts + 1, 'Overlapping submit does not issue another write');
  assert.deepEqual(await stored(page, key), before, 'Pending write has not published data');
  await page.evaluate(() => { window.__persistenceTest.mode = 'pass'; window.__persistenceTest.release(); });
  await page.waitForFunction(selector => !document.querySelector(selector).hasAttribute('aria-busy'), formSelector);
  assert.equal((await stored(page, key)).length, before.length + 1, 'Pending submission commits once');
}

async function cookbookChecks(page, mode) {
  const recipeKey = 'tds:cookbook:recipes:v1';
  const sample = () => page.getByRole('button', { name: 'Load sample', exact: true }).first().click();
  await rejectedWrite(page, recipeKey, mode, sample);
  assert.equal(await page.locator('#recipeCount').innerText(), '0');
  await successfulWrite(page, sample);
  const sampleCount = (await stored(page, recipeKey)).length;
  assert.ok(sampleCount > 0);

  await page.locator('#newRecipe').click();
  await page.locator('#titleInput').fill('Persistence soup');
  await page.getByLabel('Ingredient 1', { exact: true }).fill('2 cups water');
  await page.getByLabel('Step 1', { exact: true }).fill('Bring the water to a simmer.');
  const save = () => page.getByRole('button', { name: 'Save recipe', exact: true }).click();
  await rejectedWrite(page, recipeKey, mode, save, '#recipeForm');
  assert.equal(await page.locator('#editorModal').isVisible(), true);
  assert.equal(await page.locator('#titleInput').inputValue(), 'Persistence soup');
  assert.equal(await page.getByLabel('Ingredient 1', { exact: true }).inputValue(), '2 cups water');
  assert.equal(Number(await page.locator('#recipeCount').innerText()), sampleCount);
  await successfulWrite(page, save, '#recipeForm');
  await page.locator('#editorModal').waitFor({ state: 'hidden' });
  assert.equal((await stored(page, recipeKey)).filter(recipe => recipe.title === 'Persistence soup').length, 1);

  await page.locator('[data-action="edit"]').click();
  await page.locator('#titleInput').fill('Persistence soup revised');
  await rejectedWrite(page, recipeKey, mode, save, '#recipeForm');
  assert.equal(await page.locator('#titleInput').inputValue(), 'Persistence soup revised');
  assert.equal(await page.locator('#recipeDetail h2').innerText(), 'Persistence soup');
  await successfulWrite(page, save, '#recipeForm');
  await page.locator('#editorModal').waitFor({ state: 'hidden' });
  assert.equal(await page.locator('#recipeDetail h2').innerText(), 'Persistence soup revised');

  const imported = { name: 'recipes.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify([
    { id: 'persistence_import_recipe', title: 'Imported soup', ingredients: ['1 cup broth'], steps: ['Warm the broth in a small pan.'] }
  ])) };
  const importFile = () => page.locator('#importRecipes').setInputFiles(imported);
  const beforeImport = Number(await page.locator('#recipeCount').innerText());
  await rejectedWrite(page, recipeKey, mode, importFile);
  assert.equal(Number(await page.locator('#recipeCount').innerText()), beforeImport);
  await successfulWrite(page, importFile);
  assert.equal((await stored(page, recipeKey)).filter(recipe => recipe.title === 'Imported soup').length, 1);

  await page.locator('.recipe-card').filter({ hasText: 'Persistence soup revised' }).click();
  await reveal(page.locator('[data-action="delete"]')); await page.locator('[data-action="delete"]').click();
  const confirmDelete = () => page.locator('[data-confirm="delete"]').click();
  await rejectedWrite(page, recipeKey, mode, confirmDelete);
  assert.equal(await page.locator('#confirmModal').isVisible(), true);
  assert.equal(await page.locator('#recipeDetail h2').innerText(), 'Persistence soup revised');
  await successfulWrite(page, confirmDelete);
  await page.locator('#confirmModal').waitFor({ state: 'hidden' });
  assert.equal((await stored(page, recipeKey)).some(recipe => recipe.title === 'Persistence soup revised'), false);

  await page.locator('#newRecipe').click();
  await page.locator('#titleInput').fill('One saved recipe');
  await page.getByLabel('Ingredient 1', { exact: true }).fill('1 cup water');
  await page.getByLabel('Step 1', { exact: true }).fill('Heat the water until warm.');
  await checkOverlappingForm(page, recipeKey, '#recipeForm', save);
  await page.reload();
  await page.locator('.recipe-card').filter({ hasText: 'One saved recipe' }).waitFor();
  assert.equal(await page.locator('.recipe-card').filter({ hasText: 'One saved recipe' }).count(), 1);
}

async function inventoryChecks(page, mode) {
  const key = 'tds:inventory:v1';
  const sample = () => page.locator('#sampleBtn').click();
  await rejectedWrite(page, key, mode, sample);
  assert.equal(await page.locator('#itemCount').innerText(), '0');
  await successfulWrite(page, sample);
  const sampleCount = (await stored(page, key)).length;
  assert.ok(sampleCount > 0);
  await page.locator('#nameInput').fill('Persistence fastener');
  await page.locator('#quantityInput').fill('8');
  await page.locator('#minimumInput').fill('3');
  const save = () => page.getByRole('button', { name: 'Save item', exact: true }).click();
  await rejectedWrite(page, key, mode, save, '#itemForm');
  assert.equal(await page.locator('#nameInput').inputValue(), 'Persistence fastener');
  assert.equal(await page.locator('#quantityInput').inputValue(), '8');
  assert.equal(Number(await page.locator('#itemCount').innerText()), sampleCount);
  await successfulWrite(page, save, '#itemForm');
  assert.equal((await stored(page, key)).filter(item => item.name === 'Persistence fastener').length, 1);

  const card = () => page.locator('.inventory-card').filter({ hasText: 'Persistence fastener' });
  await card().getByRole('button', { name: 'Edit', exact: true }).click();
  await page.locator('#nameInput').fill('Persistence fastener revised');
  await page.locator('#quantityInput').fill('12');
  await rejectedWrite(page, key, mode, save, '#itemForm');
  assert.equal(await page.locator('#nameInput').inputValue(), 'Persistence fastener revised');
  assert.equal(await card().locator('.item-name').innerText(), 'Persistence fastener');
  assert.equal(await card().locator('.qty').innerText(), '8');
  await successfulWrite(page, save, '#itemForm');
  assert.equal(await card().locator('.qty').innerText(), '12');

  const increase = () => card().getByRole('button', { name: 'Increase Persistence fastener revised', exact: true }).click();
  await rejectedWrite(page, key, mode, increase);
  assert.equal(await card().locator('.qty').innerText(), '12');
  await successfulWrite(page, increase);
  assert.equal(await card().locator('.qty').innerText(), '13');

  const imported = { name: 'inventory.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify([
    { id: 'persistence_import_item', name: 'Imported washer', quantity: 5, minimum: 2 }
  ])) };
  const importFile = () => page.locator('#importInput').setInputFiles(imported);
  const beforeImport = Number(await page.locator('#itemCount').innerText());
  await rejectedWrite(page, key, mode, importFile);
  assert.equal(Number(await page.locator('#itemCount').innerText()), beforeImport);
  await successfulWrite(page, importFile);
  assert.equal((await stored(page, key)).filter(item => item.name === 'Imported washer').length, 1);

  await card().getByRole('button', { name: 'Delete', exact: true }).click();
  const confirmDelete = () => page.locator('[data-confirm="delete"]').click();
  await rejectedWrite(page, key, mode, confirmDelete);
  assert.equal(await page.locator('#confirmModal').isVisible(), true);
  assert.equal(await card().locator('.qty').innerText(), '13');
  await successfulWrite(page, confirmDelete);
  await page.locator('#confirmModal').waitFor({ state: 'hidden' });
  assert.equal((await stored(page, key)).some(item => item.name === 'Persistence fastener revised'), false);

  await page.locator('#nameInput').fill('One saved item');
  await page.locator('#quantityInput').fill('4');
  await checkOverlappingForm(page, key, '#itemForm', save);
  await page.reload();
  await page.locator('.item-name').filter({ hasText: 'One saved item' }).waitFor();
  assert.equal(await page.locator('.item-name').filter({ hasText: 'One saved item' }).count(), 1);
}

async function reorderChecks(page) {
  await page.setViewportSize({ width: 320, height: 900 });
  await page.locator('#newRecipe').click();
  await page.locator('#titleInput').fill('Keyboard order');
  for (const [type, singular, add] of [['ingredient', 'Ingredient', '#addIngredient'], ['step', 'Step', '#addStep']]) {
    for (let index = 1; index <= 3; index += 1) {
      if (index > 1) await page.locator(add).click();
      await page.getByLabel(`${singular} ${index}`, { exact: true }).fill(`${singular} value ${index}`);
    }
    await page.getByRole('button', { name: `Move ${type} 1 down`, exact: true }).focus();
    await page.keyboard.press('Enter');
    assert.equal(await page.getByLabel(`${singular} 2`, { exact: true }).inputValue(), `${singular} value 1`);
    assert.equal(await page.evaluate(() => document.activeElement.getAttribute('aria-label')), `Move ${type} 2 down`);
    await page.keyboard.press('Enter');
    assert.equal(await page.getByLabel(`${singular} 3`, { exact: true }).inputValue(), `${singular} value 1`);
    assert.equal(await page.evaluate(() => document.activeElement.getAttribute('aria-label')), `${singular} 3`);
    assert.match(await page.locator('#formStatus').innerText(), /position 3 of 3/);
  }
  const controls = await page.locator('.row-actions button').evaluateAll(buttons => buttons.map(button => {
    const rect = button.getBoundingClientRect();
    return { width: rect.width, height: rect.height };
  }));
  assert.ok(controls.every(rect => rect.width >= 44 && rect.height >= 44), 'Reorder targets remain usable at 320px');
  const overflow = await page.locator('.form-grid').evaluate(node => node.scrollWidth - node.clientWidth);
  assert.ok(overflow <= 1, `Reorder editor overflows by ${overflow}px at 320px`);
  await page.screenshot({ path: `${output}/cookbook-reorder-320.png` });
  await page.getByRole('button', { name: 'Save recipe', exact: true }).click();
  await page.locator('#editorModal').waitFor({ state: 'hidden' });
  await page.reload();
  await reveal(page.locator('.recipe-card').filter({ hasText: 'Keyboard order' }));
  await page.locator('.recipe-card').filter({ hasText: 'Keyboard order' }).click();
  await page.locator('[data-action="edit"]').click();
  assert.deepEqual(await page.locator('#ingredientRows input').evaluateAll(inputs => inputs.map(input => input.value)), ['Ingredient value 2', 'Ingredient value 3', 'Ingredient value 1']);
  assert.deepEqual(await page.locator('#stepRows input').evaluateAll(inputs => inputs.map(input => input.value)), ['Step value 2', 'Step value 3', 'Step value 1']);
}

(async () => {
  const browser = await browserType.launch(launchOptions);
  const errors = [];
  const checks = [];
  try {
    for (const mode of ['false', 'reject']) {
      for (const [tool, run] of [['cookbook', cookbookChecks], ['inventory', inventoryChecks]]) {
        const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
        const page = await context.newPage();
        page.on('pageerror', error => errors.push(error.message));
        await page.goto(`${base}/tools/${tool}/`);
        await page.waitForLoadState('networkidle');
        await installFaults(page);
        await run(page, mode);
        checks.push(`${tool}: ${mode} storage failure/retry, create/edit/delete/import/sample, overlapping writes`);
        console.log(`PASS ${checks.at(-1)}`);
        await context.close();
      }
    }
    const context = await browser.newContext({ viewport: { width: 320, height: 900 } });
    const page = await context.newPage();
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(`${base}/tools/cookbook/`);
    await page.waitForLoadState('networkidle');
    await reorderChecks(page);
    checks.push('Cookbook keyboard reorder/focus, 320px editor, saved order after reload');
    console.log(`PASS ${checks.at(-1)}`);
    await context.close();
    assert.deepEqual(errors, [], 'No unhandled browser errors');
    fs.writeFileSync(`${output}/persistence-verification.json`, JSON.stringify({ passed: true, checks, errors }, null, 2));
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
