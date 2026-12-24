/* TDS Inventory in a real browser, on desktop and phone: node tests/apps/inventory.cjs */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const playwright = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = `${process.env.TDS_PREVIEW_URL || 'http://127.0.0.1:4174'}/inventory/`;
const STORE = 'tds:inventory:v2';

const key = (scope, name) => scope.locator(`[data-key="${name}"]`);
const open = async (page, route = '') => { await page.goto('about:blank'); await page.goto(base + route); await page.locator('h1').first().waitFor({ state: 'attached' }); };
const phone = page => page.viewportSize().width < 700;
const row = (page, name) => page.locator('.part-row', { hasText: name });
const shows = (page, name, count) => row(page, name).locator('.figure', { hasText: new RegExp(`^${count}$`) }).waitFor();
const focused = page => page.evaluate(() => document.activeElement.dataset.key || document.activeElement.name);
const toast = (page, text) => page.locator('.toast', { hasText: text }).waitFor();

/** Tap a box and type, the way a person does. */
const tapAndType = async (page, box, text) => { await box.click(); await page.keyboard.type(text); };

/** The five things the app is for, using only words and signs that can be seen on screen. */
async function everydayTasks(page) {
  let clicks = 0;
  const press = async target => { clicks += 1; await target.click(); };
  const task = async (name, run) => {
    clicks = 0;
    await run();
    console.log(`     ${name}: ${clicks} ${clicks === 1 ? 'click' : 'clicks'}`);
    assert(clicks <= 3, `${name} took ${clicks} clicks`);
  };
  const seen = (text, scope = page) => scope.getByText(text, { exact: true }).filter({ visible: true }).first();
  await open(page);
  await task('find a part and see how many', async () => {
    await press(page.getByPlaceholder('Find a part'));
    await page.keyboard.type('brake cleaner');
    assert.equal(await page.locator('.part-row').count(), 1);
    assert.match(await row(page, 'Brake cleaner').innerText(), /21/);
  });
  await open(page);
  await task('take 2 off the shelf', async () => {
    await press(seen('−', row(page, 'Front brake pads')));
    await press(seen('−', row(page, 'Front brake pads')));
    await shows(page, 'Front brake pads', 12);
  });
  await task('add a delivery of 12', async () => {
    await press(seen('Shop towels'));
    await press(page.locator('.adjust input'));
    await page.keyboard.type('12');
    await press(seen('Got 12 more'));
    await page.locator('.big-count', { hasText: '31' }).waitFor();
  });
  await open(page);
  await task('see what has to be ordered', async () => {
    await press(seen('5 parts need ordering'));
    await page.locator('.order-row').nth(4).waitFor();
    assert.equal(await page.locator('.order-row').count(), 5);
  });
  await task('order it', async () => {
    await press(seen('Mark all 5 parts as ordered'));
    await toast(page, '5 parts marked as ordered');
    await page.locator('.card h2', { hasText: 'Midland Parts' }).waitFor();
  });
}

async function parts(page) {
  await open(page);
  assert.equal(await page.locator('.part-row').count(), 16);
  const text = await page.locator('main').innerText();
  assert.doesNotMatch(text, /BRK-|A-\d-\d|Midland|each/, 'no codes or suppliers on the front page');
  await row(page, 'Air filters').getByText('−').click();
  await shows(page, 'Air filters', 3);
  assert.equal(await focused(page), 'less-demo-FLT-2055', 'focus stays on the button');
  await page.locator('.toast button').click();
  await shows(page, 'Air filters', 4);
  assert(await row(page, 'Wiper blades').getByText('−').isDisabled());
  assert.match(await row(page, 'Wiper blades').innerText(), /Out[\s\S]*12 coming/);
  const search = key(page, 'search');
  await search.fill('zebra');
  await page.getByText('No parts match “zebra”').waitFor();
  await page.getByText('Show all parts').click();
  assert.equal(await page.locator('.part-row').count(), 16);
  await search.fill('BRK-3104');
  assert.match(await page.locator('.part-row').innerText(), /BRK-3104, Midland Parts/, 'codes show once they are searched for');
  await search.press('Enter');
  await page.locator('h1', { hasText: 'Brake rotors' }).waitFor();
}

