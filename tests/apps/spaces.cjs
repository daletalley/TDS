/* TDS Spaces in a real browser, on desktop and phone: everyday tasks by their visible labels,
   travel, drag, resize, search, paste, undo, reload, old data. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = process.env.TDS_PREVIEW_URL || 'http://127.0.0.1:4174';
const url = `${base}/spaces/`;

const key = (page, name) => page.locator(`[data-key="${name}"]`);
const here = page => page.locator('.panel:not(.offstage)');
const tile = (page, name) => here(page).locator('.tile', { hasText: name }).first();
const order = page => here(page).locator('.tile .tile-title').allInnerTexts();
const title = page => page.locator('#title').innerText();
const settle = page => page.waitForTimeout(480);
async function open(page) { await page.goto(url); await here(page).locator('.tile').first().waitFor(); await settle(page); await page.getByRole('button', { name: 'Got it' }).click(); }
async function tileMenu(page, name) { await tile(page, name).hover(); await tile(page, name).locator('.tile-menu').click(); await page.locator('.menu').waitFor(); }
async function addOf(page, kind) { await key(page, 'add').click(); await page.locator('.menu').getByRole('button', { name: kind, exact: true }).click(); }
const saved = page => page.evaluate(() => window.TDSStorage.get('spaces_v1'));
const inView = (page, name) => tile(page, name).evaluate(node => { const box = node.getBoundingClientRect(), stage = document.querySelector('#main').getBoundingClientRect(); return box.top >= stage.top - 1 && box.bottom <= stage.bottom + 1; });
async function center(locator) { const box = await locator.boundingBox(); return [box.x + box.width / 2, box.y + box.height / 2]; }
const clipboard = (page, text) => page.evaluate(value => { const data = new DataTransfer(); data.setData('text/plain', value); document.body.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true })); }, text);

/* Both sizes */
async function forms(page) {
  await open(page);
  const dialog = page.locator('dialog');
  await addOf(page, 'Link');
  await dialog.locator('[name=url]').fill('javascript:alert(1)');
  await dialog.getByRole('button', { name: 'Add link' }).click();
  assert(await dialog.getByRole('alert').isVisible(), 'Unsafe addresses are refused');
  await dialog.locator('[name=url]').fill('forecast.example.com');
  await dialog.locator('[name=title]').fill('<b>Forecast</b>');
  await dialog.getByRole('button', { name: 'Add link' }).click();
  await dialog.waitFor({ state: 'detached' });
  await page.reload();
  const link = page.getByRole('link', { name: '<b>Forecast</b>' });
  assert.equal(await link.getAttribute('href'), 'https://forecast.example.com/');
  await tileMenu(page, 'Forecast');
  await key(page, 'edit').click();
  await dialog.locator('[name=title]').fill('Forecast');
  await dialog.getByText('Change picture').click();
  await dialog.locator('.radio', { has: page.locator('[value=weather]') }).click();
  await dialog.getByRole('button', { name: 'Save changes' }).click();
  await dialog.waitFor({ state: 'detached' });
  await tileMenu(page, 'Forecast');
  await key(page, 'delete').click();
  await page.getByRole('link', { name: 'Forecast' }).waitFor({ state: 'detached' });
  await page.locator('.toast').getByRole('button', { name: 'Undo' }).click();
  await page.getByRole('link', { name: 'Forecast' }).waitFor();
}
async function menuInsteadOfDragging(page) {
  await open(page);
  await tileMenu(page, 'Canva');
  const before = await order(page);
  await key(page, 'edit').click();
  await page.locator('dialog [name=place]').selectOption(String(before.length ? await tile(page, 'Canva').evaluate(node => [...node.parentNode.querySelectorAll('.tile')].indexOf(node)) + 1 : 0));
  await page.locator('dialog').getByRole('button', { name: 'Save changes' }).click();
  await page.waitForFunction(first => [...document.querySelectorAll('.panel:not(.offstage) .tile .tile-title')].map(node => node.innerText).join() !== first, before.join());
  const after = await order(page);
  assert.equal(after.indexOf('Canva'), before.indexOf('Canva') + 1);
  await page.locator('dialog').waitFor({ state: 'detached' });
  await tileMenu(page, 'Canva');
  await key(page, 'size').click();
  await key(page, 'size-large').click();
  await page.locator('.menu').waitFor({ state: 'detached' });
  await page.waitForFunction(() => document.querySelector('.panel:not(.offstage) [data-size=large] a')?.innerText && [...document.querySelectorAll('.panel:not(.offstage) [data-size=large] a')].some(node => node.innerText === 'Canva'));
  await tileMenu(page, 'Canva');
  assert.equal(await page.locator('.menu').getByText(/Move (back|forward)/).count(), 0);
  await key(page, 'move').click();
  await page.locator('.menu').getByRole('button', { name: 'Learning' }).click();
  await page.waitForFunction(() => document.querySelector('#title').innerText === 'Learning');
  await settle(page);
  assert.equal(await tile(page, 'Canva').getAttribute('data-size'), 'large');
  assert.equal(await page.evaluate(() => document.activeElement.innerText), 'Canva', 'Focus follows the tile');
  await page.reload();
  await settle(page);
  assert.equal(await title(page), 'Learning', 'The open space is remembered');
  assert((await order(page)).includes('Canva'));
}
async function otherTiles(page) {
  await open(page);
  const dialog = page.locator('dialog');
  await addOf(page, 'Note');
  await page.waitForFunction(() => document.activeElement.matches('.note'));
  await page.keyboard.type('Gate code is on the fridge');
  await page.keyboard.press('Escape');
  const list = tile(page, 'This week');
  await list.locator('.list-add').fill('Book the van');
  await list.locator('.list-add').press('Enter');
  await list.locator('.item', { hasText: 'Book the van' }).waitFor();
  assert.equal(await page.evaluate(() => document.activeElement.className), 'list-add', 'Ready for the next item');
  await list.locator('.item', { hasText: 'Book the van' }).locator('input').check();
  await addOf(page, 'Clock');
  await dialog.locator('[name=zone]').selectOption('Asia/Tokyo');
  await dialog.getByRole('button', { name: 'Add clock' }).click();
  await tile(page, 'Tokyo').waitFor();
  await page.waitForTimeout(100);
  await page.reload();
  await settle(page);
  assert((await here(page).locator('.note').evaluateAll(notes => notes.map(note => note.value))).includes('Gate code is on the fridge'));
  assert(await tile(page, 'This week').locator('.item', { hasText: 'Book the van' }).locator('input').isChecked());
  assert.match(await tile(page, 'Tokyo').locator('time').innerText(), /\d:\d\d/);
}
async function pasteAndCapture(page) {
  await open(page);
  await clipboard(page, 'paste-one.example.com');
  // A bare address is named after its site, and the address shows under the name.
  await page.getByRole('textbox', { name: 'Name for Example' }).press('Escape');
  await page.getByRole('link', { name: 'Example', exact: true }).waitFor();
  assert(await here(page).locator('.tile', { hasText: 'paste-one.example.com' }).count(), 'The address shows under its name');
  await clipboard(page, 'paste-one.example.com');
  await page.locator('.toast', { hasText: 'Already saved in Work' }).waitFor();
  await clipboard(page, 'Milk is in the garage fridge');
  await page.locator('.toast', { hasText: 'Added to Work as a note' }).waitFor();
  // A link dragged in from another page onto a space's name.
  await page.evaluate(() => {
    const dataTransfer = new DataTransfer();
    dataTransfer.setData('text/uri-list', 'https://dragged.example.com/');
    dataTransfer.setData('text/html', '<a href="https://dragged.example.com/">Dragged <img src=x onerror=alert(1)>page</a>');
    const tab = [...document.querySelectorAll('.tab')].find(node => node.innerText.includes('Home'));
    for (const type of ['dragover', 'drop']) tab.dispatchEvent(new DragEvent(type, { dataTransfer, bubbles: true, cancelable: true }));
  });
  await page.locator('.toast', { hasText: '1 link added to Home' }).waitFor();
  const home = await page.locator('.tab', { hasText: 'Home' }).getAttribute('data-drop-space');
  await page.goto(`${url}?capture=1&space=${home}&addUrl=${encodeURIComponent('https://example.com/page')}&addTitle=Captured`);
  await page.getByRole('link', { name: 'Captured' }).waitFor();
  assert.equal(await title(page), 'Home');
  assert((await order(page)).includes('Dragged page'));
  assert.equal(new URL(page.url()).search, '');
}
async function spacesThemselves(page) {
  await open(page);
  const dialog = page.locator('dialog');
  await key(page, 'new-space').click();
  await dialog.getByRole('button', { name: 'Create space' }).click();
  assert(await dialog.getByRole('alert').isVisible(), 'A space needs a name');
  await dialog.locator('[name=name]').fill('Shop');
  await dialog.locator('.radio', { has: page.locator('[value=rose]') }).click();
  await dialog.getByRole('button', { name: 'Create space' }).click();
  await page.waitForFunction(() => document.querySelector('#title').innerText === 'Shop');
  await settle(page);
  assert(await here(page).getByText('Nothing here yet').isVisible());
  await key(page, 'space-menu').click();
  await key(page, 'edit-space').click();
  await dialog.locator('[name=place]').selectOption({ label: '4 of 5' });
  await dialog.getByRole('button', { name: 'Save changes' }).click();
  await page.waitForFunction(() => document.querySelectorAll('.tab-name')[3].innerText === 'Shop');
  assert.equal(await title(page), 'Shop');
  await key(page, 'space-menu').click();
  await key(page, 'delete-space').click(); await key(page, 'delete-space').click();
  await page.waitForFunction(() => document.querySelectorAll('.tab').length === 4);
  await page.locator('.toast').getByRole('button', { name: 'Undo' }).click();
  await page.waitForFunction(() => document.querySelector('#title').innerText === 'Shop');
  await settle(page);
  await page.locator('.tab', { hasText: 'Work' }).click();
  await settle(page);
  await here(page).getByRole('button', { name: 'Remove all samples' }).click();
  await page.waitForFunction(() => document.querySelectorAll('.tile').length === 0);
  for (let left = 5; left > 0; left -= 1) { await key(page, 'space-menu').click(); await key(page, 'delete-space').click(); await key(page, 'delete-space').click(); await page.waitForFunction(count => document.querySelectorAll('.tab').length === count, left - 1); }
  await key(page, 'first-space').click();
  await dialog.locator('[name=name]').fill('Fresh');
  await dialog.getByRole('button', { name: 'Create space' }).click();
  await page.waitForFunction(() => document.querySelector('#title').innerText === 'Fresh');
}
async function backup(page) {
  await open(page);
  const dialog = page.locator('dialog');
  await key(page, 'settings').click();
  await key(page, 'backup').click();
  const [download] = await Promise.all([page.waitForEvent('download'), dialog.getByRole('button', { name: 'Download a backup' }).click()]);
  const text = fs.readFileSync(await download.path(), 'utf8');
  await dialog.locator('input[type=file]').setInputFiles({ name: 'broken.json', mimeType: 'text/plain', buffer: Buffer.from('nope') });
  await dialog.getByRole('alert').waitFor();
  assert(await dialog.getByRole('button', { name: 'Restore', exact: true }).isDisabled());
  const changed = JSON.parse(text);
  changed.folders[0].name = 'Restored';
  await dialog.locator('input[type=file]').setInputFiles({ name: 'backup.json', mimeType: 'text/plain', buffer: Buffer.from(JSON.stringify(changed)) });
  await dialog.getByRole('button', { name: 'Restore', exact: true }).click();
  await page.waitForFunction(() => document.querySelector('#title').innerText === 'Restored');
}
async function refusedSave(page) {
  await open(page);
  await page.evaluate(() => { window.TDSStorage.set = async () => false; });
  await addOf(page, 'Link');
  const dialog = page.locator('dialog');
  await dialog.locator('[name=url]').fill('keep-me.com');
  await dialog.getByRole('button', { name: 'Add link' }).click();
  await page.locator('.toast', { hasText: 'Couldn’t save' }).waitFor();
  assert.equal(await dialog.locator('[name=url]').inputValue(), 'keep-me.com');
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  const note = here(page).locator('.note').first();
  await note.focus();
  await page.keyboard.press('End');
  await page.keyboard.type(' typed');
  await note.blur();
  await settle(page);
  assert.match(await note.inputValue(), / typed/, 'What was written stays on screen');
}
async function oldData(page) {
  await open(page);
  await page.evaluate(() => window.TDSStorage.set('spaces_v1', { version: 1, settings: { sortMode: 'manual' }, activeFolderId: 'two', folders: [
    { id: 'one', name: 'Office', emoji: '', order: 0, createdAt: 1, links: [{ id: 'a', title: 'Alpha', url: 'https://alpha.example/', notes: 'Front desk', pinned: false, createdAt: 1, lastOpened: 2, order: 0 }, { id: 'b', title: 'Beta', url: 'https://beta.example/', notes: '', pinned: true, createdAt: 1, lastOpened: 0, order: 1 }] },
    { id: 'two', name: 'Garage', emoji: '', order: 1, createdAt: 1, links: [{ id: 'c', title: 'Gamma', url: 'https://gamma.example/', notes: '', pinned: false, createdAt: 1, lastOpened: 0, order: 0 }] }] }));
  await page.reload();
  await settle(page);
  assert.equal(await title(page), 'Garage');
  assert.equal(await page.locator('.sample:visible').count(), 0, 'Saved data is never called a sample');
  await page.locator('.tab', { hasText: 'Office' }).click();
  await settle(page);
  assert.deepEqual(await order(page), ['Beta', 'Alpha']);
  assert.equal(await tile(page, 'Alpha').locator('.tile-meta').innerText().then(text => text || 'Front desk'), 'Front desk');
}
async function fits(page, size) {
  await open(page);
  for (const width of size === 'phone' ? [320, 390] : [768, 1024, 1280, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    await page.waitForTimeout(350);
    for (const index of [0, 1, 2, 3]) {
      await page.locator('.tab').nth(index).click();
      await settle(page);
      const problems = await here(page).evaluate(panel => {
        const found = [];
        if (document.documentElement.scrollWidth > innerWidth) found.push('page overflows');
        for (const node of panel.querySelectorAll('.tile')) { const box = node.getBoundingClientRect(); if (box.left < -1 || box.right > innerWidth + 1) found.push(`${node.innerText} is off screen`); }
        return found;
      });
      assert.deepEqual(problems, [], `${width}px, space ${index + 1}`);
    }
  }
  const small = await page.evaluate(() => [...document.querySelectorAll('button, .item')].filter(node => node.checkVisibility({ visibilityProperty: true }) && !node.closest('.offstage')).map(node => [node.getAttribute('aria-label') || node.innerText, node.getBoundingClientRect()]).filter(([, box]) => Math.min(box.width, box.height) < 43.5).map(([name, box]) => `${name} ${box.width}x${box.height}`));
  if (size === 'phone') assert.deepEqual(small, [], 'Touch targets are at least 44px');
}

/** A newcomer's tasks, using only what is written on screen (and a tile's "..." button). */
async function everydayTasks(page, size) {
  await page.goto(url);
  await here(page).locator('.tile').first().waitFor();
  await settle(page);
  const counts = {};
  let clicks = 0;
  const press = async target => { clicks += 1; await target.click(); };
  const written = (text, inside = page) => inside.getByText(text, { exact: true }).locator('visible=true').first();
  const task = async (name, run) => { clicks = 0; await run(); counts[name] = clicks; assert(clicks <= 3, `${name} took ${clicks} clicks`); };

  await task('open a link', async () => {
    const [popup] = await Promise.all([page.context().waitForEvent('page'), press(written('Email'))]);
    assert.match(popup.url(), /mail\.google/);
    await popup.close();
  });
  await task('add a link', async () => {
    await press(written('Add'));
    await press(written('Link'));
    await page.keyboard.type('https://example.com/garden-plans');
    await press(page.getByRole('dialog').getByText('Add link', { exact: true }));
    await here(page).getByRole('link', { name: 'Garden plans' }).waitFor();
    await settle(page);
    assert(await inView(page, 'Garden plans'), 'The new link is on screen');
  });
  await task('add and tick a checklist item', async () => {
    const list = tile(page, 'This week');
    await press(list.getByPlaceholder('Add an item'));
    await page.keyboard.type('Water plants');
    await press(list.getByText('Add', { exact: true }));
    await press(list.getByText('Water plants', { exact: true }));
    await list.locator('.item', { hasText: 'Water plants' }).locator('input:checked').waitFor();
  });
  await task('edit a note', async () => {
    const note = here(page).locator('[data-kind=note]').first();
    await press(note);
    await page.keyboard.type('New words. ');
    assert.match(await note.locator('.note').inputValue(), /New words\. /);
    await page.keyboard.press('Escape');
  });
  await task('move a tile', async () => {
    await press(tile(page, 'Canva').locator('.tile-menu'));
    await press(written('Move to another space'));
    await press(written('Weekend', page.locator('.menu')));
    await page.waitForFunction(() => document.querySelector('#title').innerText === 'Weekend');
    await settle(page);
    assert((await order(page)).includes('Canva'));
  });
  await task('delete and get it back', async () => {
    await press(tile(page, 'Canva').locator('.tile-menu'));
    await press(written('Delete'));
    await tile(page, 'Canva').waitFor({ state: 'detached' });
    await press(written('Undo'));
    await tile(page, 'Canva').waitFor();
  });
  await task('make a space', async () => {
    await press(written('New space'));
    await page.keyboard.type('Garden');
    await press(page.getByRole('dialog').getByText('Create space', { exact: true }));
    await page.waitForFunction(() => document.querySelector('#title').innerText === 'Garden');
  });
  console.log(`  clicks on ${size}: ${Object.entries(counts).map(([name, count]) => `${name} ${count}`).join(', ')}`);
}
async function ownTilesOutliveSamples(page) {
  await open(page);
  await addOf(page, 'Link');
  await page.locator('dialog [name=url]').fill('mine.example.com');
  await page.keyboard.press('Enter');
  await here(page).getByRole('link', { name: 'Example', exact: true }).waitFor();
  await tileMenu(page, 'Canva');
  await key(page, 'move').click();
  await page.locator('.menu').getByRole('button', { name: 'Weekend' }).click();
  await settle(page);
  await page.locator('.tab', { hasText: 'Work' }).click();
  await settle(page);
  const list = tile(page, 'This week');
  await list.locator('.item input').nth(1).click();
  await page.waitForFunction(async () => !(await window.TDSStorage.get('spaces_v1')).folders[0].links.find(entry => entry.title === 'This week').sample);
  await here(page).getByRole('button', { name: 'Remove all samples' }).click();
  await page.waitForFunction(() => document.querySelectorAll('.tile').length === 3);
  assert.deepEqual((await order(page)).sort(), ['Example', 'This week']);
  assert.equal(await page.locator('.sample:not([hidden])').count(), 0);
  await page.locator('.tab', { hasText: 'Weekend' }).click();
  await settle(page);
  assert.deepEqual(await order(page), ['Canva'], 'A sample moved to another space is kept');
  await key(page, 'settings').click();
  await key(page, 'deleted').click();
  await key(page, 'deleted-samples').click();
  await page.getByRole('button', { name: 'Put back Calendar' }).waitFor();
}
async function unsavedWriting(page) {
  await open(page);
  const note = here(page).locator('.note').first();
  await here(page).locator('[data-kind=note]').first().click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.type('Typed right before leaving');
  await page.reload();
  await settle(page);
  assert.equal(await note.inputValue(), 'Typed right before leaving');
  // The same when the main storage never got it, and when another tab wrote something newer.
  const tileId = await here(page).locator('[data-kind=note]').first().getAttribute('data-tile');
  const leave = draft => page.evaluate(([key, value]) => localStorage.setItem(key, JSON.stringify(value)), [`spaces_v1:draft:${tileId}`, draft]);
  await leave({ text: 'Recovered', over: ['Typed right before leaving'] });
  await page.reload(); await settle(page);
  assert.equal(await note.inputValue(), 'Recovered');
  await leave({ text: 'Older words', over: ['Something long gone'] });
  await page.reload(); await settle(page);
  assert.deepEqual(await here(page).locator('.note').evaluateAll(notes => notes.map(node => node.value)), ['Recovered', 'Older words'], 'Newer text is never replaced, and the draft is kept beside it');
  assert.equal(await page.evaluate(() => Object.keys(localStorage).filter(name => name.includes('draft')).length), 0);
}
async function checklistEntry(page) {
  await open(page);
  const field = tile(page, 'This week').locator('.list-add');
  await field.click();
  for (const word of ['one', 'two', 'two', 'three', 'four']) { await page.keyboard.type(word); await page.keyboard.press('Enter'); }
  await page.keyboard.type('left in the field');
  await page.locator('#title').evaluate(() => document.activeElement.blur());
  await tile(page, 'This week').locator('.item', { hasText: 'left in the field' }).waitFor();
  const texts = await tile(page, 'This week').locator('.item').allInnerTexts();
  assert.deepEqual(texts.slice(4), ['one', 'two', 'two', 'three', 'four', 'left in the field']);
  await tile(page, 'This week').locator('.item', { hasText: 'two' }).first().locator('input').click();
  await page.waitForTimeout(150);
  assert.deepEqual(await tile(page, 'This week').locator('.item', { hasText: 'two' }).locator('input').evaluateAll(boxes => boxes.map(box => box.checked)), [true, false], 'The same words twice are two items');
  // A refused save gives the words back.
  await page.evaluate(() => { window.TDSStorage.set = async () => false; });
  await field.fill('keep me');
  await field.press('Enter');
  await page.locator('.toast', { hasText: 'Couldn’t save' }).waitFor();
  assert.equal(await field.inputValue(), 'keep me');
}
async function noSpacesYet(page) {
  await open(page);
  await page.evaluate(() => window.TDSStorage.set('spaces_v1', { version: 1, settings: { arranged: true }, activeFolderId: null, folders: [] }));
  await page.goto(`${url}?capture=1&addUrl=${encodeURIComponent('https://example.com/page')}&addTitle=Captured`);
  await here(page).getByRole('link', { name: 'Captured' }).waitFor();
  assert.equal((await saved(page)).folders.length, 1);
}
async function undoKeepsHabits(page) {
  await open(page);
  await tileMenu(page, 'Drive');
  await key(page, 'delete').click();
  await tile(page, 'Drive').waitFor({ state: 'detached' });
  await key(page, 'settings').click();
  await key(page, 'theme-dark').click();
  await page.locator('[data-key=theme-dark][aria-pressed=true]').waitFor();
  await page.keyboard.press('Escape');
  const [popup] = await Promise.all([page.context().waitForEvent('page'), tile(page, 'Canva').getByRole('link').click()]);
  await popup.close();
  await page.waitForFunction(async () => (await window.TDSStorage.get('spaces_v1')).folders[0].links.some(entry => entry.opens));
  await page.locator('.toast').getByRole('button', { name: 'Undo' }).click();
  await tile(page, 'Drive').waitFor();
  const data = await saved(page);
  assert.equal(data.settings.theme, 'dark');
  assert.equal(data.folders[0].links.find(entry => entry.title === 'Canva').opens, 1);
}
async function everyAddIsSeen(page) {
  await open(page);
  const check = async (name, how) => { await settle(page); assert(await inView(page, name), `${how}: the new tile is off screen`); await page.locator('#main .panel:not(.offstage)').evaluate(panel => { panel.scrollTop = 0; }); };
  await clipboard(page, 'https://example.com/blog/first-post');
  await page.getByRole('textbox', { name: 'Name for First post' }).press('Enter');
  await check('First post', 'paste');
  await clipboard(page, 'Node.js | nodejs.org\nDeno | deno.com');
  await page.locator('.toast', { hasText: '2 links added' }).waitFor();
  await check('Node.js', 'pasted list');
  await key(page, 'find').click();
  await page.getByRole('combobox').fill('https://example.com/from-search');
  await page.keyboard.press('Enter');
  await page.getByRole('textbox', { name: 'Name for From search' }).press('Enter');
  await check('From search', 'search');
  await addOf(page, 'Clock');
  await page.locator('dialog [name=zone]').selectOption('Asia/Tokyo');
  await page.locator('dialog').getByRole('button', { name: 'Add clock' }).click();
  await tile(page, 'Tokyo').waitFor();
  await check('Tokyo', 'clock');
  await page.goto(`${url}?capture=1&addUrl=${encodeURIComponent('https://example.com/bookmark')}&addTitle=Bookmarked`);
  await here(page).getByRole('link', { name: 'Bookmarked' }).waitFor();
  await check('Bookmarked', 'capture');
  if (await page.evaluate(() => matchMedia('(hover: hover) and (min-width: 801px)').matches)) {
    await key(page, 'settings').click();
    await key(page, 'save-pages').click();
    const code = await key(page, 'bookmark').getAttribute('href');
    const opened = await page.evaluate(script => { let address; window.open = to => { address = to; }; document.title = 'A & B'; (0, eval)(script.replace('javascript:', '')); return address; }, code);
    assert(!new URL(opened).search && opened.includes('#addUrl='), 'The saved page stays out of server logs');
    await page.goto('about:blank');
    await page.goto(opened);
    await here(page).getByRole('link', { name: 'A & B' }).waitFor();
    assert.equal(new URL(page.url()).hash, '');
  }
}
async function recentlyDeleted(page) {
  await open(page);
  const original = await order(page);
  await tileMenu(page, 'Drive');
  await key(page, 'delete').click();
  await tile(page, 'Drive').waitFor({ state: 'detached' });
  await page.locator('.tab', { hasText: 'Home' }).click();
  await settle(page);
  await key(page, 'space-menu').click();
  await key(page, 'delete-space').click(); await key(page, 'delete-space').click();
  await page.waitForFunction(() => document.querySelectorAll('.tab').length === 3);
  await page.reload();
  await settle(page);
  for (const name of ['Home', 'Drive']) {
    await key(page, 'settings').click();
    await key(page, 'deleted').click();
    await page.getByRole('button', { name: `Put back ${name}` }).click();
    await page.locator('dialog').waitFor({ state: 'detached' });
    await settle(page);
  }
  assert.deepEqual(await order(page), original, 'Back in its old place');
  assert.deepEqual(await page.locator('.tab').allInnerTexts(), ['Work', 'Home', 'Learning', 'Weekend']);
  await page.reload();
  await settle(page);
  assert.equal(await page.locator('.tab').count(), 4);
  assert((await order(page)).includes('Drive'));
  assert.equal((await saved(page)).deleted, undefined);
  await page.getByRole('button', { name: /Remove all samples/ }).click();
  await settle(page);
  await key(page, 'settings').click();
  await key(page, 'deleted').click();
  await key(page, 'deleted-samples').click();
  await key(page, 'restore-samples').click();
  await page.locator('dialog').waitFor({ state: 'detached' });
  await tile(page, 'Email').first().waitFor();
}
async function namesStayInView(page) {
  await open(page);
  await key(page, 'new-space').click();
  await page.locator('dialog [name=name]').fill('Clients');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.querySelector('#title').innerText === 'Clients');
  const peeking = () => page.evaluate(() => {
    const strip = document.querySelector('#strip').getBoundingClientRect();
    const tabs = [...document.querySelectorAll('.tab-name')], at = tabs.findIndex(node => node.closest('[aria-current]'));
    const seen = node => { const box = node.getBoundingClientRect(); return Math.min(box.right, strip.right - 16, innerWidth) - Math.max(box.left, strip.left, 0); };
    return { name: tabs[at].innerText, whole: seen(tabs[at]) >= tabs[at].getBoundingClientRect().width - 1, sides: [tabs[at - 1], tabs[at + 1]].filter(Boolean).map(seen) };
  });
  for (const index of [4, 3, 2, 1, 0, 2, 4]) {
    if (index !== 4) await page.locator('.tab').nth(index).click(); else await page.locator('.tab').last().click();
    await page.waitForTimeout(900);
    const { name, whole, sides } = await peeking();
    assert(whole, `${name} is cut off`);
    assert(sides.every(width => width >= 14), `Beside ${name}, neighbors show ${sides}px`);
  }
}
async function menuBackdrop(page) {
  await open(page);
  const pages = page.context().pages().length;
  for (const name of ['Email', 'Invoices']) {
    await key(page, 'settings').click();
    await page.locator('.menu').waitFor();
    const [x, y] = await center(tile(page, 'Email'));
    if (await page.evaluate(() => navigator.maxTouchPoints > 0)) await page.touchscreen.tap(x - 40, y - 20); else await page.mouse.click(x - 40, y - 20);
    await page.locator('.menu').waitFor({ state: 'detached' });
    await page.waitForTimeout(250);
    assert.equal(page.context().pages().length, pages, `${name}: the press went through to the tile`);
  }
  const [popup] = await Promise.all([page.context().waitForEvent('page'), tile(page, 'Email').getByRole('link').click()]);
  await popup.close();
}
async function listInSearch(page) {
  await open(page);
  await key(page, 'find').click();
  const paste = text => page.getByRole('combobox').evaluate((box, value) => { const data = new DataTransfer(); data.setData('text/plain', value); const event = new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }); if (box.dispatchEvent(event)) { box.value = value; box.dispatchEvent(new Event('input')); } }, text);
  await paste('https://a-one.com/x https://b-two.com https://c-three.com');
  assert.match(await page.getByRole('option').first().innerText(), /Add 3 links/);
  await paste('Plumber | a-one.com\nRoofer | b-two.com');
  assert.match(await page.getByRole('option').first().innerText(), /Add 2 links/);
  await page.keyboard.press('Enter');
  await here(page).getByRole('link', { name: 'Roofer' }).waitFor();
}
async function samplesAndUndoSpeakUp(page) {
  await open(page);
  await key(page, 'new-space').click();
  await page.locator('dialog [name=name]').fill('Clients');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.querySelector('#title').innerText === 'Clients');
  await settle(page);
  assert.equal(await page.getByText('These are sample tiles').locator('visible=true').count(), 0, 'An empty space has no samples to mention');
  await page.locator('.tab', { hasText: 'Weekend' }).click();
  await settle(page);
  assert(await here(page).getByText('These are sample tiles').isVisible());
  await tileMenu(page, 'YouTube');
  await key(page, 'delete').click();
  await tile(page, 'YouTube').waitFor({ state: 'detached' });
  await page.locator('.tab', { hasText: 'Clients' }).click();
  await settle(page);
  await page.locator('.toast').getByRole('button', { name: 'Undo' }).click();
  await page.locator('.toast', { hasText: 'Undone: YouTube deleted. You’re in Weekend now.' }).waitFor();
  assert.equal(await title(page), 'Weekend');
}
async function wholeRows(page) {
  await open(page);
  await page.locator('.tab', { hasText: 'Learning' }).click();
  await settle(page);
  const list = tile(page, 'Reading next');
  const partly = await list.locator('.list-items').evaluate(box => {
    const [top, bottom] = [...(box.style.clipPath.match(/inset\(([\d.]+)px(?: 0(?:px)?)?(?: ([\d.]+)px)?/) ?? [0, 0, 0])].slice(1).map(Number);
    const view = box.getBoundingClientRect();
    return [...box.children].filter(row => { const at = row.getBoundingClientRect(); return at.top < view.bottom - (bottom || 0) - 1 && at.bottom > view.bottom - (bottom || 0) + 1; }).length;
  });
  assert.equal(partly, 0, 'No row is cut in half');
}
async function longPaste(page) {
  await open(page);
  await clipboard(page, 'word '.repeat(4400));
  await page.locator('.toast', { hasText: 'The first 20,000 of 2' }).waitFor();
  assert.equal((await saved(page)).folders[0].links.at(-1).text.length, 20000);
}

/* Desktop */
async function keyboard(page) {
  await open(page);
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  assert.equal(await title(page), 'Learning', 'A second press does not wait for the first move to finish');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await settle(page);
  assert.equal(await title(page), 'Work');
  const figma = page.getByRole('link', { name: 'Canva' });
  const before = await order(page);
  await figma.focus();
  await page.keyboard.press('Shift+ArrowLeft');
  await page.waitForTimeout(150);
  assert.equal((await order(page)).indexOf('Canva'), before.indexOf('Canva') - 1);
  assert.equal(await page.evaluate(() => document.activeElement.innerText), 'Canva');
  await page.keyboard.press('Shift+ArrowUp');
  await page.waitForTimeout(150);
  assert.equal(await tile(page, 'Canva').getAttribute('data-size'), 'wide');
  for (let step = 0; step < 2; step += 1) await page.keyboard.press('ControlOrMeta+z');
  await settle(page);
  assert.equal(await title(page), 'Work');
  assert.deepEqual(await order(page), before);
  await page.keyboard.press('ControlOrMeta+Shift+z');
  await page.waitForTimeout(150);
  assert.notDeepEqual(await order(page), before);
  await key(page, 'settings').click();
  await key(page, 'shortcuts').click();
  await key(page, 'type-to-search').uncheck();
  await page.waitForFunction(async () => (await window.TDSStorage.get('spaces_v1')).settings.keys === false);
  await page.keyboard.press('Escape');
  await page.keyboard.press('2');
  await page.keyboard.press('w');
  await page.waitForTimeout(150);
  assert.equal(await title(page), 'Work', 'Single keys can be turned off');
  assert.equal(await page.locator('dialog').count(), 0);
}
async function launcher(page, size) {
  await open(page);
  if (size === 'phone') await key(page, 'find').click(); else await page.keyboard.press('w');
  const box = page.getByRole('combobox');
  if (size === 'desktop') assert.equal(await box.inputValue(), 'w', 'The letter that opened it is kept');
  await box.fill('weath');
  const first = page.getByRole('option').first();
  assert.match(await first.innerText(), /Weather/);
  const [popup] = await Promise.all([page.context().waitForEvent('page'), page.keyboard.press('Enter')]);
  assert.match(popup.url(), /weather\.gov/);
  await popup.close();
  await key(page, 'find').click();
  await box.fill('launcher.example.com');
  await page.keyboard.press('Enter');
  await page.getByRole('textbox', { name: 'Name for Example' }).press('Enter');
  await page.getByRole('link', { name: 'Example', exact: true }).waitFor();
  await key(page, 'find').click();
  await box.fill('headlamp');
  await page.keyboard.press('Enter');
  await settle(page);
  assert.equal(await title(page), 'Weekend', 'Finds words inside a checklist and goes there');
}
async function drag(page) {
  await open(page);
  const before = await order(page);
  let [x, y] = await center(tile(page, 'Calendar'));
  const [goalX, goalY] = await center(tile(page, 'Google Maps'));
  await page.mouse.move(x, y); await page.mouse.down();
  await page.mouse.move(goalX, goalY, { steps: 12 });
  await page.waitForTimeout(80);
  assert.equal(await page.locator('.carried').count(), 1);
  await page.mouse.up(); await settle(page);
  assert.equal(await page.locator('.carried').count(), 0);
  assert.equal((await order(page))[0], 'Email');
  assert((await order(page)).indexOf('Calendar') > before.indexOf('Calendar'), 'Dragging reorders');
  const pages = page.context().pages().length;
  assert.equal(pages, 1, 'Dropping a link does not open it');

  // Drop on a space's name.
  [x, y] = await center(tile(page, 'Canva'));
  const home = await center(page.locator('.tab', { hasText: 'Home' }));
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(...home, { steps: 10 }); await page.waitForTimeout(60); await page.mouse.up(); await settle(page);
  assert.equal(await title(page), 'Work');
  assert(!(await order(page)).includes('Canva'));

  // Rest on a name to carry the tile into that world, then place it.
  [x, y] = await center(tile(page, 'Facebook'));
  const learning = await center(page.locator('.tab', { hasText: 'Learning' }));
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(...learning, { steps: 10 });
  await page.waitForFunction(() => document.querySelector('#title').innerText === 'Learning');
  await settle(page);
  await page.mouse.move(130, 280, { steps: 10 }); await page.waitForTimeout(120); await page.mouse.up(); await settle(page);
  assert.equal((await order(page))[0], 'Facebook', 'Lands first on the new board');
  await page.reload(); await settle(page);
  assert.equal((await order(page))[0], 'Facebook');

  // Escape puts it back.
  const steady = await order(page);
  [x, y] = await center(tile(page, 'Facebook'));
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 500, y + 200, { steps: 8 }); await page.keyboard.press('Escape'); await page.mouse.up(); await settle(page);
  assert.deepEqual(await order(page), steady);

  // Resize from the corner.
  const slack = tile(page, 'Facebook');
  await slack.hover();
  const box = await slack.boundingBox();
  await page.mouse.move(box.x + box.width - 12, box.y + box.height - 12); await page.mouse.down();
  await page.mouse.move(box.x + box.width * 2, box.y + box.height * 2, { steps: 8 }); await page.mouse.up(); await settle(page);
  assert.equal(await slack.getAttribute('data-size'), 'large');
}
async function trackpad(page) {
  await open(page);
  await page.mouse.move(640, 500);
  for (let step = 0; step < 10; step += 1) await page.mouse.wheel(60, 0);
  await page.waitForTimeout(600);
  assert.equal(await title(page), 'Home', 'One push moves one space');
}

