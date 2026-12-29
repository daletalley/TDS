/* TDS Cookbook in a real browser, on desktop and phone. Exits non-zero on any failure. See README.md for setup. */
const assert = require('node:assert/strict');
const playwright = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = `${process.env.TDS_PREVIEW_URL || 'http://127.0.0.1:4174'}/cookbook/`;
const key = (root, name) => root.locator(`[data-key="${name}"]`);
const open = async (page, hash = '') => { await page.evaluate(next => { location.hash = next; }, hash); await page.waitForTimeout(60); };
const start = async page => { await page.goto(base); await page.locator('h1').waitFor(); };
const overflow = page => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

const makeMore = async (page, times) => { for (; times; times -= 1) await key(page, 'more').click(); };

async function contents(page) {
  await start(page);
  assert.equal(await page.locator('h1').count(), 1);
  assert.equal(await page.locator('.count').count(), 0, 'A first visit has nothing on the shopping list');
  await open(page, '#week');
  assert.equal(await page.locator('.meal').count(), 0, 'and nothing planned');
  await open(page, '#recipe/sample-pasta');
  await key(page, 'plan-it').click();
  await key(page, 'day-0').click();
  await open(page, '');
  assert.equal(await page.locator('h1').innerText(), 'Lemon pantry pasta', 'The cover is what is planned for today');
  assert.match(await key(page, 'recipe-sample-chicken').innerText(), /Dinner, 1 hr total/);
  assert.equal(await page.locator('.entry').count(), 9);
  await key(page, 'search').fill('feta');
  assert.equal(await page.locator('.recipe-list .entry').count(), 2, 'Search looks inside ingredients');
  assert.equal(await page.evaluate(() => document.activeElement.dataset.key), 'search');
  await key(page, 'search').fill('zzz');
  await key(page, 'clear-search').click();
  await key(page, 'section-Dinner').click();
  assert.equal(await page.locator('.entry').count(), 2);
  await key(page, 'recipe-sample-chicken').click();
  await page.locator('h1', { hasText: 'Sheet-pan chicken' }).waitFor();
  await page.goBack();
  await page.locator('h1', { hasText: 'Lemon pantry pasta' }).waitFor();
  await key(page, 'remove-samples').click();
  await key(page, 'first').waitFor();
  await page.getByRole('button', { name: 'Undo' }).click();
  await page.locator('.entry').first().waitFor();
}

async function recipe(page) {
  await start(page);
  await open(page, '#recipe/sample-chicken');
  await makeMore(page, 4);
  assert.match(await page.locator('.ingredients').innerText(), /4 lb bone-in chicken thighs[^]*¼ cup olive oil/);
  assert.match(await page.locator('.makes').innerText(), /Serves 8/);
  await key(page, 'less').click();
  assert.match(await page.locator('.makes').innerText(), /Serves 7/);
  await page.waitForTimeout(150);
  await page.reload();
  assert.match(await page.locator('.makes').innerText(), /Serves 7/, 'The size is remembered');
  for (let left = 3; left; left -= 1) await key(page, 'less').click();
  await key(page, 'units-metric').click();
  assert.match(await page.locator('.ingredients').innerText(), /910 g bone-in chicken/);
  assert.match(await page.locator('.method').innerText(), /220°C[^]*74°C/);
  await page.waitForTimeout(150);
  await page.reload();
  assert.match(await page.locator('.ingredients').innerText(), /910 g/, 'Units are remembered');
  await open(page, '#recipe/sample-pasta');
  await key(page, 'more').click();
  await key(page, 'cook').click();
  await page.locator('.step', { hasText: 'Amounts written in this step are for the original size.' }).waitFor();
}