/** A message must never cover the button that was just pressed. */
async function messages(page) {
  await open(page);
  for (const name of ['Front brake pads', 'Coolant']) {
    const minus = row(page, name).getByText('−');
    await minus.click();
    await toast(page, '(−1)');
    const [button, message] = [await minus.boundingBox(), await page.locator('.toast').boundingBox()];
    assert(message.y >= button.y + button.height || message.y + message.height <= button.y, `${name}: the message covers the button`);
    await page.locator('.toast button').click();
  }
}

async function part(page) {
  await open(page, '#/part/demo-BRK-3104');
  assert.match(await page.locator('.outlook').innerText(), /At this rate, it runs out around \w+ \d+\. Time to order more\./);
  const amount = key(page, 'amount');
  const used = key(page, 'used');
  await amount.fill('99');
  assert(await used.isDisabled());
  await page.getByText('Only 5 left to use.').waitFor();
  await amount.fill('abc');
  await page.getByText('Enter a whole number.').waitFor();
  assert(await key(page, 'got-more').isDisabled());
  await amount.fill('2');
  await used.click();
  await page.locator('.big-count', { hasText: '3' }).waitFor();
  assert.equal(await amount.inputValue(), '1');
  const more = async name => { await key(page, 'part-more').click(); await page.locator('.menu').getByText(name, { exact: true }).click(); };
  await more('Fix the count');
  assert.equal(await focused(page), 'quantity');
  await page.keyboard.type('8');
  await page.getByText('Save count').click();
  await page.locator('.big-count', { hasText: '8' }).waitFor();
  await more('Lost or broken');
  await tapAndType(page, page.locator('dialog [name=quantity]'), '9');
  await page.getByText('Take off the shelf').click();
  await page.locator('dialog small', { hasText: 'Only 8 left' }).waitFor();
  await key(page, 'dialog-close').click();
  await more('Add to the order list');
  await toast(page, 'on the order list');
  await key(page, 'minimum').click();
  await page.keyboard.type('2');
  await page.locator('dialog [type=submit]').click();
  await key(page, 'minimum').filter({ hasText: 'Order more when down to 2' }).waitFor();
  assert.match(await page.locator('.part-history').innerText(), /Count fixed, was 3/);
  await more('Move to another spot');
  await page.locator('dialog select').selectOption('A-2-1');
  await page.locator('dialog [type=submit]').click();
  await toast(page, 'Brake rotors moved');
  await page.reload();
  await open(page, '#/shelves');
  assert.deepEqual((await page.locator('.spot .spot-name').allInnerTexts()).slice(0, 3).map(name => name.trim()), ['Brake rotors', 'Rear brake pads', 'Front brake pads']);
}

/** Every number box starts over when it is tapped, and a filled-in name is replaced by typing. */
async function numberBoxes(page) {
  const typed = async (box, text) => { await tapAndType(page, box, text); assert.equal(await box.inputValue(), text); };
  await open(page, '#/part/demo-BRK-0090');
  await typed(key(page, 'amount'), '4');
  await typed(key(page, 'amount'), '12');
  await key(page, 'part-more').click();
  await page.getByText('Fix the count').click();
  const count = page.locator('dialog [name=quantity]');
  assert.equal(await count.inputValue(), '21');
  await page.keyboard.type('5');
  assert.equal(await count.inputValue(), '5');
  await typed(count, '19');
  await page.locator('dialog [type=submit]').click();
  await page.locator('.big-count', { hasText: '19' }).waitFor();
  await open(page, '#/order');
  await typed(page.locator('.order-row input').first(), '30');
  await open(page, '#/order/ordered');
  await page.getByText('This came in').click();
  await typed(key(page, 'arrived-demo-WPR-0026'), '11');
  await open(page);
  await key(page, 'search').fill('spark');
  await key(page, 'add').click();
  await page.keyboard.type('Spark plugs');
  assert.equal(await page.locator('dialog [name=name]').inputValue(), 'Spark plugs');
  await typed(page.locator('dialog [name=minimum]'), '6');
}