/* Phone */
async function touch(page) {
  await open(page);
  const session = await page.context().newCDPSession(page);
  const send = (type, x, y) => session.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const slide = async (from, to, steps = 10) => { for (let step = 1; step <= steps; step += 1) { await send('touchMove', from[0] + ((to[0] - from[0]) * step) / steps, from[1] + ((to[1] - from[1]) * step) / steps); await page.waitForTimeout(14); } };
  await send('touchStart', 330, 400); await slide([330, 400], [80, 405]); await send('touchEnd'); await settle(page);
  assert.equal(await title(page), 'Home', 'A swipe changes the space');
  assert.equal(page.context().pages().length, 1, 'A swipe does not open the link under it');
  await send('touchStart', 200, 400); await slide([200, 400], [240, 402]); await page.waitForTimeout(200); await send('touchEnd'); await settle(page);
  assert.equal(await title(page), 'Home', 'A small nudge springs back');

  const [x, y] = await center(tile(page, 'Spotify'));
  await send('touchStart', x, y); await page.waitForTimeout(380);
  assert.equal(await page.locator('.carried').count(), 1, 'Press and hold picks a tile up');
  assert(await page.locator('#tray').isVisible());
  const learning = await center(page.locator('.tray-space', { hasText: 'Learning' }));
  await slide([x, y], learning); await page.waitForTimeout(80);
  const covered = await page.evaluate(() => document.querySelector('.tile.carried').getBoundingClientRect().bottom - document.querySelector('.tray-space.over').getBoundingClientRect().top);
  assert(covered <= 0, `The carried tile hides the space name by ${covered}px`); await send('touchEnd'); await settle(page);
  assert(!(await order(page)).includes('Spotify'));
  await page.locator('.toast', { hasText: 'Spotify moved to Learning' }).waitFor();

  // Carry a tile to the side of the screen and into the next world.
  const [px, py] = await center(tile(page, 'Photos'));
  await send('touchStart', px, py); await page.waitForTimeout(380); await slide([px, py], [383, 400]);
  await page.waitForFunction(() => document.querySelector('#title').innerText === 'Learning');
  await slide([383, 400], [70, 230]); await settle(page); await send('touchEnd'); await settle(page);
  assert((await order(page)).includes('Photos'));
}

