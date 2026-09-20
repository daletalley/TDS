// Local tool behavior: useful readiness, keyboard continuity and reversible imports.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const playwright = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browserType = playwright[process.env.TDS_BROWSER || 'chromium'];
const launchOptions = { headless: true, ...(process.env.TDS_BROWSER_PATH ? { executablePath: process.env.TDS_BROWSER_PATH } : {}) };
const base = process.env.TDS_PREVIEW_URL || 'http://127.0.0.1:4174';
const output = process.env.TDS_OUTPUT_DIR || 'output/playwright';
const { reveal } = require('./ui-helpers.cjs');

const recipeKey = 'tds:cookbook:recipes:v1';
const inventoryKey = 'tds:inventory:v1';
const stored = (page, key) => page.evaluate(key => window.TDSStorage.get(key, []), key);
const activeData = page => page.evaluate(() => ({ ...document.activeElement.dataset }));

async function importFile(page, selector, records) {
  await page.locator(selector).setInputFiles({
    name: 'tool-polish.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(records))
  });
}

async function expectCount(page, selector, count) {
  await page.waitForFunction(({ selector, count }) => document.querySelector(selector).textContent === String(count), { selector, count });
}

async function checkOverwrite(page, { key, selector, imported, confirmTitle, expectedNew, expectedReplaced, verify }) {
  const before = await stored(page, key);
  await importFile(page, selector, imported);
  await page.locator('#confirmModal').waitFor({ state: 'visible' });
  assert.equal(await page.locator('#confirmTitle').innerText(), confirmTitle);
  const message = await page.locator('#confirmModal .confirm-message').innerText();
  assert.match(message, new RegExp(`${expectedReplaced} existing`));
  assert.match(message, new RegExp(`${expectedNew} new`));
  assert.deepEqual(await stored(page, key), before, 'Opening a merge confirmation does not write');
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await page.locator('#confirmModal').waitFor({ state: 'hidden' });
  assert.deepEqual(await stored(page, key), before, 'Cancelling leaves every record untouched');

  await importFile(page, selector, imported);
  await page.locator('#confirmModal').waitFor({ state: 'visible' });
  assert.equal(await page.locator('#confirmStatus').innerText(), '', 'Opening a confirmation clears any previous error');
  await page.evaluate(() => {
    window.__toolPolishSave = window.TDSStorage.set;
    window.TDSStorage.set = async () => new Promise(resolve => { window.__toolPolishRelease = resolve; });
  });
  await page.getByRole('button', { name: 'Import and replace', exact: true }).click();
  await page.waitForFunction(() => Boolean(window.__toolPolishRelease));
  assert.equal(await page.locator('#confirmStatus').innerText(), 'Importing…');
  assert.equal(await page.locator('#confirmModal').getAttribute('aria-busy'), 'true');
  assert.equal(await page.getByRole('button', { name: 'Import and replace', exact: true }).isDisabled(), true);
  await page.evaluate(() => { window.__toolPolishRelease(false); delete window.__toolPolishRelease; });
  await page.waitForFunction(() => document.querySelector('#confirmStatus').textContent.startsWith('Unable to save'));
  assert.equal(await page.locator('#confirmStatus').getAttribute('role'), 'status');
  assert.equal(await page.locator('#confirmStatus').evaluate(node => Boolean(node.closest('[inert]'))), false, 'Failure feedback is inside the active dialog');
  assert.equal(await page.locator('#confirmModal').getAttribute('aria-busy'), null);
  assert.equal(await page.getByRole('button', { name: 'Import and replace', exact: true }).isDisabled(), false);
  assert.equal(await page.locator('#confirmModal').isVisible(), true, 'Failed merge stays open for retry');
  assert.deepEqual(await stored(page, key), before, 'Rejected merge preserves stored records');
  await page.evaluate(() => {
    window.TDSStorage.set = async (...args) => {
      await new Promise(resolve => { window.__toolPolishRelease = resolve; });
      return window.__toolPolishSave(...args);
    };
  });
  await page.getByRole('button', { name: 'Import and replace', exact: true }).click();
  await page.waitForFunction(() => Boolean(window.__toolPolishRelease));
  assert.equal(await page.locator('#confirmStatus').innerText(), 'Importing…', 'Retry replaces the previous error with progress');
  await page.evaluate(() => { window.__toolPolishRelease(); delete window.__toolPolishRelease; });
  await page.locator('#confirmModal').waitFor({ state: 'hidden' });
  await page.evaluate(() => { window.TDSStorage.set = window.__toolPolishSave; delete window.__toolPolishSave; });
  await verify(await stored(page, key), before);

  // Re-importing identical content is a harmless merge and should not demand approval.
  const identical = await stored(page, key);
  await page.evaluate(() => { document.querySelector('#toast').textContent = ''; });
  await importFile(page, selector, identical);
  await page.waitForFunction(() => /Import complete|Imported/.test(document.querySelector('#toast').textContent));
  assert.equal(await page.locator('#confirmModal').isVisible(), false, 'Unchanged records need no overwrite confirmation');
}