async function editing(page) {
  await start(page);
  const dialog = page.locator('dialog');
  await key(page, 'new').click();
  await key(page, 'by-hand').click();
  await dialog.getByRole('button', { name: 'Save recipe' }).click();
  for (const name of ['title', 'ingredients', 'steps']) {
    const input = dialog.locator(`[name=${name}]`);
    assert.equal(await input.getAttribute('aria-invalid'), 'true');
    assert(await dialog.locator(`#${await input.getAttribute('aria-describedby')}`).innerText(), `${name} says what is wrong`);
  }
  const [field, foot] = [await dialog.locator('#title-error').boundingBox(), await dialog.locator('.dialog-foot').boundingBox()];
  assert(field.y + field.height <= foot.y, 'The first message is not behind the buttons');
  assert.equal(await page.evaluate(() => document.activeElement.name), 'title');
  await page.keyboard.press('Escape');
  await key(page, 'new').click();
  await key(dialog, 'paste').fill('<b>Test</b> toast\nServes 2\nIngredients\n- 2 slices bread\n- 1/2 tsp butter\nMethod\n1. Toast for 2 minutes.\n2. Butter it.');
  await key(dialog, 'paste-read').click();
  assert.match(await dialog.locator('.found').innerText(), /2 ingredients and 2 steps/);
  assert.equal(await dialog.locator('[name=ingredients]').inputValue(), '2 slices bread\n1/2 tsp butter');
  await page.waitForFunction(() => document.querySelector('.live-cover strong')?.textContent === '<b>Test</b> toast');
  await dialog.getByRole('button', { name: 'Save recipe' }).click();
  await dialog.waitFor({ state: 'detached' });
  await page.waitForFunction(() => document.querySelector('h1')?.textContent === '<b>Test</b> toast');
  await page.reload();
  assert.equal(await page.locator('h1').innerText(), '<b>Test</b> toast', 'Recipe text is never treated as HTML');
  await key(page, 'more-menu').click();
  await key(page, 'edit').click();
  await dialog.locator('[name=title]').fill('x'.repeat(141));
  await dialog.getByText('141 of 140 characters').waitFor();
  await dialog.getByRole('button', { name: 'Save recipe' }).click();
  assert.match(await dialog.locator('#title-error').innerText(), /140/);
  await dialog.locator('[name=title]').fill('Test toast');
  await key(dialog, 'extras').click();
  await dialog.locator('[name=paper]').selectOption('olive');
  await dialog.getByRole('button', { name: 'Save recipe' }).click();
  await page.waitForFunction(() => document.querySelector('h1')?.textContent === 'Test toast');
  await key(page, 'more-menu').click();
  await key(page, 'edit').click();
  await dialog.getByRole('button', { name: 'Delete' }).click();
  await page.getByRole('button', { name: 'Undo' }).click();
  await page.waitForFunction(() => location.hash.startsWith('#recipe/') && document.querySelector('h1')?.textContent === 'Test toast');
  await open(page, '');
  await page.locator('.entry', { hasText: 'Test toast' }).waitFor();
}

/** Cancel keeps what was typed, and a deleted recipe can come back after its message has gone. */
async function nothingLost(page) {
  await start(page);
  const dialog = page.locator('dialog');
  const field = name => dialog.locator(`[name=${name}]`);
  await key(page, 'new').click();
  await key(page, 'by-hand').click();
  await field('title').fill('Half a recipe');
  await field('ingredients').fill('1 egg');
  await dialog.getByRole('button', { name: 'Keep for later' }).click();
  await page.getByText('Your unfinished recipe is kept.').waitFor();
  await page.reload();
  await key(page, 'new').click();
  await dialog.getByText('You started “Half a recipe”').waitFor();
  await key(page, 'finish-draft').click();
  assert.deepEqual([await field('title').inputValue(), await field('ingredients').inputValue()], ['Half a recipe', '1 egg']);
  await key(dialog, 'draft-action').click();
  assert.equal(await field('title').inputValue(), '');
  await key(dialog, 'draft-action').click();
  assert.equal(await field('title').inputValue(), 'Half a recipe', 'Starting again can be undone');
  await field('steps').fill('Boil it.');
  await dialog.getByRole('button', { name: 'Save recipe' }).click();
  await page.locator('.page h1', { hasText: 'Half a recipe' }).waitFor();
  await key(page, 'new').click();
  assert.equal(await key(page, 'finish-draft').count(), 0);
  await key(page, 'by-hand').click();
  assert.equal(await field('title').inputValue(), '', 'A saved recipe leaves no draft');
  await page.keyboard.press('Escape');
  await key(page, 'more-menu').click();
  await key(page, 'edit').click();
  await field('title').fill('Whole recipe');
  await page.waitForTimeout(500);
  await page.reload();
  await key(page, 'more-menu').click();
  await key(page, 'edit').click();
  assert.equal(await field('title').inputValue(), 'Whole recipe', 'Edits survive a reload too');
  await key(dialog, 'draft-action').click();
  await page.keyboard.press('Escape');
  await key(page, 'more-menu').click();
  await key(page, 'edit').click();
  assert.equal(await field('title').inputValue(), 'Half a recipe');
  await dialog.getByRole('button', { name: 'Delete' }).click();
  await page.getByText('Half a recipe deleted.').waitFor();
  await page.reload();
  await key(page, 'deleted').click();
  await page.getByRole('button', { name: 'Put back Half a recipe' }).click();
  await page.locator('.entry', { hasText: 'Half a recipe' }).waitFor();
  assert.equal(await key(page, 'deleted').count(), 0);
}