async function undoing(page) {
  await open(page);
  const minus = row(page, 'Brake cleaner').getByText('−');
  for (let taps = 0; taps < 3; taps += 1) await minus.click({ delay: 0 });
  await toast(page, 'Brake cleaner: 18 cans left (−3).');
  await page.locator('.toast button').click();
  await toast(page, 'Undone. Brake cleaner: 21 cans left.');
  await shows(page, 'Brake cleaner', 21);
  await minus.click();
  await minus.click();
  await row(page, 'Coolant').getByText('+').click();
  await toast(page, 'Coolant: 14 gal left (+1).');
  await page.locator('#more').click();
  await page.getByText('Undo: added 1 Coolant').click();
  await toast(page, 'Undone. Coolant: 13 gal left.');
  await page.locator('#more').click();
  await page.getByText('Undo: used 2 Brake cleaner').waitFor();
  await key(page, 'dialog-close').click();
  await open(page, '#/history/demo-BRK-0090');
  const today = page.locator('main section', { hasText: 'Today' }).locator('li');
  assert.equal(await today.count(), 1, 'two quick taps are one entry');
  assert.match(await today.innerText(), /−2[\s\S]*Used[\s\S]*19 left/);
}

/** Nothing large happens at once, and nothing of the visitor’s own is lost. */
async function sampleAndOwn(page) {
  await open(page);
  const menu = async () => { await page.locator('#more').click(); await page.getByText('Import, export and backup').click(); await page.locator('.menu li').first().waitFor(); };
  await page.locator('.sample').getByText('Start with your own').click();
  await page.locator('dialog').getByText('Cancel').click();
  await page.waitForTimeout(50);
  assert.equal(await page.locator('.part-row').count(), 16, 'asks first');
  await key(page, 'add').click();
  await page.keyboard.type('My part');
  await page.keyboard.press('Enter');
  await page.locator('dialog small', { hasText: 'How many do you have now? Enter 0 if none.' }).waitFor();
  assert.equal(await focused(page), 'quantity', 'a blank count is asked for, not saved as none');
  await page.keyboard.type('0');
  await page.keyboard.press('Enter');
  await shows(page, 'My part', 0);
  await menu();
  assert.equal(await page.getByText('Put the sample parts back').count(), 0);
  assert.equal(await page.getByText('Clear everything').count(), 0);
  await key(page, 'dialog-close').click();
  await key(page, 'start-own').click();
  await key(page, 'confirm').click();
  await toast(page, 'Sample parts taken away');
  assert.deepEqual(await page.locator('.part-name').allInnerTexts(), ['My part']);
  assert.equal(await page.locator('.sample').count(), 0);
  await page.locator('.toast button').click();
  await page.locator('.part-row').nth(16).waitFor();
  await key(page, 'start-own').click();
  await key(page, 'confirm').click();
  await page.locator('.part-row').nth(1).waitFor({ state: 'detached' });
  await menu();
  await page.getByText('Clear everything').click();
  await page.locator('dialog', { hasText: 'removes every part' }).waitFor();
  await key(page, 'confirm').click();
  await page.getByText('No parts yet').waitFor();
  await page.locator('.toast button').click();
  await shows(page, 'My part', 0);
}