async function checkFailedConfirmation(page, key, open) {
  const before = await stored(page, key);
  await open();
  await page.locator('#confirmModal').waitFor({ state: 'visible' });
  assert.equal(await page.locator('#confirmStatus').innerText(), '');
  await page.evaluate(() => {
    window.__toolPolishSave = window.TDSStorage.set;
    window.TDSStorage.set = async () => new Promise(resolve => { window.__toolPolishRelease = resolve; });
  });
  await page.locator('[data-confirm="delete"]').click();
  await page.waitForFunction(() => Boolean(window.__toolPolishRelease));
  assert.equal(await page.locator('#confirmStatus').innerText(), 'Saving…');
  assert.equal(await page.locator('[data-confirm="cancel"]').isDisabled(), true);
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#confirmModal').isVisible(), true, 'Escape cannot dismiss a write already in progress');
  await page.evaluate(() => { window.__toolPolishRelease(false); delete window.__toolPolishRelease; });
  await page.waitForFunction(() => document.querySelector('#confirmStatus').textContent.startsWith('Unable to save'));
  assert.equal(await page.locator('#confirmStatus').evaluate(node => Boolean(node.closest('[inert]'))), false);
  assert.equal(await page.locator('[data-confirm="cancel"]').isDisabled(), false);
  assert.equal(await page.locator('#confirmModal').getAttribute('aria-busy'), null);
  assert.deepEqual(await stored(page, key), before, 'Failed confirmed action retains the full saved collection');
  await page.evaluate(() => { window.TDSStorage.set = window.__toolPolishSave; delete window.__toolPolishSave; });
  await page.locator('[data-confirm="cancel"]').click();
  await page.locator('#confirmModal').waitFor({ state: 'hidden' });
}