/** One box takes a dish, a link or a photo. The outside services are played by fixed answers, so this never leaves the machine. */
async function adding(page) {
  const meal = (idMeal, strMeal) => ({ idMeal, strMeal, strArea: 'Italian', strCategory: 'Pasta', strSource: 'https://example.com/r', strInstructions: 'STEP 1\r\nBoil the water.\r\n\r\n2. Stir <b>well</b>.', strIngredient1: 'Garlic', strMeasure1: '2 cloves chopped', strIngredient2: 'Olive Oil', strMeasure2: '1 tblsp ', strIngredient3: 'Salt', strMeasure3: 'To taste', strIngredient4: '' });
  const asked = [];
  await page.route('https://www.themealdb.com/**', route => {
    const words = new URL(route.request().url()).searchParams.get('s');
    if (words === null) return route.fulfill({ status: 404 });
    asked.push(words);
    const meals = words === 'qoxy' ? Array.from({ length: 12 }, (_, at) => meal(String(at), `Lasagne ${at + 1}`)) : words === 'qoxu' ? [meal('40', 'Pork roast')] : null;
    return words === 'broken' ? route.abort() : route.fulfill({ json: { meals }, headers: { 'access-control-allow-origin': '*' } });
  });
  await page.route('https://r.jina.ai/**', route => {
    if (route.request().url().includes('blocked')) return route.fulfill({ status: 451, body: 'no' });
    const data = { '@graph': [{ '@type': ['Recipe'], name: 'Link &amp; soup', recipeYield: ['4', '4 bowls'], prepTime: 'PT1H20M', recipeIngredient: ['1 onion', '2 cups stock'], recipeInstructions: [{ '@type': 'HowToSection', name: 'Soup', itemListElement: [{ text: 'Chop the onion.' }, { text: 'Simmer.' }] }] }] };
    return route.fulfill({ contentType: 'text/html', headers: { 'access-control-allow-origin': '*' }, body: `<html><body><script>window.bad = 1</script><script type="application/ld+json">${JSON.stringify(data)}</script></body></html>` });
  });
  await page.route('https://cdn.jsdelivr.net/**', route => route.fulfill({ contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' }, body: 'export default { createWorker: async () => ({ recognize: async () => ({ data: { text: "Corn bread\\nIngredients\\no 1 cup cornmeal, medium grind if you\\ncan find it\\n2 eggs\\nMethod\\n1. Bake until it is golden all over, for\\n25 minutes." } }), terminate: async () => {} }) };' }));
  await start(page);
  const value = name => page.locator(`.editor [name=${name}]`).inputValue();
  const fresh = async () => { await page.keyboard.press('Escape'); await page.locator('dialog').waitFor({ state: 'detached' }); await key(page, 'new').click(); };

  await key(page, 'new').click();
  // Made-up words, so only TheMealDB answers and the recipe library stays out of it.
  await key(page, 'paste').fill('qoxy');
  assert.equal(await page.locator('.add-row .button').innerText(), 'Find recipe');
  await page.keyboard.press('Enter');
  await page.locator('.found-list li').first().waitFor();
  assert.equal(await page.locator('.found-list li').count(), 8);
  await key(page, 'more-meals').click();
  assert.equal(await page.locator('.found-list li').count(), 12);
  await page.locator('.found-list button').first().click();
  await page.locator('.editor').waitFor();
  assert.equal(await value('ingredients'), '2 cloves garlic, chopped\n1 tbsp olive oil\nsalt, to taste');
  assert.equal(await value('steps'), 'Boil the water.\nStir <b>well</b>.');
  await key(page, 'results').click();
  await page.locator('.found-list li').first().waitFor();
  assert.equal(await key(page, 'finish-draft').count(), 0, 'Looking at a result is not an unfinished recipe');
  await key(page, 'paste').fill('pulled qoxu');
  await key(page, 'paste-read').click();
  await page.getByText('These are close').waitFor();
  assert(asked.includes('qoxu'));
  await key(page, 'paste').fill('zzz');
  await key(page, 'paste-read').click();
  await page.getByText('No recipes found for “zzz”').waitFor();
  await key(page, 'paste').fill('broken');
  await key(page, 'paste-read').click();
  await page.getByText('isn’t answering').waitFor();

  await key(page, 'paste').fill('example.com/blocked');
  await key(page, 'paste-read').click();
  await page.getByText('We couldn’t get the recipe from that site').waitFor();
  await key(page, 'paste').fill('https://example.com/soup?utm_source=x#top');
  assert.equal(await page.locator('.add-row .button').innerText(), 'Get recipe');
  await key(page, 'paste-read').click();
  await page.locator('.editor').waitFor();
  assert.deepEqual([await value('title'), await value('servings'), await value('prepTime'), await value('steps')], ['Link & soup', '4 bowls', '1 hr 20 min', 'Soup: Chop the onion.\nSimmer.']);
  assert.match(await value('notes'), /https:\/\/example\.com\/soup$/);
  assert.equal(await page.evaluate(() => window.bad), undefined, 'A fetched page never runs');
  await page.locator('.editor').getByRole('button', { name: 'Save recipe' }).click();
  await page.locator('.page h1', { hasText: 'Link & soup' }).waitFor();

  await key(page, 'new').click();
  const photo = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  await page.locator('#photo').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: photo });
  await page.locator('.editor').waitFor();
  assert.equal(await value('ingredients'), '1 cup cornmeal, medium grind if you can find it\n2 eggs');
  assert.equal(await value('steps'), 'Bake until it is golden all over, for 25 minutes.');
  await fresh();
  await page.getByText('You started “Corn bread”').waitFor();
  await page.locator('#photo').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: Buffer.from('not a picture') });
  await page.getByText('We couldn’t open that picture').waitFor();
  await key(page, 'type-instead').waitFor(); // Every failure offers the next step as a button.
  await key(page, 'photo-again').waitFor();

  // A saved email is a file like any other, and words with no recipe in them get help, not an empty form.
  const fixtures = `${__dirname}/fixtures/cookbook-import`;
  await page.locator('#photo').setInputFiles(`${fixtures}/email/10-gmail-banana-bread.eml`);
  await page.locator('.editor').waitFor();
  assert.match(await value('title'), /banana bread/i);
  await fresh();
  await key(page, 'paste').fill(require('node:fs').readFileSync(`${fixtures}/email/12-email-recipe-in-attachment.txt`, 'utf8'));
  await key(page, 'paste-read').click();
  await page.getByText('We couldn’t find a recipe in that').waitFor();
  await key(page, 'use-anyway').waitFor();
  // A link inside a sentence, as a text message has it, is still a link.
  await key(page, 'paste').fill('Nancy try this one!! https://example.com/blocked/sour-cream-coffee-cake');
  assert.equal(await page.locator('.add-row .button').innerText(), 'Get recipe');
  await key(page, 'paste-read').click();
  await key(page, 'link-screenshot').waitFor();
  assert.equal(await key(page, 'link-search').innerText(), 'Search for “sour cream coffee cake”');
  await page.keyboard.press('Escape');

  await open(page, '');
  await page.getByPlaceholder('Search recipes').fill('qoxy');
  await key(page, 'search-online').click();
  await page.locator('.found-list li').first().waitFor();
}