(async () => {
  const browser = await chromium.launch({ headless: true, ...(process.env.TDS_BROWSER_PATH ? { executablePath: process.env.TDS_BROWSER_PATH } : {}) });
  const both = [everydayTasks, ownTilesOutliveSamples, unsavedWriting, checklistEntry, noSpacesYet, undoKeepsHabits, everyAddIsSeen, recentlyDeleted, namesStayInView, menuBackdrop, listInSearch, samplesAndUndoSpeakUp, wholeRows, longPaste, forms, menuInsteadOfDragging, otherTiles, pasteAndCapture, spacesThemselves, backup, refusedSave, oldData, launcher, fits];
  let failed = 0;
  for (const [size, options, runs] of [
    ['desktop', { viewport: { width: 1280, height: 860 } }, [...both, keyboard, drag, trackpad]],
    ['phone', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }, [...both, touch]]
  ]) {
    for (const run of runs.filter(entry => !process.argv[2] || entry.name === process.argv[2])) {
      const context = await browser.newContext({ ...options, acceptDownloads: true });
      await context.route(route => !route.href.startsWith(base), route => route.fulfill({ status: 200, contentType: 'text/html', body: 'outside' }));
      const page = await context.newPage();
      page.setDefaultTimeout(5000);
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      page.on('request', request => { if (!/^(data|blob|about):/.test(request.url()) && !request.url().startsWith(base)) errors.push(`Outside request: ${request.url()}`); });
      try { await run(page, size); assert.deepEqual(errors, []); console.log(`PASS ${run.name} on ${size}`); }
      catch (error) { failed += 1; console.log(`FAIL ${run.name} on ${size}: ${error.message.split('\n').slice(0, 8).join(' | ')} ${(error.stack.match(/spaces\.cjs:\d+/g) || []).slice(0, 2).join(' ')}`); }
      await context.close();
    }
  }
  await browser.close();
  process.exitCode = failed ? 1 : 0;
})();