async function cookbookChecks(page) {
  await page.goto(`${base}/tools/cookbook/`);
  await page.waitForLoadState('networkidle');
  const recipes = [
    { id: 'polish_short', title: 'Simple tea', ingredients: ['2 cups water', '1 tea bag'], steps: ['Steep.', 'Serve.'] },
    { id: 'polish_single', title: 'Single step', category: 'Fruit', tags: ['snack'], ingredients: ['1 apple', '1 apple'], steps: ['Slice.'] },
    { id: 'polish_incomplete', title: 'Incomplete draft', ingredients: ['---'], steps: ['---'] }
  ];
  await importFile(page, '#importRecipes', recipes.slice(0, 1));
  await expectCount(page, '#recipeCount', 1);
  assert.equal(await page.locator('#recipeCount').evaluate(node => node.parentElement.textContent), '1 recipe');
  await importFile(page, '#importRecipes', recipes.slice(1));
  await expectCount(page, '#recipeCount', 3);
  assert.equal(await page.locator('#tagCount').evaluate(node => node.parentElement.textContent), '1 tag');
  assert.equal(await page.locator('#categoryCount').evaluate(node => node.parentElement.textContent), '1 category');
  assert.equal(await page.locator('#confirmModal').isVisible(), false, 'Adding recipes needs no overwrite confirmation');
  assert.equal(await page.locator('#readyCount').innerText(), '2', 'Short instructions and missing optional metadata remain ready; empty content does not');

  const tea = page.locator('.recipe-card').filter({ hasText: 'Simple tea' });
  await tea.focus();
  await page.keyboard.press('Enter');
  assert.equal((await activeData(page)).id, 'polish_short', 'Selecting a recipe retains focus on its replacement card');
  assert.equal(await tea.getAttribute('aria-pressed'), 'true');
  assert.equal(await page.locator('.quality').innerText(), 'Ready to cook');
  const cook = page.locator('[data-action="cook"]');
  assert.equal(await cook.getAttribute('aria-controls'), 'cookPanel');
  assert.equal(await cook.getAttribute('aria-expanded'), 'false');
  await cook.click();
  assert.equal(await cook.getAttribute('aria-expanded'), 'true');
  assert.equal(await cook.innerText(), 'Exit cook mode');
  assert.equal(await page.locator('[data-action="cook-prev"]').isDisabled(), true);
  assert.equal(await page.locator('[data-action="cook-next"]').isDisabled(), false);
  await page.locator('[data-action="cook-next"]').focus();
  await page.keyboard.press('Enter');
  assert.equal(await page.locator('#cookStep').innerText(), 'Serve.');
  assert.match(await page.locator('#cookCount').innerText(), /Step 2 of 2.*Final step/);
  assert.equal(await page.locator('[data-action="cook-next"]').isDisabled(), false);
  assert.equal(await page.locator('[data-action="cook-next"]').innerText(), 'Finish cooking');
  assert.equal((await activeData(page)).action, 'cook-next', 'The focused Next control becomes Finish on the last step');
  assert.equal(await page.locator('.cook-actions button').count(), 2, 'There is one backward and one forward action');

  await page.locator('[data-action="scale"][data-scale="2"]').focus();
  await page.keyboard.press('Enter');
  assert.equal((await activeData(page)).scale, '2', 'Scaling retains focus on the chosen scale');
  assert.equal(await page.locator('[data-action="scale"][data-scale="2"]').getAttribute('aria-pressed'), 'true');
  assert.equal(await page.locator('#cookPanel').isVisible(), true, 'Scaling preserves open cooking state');
  assert.equal(await page.locator('#cookStep').innerText(), 'Serve.');
  assert.match(await page.locator('.recipe-body ul').innerText(), /4 cups water/);
  await page.getByRole('button', { name: 'Finish cooking', exact: true }).click();
  assert.equal(await page.locator('#cookPanel').isVisible(), false);
  assert.equal(await cook.innerText(), 'Cook');
  assert.equal((await activeData(page)).action, 'cook');
  assert.match(await page.locator('#toast').innerText(), /All steps complete/);

  await page.locator('.recipe-card').filter({ hasText: 'Single step' }).click();
  assert.match(await page.locator('.quality').innerText(), /Duplicate ingredients/);
  assert.equal(await page.locator('[data-action="cook"]').isDisabled(), false, 'Duplicate warning does not imply the recipe cannot be cooked');
  await page.locator('[data-action="cook"]').click();
  assert.equal(await page.locator('[data-action="cook-prev"]').isDisabled(), true);
  assert.equal(await page.locator('[data-action="cook-next"]').isDisabled(), false);
  assert.equal(await page.getByRole('button', { name: 'Finish cooking', exact: true }).isVisible(), true);
  await page.locator('.recipe-card').filter({ hasText: 'Incomplete draft' }).click();
  assert.equal(await page.locator('[data-action="cook"]').isDisabled(), true);

  await checkOverwrite(page, {
    key: recipeKey, selector: '#importRecipes', confirmTitle: 'Replace matching recipes?', expectedNew: 1, expectedReplaced: 1,
    imported: [
      { ...recipes[0], id: 'polish_different_id', steps: ['Steep for three minutes.', 'Serve warm.'] },
      { id: 'polish_new_recipe', title: 'New toast', ingredients: ['1 slice bread'], steps: ['Toast.'] }
    ],
    verify: (after, before) => {
      assert.equal(after.length, before.length + 1);
      assert.equal(after.find(recipe => recipe.title === 'Simple tea').id, 'polish_short', 'Title matching preserves the existing recipe identity');
      assert.equal(after.find(recipe => recipe.id === 'polish_short').steps[0], 'Steep for three minutes.');
      assert.deepEqual(after.find(recipe => recipe.id === 'polish_single'), before.find(recipe => recipe.id === 'polish_single'), 'Unrelated recipe remains unchanged');
    }
  });

  await page.evaluate(() => {
    const library = document.querySelector('#recipeLibrary');
    const media = window.matchMedia('(max-width: 860px)');
    const describe = node => node && ({ tag: node.tagName, id: node.id, action: node.dataset?.action, recipeId: node.dataset?.id, text: node.textContent?.trim().slice(0, 80) });
    const entries = window.__librarySelectionTrace = [];
    const record = event => entries.push({
      type: event.type, key: event.key, phase: event.eventPhase, prevented: event.defaultPrevented,
      time: performance.now(), target: describe(event.target), active: describe(document.activeElement),
      open: library.open, mobile: media.matches, width: window.innerWidth
    });
    const events = ['keydown', 'keyup', 'click', 'focusin', 'toggle'];
    events.forEach(type => { document.addEventListener(type, record, true); document.addEventListener(type, record); });
    media.addEventListener('change', record);
    window.__stopLibrarySelectionTrace = () => {
      events.forEach(type => { document.removeEventListener(type, record, true); document.removeEventListener(type, record); });
      media.removeEventListener('change', record);
    };
  });
  try {
    await page.setViewportSize({ width: 390, height: 844 });
    // WebKit can resolve setViewportSize before its media-query change event runs.
    // Finish responsive setup before testing the independent keyboard interaction.
    await page.waitForFunction(() => window.matchMedia('(max-width: 860px)').matches && !document.querySelector('#recipeLibrary').open);
    await reveal(tea);
    await tea.focus();
    assert.equal(await tea.evaluate(node => node === document.activeElement), true, 'Recipe card receives keyboard focus before activation');
    await page.keyboard.press('Enter');
    assert.equal(await page.locator('#recipeLibrary').evaluate(node => node.open), false);
    assert.equal(await page.locator('#recipeLibrary > summary').evaluate(node => node === document.activeElement), true, 'Mobile selection returns focus to the closed library summary');
  } catch (error) {
    fs.mkdirSync(output, { recursive: true });
    fs.writeFileSync(`${output}/cookbook-mobile-selection-${process.env.TDS_BROWSER || 'chromium'}.json`, JSON.stringify(await page.evaluate(() => window.__librarySelectionTrace), null, 2));
    throw error;
  } finally {
    await page.evaluate(() => { window.__stopLibrarySelectionTrace(); delete window.__stopLibrarySelectionTrace; });
  }

  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.locator('[data-action="duplicate"]').focus();
  await page.keyboard.press('Enter');
  await expectCount(page, '#recipeCount', 5);
  assert.equal((await activeData(page)).action, 'duplicate', 'Duplication retains the logical action on the selected copy');
  assert.notEqual((await activeData(page)).id, 'polish_short');
  assert.equal(await page.locator('#recipeDetail h2').innerText(), 'Simple tea copy');
  await checkFailedConfirmation(page, recipeKey, () => page.locator('[data-action="delete"]').click());

  await page.locator('#newRecipe').click();
  for (const [container, addButton, label] of [['#ingredientRows', '#addIngredient', 'Ingredient'], ['#stepRows', '#addStep', 'Step']]) {
    await page.locator(`${container} [data-row-input]`).fill('First value');
    await page.locator(addButton).click();
    await page.locator(`${container} [data-row-input]`).nth(1).fill('Middle value');
    await page.locator(addButton).click();
    await page.locator(`${container} [data-row-input]`).nth(2).fill('Last value');
    await page.locator(`${container} [data-row-action="delete"]`).nth(1).focus();
    await page.keyboard.press('Enter');
    assert.equal(await page.evaluate(() => document.activeElement.getAttribute('aria-label')), `${label} 2`);
    assert.equal(await page.evaluate(() => document.activeElement.value), 'Last value', 'Deleting a middle row focuses the following row');
    await page.locator(`${container} [data-row-action="delete"]`).nth(1).focus();
    await page.keyboard.press('Enter');
    assert.equal(await page.evaluate(() => document.activeElement.value), 'First value', 'Deleting the final row focuses the preceding row');
    await page.locator(`${container} [data-row-action="delete"]`).focus();
    await page.keyboard.press('Enter');
    assert.equal(await page.evaluate(() => document.activeElement.getAttribute('aria-label')), `${label} 1`);
    assert.equal(await page.evaluate(() => document.activeElement.value), '', 'Deleting the only row leaves a focused blank field');
  }
  await page.keyboard.press('Escape');
  for (let count = 5; count > 0; count -= 1) {
    await page.locator('[data-action="delete"]').focus();
    await page.keyboard.press('Enter');
    await page.locator('#confirmModal').waitFor({ state: 'visible' });
    await page.locator('[data-confirm="delete"]').click();
    await page.locator('#confirmModal').waitFor({ state: 'hidden' });
    await expectCount(page, '#recipeCount', count - 1);
    if (count > 1) {
      assert.equal((await activeData(page)).action, 'delete', 'Deletion retains the same logical action on the next recipe');
      assert.equal((await activeData(page)).id, await page.locator('[data-action="delete"]').getAttribute('data-id'));
    }
  }
  assert.equal(await page.evaluate(() => document.activeElement.id), 'newRecipe', 'Deleting the last recipe focuses New recipe');
}