async function noMinimumNoShelf(page) {
  await open(page);
  await key(page, 'add').click();
  await page.keyboard.type('Zip ties');
  await tapAndType(page, page.locator('dialog [name=quantity]'), '40');
  await page.locator('dialog [type=submit]').click();
  await shows(page, 'Zip ties', 40);
  assert.equal(await row(page, 'Zip ties').locator('.level').count(), 0, 'no bar without a minimum');
  assert.equal(await row(page, 'Coolant').locator('.level').count(), 1);
  assert.match(await page.locator('.shelf-lists section').last().innerText(), /No shelf yet[\s\S]*Zip ties/);
  await key(page, 'search').fill('zip');
  assert.doesNotMatch(await page.locator('main').innerText(), /P-\d/, 'a made-up number is not shown');
  await page.getByText('Zip ties', { exact: true }).click();
  await page.getByText('Tell me when I’m down to').click();
  await page.keyboard.type('50');
  await page.locator('dialog [type=submit]').click();
  await page.locator('.big-count', { hasText: 'Low' }).waitFor();
  await open(page, '#/shelves');
  assert.equal(await page.locator('.racks .rack').count(), 4, 'no shelf was made up');
  assert.equal(await page.locator('.spot.free').count(), 0);
  await page.locator('.loose', { hasText: 'Zip ties' }).waitFor();
  await open(page, '#/past');
  await page.locator('#past-day').press('Home');
  assert.match(await page.locator('.spot', { hasText: 'Zip ties' }).innerText(), /Not added yet/);
}

async function addingParts(page) {
  await open(page);
  await page.getByRole('button', { name: 'Add a part' }).click();
  const dialog = page.locator('dialog');
  assert.equal(await focused(page), 'name', 'typing starts in the first field');
  await dialog.locator('[type=submit]').click();
  assert.equal(await dialog.locator('[aria-invalid]').count(), 2, 'the name and the count are both asked for');
  assert.equal(await focused(page), 'name');
  await dialog.locator('[name=name]').fill('<b>Clamp</b>');
  await dialog.locator('[name=quantity]').fill('10');
  await dialog.getByText('More details').click();
  await dialog.locator('[name=sku]').fill('brk-2210');
  await dialog.getByText('More details').click();
  await dialog.locator('[type=submit]').click();
  assert.equal(await focused(page), 'sku', 'a problem under More details is opened and shown');
  await dialog.locator('[name=sku]').fill('');
  await dialog.locator('[type=submit]').click();
  await dialog.waitFor({ state: 'detached' });
  await page.reload();
  await shows(page, '<b>Clamp</b>', 10);
  await page.getByText('<b>Clamp</b>').click();
  await key(page, 'part-more').click();
  await page.getByText('Edit this part').click();
  assert.equal(await dialog.locator('[name=sku]').inputValue(), '', 'a made-up number is not shown');
  await key(dialog, 'delete').click();
  await page.locator('.part-row').first().waitFor();
  assert.equal(await row(page, 'Clamp').count(), 0);
}

async function ordering(page) {
  await open(page, '#/order');
  const amount = name => page.locator('.order-row', { hasText: name }).locator('input');
  await amount('Air filters').fill('20');
  await page.reload();
  assert.equal(await amount('Air filters').inputValue(), '20', 'changed amounts survive a reload');
  await amount('Brake rotors').fill('x');
  assert(await key(page, 'place-all').isDisabled());
  await amount('Brake rotors').fill('0');
  await page.getByText('Mark all 4 parts as ordered').waitFor();
  await key(page, 'place-Midland Parts').click();
  await page.locator('.card', { hasText: 'Midland Parts' }).getByText('20', { exact: true }).waitFor();
  assert.doesNotMatch(await page.locator('main').innerText(), /draft|receipt|PO-/i);
  await open(page, '#/order');
  assert.equal(await page.locator('.order-row').count(), 4, 'what was ordered is off the list, what was left out stays');
  assert.equal(await page.locator('.order-row', { hasText: 'Air filters' }).count(), 0, 'and is not ordered twice');
}