/** A first-time tester's own recipes, pasted the way she did it. Every ingredient has to be in reach while cooking. */
const HERS = [
  ['Taco soup', 'taco soup!!\n1.5 lbs hamburger, browned\n1 pkg taco seasoning\n1 pkg ranch dressing mix\n2 - 15 oz cans corn\n1 can rotel\n2-3 c broth\ndump it all in crockpot low 6 hrs\ntop w cheese and fritos'],
  ['NANA\'S BISCUITS', 'NANA\'S BISCUITS\n2 C flour\n1 Tbs baking powder\n1 t salt\n1/3 cup + 1 T Crisco\n¾ c buttermilk\ndash of sugar\nCut Crisco into flour till crumbly. Add milk. Pat out, cut.\n450° for 12 min\nYield: 1 dozen'],
  ['Aunt Dot\'s Molasses Cookies', 'Aunt Dot\'s Molasses Cookies\n\n3/4 c. shortening\n1 c. sugar\n1 egg\n1/4 c. molasses\n2 1/4 c. flour\n2 tsp. soda\n1/2 tsp. cloves\n1 heaping tsp. cinnamon\npinch of salt\nbutter the size of a walnut\n\nCream shortening and sugar. Add egg and molasses, beat well.\nSift dry ingredients and add.\nChill 1 hr. Roll in balls, dip in sugar.\nBake in mod. oven (375) 8-10 min.\nMakes 4 doz.'],
  ['Goulash', 'Hi hon here\'s the goulash you asked for\n1 lb ground beef\n1 onion chopped\n2 cloves garlic\n2 cans diced tomatoes\n1 small can tomato paste\n2 cups water\n1 T paprika\nsalt n pepper\n2 cups elbow macaroni\nBrown the beef with the onion and garlic and drain it. Add everything but the macaroni and simmer 20 min. Throw in the macaroni and cook till soft, about 15 min\nFeeds 6\nLove mom']
];
async function herRecipes(page) {
  await start(page);
  for (const [title, text] of HERS) {
    await key(page, 'new').click();
    await page.evaluate(words => { document.activeElement.dispatchEvent(new ClipboardEvent('paste', { bubbles: true })); document.execCommand('insertText', false, words); }, text);
    await page.locator('.found', { hasText: 'Found' }).waitFor();
    await page.locator('dialog').getByRole('button', { name: 'Save recipe' }).click();
    await page.locator('.page h1', { hasText: title }).waitFor();
  }
  const ids = await page.evaluate(() => window.TDSStorage.get('tds:cookbook:recipes:v1').then(list => list.map(recipe => [recipe.id, recipe.ingredients.length])));
  for (const [id, count] of ids) {
    await open(page, `#cook/${id}`);
    const seen = new Set();
    for (let more = true; more;) {
      for (const text of await page.locator('.pulled li').allInnerTexts()) seen.add(text.replace(/half of the.*/s, '').trim());
      assert(!/Nothing to add/.test(await page.locator('main').innerText()));
      more = await key(page, 'next').innerText() !== 'Finish';
      if (more) await key(page, 'next').click();
    }
    assert(seen.size >= count, `${id} shows ${seen.size} of ${count} ingredients`);
  }
}

