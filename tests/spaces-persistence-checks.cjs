const { reveal } = require('./ui-helpers.cjs');
const playwright = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const out = process.env.TDS_OUTPUT_DIR || 'output/playwright';

(async () => {
  const engine = process.env.TDS_BROWSER || 'chromium';
  const browser = await playwright[engine].launch({ headless: true, ...(process.env.TDS_BROWSER_PATH ? { executablePath: process.env.TDS_BROWSER_PATH } : {}) });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('dialog', dialog => dialog.accept());
  await page.goto(`${process.env.TDS_PREVIEW_URL || 'http://127.0.0.1:4174'}/spaces/`);
  await page.waitForFunction(() => document.querySelector('#activeFolderName').textContent === 'Work');
  await page.evaluate(() => {
    window.__originalSave = window.TDSStorage.set;
    window.__failure = null;
    window.__saveCalls = [];
    window.TDSStorage.set = async (key, value) => {
      window.__saveCalls.push(key);
      if (window.__failure?.key === key) {
        if (window.__failure.mode === 'reject') throw new Error('Simulated storage rejection');
        if (window.__failure.mode === 'pending') return new Promise(resolve => { window.__finishSave = resolve; });
        return false;
      }
      return window.__originalSave(key, value);
    };
  });
  const stored = () => page.evaluate(() => window.TDSStorage.get('spaces_v1'));
  const fail = (mode = 'false', key = 'spaces_v1') => page.evaluate(({ mode, key }) => {
    window.__failure = { mode, key }; window.__saveCalls = [];
  }, { mode, key });
  const recover = () => page.evaluate(() => { window.__failure = null; window.__saveCalls = []; });
  const idle = selector => page.waitForFunction(selector => {
    const button = document.querySelector(selector);
    return window.__saveCalls.length > 0 && button && !button.disabled;
  }, selector);
  const close = () => page.keyboard.press('Escape');
  const closed = () => page.locator('#modalBg').waitFor({ state: 'hidden' });

  const initial = await stored();
  await reveal(page.locator('#btnBulkAdd')); await page.locator('#btnBulkAdd').click();
  const bulkText = 'Persistence test | https://example.com/persistence';
  await page.locator('#bulk_links').fill(bulkText);
  await fail();
  await page.getByRole('button', { name: 'Add links', exact: true }).click();
  await idle('#modalFoot .primary');
  assert.equal(await page.locator('#bulk_links').inputValue(), bulkText);
  assert.equal(await page.locator('#modalBg').isVisible(), true);
  assert.ok(!(await page.locator('#itemsGrid').innerText()).includes('Persistence test'));
  assert.deepEqual(await stored(), initial);
  assert.match(await page.locator('#toast').innerText(), /Unable to save/);
  await recover();
  await page.getByRole('button', { name: 'Add links', exact: true }).click();
  await closed();
  assert.ok((await page.locator('#itemsGrid').innerText()).includes('Persistence test'));
  await page.reload();
  await page.waitForFunction(() => document.querySelector('#itemsGrid').textContent.includes('Persistence test'));
  // Reload restores the real adapter. Install failure injection again without changing saved data.
  await page.evaluate(() => {
    window.__originalSave = window.TDSStorage.set; window.__saveCalls = []; window.__failure = null;
    window.TDSStorage.set = async (key, value) => {
      window.__saveCalls.push(key);
      if (window.__failure?.key === key) {
        if (window.__failure.mode === 'reject') throw new Error('Simulated storage rejection');
        if (window.__failure.mode === 'pending') return new Promise(resolve => { window.__finishSave = resolve; });
        return false;
      }
      return window.__originalSave(key, value);
    };
  });
  const baseline = await stored();
  const firstCard = page.locator('#itemsGrid .card').first();
  const originalPin = await firstCard.getAttribute('data-pinned');
  await fail('reject');
  await reveal(firstCard.locator('[data-act="pin"]')); await firstCard.locator('[data-act="pin"]').click();
  await idle('#itemsGrid .card [data-act="pin"]');
  assert.equal(await firstCard.getAttribute('data-pinned'), originalPin);
  assert.deepEqual(await stored(), baseline);
  assert.match(await page.locator('#toast').innerText(), /Unable to save/);
  await reveal(firstCard.locator('[data-act="del"]')); await firstCard.locator('[data-act="del"]').click();
  await page.locator('#modalFoot .danger').click();
  await idle('#modalFoot .danger');
  assert.equal(await page.locator('#modalBg').isVisible(), true);
  assert.deepEqual(await stored(), baseline);
  assert.equal(await page.locator('#itemsGrid .card').count(), baseline.folders[0].links.length);
  await close();

  await fail('pending');
  await reveal(firstCard.locator('[data-act="pin"]')); await firstCard.locator('[data-act="pin"]').click();
  assert.equal(await firstCard.locator('[data-act="pin"]').isDisabled(), true);
  await reveal(page.locator('#itemsGrid .card').nth(1).locator('[data-act="pin"]')); await page.locator('#itemsGrid .card').nth(1).locator('[data-act="pin"]').click();
  assert.equal(await page.evaluate(() => window.__saveCalls.length), 1);
  assert.deepEqual(await stored(), baseline);
  assert.equal(await firstCard.getAttribute('data-pinned'), originalPin);
  await page.evaluate(() => window.__finishSave(false));
  await idle('#itemsGrid .card [data-act="pin"]');
  assert.deepEqual(await stored(), baseline);

  await page.locator('#btnSettings').click();
  await page.locator('#s_cap').fill('37');
  await fail();
  await page.getByRole('button', { name: 'Save settings', exact: true }).click();
  await idle('#modalFoot .primary');
  assert.equal(await page.locator('#s_cap').inputValue(), '37');
  assert.equal(await page.locator('#modalBg').isVisible(), true);
  assert.deepEqual(await stored(), baseline);
  await close();

  await page.locator('#btnIO').click();
  const imported = structuredClone(baseline);
  imported.folders[0].name = 'Imported workspace';
  const importText = JSON.stringify(imported);
  await page.locator('#io_area').fill(importText);
  for (const [mode, key] of [['false', 'spaces_import_backup_v1'], ['reject', 'spaces_import_backup_v1'], ['false', 'spaces_v1']]) {
    await fail(mode, key);
    await page.getByRole('button', { name: 'Import (replace)', exact: true }).click();
    await idle('#modalFoot .primary');
    assert.equal(await page.locator('#io_area').inputValue(), importText);
    assert.equal(await page.locator('#modalBg').isVisible(), true);
    assert.deepEqual(await stored(), baseline);
    assert.equal(await page.locator('#activeFolderName').innerText(), 'Work');
    assert.match(await page.locator('#toast').innerText(), /Unable to save/);
  }
  await recover();
  await page.getByRole('button', { name: 'Import (replace)', exact: true }).click();
  await closed();
  assert.equal(await page.locator('#activeFolderName').innerText(), 'Imported workspace');
  await page.locator('#btnIO').click();
  await fail('reject');
  await page.getByRole('button', { name: 'Restore last', exact: true }).click();
  await idle('#modalFoot .warning');
  assert.equal(await page.locator('#modalBg').isVisible(), true);
  assert.equal(await page.locator('#activeFolderName').innerText(), 'Imported workspace');
  await recover();
  await page.getByRole('button', { name: 'Restore last', exact: true }).click();
  await closed();
  assert.deepEqual(await stored(), baseline);
  assert.deepEqual(errors, []);
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(`${out}/spaces-persistence-verification.json`, JSON.stringify({ passed: true, engine, checks: ['Bulk failure, retained input, retry and reload', 'Pin/delete failure leaves data intact', 'Concurrent writes blocked', 'Settings failure preserves input', 'Import backup and replacement failures, retry and restore'], errors }, null, 2));
  console.log('Spaces persistence: failure, retry, import/restore, and overlapping-save checks passed.');
  await browser.close();
})().catch(error => { console.error(error); process.exit(1); });