async function deliveries(page) {
  await open(page, '#/order/ordered');
  const card = page.locator('.card', { hasText: 'Hartwell Trading' });
  const names = await page.locator('#nav a, .stages a, .card button').evaluateAll(nodes => nodes.map(node => node.childNodes[0].textContent));
  assert.equal(new Set(names).size, names.length, `every tab and button has its own name: ${names}`);
  assert.match(await key(page, 'stage-ordered').innerText(), /2/, 'two parts are on the way');
  assert.match(await key(page, 'stage-list').innerText(), /5/);
  assert.match(await key(page, 'nav-order').innerText(), /5/);
  await card.getByText('This came in').click();
  const wipers = key(page, 'arrived-demo-WPR-0026');
  assert.equal(await wipers.inputValue(), '12', 'filled in with what was ordered');
  await wipers.fill('13');
  await page.getByText('Add to stock').click();
  await toast(page, 'only 12 still to come');
  assert.equal(await wipers.inputValue(), '13');
  await wipers.fill('5');
  await page.getByText('Add to stock').click();
  await toast(page, '7 still to come');
  await card.getByText('5 of 12 arrived').waitFor();
  await card.getByText('All 10 arrived').waitFor();
  const arrived = page.locator('.arrived-list li', { hasText: 'Hartwell Trading' }).first();
  await key(page, 'stage-arrived').click();
  await arrived.getByText('15 of 22 came').waitFor();
  await key(page, 'stage-ordered').click();
  await card.getByText('Cancel the rest').click();
  await page.getByText('Nothing on the way').waitFor();
  await page.locator('.toast button').click();
  await toast(page, 'Undone: cancelled the rest from Hartwell Trading.');
  await card.getByText('Cancel the rest').click();
  await page.getByText('Nothing on the way').waitFor();
  await key(page, 'stage-arrived').click();
  await arrived.getByText('15 of 22 came').waitFor();
  assert.doesNotMatch(await page.locator('.arrived-list').innerText(), /Cancelled/);
  await key(page, 'stage-ordered').click();
  await page.keyboard.press('ControlOrMeta+z');
  await card.getByText('5 of 12 arrived').waitFor();
  await page.keyboard.press('ControlOrMeta+z');
  await card.getByText('5 of 12 arrived').waitFor({ state: 'detached' });
  await card.getByText('This came in').click();
  await page.getByText('Add to stock').click();
  await page.waitForURL('**/#/order/arrived');
  await page.locator('.arrived-list a', { hasText: 'Hartwell Trading' }).first().click();
  await page.locator('.order-paper h1', { hasText: 'Purchase order' }).waitFor();
  await page.emulateMedia({ media: 'print' });
  assert.equal(await page.locator('.bar').isVisible(), false);
  await page.emulateMedia({ media: 'screen' });
  await open(page);
  await shows(page, 'Wiper blades', 12);
}

async function shelves(page) {
  await open(page, '#/shelves');
  await page.locator('.spot strong').first().waitFor();
  assert.equal(await page.locator('.spot').count(), 16);
  assert.equal(await page.locator('input[type=range]').count(), 0, 'shelves only show today');
  const today = await page.locator('.racks').innerText();
  const lookBack = async () => { await page.locator('#more').click(); await page.getByText('Usage, last 90 days').click(); await page.locator('#past-day').waitFor(); };
  const levels = () => page.locator('.spot-count').allInnerTexts();
  const now = await levels();
  await lookBack();
  await page.locator('#past-day').press('Home');
  await page.getByText('90 days ago. This is not what you have now.').waitFor();
  assert.notDeepEqual(await levels(), now);
  assert.equal(await page.getByText('Play', { exact: true }).count(), 0, 'nothing plays when less motion is preferred');
  await page.locator('.spot', { hasText: 'Coolant' }).click();
  await page.getByText('This is what you have today').waitFor();
  await page.locator('.big-count', { hasText: '13' }).waitFor();
  await key(page, 'nav-shelves').click();
  await page.locator('.racks', { hasText: 'Edit' }).waitFor();
  assert.equal(await page.locator('.racks').innerText(), today, 'the past is left behind');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await lookBack();
  await page.waitForTimeout(300);
  assert.deepEqual(await levels(), now, 'nothing plays by itself');
  await page.getByText('Play', { exact: true }).click();
  await page.getByText('This is not what you have now').waitFor();
  await page.keyboard.press('Shift');
  await page.locator('#past-date', { hasText: 'Today' }).waitFor();
}