/** Messages and the way back to cooking never sit on a timer, and both can be put away. */
async function outOfTheWay(page) {
  await page.clock.install({ time: new Date('2026-12-15T18:00:00') });
  await start(page);
  for (const id of ['sauce', 'soup']) {
    await open(page, `#cook/sample-${id}`);
    for (let left = 4; left && !await page.locator('button.time').count(); left -= 1) await key(page, 'next').click();
    await page.locator('button.time').first().click();
  }
  await open(page, '#shopping');
  await showTimers(page);
  await page.locator('[name=extra]').fill('Paper towels');
  await key(page, 'add-extra').click();
  await page.locator('.toast', { hasText: 'Paper towels added.' }).waitFor();
  const [box, item, toast, dock] = await Promise.all([page.locator('[name=extra]'), page.locator('.by-hand li'), page.locator('.toast'), page.locator('#dock')].map(node => node.boundingBox()));
  assert(item.y - box.y - box.height < 40, 'It shows right under the box');
  assert(toast.y + toast.height <= dock.y, 'The message is clear of the timers');
  await key(page, 'stop-cooking').click();
  await key(page, 'resume').waitFor({ state: 'detached' });
  assert.equal(await page.locator('.timer').count() > 0, true, 'The timers stay');
  await page.getByRole('button', { name: 'Undo' }).click();
  await key(page, 'resume').waitFor();
}

const showTimers = async page => { const more = key(page, 'all-timers'); if (await more.count() && await more.getAttribute('aria-expanded') === 'false') await more.click(); };

async function cooking(page) {
  await page.clock.install({ time: new Date('2026-12-15T18:00:00') });
  await start(page);
  await open(page, '#recipe/sample-chicken');
  await makeMore(page, 4);
  await key(page, 'cook').click();
  const step = page.locator('.step');
  assert.match(await step.innerText(), /Heat the oven/);
  assert.match(await page.locator('.cook-head').innerText(), /Serves 8\s+Step 1 of 5/);
  await page.keyboard.press('ArrowRight');
  assert.match(await step.innerText(), /Toss the potatoes/);
  assert.match(await page.locator('.pulled').innerText(), /3 lb\s+small potatoes, halved\s+2 tbsp\s+olive oil/, 'Exactly half of the doubled oil');
  await page.getByRole('button', { name: '15 minutes: start timer' }).click();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await page.getByRole('button', { name: '30 minutes: start timer' }).click();
  await page.clock.runFor(60000);
  await showTimers(page);
  assert.deepEqual(await page.locator('.timer-name strong').allInnerTexts(), ['Roast potatoes', 'Roast chicken']);
  assert.match((await page.locator('.timer-clock').allInnerTexts()).join(), /^(14:0\d|13:5\d),29:0\d$/);
  await page.waitForTimeout(150);
  await page.reload();
  await step.waitFor();
  assert.match(await step.innerText(), /Add the chicken/, 'Your place survives a reload');
  await showTimers(page);
  assert.equal(await page.locator('.timer').count(), 2, 'So do the timers');
  assert.match(await page.locator('.pulled').innerText(), /2\s+lemons/, 'And the size');
  await page.getByRole('button', { name: 'Pause Roast chicken' }).click();
  const held = await page.locator('.timer.paused .timer-clock').innerText();
  await page.clock.runFor(15 * 60000);
  assert.equal(await page.locator('.timer.done .timer-clock').innerText(), 'Done');
  assert.equal(await page.locator('.timer.paused .timer-clock').innerText(), held);
  await page.waitForTimeout(150);
  await page.reload();
  await page.locator('.timer.done').waitFor();
  assert(await page.getByRole('button', { name: 'Add 1 minute to Roast potatoes' }).isVisible());
  await page.getByRole('button', { name: 'Clear Roast potatoes' }).click();
  await page.getByRole('button', { name: 'Close cooking view' }).click();
  await page.locator('#dock .resume').waitFor();
  assert.equal(await page.locator('#dock .timer').count(), 1, 'Timers follow you out of cook mode');
  await page.evaluate(() => { location.hash = '#recipe/sample-chicken'; });
  for (let left = 4; left; left -= 1) await key(page, 'less').click();
  await page.locator('#dock .timer-name').click();
  assert.match(await page.locator('.cook-head').innerText(), /Serves 8/, 'A timer goes back to the size it was started at');
  await page.getByRole('button', { name: 'Close cooking view' }).click();
  await open(page, '#week');
  await key(page, 'resume').click();
  await key(page, 'next').click();
  await key(page, 'next').click();
  await page.locator('.served-note', { hasText: 'Marked as cooked today.' }).waitFor();
  await page.clock.runFor(10000);
  assert(await key(page, 'served-close').isVisible(), 'The finished dish stays until the cook goes back');
  assert.equal(await page.locator('.toast:popover-open', { hasText: 'cooked' }).count(), 0, 'It says once that it was marked, on the table');
  await key(page, 'served-close').click();
  await page.locator('.cooked', { hasText: 'Cooked once' }).waitFor();
}

