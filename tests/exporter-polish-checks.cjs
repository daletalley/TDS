/* Exporter data preservation, keyboard continuity, and reversible replacement. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const playwright = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = process.env.TDS_PREVIEW_URL || 'http://127.0.0.1:4174';
const out = process.env.TDS_OUTPUT_DIR || 'output/polish/exporter';

(async () => {
  fs.mkdirSync(out, { recursive: true });
  const browser = await playwright[process.env.TDS_BROWSER || 'chromium'].launch({
    headless: true,
    ...(process.env.TDS_BROWSER_PATH ? { executablePath: process.env.TDS_BROWSER_PATH } : {})
  });
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(`${base}/tools/exporter/`);
    await page.locator('[data-format="auto"][aria-pressed="true"]').waitFor();
    const source = page.locator('#sourceInput');
    const output = async () => JSON.parse(await page.locator('#outputPreview').innerText());
    const fieldOrder = () => page.locator('.field-item').evaluateAll(rows => rows.map(row => row.dataset.field));

    await source.fill('name,name,name_2,name_3\nfirst,second,third,fourth');
    await page.locator('[data-output="json"]').click();
    assert.deepEqual(await output(), [{ name: 'first', name_4: 'second', name_2: 'third', name_3: 'fourth' }]);
    assert.equal(await page.locator('#fieldCount').innerText(), '4');

    await source.fill('[{"Upper":"capital","upper":"lower","first name":"spaced","first  name":"double"}]');
    assert.deepEqual(await output(), [{ Upper: 'capital', upper: 'lower', 'first name': 'spaced', 'first  name': 'double' }]);
    assert.equal(await page.locator('#fieldCount').innerText(), '4');

    // Parser fixtures deliberately reuse names such as "b". Isolate their
    // saved column order from the original rename/reorder workflow below.
    const parserContext = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
    try {
      const page = await parserContext.newPage();
      page.on('pageerror', error => errors.push(error.message));
      await page.goto(`${base}/tools/exporter/`);
      await page.locator('[data-format="auto"][aria-pressed="true"]').waitFor();
      const source = page.locator('#sourceInput');
      const output = async () => JSON.parse(await page.locator('#outputPreview').innerText());
      await page.locator('[data-output="json"]').click();
      const pathSource = '[{"a":{"b":"nested-1"},"a.b":"literal-1","a.b_2":"reserved-1","__proto__":"proto-1","empty":{},"plain":"plain-1"},{"plain":"plain-2","empty":{},"__proto__":"proto-2","a.b_2":"reserved-2","a.b":"literal-2","a":{"b":"nested-2"}}]';
      const pathRows = JSON.parse(pathSource);
      const expectedPathRow = (index, renamed = false) => Object.fromEntries([
        [renamed ? 'nested_value' : 'a.b', `nested-${index}`],
        [renamed ? 'literal_value' : 'a.b_3', `literal-${index}`],
        ['a.b_2', `reserved-${index}`], ['__proto__', `proto-${index}`], ['empty', '{}'], ['plain', `plain-${index}`]
      ]);
      await source.fill(pathSource);
      assert.equal(await page.locator('#fieldCount').innerText(), '6', 'Nested and literal dotted paths keep distinct field identities');
      assert.deepEqual(await output(), [expectedPathRow(1), expectedPathRow(2)], 'Reversed property order across rows cannot swap or overwrite leaf values');
      assert.match(await page.locator('#statusText').innerText(), /Similar JSON paths were numbered to keep every column\./);
      await page.screenshot({ path: `${out}/exporter-json-path-collisions-desktop.png`, fullPage: true });
      await page.setViewportSize({ width: 390, height: 844 });
      await page.waitForFunction(() => window.matchMedia('(max-width: 900px)').matches && !document.querySelector('#columnEditor').open);
      await page.locator('#columnEditor > summary').click();
      await page.screenshot({ path: `${out}/exporter-json-path-collisions-mobile.png`, fullPage: true });
      await page.setViewportSize({ width: 1440, height: 1000 });
      await page.waitForFunction(() => !window.matchMedia('(max-width: 900px)').matches && document.querySelector('#columnEditor').open);
      assert.ok((await output()).every(row => Object.hasOwn(row, '__proto__')), 'Special object keys remain own data properties');
      await page.locator('[data-rename="a.b"]').fill('nested_value');
      await page.locator('[data-rename="a.b_3"]').fill('literal_value');
      await source.fill(JSON.stringify([...pathRows].reverse()));
      assert.deepEqual(await output(), [expectedPathRow(2, true), expectedPathRow(1, true)], 'Reversing rows preserves path identity and existing field-name preferences');
      assert.equal(await page.locator('[data-rename="a.b"]').inputValue(), 'nested_value');
      assert.equal(await page.locator('[data-rename="a.b_3"]').inputValue(), 'literal_value');
      assert.equal(await page.locator('[data-rename="a.b_2"]').inputValue(), 'a.b_2', 'Existing suffix-shaped names are reserved before generated aliases');
      assert.equal(await page.locator('[data-rename="plain"]').inputValue(), 'plain', 'Noncolliding source names stay unchanged');
      const disjointRows = [
        { mix: { key: 'nested-only' } },
        { 'mix.key': 'literal-only' },
        { 'mix.key_2': 'reserved-only' }
      ];
      await source.fill(JSON.stringify(disjointRows));
      const expectedDisjoint = [
        { 'mix.key': 'nested-only', 'mix.key_3': '', 'mix.key_2': '' },
        { 'mix.key': '', 'mix.key_3': 'literal-only', 'mix.key_2': '' },
        { 'mix.key': '', 'mix.key_3': '', 'mix.key_2': 'reserved-only' }
      ];
      assert.deepEqual(await output(), expectedDisjoint, 'Paths that never coexist in a row still get distinct global fields');
      await source.fill(JSON.stringify([...disjointRows].reverse()));
      assert.deepEqual(await output(), [...expectedDisjoint].reverse(), 'Disjoint path labels stay stable when row order changes');
      await source.fill('[{"":{"b":"inner"},"b":"outer","a":{"":"child"},"a.":"literal"}]');
      assert.deepEqual(await output(), [{ '.b': 'inner', b: 'outer', 'a.': 'child', 'a._2': 'literal' }], 'Empty path segments remain part of field identity');
      console.log('PASS nested/literal paths, reserved suffixes, special object keys, empty objects, and stable field preferences retain every JSON leaf.');
    } finally {
      await parserContext.close();
    }

    const originalSource = '[{"a":"one","b":"two","c":"three"}]';
    await source.fill(originalSource);
    assert.doesNotMatch(await page.locator('#statusText').innerText(), /Similar JSON paths/, 'Ordinary sources keep the normal parse status');
    await page.locator('[data-rename="a"]').fill('name');
    await page.locator('[data-rename="b"]').fill('name');
    await page.locator('[data-rename="c"]').fill('name_2');
    assert.deepEqual(await output(), [{ name: 'one', name_3: 'two', name_2: 'three' }]);
    const nameInput = field => page.locator(`[data-rename="${field}"]`);
    const nameHint = field => page.locator(`.field-item[data-field="${field}"] .field-name-hint`);
    assert.equal(await nameInput('b').inputValue(), 'name', 'Collision resolution preserves the editable label');
    assert.equal(await nameHint('a').isVisible(), false);
    assert.equal(await nameHint('b').innerText(), 'Exports as “name_3” to keep names unique.');
    assert.equal(await nameInput('b').getAttribute('aria-describedby'), await nameHint('b').getAttribute('id'));
    assert.deepEqual(await page.locator('#tableWrap th').allTextContents(), ['name', 'name_3', 'name_2']);
    for (const [format, header] of [['csv', 'name,name_3,name_2'], ['tsv', 'name\tname_3\tname_2'], ['md', '| name | name_3 | name_2 |']]) {
      await page.locator(`[data-output="${format}"]`).click();
      assert.equal((await page.locator('#outputPreview').innerText()).split('\n')[0], header, `${format} uses the names disclosed by the hints`);
    }
    await page.locator('[data-output="json"]').click();
    await nameInput('b').focus();
    await page.keyboard.press('End');
    await page.keyboard.type('x');
    assert.equal(await nameInput('b').inputValue(), 'namex');
    assert.equal(await nameInput('b').evaluate(node => node === document.activeElement && node.selectionStart === 5), true, 'Hint updates preserve typing focus and caret');
    assert.equal(await nameHint('b').isVisible(), false);
    assert.equal(await nameInput('b').getAttribute('aria-describedby'), null);
    await page.keyboard.press('Backspace');
    assert.equal(await nameHint('b').innerText(), 'Exports as “name_3” to keep names unique.');
    await nameInput('c').fill('reserved');
    assert.equal(await nameHint('b').innerText(), 'Exports as “name_2” to keep names unique.', 'Changing another label updates the affected hint');
    await nameInput('c').fill('name_2');
    await page.locator('#fieldSearch').fill('b');
    assert.equal(await page.locator('.field-item').count(), 1);
    assert.equal(await nameHint('b').innerText(), 'Exports as “name_3” to keep names unique.', 'Filtering keeps hidden selected columns in name resolution');
    await nameInput('b').fill('name_2');
    assert.equal(await nameHint('b').isVisible(), false);
    await page.locator('#fieldSearch').fill('c');
    assert.equal(await nameHint('c').innerText(), 'Exports as “name_2_2” to keep names unique.', 'A previously hidden affected field gets its current hint');
    await page.locator('#fieldSearch').fill('');
    await nameInput('b').fill('name');
    assert.deepEqual(await output(), [{ name: 'one', name_3: 'two', name_2: 'three' }]);
    console.log('PASS duplicate input headers, renamed output headers, and distinct JSON keys retain every value.');

    const checkbox = page.getByRole('checkbox', { name: 'Include a', exact: true });
    await checkbox.focus();
    await page.keyboard.press('Space');
    assert.equal(await checkbox.isChecked(), false);
    assert.equal(await checkbox.evaluate(element => element === document.activeElement), true);
    assert.equal(await nameHint('b').isVisible(), false, 'Unselecting the conflicting field clears its neighbor’s suffix');
    await page.keyboard.press('Space');
    assert.equal(await checkbox.isChecked(), true);
    assert.equal(await checkbox.evaluate(element => element === document.activeElement), true);
    assert.equal(await nameHint('b').innerText(), 'Exports as “name_3” to keep names unique.');
    const handle = page.locator('.field-item[data-field="a"] .drag-handle');
    await handle.focus();
    await page.keyboard.press('ArrowDown');
    assert.deepEqual(await fieldOrder(), ['b', 'a', 'c']);
    assert.equal(await handle.evaluate(element => element === document.activeElement), true);
    assert.equal(await nameHint('b').isVisible(), false);
    assert.equal(await nameHint('a').innerText(), 'Exports as “name_3” to keep names unique.', 'Reordering identifies the newly suffixed column');
    await page.keyboard.press('ArrowUp');
    assert.deepEqual(await fieldOrder(), ['a', 'b', 'c']);
    assert.equal(await handle.evaluate(element => element === document.activeElement), true);
    assert.equal(await nameHint('a').isVisible(), false);
    assert.equal(await nameHint('b').innerText(), 'Exports as “name_3” to keep names unique.');
    console.log('PASS column toggles and keyboard reordering preserve focus.');

    await page.locator('[data-format="json"]').click();
    await page.locator('#filenameInput').fill('my-original-data');
    await page.getByRole('checkbox', { name: 'Include b', exact: true }).uncheck();
    await page.locator('.field-item[data-field="a"] .drag-handle').focus();
    await page.keyboard.press('ArrowDown');
    const originalOrder = await fieldOrder();
    const originalExport = await output();
    await page.locator('#fieldSearch').fill('name_2');
    await page.locator('#sampleBtn').click();
    assert.notEqual(await source.inputValue(), originalSource);
    assert.equal(await page.locator('#fieldSearch').inputValue(), '');
    assert.equal(await page.locator('#undoSource').isVisible(), true);
    await page.locator('#undoSource').click();
    assert.equal(await source.inputValue(), originalSource);
    assert.equal(await page.locator('#filenameInput').inputValue(), 'my-original-data');
    assert.equal(await page.locator('[data-format="json"]').getAttribute('aria-pressed'), 'true');
    assert.equal(await page.locator('#fieldSearch').inputValue(), 'name_2');
    assert.deepEqual(await output(), originalExport);
    assert.equal(await page.locator('#undoSource').isVisible(), false);
    assert.equal(await source.evaluate(element => element === document.activeElement), true);
    await page.locator('#fieldSearch').fill('');
    assert.deepEqual(await fieldOrder(), originalOrder);
    assert.equal(await page.getByRole('checkbox', { name: 'Include b', exact: true }).isChecked(), false);

    await page.locator('#clearBtn').click();
    assert.equal(await source.inputValue(), '');
    assert.equal(await page.locator('#outputPreview').innerText(), 'No export yet.');
    // Undo must remain usable beyond the standard notification lifetime.
    await page.waitForTimeout(2200);
    assert.equal(await page.locator('#undoSource').isVisible(), true);
    await page.locator('#undoSource').click();
    assert.equal(await source.inputValue(), originalSource);
    assert.deepEqual(await output(), originalExport);
    console.log('PASS Undo restores source, input format, filename, column selection, labels, and order without a timeout.');

    await source.fill('{invalid JSON');
    await page.locator('[data-format="json"]').click();
    await page.locator('#sampleBtn').click();
    assert.equal(await page.locator('[data-format="auto"]').getAttribute('aria-pressed'), 'true');
    await page.locator('#undoSource').click();
    assert.equal(await source.inputValue(), '{invalid JSON');
    assert.equal(await page.locator('[data-format="json"]').getAttribute('aria-pressed'), 'true', 'Undo restores the visible input mode even when its source cannot parse');
    assert.equal(await page.locator('[data-format="auto"]').getAttribute('aria-pressed'), 'false');
    assert.equal(await page.locator('#outputPreview').innerText(), 'No export yet.');

    await page.locator('#sampleBtn').click();
    await source.fill('fresh,value\nedit,kept');
    assert.equal(await page.locator('#undoSource').isVisible(), false, 'Typing invalidates stale Undo.');
    await page.locator('#clearBtn').click();
    assert.equal(await page.locator('#undoSource').isVisible(), true);
    await page.locator('[data-format="json"]').click();
    await page.locator('#fileInput').setInputFiles({
      name: 'visits.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from('city,visits\nAustin,12')
    });
    await page.waitForFunction(() => document.querySelector('#filenameInput').value === 'visits');
    assert.equal(await page.locator('[data-format="auto"]').getAttribute('aria-pressed'), 'true');
    assert.equal(await page.locator('#undoSource').isVisible(), false, 'Import invalidates stale Undo.');
    assert.deepEqual(await output(), [{ city: 'Austin', visits: '12' }]);
    console.log('PASS fresh file import detects its format and cannot restore an unrelated source.');

    await page.screenshot({ path: `${out}/exporter-polished.png`, fullPage: true });
    assert.deepEqual(errors, []);
    fs.writeFileSync(`${out}/verification.json`, JSON.stringify({
      passed: true,
      checks: ['collision-free values', 'JSON path identity, special keys and empty leaves', 'visible resolved-name hints across formats, filters and edits', 'distinct JSON keys', 'keyboard focus', 'source Undo including invalid input', 'fresh file format'],
      errors
    }, null, 2));
    await context.close();
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exit(1); });