async function counting(page) {
  await open(page);
  await page.locator('#more').click();
  await page.getByText('Count the shelves').click();
  await key(page, 'count-A').click();
  for (const entry of ['14', '', '7']) { if (entry) await page.locator('#counted').fill(entry); await page.keyboard.press('Enter'); }
  await page.locator('.count-card', { hasText: '3 of 4' }).waitFor();
  await page.waitForFunction(async () => (await window.TDSStorage.get('tds:inventory:count:v1'))?.position === 2);
  await page.reload();
  await page.locator('.count-card', { hasText: '3 of 4' }).waitFor();
  await key(page, 'skip').click();
  await key(page, 'finish').click();
  await page.getByText('1 right, 1 different, 2 not counted.').waitFor();
  await key(page, 'apply').click();
  await shows(page, 'Rear brake pads', 7);
  await page.locator('.toast button').click();
  await shows(page, 'Rear brake pads', 9);
}

async function files(page) {
  await open(page);
  const choose = async name => { await page.locator('#more').click(); await page.getByText('Import, export and backup').click(); await page.locator('.menu').last().getByText(name, { exact: true }).click(); };
  const saved = async name => { const [file] = await Promise.all([page.waitForEvent('download'), choose(name)]); return fs.readFileSync(await file.path(), 'utf8'); };
  const pick = (name, text) => page.locator('dialog input[type=file]').setInputFiles({ name, mimeType: 'text/plain', buffer: Buffer.from(text) });
  assert.match(await saved('Save the list'), /^\uFEFFname,sku,category,location,bin/, 'marked as UTF-8 for Excel');
  const backup = await saved('Save a backup');
  await choose('Load a list');
  assert.equal(await page.evaluate(() => document.activeElement.type), 'file');
  await pick('parts.csv', 'name,sku,quantity\nBolt,B-1,3\nBad,B-2,x');
  await page.locator('dialog [role=status]', { hasText: '1 new part.' }).waitFor();
  await page.getByText('1 row will be skipped:').waitFor();
  await key(page, 'confirm-file').click();
  await shows(page, 'Bolt', 3);
  await choose('Load a backup');
  await pick('x.json', '{"nope":1}');
  await page.getByText('This is not an Inventory backup.').waitFor();
  await pick('x.json', backup);
  await page.locator('dialog [role=status]', { hasText: '16 parts' }).waitFor();
  await key(page, 'confirm-file').click();
  await row(page, 'Bolt').waitFor({ state: 'detached' });
  await page.locator('#more').click();
  await page.locator('.menu').getByText('Print shelf labels').click();
  await page.locator('.bin-label').first().waitFor();
  assert.equal(await page.locator('.bin-label').count(), 16);
  assert.equal(await page.locator('.barcode').first().getAttribute('aria-label'), 'Barcode for BRK-2210');
}

async function palette(page) {
  await open(page, '#/history');
  await page.keyboard.press('ControlOrMeta+k');
  await page.keyboard.type('use 3 oil filters');
  assert.match(await page.locator('.result[aria-selected=true]').innerText(), /42 → 39/);
  await page.keyboard.press('Enter');
  await toast(page, 'Used 3 of Oil filters.');
  await page.locator('.log li', { hasText: '39 left' }).first().waitFor();
  await page.keyboard.press('ControlOrMeta+k');
  await page.keyboard.type('FLT-1001');
  await page.keyboard.press('Enter');
  await page.locator('h1', { hasText: 'Oil filters' }).waitFor();
}

/** Nothing to show yet, and saved data with pieces missing, both lead somewhere useful. */
async function emptyShop(page) {
  await open(page);
  for (const saved of [{ version: 2, items: [] }, { version: 2 }]) {
    await page.evaluate(([name, value]) => window.TDSStorage.set(name, value), [STORE, saved]);
    await open(page);
    await page.getByText('No parts yet').waitFor();
    for (const route of ['#/order', '#/order/ordered', '#/order/arrived', '#/shelves', '#/past', '#/history', '#/count', '#/labels', '#/part/gone']) {
      await open(page, route);
      assert((await page.locator('main').innerText()).length > 8, route);
    }
    await open(page);
  }
  await key(page, 'add').click();
  await page.keyboard.type('Bolt');
  await page.locator('dialog [name=quantity]').fill('0');
  await page.keyboard.press('Enter');
  await shows(page, 'Bolt', 0);
  assert.equal(await page.getByText('sample parts').count(), 0);
}