async function swiping(page) {
  await start(page);
  await open(page, '#cook/sample-pasta');
  const swipe = (from, to) => page.locator('.step').evaluate((node, [a, b]) => {
    const touch = x => [new Touch({ identifier: 1, target: node, clientX: x, clientY: 300 })];
    node.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, touches: touch(a) }));
    node.dispatchEvent(new TouchEvent('touchmove', { bubbles: true, touches: touch(b) }));
    node.dispatchEvent(new TouchEvent('touchend', { bubbles: true, touches: [] }));
  }, [from, to]);
  await swipe(300, 100);
  assert.match(await page.locator('.step').innerText(), /While it boils/);
  await swipe(100, 130);
  assert.match(await page.locator('.step').innerText(), /While it boils/, 'A nudge does not turn the page');
  await swipe(100, 300);
  assert.match(await page.locator('.step').innerText(), /Boil the spaghetti/);
}

async function shoppingAndWeek(page) {
  await start(page);
  await open(page, '#shopping');
  await page.getByText('Your list is empty').waitFor();
  await open(page, '#week');
  assert.equal(await page.locator('.days > li').count(), 7);
  const day = await page.locator('.days > li[aria-current] .add-meal').getAttribute('data-key');
  await key(page, day).click();
  await key(page, 'pick-sample-salad').click();
  await page.locator('.today .meal', { hasText: 'Cucumber' }).waitFor();
  await page.getByRole('button', { name: 'Remove Cucumber and tomato salad' }).click();
  await page.locator('.today .meal', { hasText: 'Cucumber' }).waitFor({ state: 'detached' });
  for (const id of ['sample-pasta', 'sample-chicken', 'sample-soup']) { await open(page, `#recipe/${id}`); await key(page, 'shop').click(); await page.waitForTimeout(60); }
  await open(page, '#shopping');
  const row = name => page.locator('.to-buy li', { hasText: name });
  assert.match(await row('olive oil').innerText(), /6 tbsp/, '3 + 2 + 1 tablespoons');
  assert.match(await row('lemons').innerText(), /3/);
  await row('lemons').locator('input').check();
  await page.locator('[name=extra]').fill('Coffee');
  await key(page, 'add-extra').click();
  await row('Coffee').waitFor();
  await page.reload();
  assert(await row('lemons').locator('input').isChecked(), 'Checked items survive a reload');
  assert(await row('Coffee').isVisible());
  await row('olive oil').locator('input').check();
  await open(page, '#recipe/sample-salad');
  await key(page, 'shop').click();
  await open(page, '#shopping');
  assert(!await row('olive oil').locator('input').isChecked());
  assert.match(await row('olive oil').innerText(), /You need .+ more/);
}

/** Crowded steps: every ingredient stays in reach, however many timers are running. */
async function crowdedSteps(page, size) {
  await page.clock.install({ time: new Date('2026-12-15T18:00:00') });
  await start(page);
  for (const id of ['sauce', 'chicken', 'soup', 'tart']) {
    await open(page, `#cook/sample-${id}`);
    for (let more = true; more;) {
      const time = page.locator('button.time').first();
      if (await time.count()) await time.click();
      more = await key(page, 'next').innerText() !== 'Finish';
      if (more) await key(page, 'next').click();
    }
  }
  assert.equal(await page.locator('.timer').count() <= (size === 'phone' ? 1 : 3), true);
  assert.match(await key(page, 'all-timers').innerText(), /\d more/);
  await open(page, '#cook/sample-tart');
  for (let index = 0; index < 5; index += 1) await key(page, 'back').click({ timeout: 300 }).catch(() => {});
  for (let more = true; more;) {
    const hidden = await page.evaluate(() => {
      const foot = (document.querySelector('.timer-strip') ?? document.querySelector('.cook-foot')).getBoundingClientRect().top;
      return [...document.querySelectorAll('.pulled li')].some(item => item.getBoundingClientRect().bottom > foot + 1);
    });
    if (hidden) assert(await key(page, 'scroll-on').isVisible(), 'More to scroll is pointed out');
    more = await key(page, 'next').innerText() !== 'Finish';
    if (more) await key(page, 'next').click();
  }
}