async function inventoryChecks(page) {
  await page.goto(`${base}/tools/inventory/`);
  await page.waitForLoadState('networkidle');
  const items = [
    { id: 'polish_washers', name: 'Washers', sku: 'W-01', quantity: 1, minimum: 2, location: 'Shelf A' },
    { id: 'polish_screws', name: 'Screws', sku: 'S-02', quantity: 6, minimum: 2, location: 'Shelf B' }
  ];
  await importFile(page, '#importInput', items.slice(0, 1));
  await expectCount(page, '#itemCount', 1);
  assert.equal(await page.locator('#itemCount').evaluate(node => node.parentElement.textContent), '1 item');
  assert.equal(await page.locator('#lowCount').evaluate(node => node.parentElement.textContent), '1 needs attention');
  assert.equal(await page.locator('#unitCount').evaluate(node => node.parentElement.textContent), '1 unit');
  assert.equal(await page.locator('#listSummary').innerText(), '1 of 1 item shown');
  await importFile(page, '#importInput', items.slice(1));
  await expectCount(page, '#itemCount', 2);
  assert.equal(await page.locator('#confirmModal').isVisible(), false);
  const washers = page.locator('.inventory-card').filter({ hasText: 'Washers' });
  const increase = washers.getByRole('button', { name: 'Increase Washers', exact: true });
  await increase.focus();
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => [...document.querySelectorAll('.inventory-card')].find(card => card.textContent.includes('Washers')).querySelector('.qty').textContent === '2');
  assert.deepEqual(await activeData(page), { action: 'adjust', delta: '1', id: 'polish_washers' });
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => [...document.querySelectorAll('.inventory-card')].find(card => card.textContent.includes('Washers')).querySelector('.qty').textContent === '3');
  assert.equal((await activeData(page)).id, 'polish_washers', 'Repeated keyboard adjustment stays with the item after sorting');
  assert.equal(await washers.getByRole('button', { name: 'Duplicate', exact: true }).count(), 1);
  assert.equal(await washers.getByRole('button', { name: 'Copy', exact: true }).count(), 0);

  for (let quantity = 2; quantity >= 0; quantity -= 1) {
    await washers.getByRole('button', { name: 'Decrease Washers', exact: true }).focus();
    await page.keyboard.press('Enter');
    await page.waitForFunction(quantity => [...document.querySelectorAll('.inventory-card')].find(card => card.textContent.includes('Washers')).querySelector('.qty').textContent === String(quantity), quantity);
  }
  assert.equal(await washers.getByRole('button', { name: 'Decrease Washers', exact: true }).isDisabled(), true);
  assert.equal((await activeData(page)).delta, '1', 'At zero, focus moves to the usable increase control');

  await checkOverwrite(page, {
    key: inventoryKey, selector: '#importInput', confirmTitle: 'Replace matching items?', expectedNew: 1, expectedReplaced: 1,
    imported: [
      { ...items[0], id: 'polish_changed_id', quantity: 12 },
      { id: 'polish_new_stock', name: 'New bolts', quantity: 4 }
    ],
    verify: (after, before) => {
      assert.equal(after.length, before.length + 1);
      assert.equal(after.find(item => item.sku === 'W-01').id, 'polish_washers', 'SKU matching preserves existing identity');
      assert.equal(after.find(item => item.id === 'polish_washers').quantity, 12);
      assert.deepEqual(after.find(item => item.id === 'polish_screws'), before.find(item => item.id === 'polish_screws'), 'Unrelated stock remains unchanged');
    }
  });

  const beforeIdentityMerge = await stored(page, inventoryKey);
  await importFile(page, '#importInput', [
    { id: 'polish_washers', name: 'Discarded draft', sku: 'DRAFT', quantity: 99 },
    { id: 'polish_washers', name: 'Renamed washers', sku: 'S-02', quantity: 14, minimum: 2 },
    { id: 'polish_repeat_new', name: 'Earlier addition', quantity: 5 },
    { id: 'polish_repeat_new', name: 'Final addition', quantity: 7 }
  ]);
  await page.locator('#confirmModal').waitFor({ state: 'visible' });
  assert.match(await page.locator('#confirmModal .confirm-message').innerText(), /1 existing.*1 new/);
  await page.getByRole('button', { name: 'Import and replace', exact: true }).click();
  await page.locator('#confirmModal').waitFor({ state: 'hidden' });
  const merged = await stored(page, inventoryKey);
  assert.equal(merged.length, beforeIdentityMerge.length + 1, 'Repeated imported IDs produce one record per identity');
  assert.equal(new Set(merged.map(item => item.id)).size, merged.length, 'Merge creates no duplicate IDs');
  assert.equal(merged.find(item => item.id === 'polish_washers').name, 'Renamed washers', 'Last repeated record wins even after a rename');
  assert.equal(merged.find(item => item.id === 'polish_repeat_new').name, 'Final addition');
  assert.deepEqual(merged.find(item => item.id === 'polish_screws'), beforeIdentityMerge.find(item => item.id === 'polish_screws'), 'ID matching takes priority over another item with the same SKU');
  await page.getByRole('button', { name: 'Increase Renamed washers', exact: true }).click();
  await page.waitForFunction(() => [...document.querySelectorAll('.inventory-card')].find(card => card.textContent.includes('Renamed washers')).querySelector('.qty').textContent === '15');
  const adjusted = await stored(page, inventoryKey);
  assert.equal(adjusted.filter(item => item.id === 'polish_washers').length, 1);
  assert.equal(adjusted.find(item => item.id === 'polish_washers').quantity, 15);
  assert.deepEqual(adjusted.find(item => item.id === 'polish_screws'), beforeIdentityMerge.find(item => item.id === 'polish_screws'), 'Quantity adjustment affects only the retained identity');
  await checkFailedConfirmation(page, inventoryKey, () => page.locator('[data-action="delete"][data-id="polish_washers"]').click());
  await checkFailedConfirmation(page, inventoryKey, async () => {
    await reveal(page.locator('#sampleBtn'));
    await page.locator('#sampleBtn').click();
  });
  await checkFailedConfirmation(page, inventoryKey, async () => {
    await reveal(page.locator('#clearBtn'));
    await page.locator('#clearBtn').click();
  });
}

(async () => {
  const browser = await browserType.launch(launchOptions);
  const errors = [];
  const checks = [];
  try {
    for (const [name, check] of [['Cookbook readiness, cook boundaries, keyboard focus and import confirmation', cookbookChecks], ['Inventory quantity focus, duplicate label and import confirmation', inventoryChecks]]) {
      const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
      const page = await context.newPage();
      page.on('pageerror', error => errors.push(error.message));
      await check(page);
      checks.push(name);
      console.log(`PASS ${name}`);
      await context.close();
    }
    assert.deepEqual(errors, [], 'No unhandled browser errors');
    fs.mkdirSync(output, { recursive: true });
    fs.writeFileSync(`${output}/tool-polish-verification.json`, JSON.stringify({ passed: true, checks, errors }, null, 2));
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