async function oldData(page) {
  const item = (id, location, quantity) => ({ id, name: `Saved ${id}`, sku: id, category: 'Old', location, supplier: 'Acme', unit: 'each', quantity, minimum: 2, cost: 3 });
  await open(page);
  const replace = value => page.evaluate(async ([name, saved]) => { await window.TDSStorage.remove(name); for (const [entry, data] of saved) await window.TDSStorage.set(entry, data); }, [STORE, value]);
  const draft = { id: 'd', number: 'PO-1004', supplier: 'Acme', status: 'draft', createdAt: new Date().toISOString(), lines: [{ itemId: 'X1', name: 'Saved X1', sku: 'X1', unit: 'each', quantity: 6, cost: 3 }] };
  await replace([[STORE, { version: 1, items: [item('X1', 'Aisle 1', 4), item('X2', 'Back', 0)], orders: [draft], movements: [{ id: 'm', itemId: 'X1', itemName: 'Saved X1', delta: 4, balance: 4, reason: 'opening', note: '', at: new Date().toISOString() }], nextOrder: 1005 }]]);
  await open(page);
  await shows(page, 'Saved X1', 4);
  await page.locator('h2', { hasText: 'Aisle 1' }).waitFor();
  await row(page, 'Saved X1').getByText('−').click();
  await shows(page, 'Saved X1', 3);
  await open(page, '#/orders');
  assert.equal(await page.locator('.order-row', { hasText: 'Saved X1' }).locator('input').inputValue(), '6', 'a saved draft is on the order list, at the old address');
  await key(page, 'place-all').click();
  await page.locator('.card', { hasText: 'Acme' }).waitFor();
  await replace([['tds:inventory:v1', [{ name: 'Towels', sku: '', quantity: 4, minimum: 1, cost: 2 }]]]);
  await open(page);
  await shows(page, 'Towels', 4);
}

/** If the browser refuses to save, say so and keep what was typed. */
async function refusedSave(page) {
  await open(page);
  await page.evaluate(() => { window.TDSStorage.set = async () => { throw new Error('blocked'); }; });
  await row(page, 'Coolant').getByText('+').click();
  await toast(page, 'Couldn’t save');
  await shows(page, 'Coolant', 13);
  await key(page, 'add').click();
  await page.locator('dialog [name=name]').fill('Keep me');
  await page.locator('dialog [name=quantity]').fill('3');
  await page.locator('dialog [type=submit]').click();
  await toast(page, 'Couldn’t save');
  assert.equal(await page.locator('dialog [name=name]').inputValue(), 'Keep me');
}

async function layout(page) {
  const routes = ['#/parts', '#/part/demo-BRK-3104', '#/order', '#/order/ordered', '#/order/arrived', '#/shelves', '#/past', '#/history', '#/count', '#/labels'];
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  const widths = phone(page) ? [320, 390] : [768, 1024, 1280, 1440];
  for (const width of widths) for (const route of routes) {
    await page.setViewportSize({ width, height: 860 });
    await open(page, route);
    await page.waitForTimeout(50);
    assert(await overflow() <= 1, `${route} overflows ${await overflow()}px at ${width}`);
    assert.equal(await page.locator('h1').count(), 1, `${route} has one h1`);
    const found = await page.evaluate(() => {
      const shown = [...document.querySelectorAll('button, select, input, main a, nav a')].filter(node => node.checkVisibility());
      const name = node => node.dataset.key ?? node.id;
      const text = [...document.querySelectorAll('body *')].filter(node => node.checkVisibility() && !node.closest('.paper, .skip, svg') && [...node.childNodes].some(child => child.nodeType === 3 && child.data.trim()));
      return {
        small: shown.filter(node => node.getBoundingClientRect().height < 43.5).map(name),
        tiny: text.filter(node => parseFloat(getComputedStyle(node).fontSize) < 16).map(node => node.textContent.slice(0, 30)),
        primary: shown.filter(node => node.matches('.primary')).length
      };
    });
    assert.deepEqual([found.small, found.tiny], [[], []], `${route} at ${width}: touch targets and text size`);
    assert(found.primary <= 1, `${route} has ${found.primary} primary actions`);
    if (width > 800) continue;
    await page.evaluate(() => [...document.querySelectorAll('body, body *')].map(node => [node, parseFloat(getComputedStyle(node).fontSize)]).forEach(([node, size]) => { node.style.fontSize = `${size * 2}px`; }));
    assert(await overflow() <= 1, `${route} overflows ${await overflow()}px at ${width} with 200% text`);
  }
}