async function backup(page) {
  await start(page);
  await page.evaluate(() => Promise.all([['plan', Object.fromEntries([0, 1, 2].map(day => { const date = new Date(); date.setDate(date.getDate() + day); return [`${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`, ['sample-pasta']]; }))], ['shopping', { recipes: ['pasta', 'chicken', 'soup'].map(id => ({ recipeId: `sample-${id}`, factor: 1 })), extras: [], checked: [] }]].map(([name, value]) => window.TDSStorage.set(`tds:cookbook:${name}:v1`, value))));
  await page.reload();
  await open(page, '#week');
  await page.getByRole('button', { name: 'Backup and restore' }).click();
  const [file] = await Promise.all([page.waitForEvent('download'), key(page, 'backup-download').click()]);
  const path = await file.path();
  const saved = JSON.parse(require('node:fs').readFileSync(path, 'utf8'));
  assert.deepEqual([saved.recipes.length, Object.keys(saved.plan).length > 0, saved.shopping.recipes.length], [9, true, 3]);
  await page.evaluate(() => Promise.all([['recipes', []], ['plan', {}], ['shopping', { recipes: [], extras: [], checked: [] }]].map(([name, value]) => window.TDSStorage.set(`tds:cookbook:${name}:v1`, value))));
  const restore = async contentsOf => {
    await page.reload();
    await page.getByRole('button', { name: 'Backup and restore' }).click();
    await key(page, 'backup-file').setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(contentsOf)) });
    await key(page, 'restore').click();
    await page.locator('dialog').waitFor({ state: 'detached' });
  };
  await restore(saved);
  await page.locator('.meal').first().waitFor();
  await open(page, '#shopping');
  assert.equal(await page.locator('.sources li').count(), 3);
  await restore([{ title: 'From an old backup', ingredients: ['1 egg'], steps: ['Boil it.'] }]);
  await open(page, '');
  assert.equal(await page.locator('.entry').count(), 10, 'A bare list of recipes still restores');
}

/** The first recipe has a picture at every width. */
async function leadPicture(page) {
  await start(page);
  for (const width of [390, 600, 700, 800, 899, 900, 960, 1024, 1280]) {
    await page.setViewportSize({ width, height: 860 });
    const box = await page.locator('.lead .picture').boundingBox();
    assert(box.height > box.width * .5, `The lead picture is ${Math.round(box.height)}px high at ${width}`);
  }
}

/** The four things a newcomer comes to do, using only words they can see, in three clicks or fewer. */
async function firstVisit(page) {
  let clicks = 0;
  const tap = async words => { await page.locator('main a:visible, main button:visible, header a:visible, header button:visible, dialog button:visible', { hasText: new RegExp(words) }).last().click(); clicks += 1; };
  const task = async (name, run) => { await page.goto(base); await page.reload(); await page.locator('h1').waitFor(); clicks = 0; await run(); assert(clicks <= 3, `${name} took ${clicks} clicks`); };
  await task('Start cooking', async () => {
    await tap('Plum tart');
    await tap('Start cooking');
    await page.getByText('Step 1 of').first().waitFor();
  });
  await task('Put a recipe on the shopping list', async () => {
    await tap('Plum tart');
    await tap('Add to list');
    await tap('Shopping list');
    await page.locator('.aisles li', { hasText: 'plums' }).waitFor();
  });
  await task('Paste a recipe', async () => {
    await tap('Add recipe');
    await page.getByText('What do you want to make?').waitFor();
    await page.evaluate(text => { // The box is already focused, so this is just the paste itself.
      document.activeElement.dispatchEvent(new ClipboardEvent('paste', { bubbles: true }));
      document.execCommand('insertText', false, text);
    }, 'Corn bread\nServes 8\n1 cup cornmeal\n2 eggs\nMethod\nHeat the oven to 400°F.\nBake for 25 minutes.');
    await page.getByText('Found 2 ingredients and 2 steps.').waitFor();
    assert(!await key(page, 'paste-read').count(), 'Nothing more to press after a paste');
    await tap('Save recipe');
    await page.locator('h1', { hasText: 'Corn bread' }).waitFor();
  });
  await task('Find a saved recipe', async () => {
    await page.getByPlaceholder('Search recipes').click();
    clicks += 1;
    await page.keyboard.type('corn');
    await tap('Corn bread');
    await page.locator('.page h1', { hasText: 'Corn bread' }).waitFor();
  });
}

/** Data saved by the first version: random ids, no new fields, a bare list. It must load, and never be replaced by samples. */
async function oldData(page) {
  await start(page);
  const old = [{ id: 'recipe_1', title: 'Grandma’s soup', category: 'Soups', servings: '4', prepTime: '', cookTime: '1 hour', tags: ['old'], ingredients: ['1 onion', 'A little love'], steps: ['Simmer for 1 hour.'], notes: 'Hers.', createdAt: '2025-01-01', updatedAt: '2025-01-01' }];
  await page.evaluate(value => window.TDSStorage.set('tds:cookbook:recipes:v1', value), old);
  await page.reload();
  await page.locator('.entry').waitFor();
  assert.equal(await page.locator('h1').innerText(), 'Grandma’s soup');
  await open(page, '#recipe/recipe_1');
  assert.match(await page.locator('.page').innerText(), /A little love[^]*Hers\./);
  assert.deepEqual(await page.evaluate(() => window.TDSStorage.get('tds:cookbook:recipes:v1')), old, 'Loading does not rewrite it');
  await open(page, '#shopping');
  await page.getByText('Your list is empty').waitFor();
}