/** Small things that used to go wrong: the way back, a chosen file, an empty count, and sheets that fit the screen. */
async function finishing(page) {
  await page.goto('about:blank');
  await page.goto(base);
  await page.locator('.part-row').first().waitFor();
  await page.locator('.part-link').first().click();
  await page.locator('.big-count').waitFor();
  await page.goBack();
  await page.locator('.part-row').first().waitFor();
  assert.equal(await page.locator('.big-count').count(), 0, 'going back to the bare address shows the list');
  await page.locator('#more').click();
  await page.getByText('Import, export and backup').click();
  await page.locator('.menu').last().getByText('Start the sample over', { exact: true }).waitFor();
  await page.locator('.menu').last().getByText('Load a list', { exact: true }).click();
  await page.locator('dialog input[type=file]').setInputFiles({ name: 'parts.csv', mimeType: 'text/plain', buffer: Buffer.from('name,sku\nBolt,B-1') });
  await page.locator('dialog [role=status]', { hasText: '1 new' }).waitFor();
  assert.equal(await page.locator('dialog input[type=file]').evaluate(input => input.files.length), 1, 'the chosen file stays chosen');
  await key(page, 'dialog-close').click();
  await open(page, '#/labels');
  const sheet = await page.locator('.label-paper').first().boundingBox();
  assert(sheet.x >= 0 && sheet.x + sheet.width <= page.viewportSize().width + 1, 'a label sheet fits the screen');
  await open(page, '#/history');
  assert((await page.locator('.log').first().boundingBox()).width <= 641, 'history reads down one column');
  await page.evaluate(name => window.TDSStorage.set(name, { version: 2, items: [] }), STORE);
  await open(page, '#/count');
  await page.getByText('Nothing to count yet').waitFor();
}

(async () => {
  const browser = await playwright[process.env.TDS_BROWSER || 'chromium'].launch({ headless: true, ...(process.env.TDS_BROWSER_PATH ? { executablePath: process.env.TDS_BROWSER_PATH } : {}) });
  let failed = 0;
  for (const [size, viewport] of [['desktop', { width: 1280, height: 860 }], ['phone', { width: 390, height: 844 }]]) {
    for (const run of [everydayTasks, parts, messages, numberBoxes, undoing, sampleAndOwn, noMinimumNoShelf, part, addingParts, ordering, deliveries, shelves, counting, files, palette, emptyShop, oldData, refusedSave, layout, finishing]) {
      const context = await browser.newContext({ viewport, reducedMotion: 'reduce', acceptDownloads: true });
      const page = await context.newPage();
      page.setDefaultTimeout(5000);
      const problems = [];
      page.on('pageerror', error => problems.push(error.message));
      page.on('request', request => { if (!/^(blob:|data:)/.test(request.url()) && !request.url().startsWith(new URL(base).origin)) problems.push(`outside request: ${request.url()}`); });
      page.on('response', response => { if (response.status() >= 400) problems.push(`${response.status()} ${response.url()}`); });
      try { await run(page); assert.deepEqual(problems, []); console.log(`PASS ${run.name} on ${size}`); }
      catch (error) { failed += 1; console.log(`FAIL ${run.name} on ${size}: ${error.message.split('\n').slice(0, 14).join(' | ')} ${(error.stack.match(/inventory\.cjs:\d+/g) || []).join(' ')}`); }
      await context.close();
    }
  }
  await browser.close();
  process.exitCode = failed ? 1 : 0;
})();