async function refusedSave(page) {
  await start(page);
  await page.evaluate(() => { window.TDSStorage.set = async () => { throw new Error('blocked'); }; });
  await key(page, 'new').click();
  await key(page, 'by-hand').click();
  const dialog = page.locator('dialog');
  for (const [name, value] of [['title', 'Keep me'], ['ingredients', '1 egg'], ['steps', 'Boil it.']]) await dialog.locator(`[name=${name}]`).fill(value);
  await dialog.getByRole('button', { name: 'Save recipe' }).click();
  await page.locator('.toast').waitFor();
  assert.equal(await dialog.locator('[name=title]').inputValue(), 'Keep me');
  await page.keyboard.press('Escape');
  await open(page, '#cook/sample-pasta');
  await page.locator('.step .time').click();
  assert.equal(await page.locator('.timer').count(), 1, 'Timers still run when nothing can be saved');
}

const long = { id: 'long', title: 'Slow-braised short ribs with an extraordinarily long and supercalifragilistic title', servings: 'a big pot', cookTime: '3 hours', tags: [], ingredients: Array.from({ length: 22 }, (_, index) => `${index + 1} tbsp ingredientwithaverylongunbrokenname${index}`), steps: Array.from({ length: 18 }, (_, index) => `Step text ${index} that runs on, simmering for ${index + 1} minutes while you wait. `.repeat(1 + index % 4)), createdAt: '2026-01-01', updatedAt: '2026-01-01' };
async function layout(page, size) {
  await start(page);
  await page.evaluate(async recipe => window.TDSStorage.set('tds:cookbook:recipes:v1', [...await fetch('starter.js').then(() => import('./starter.js')).then(module => module.samples()), recipe]), long);
  for (const width of size === 'desktop' ? [768, 1024, 1280, 1440] : [320, 390]) {
    await page.setViewportSize({ width, height: 844 });
    for (const hash of ['', '#recipe/sample-chicken', '#recipe/long', '#cook/sample-chicken', '#cook/long', '#week', '#shopping']) {
      await page.goto(`${base}${hash}`);
      await page.reload();
      await page.locator('h1').waitFor();
      assert(await overflow(page) <= 1, `${hash || 'contents'} overflows at ${width}`);
      if (size === 'phone') {
        const small = await page.locator('main button:visible, main a:visible, header button:visible, header a:visible').evaluateAll(nodes => nodes.filter(node => { const box = node.getBoundingClientRect(); return !node.matches('.time, .link, h1 a, .sources div > a') && box.width && (box.height < 43.5 || box.width < 43.5); }).map(node => node.textContent || node.ariaLabel));
        assert.deepEqual(small, [], `Touch targets on ${hash || 'contents'} at ${width}`);
      }
      if (width === 768) {
        await page.evaluate(() => { const sizes = [...document.querySelectorAll('body, body *')].map(node => [node, parseFloat(getComputedStyle(node).fontSize)]); sizes.forEach(([node, value]) => { node.style.fontSize = `${value * 2}px`; }); });
        assert(await overflow(page) <= 1, `${hash || 'contents'} overflows with 200% text`);
      }
    }
  }
}

(async () => {
  const browser = await playwright[process.env.TDS_BROWSER || 'chromium'].launch({ headless: true, ...(process.env.TDS_BROWSER_PATH ? { executablePath: process.env.TDS_BROWSER_PATH } : {}) });
  let failed = 0;
  for (const [size, viewport] of [['desktop', { width: 1280, height: 860 }], ['phone', { width: 390, height: 844 }]]) {
    for (const run of [contents, recipe, editing, adding, nothingLost, herRecipes, cooking, outOfTheWay, swiping, shoppingAndWeek, crowdedSteps, backup, leadPicture, firstVisit, oldData, refusedSave, layout]) {
      const context = await browser.newContext({ viewport, hasTouch: true, reducedMotion: run === contents ? 'no-preference' : 'reduce' });
      const page = await context.newPage();
      page.setDefaultTimeout(6000);
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      page.on('request', request => { if (!request.url().startsWith(new URL(base).origin) && !/^(blob|data):/.test(request.url()) && !(run === adding && /^https:\/\/(www\.themealdb\.com|r\.jina\.ai|cdn\.jsdelivr\.net)\//.test(request.url()))) errors.push(`Outside request: ${request.url()}`); });
      try { await run(page, size); assert.deepEqual(errors, []); console.log(`PASS ${run.name} on ${size}`); }
      catch (error) { failed++; console.log(`FAIL ${run.name} on ${size}: ${error.message.split('\n').slice(0, 12).join(' | ')} ${(error.stack.match(/cookbook\.cjs:\d+/g) || []).join(' ')} ${errors.join('; ')}`); }
      await context.close();
    }
  }
  await browser.close();
  process.exitCode = failed ? 1 : 0;
})();
