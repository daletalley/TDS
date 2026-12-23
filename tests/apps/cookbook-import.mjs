/* TDS Cookbook: every way a recipe comes in, read without a browser. Run with: node --test tests/apps/cookbook-import.mjs
   The fixtures are recipes as people really send them: forwarded and quoted emails, a saved .eml, text messages,
   Facebook and Instagram captions, and files (Word, RTF, Paprika exports, an old .doc). Links, PDFs and photos need a
   browser (DOMParser, canvas, the OCR reader) and are covered by the browser checks. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isRecipe, readRecipe, sentences } from '../../cookbook/importer.js';
import { fromEml, fromEmail, htmlText, splitRecipes } from '../../cookbook/email.js';
import { linkIn } from '../../cookbook/online.js';
import { SEARCH_UI, tidy, unwrap } from '../../cookbook/photo.js';
import { fromDocx, fromRtf, readFile, readFiles, unzip } from '../../cookbook/files.js';

const fixture = name => readFileSync(new URL(`./fixtures/cookbook-import/${name}`, import.meta.url), 'utf8');
const bytes = name => readFileSync(new URL(`./fixtures/cookbook-import/${name}`, import.meta.url));
const fileOf = (name, type = '') => new File([bytes(name)], name.split('/').pop(), { type });
const lines = text => text.split('\n').filter(Boolean);
/** Nothing from the email or the post around a recipe may end up in the parts a cook follows. */
const clean = (recipe, junk) => {
  for (const field of ['title', 'ingredients', 'steps']) for (const word of junk) assert.ok(!recipe[field].includes(word), `${field} has “${word}”: ${recipe[field]}`);
};
const MAIL_JUNK = ['From:', 'Subject:', 'Sent from', 'wrote:', 'Forwarded', '> ', '@', 'CONFIDENTIAL'];

test('forwarded, replied and quoted emails come out as the recipe alone', () => {
  const cases = [
    ['email/01-gmail-forward-pie.txt', /^Mom's Pumpkin Pie$/, 9, 5, 'Love you'],
    ['email/02-outlook-fw-casserole.txt', /^Green Bean Casserole$/, 5, 4, 'Blessings'],
    ['email/03-quoted-reply-aunt-jo.txt', /^Sour Cream Coffee Cake$/, 12, 5, 'Love, Aunt Jo'],
    ['email/04-yahoo-forward-meatloaf.txt', /^Meatloaf$/, 10, 4, ''],
    ['email/05-iphone-forward-nbsp.txt', /^Snickerdoodles$/, 9, 5, 'Here ya go'],
    ['email/06-html-email-odd-breaks.txt', /^Chicken and Dumplings$/, 10, 3, 'Talk soon'],
    ['email/07-tsv-table-chili.txt', /Chili$/, 9, 3, ''],
    ['email/09-quoted-prose-potato-soup.txt', /^Potato soup$/i, 8, 6, 'Love you, Jo'],
    ['email/10-gmail-banana-bread.eml', /^Banana Bread$/, 8, 4, ''],
    ['email/11-outlook-saved-as-text.txt', /^Apple Crisp$/, 7, 3, ''],
    ['email/email-forwarded.txt', /^Chicken Divan$/, 8, 5, 'Love you, Jo'],
    ['email/email-chatty.txt', /^Banana pudding$/i, 6, 4, ''],
    ['email/email-mail-app.txt', /Cornbread Dressing$/, 10, 5, '']
  ];
  for (const [name, title, ingredients, steps, note] of cases) {
    const recipe = readRecipe(fixture(name));
    assert.match(recipe.title, title, name);
    assert.equal(recipe.found.ingredients, ingredients, `${name} ingredients: ${recipe.ingredients}`);
    assert.equal(recipe.found.steps, steps, `${name} steps: ${recipe.steps}`);
    clean(recipe, [...MAIL_JUNK, '•', '\t', '\u00a0']);
    if (note) assert.ok(recipe.notes.includes(note), `${name} keeps “${note}” as a note: ${recipe.notes}`);
  }
});

test('the details an email adds are decoded: quoted-printable, encoded subjects, tables and a split ingredient', () => {
  const eml = fromEml(fixture('email/10-gmail-banana-bread.eml'));
  assert.match(eml.subject, /Banana bread/i);
  assert.ok(eml.body.includes('350°F'), 'quoted-printable =C2=B0 is a degree sign');
  assert.equal(fromEml('Just a recipe\n2 eggs'), null, 'plain text is not an email');
  const chili = lines(readRecipe(fixture('email/07-tsv-table-chili.txt')).ingredients);
  assert.ok(chili.includes('2 lbs ground beef, 80/20 is best'), 'a spreadsheet row reads as one ingredient');
  assert.ok(!chili.some(line => /^amount/i.test(line)), 'the table’s header row is dropped');
  const dumplings = readRecipe(fixture('email/06-html-email-odd-breaks.txt'));
  assert.ok(lines(dumplings.ingredients).includes('1 whole chicken (about 3 1/2 lbs)'), 'an ingredient wrapped over two lines is joined');
  assert.equal(htmlText('<div><b>Crust</b><br>2 cups flour<br></div>').split('\n')[0], 'Crust:', 'a bold name alone on its line names a group');
  assert.deepEqual(fromEmail('2 eggs\n1 cup milk').email, false, 'a plain recipe is left alone');
});

test('two recipes in one email: the second waits in `more`, ready for the form', () => {
  const recipe = readRecipe(fixture('email/08-two-recipes-one-email.txt'));
  assert.equal(recipe.title, 'Peanut Butter Blossoms', 'a title in capitals is calmed down');
  assert.equal(recipe.found.ingredients, 11);
  assert.equal(recipe.more.length, 1);
  assert.equal(recipe.more[0].title, 'Russian Tea Cakes');
  assert.ok(recipe.more[0].found.ingredients >= 5 && recipe.more[0].found.steps >= 3);
  assert.equal(splitRecipes('Story about Grandma.\nIt was a good day.\nCorn Pudding\n1 can corn\n2 eggs\nMix it.').length, 1, 'a story above one recipe is not a recipe of its own');
});

test('an email whose recipe is an attached picture finds nothing to read', () => {
  const recipe = readRecipe(fixture('email/12-email-recipe-in-attachment.txt'));
  assert.equal(recipe.found.ingredients + recipe.found.steps, 0);
});

test('text messages and social posts: run-on lines, emoji, check marks, hashtags and calls to share', () => {
  const cases = [
    ['01-text-runon.txt', /^$/, 3, 2, []],
    ['02-text-runon-cake.txt', /dump cake/i, 4, 4, []],
    ['03-facebook-caption.txt', /^lemon bars$/i, 8, 4, ['#', '👉', 'SAVE THIS', 'kids beg']],
    ['04-instagram-checkmarks.txt', /garlic butter chicken/i, 6, 4, ['#', '✔', '1️⃣', 'Follow @']],
    ['05-checkbox-ranges.txt', /^Easy Beef Stew$/, 7, 3, ['▢']],
    ['06-numbered-no-headers.txt', /Snickerdoodles/, 8, 5, []],
    ['07-church-allcaps.txt', /sweet potato casserole/i, 10, 4, []],
    ['08-subsections-pie.txt', /^Chocolate Cream Pie$/, 11, 5, []],
    ['09-life-story.txt', /^Aunt Ruth's Corn Pudding$/i, 6, 3, ['Thanksgiving', 'Last fall']],
    ['10-text-with-tips.txt', /^Meatloaf$/i, 7, 4, ['Tip -', 'freeze']],
    ['11-fb-bullets-dashes.txt', /^crockpot mac & cheese$/i, 7, 3, ['#', 'SHARE', 'YUM', '🧀', 'Shared from']]
  ];
  for (const [name, title, ingredients, steps, junk] of cases) {
    const recipe = readRecipe(fixture(`posts/${name}`));
    assert.match(recipe.title, title, name);
    assert.equal(recipe.found.ingredients, ingredients, `${name} ingredients: ${recipe.ingredients}`);
    assert.equal(recipe.found.steps, steps, `${name} steps: ${recipe.steps}`);
    clean(recipe, junk);
  }
  assert.ok(!lines(readRecipe(fixture('posts/07-church-allcaps.txt')).steps).includes('DISH.'), '“2 QT. DISH.” stays in one step');
  assert.ok(readRecipe(fixture('posts/10-text-with-tips.txt')).notes.includes('freeze the leftovers'), 'tips after the method are notes, not steps');
});

test('a one-line recipe counts as a recipe; a dish name is still a search', () => {
  assert.ok(isRecipe('1 cup sugar 2 eggs stick of butter mix it all bake 350 for 30 min'));
  for (const words of ['chicken pot pie', '3 bean chili', '7 layer dip', '30 minute meals', '2 eggs and toast', '24 hour slaw', 'banana bread']) assert.ok(!isRecipe(words), words);
  assert.deepEqual(sentences('PUT IN GREASED 2 QT. DISH. BAKE AT 350.'), ['PUT IN GREASED 2 QT. DISH.', 'BAKE AT 350.']);
});

test('screenshot and card shapes: the dish name under a site name, facts on one line, groups with no colon', () => {
  const card = readRecipe('Taste of Home\nCheesy Hashbrown Casserole\nPrep: 10 min Bake: 45 min Serves 10\nIngredients\n1 bag (30 oz) frozen hash browns\n2 cups shredded cheddar\nDirections\nMix it all.\nBake until bubbly.');
  assert.equal(card.title, 'Cheesy Hashbrown Casserole');
  assert.deepEqual([card.prepTime, card.cookTime, card.servings], ['10 min', '45 min', '10 servings']);
  const blog = readRecipe('Chicken and Dumplings\nServes 6 · Prep 20 min · Cook 1 hr\n2 cups flour\n1 chicken\nCook 30 minutes.\nBake 20 minutes more.');
  assert.deepEqual([blog.servings, blog.prepTime, blog.cookTime], ['6 servings', '20 min', '1 hr']);
  assert.ok(lines(blog.steps).includes('Cook 30 minutes.'), 'a step that starts with Cook stays a step');
  assert.equal(readRecipe('Pot roast\nPrep Time 10 minutes\n1 roast\n2 carrots\nCook it slowly all day long.').prepTime, '10 minutes', 'no colon after Prep Time');
  assert.equal(readRecipe('Dumplings\nServes 6. Enjoy y’all!\n2 cups flour\n1 cup milk\nMix and drop in the broth.').servings, '6 servings');
  const pie = readRecipe('Lemon Bars\nCrust\n2 cups flour\n1 cup butter\nFilling\n4 eggs\n2 cups sugar\nBake the crust. Pour on the filling and bake again.');
  assert.deepEqual(lines(pie.ingredients), ['Crust:', '2 cups flour', '1 cup butter', 'Filling:', '4 eggs', '2 cups sugar']);
  const pudding = readRecipe('Here’s the banana pudding you asked for\nOk so you need a box of vanilla wafers, 3 cups cold milk and 4 bananas. Whisk the milk for 2 minutes. Layer it all in a dish. Chill 4 hours.');
  assert.ok(lines(pudding.ingredients).includes('a box of vanilla wafers'), 'a box of something is an ingredient');
  assert.ok(!pudding.steps.includes('you need'), 'the shopping sentence is not a step');
});

test('a link inside a message, behind Google or Facebook, or with tracking, is the recipe’s own address', () => {
  assert.equal(linkIn('Nancy look at this one!! https://www.tasteofhome.com/recipes/chicken-pot-pie/ 😋 we had it Sunday, so good. Love, Linda'), 'https://www.tasteofhome.com/recipes/chicken-pot-pie/');
  assert.equal(linkIn('try this one https://bit.ly/3Kx9pQz'), 'https://bit.ly/3Kx9pQz');
  assert.equal(linkIn('You HAVE to try this!! https://www.allrecipes.com/recipe/20144/banana-banana-bread/).'), 'https://www.allrecipes.com/recipe/20144/banana-banana-bread/');
  assert.equal(linkIn('https://www.google.com/url?sa=t&url=https%3A%2F%2Fwww.simplyrecipes.com%2Frecipes%2Fguacamole%2F&usg=x'), 'https://www.simplyrecipes.com/recipes/guacamole/');
  assert.equal(linkIn('https://www.google.com/amp/s/www.delish.com/cooking/recipe-ideas/a1/chili/%3famp'), 'https://www.delish.com/cooking/recipe-ideas/a1/chili/');
  assert.equal(linkIn('https://l.facebook.com/l.php?u=https%3A%2F%2Fexample.com%2Fpie%3Ffbclid%3D1&h=x'), 'https://example.com/pie');
  assert.equal(linkIn('https://nam12.safelinks.protection.outlook.com/?url=https%3A%2F%2Fexample.com%2Fsoup&data=1'), 'https://example.com/soup');
  assert.equal(linkIn('https://www.bonappetit.com/recipe/cookies?srsltid=AfmB&mbid=social_twitter&utm_brand=ba#top'), 'https://www.bonappetit.com/recipe/cookies');
  assert.equal(linkIn('Banana bread\n2 bananas\n1 cup flour\n1 egg\nMix and bake.\nFrom https://example.com/banana'), '', 'a recipe that names its source is still the recipe');
});

test('words read from a photo are tidied: amounts, units and the screen around them', () => {
  assert.equal(tidy('11/2 cups flour'), '1 1/2 cups flour');
  assert.equal(tidy('3 Ibs potatoes'), '3 lbs potatoes');
  assert.equal(tidy('1tbsp butter'), '1 tbsp butter');
  assert.equal(tidy('1bag frozen hash browns'), '1 bag frozen hash browns');
  assert.equal(tidy('Tegg'), '1 egg');
  assert.equal(tidy('1 egy'), '1 egg');
  assert.equal(tidy('Serves 6 + Prep 20 min - Cook 1 hr'), 'Serves 6 · Prep 20 min · Cook 1 hr');
  assert.equal(unwrap('Heat the oven to 350 and line a muffin tin\n\nwith paper cups.\nServings:\n12 muffins'), 'Heat the oven to 350 and line a muffin tin with paper cups.\nServings: 12 muffins');
});

test('files: Word, RTF, text, a saved email, Paprika exports, and a kind no to old Word', async () => {
  const zip = bytes('files/F04-Grandma Jo Pot Roast.docx');
  const parts = await unzip(zip.buffer.slice(zip.byteOffset, zip.byteOffset + zip.byteLength));
  const docx = fromDocx(new TextDecoder().decode(parts.get('word/document.xml')));
  assert.ok(docx.includes('3 lb chuck roast'), 'a table row becomes one line');
  assert.match(docx, /^1\. Heat oven/m, 'Word’s automatic numbers come back');
  const rtf = fromRtf(fixture('files/F05-Pecan Pie.rtf'));
  assert.ok(rtf.includes('½ cup sugar') && !rtf.includes('\\'), 'RTF codes are gone and \\\'bd is ½');

  const cases = [
    ['files/F01-coffee-cake.txt', 'text/plain', /Coffee Cake$/, 11, 4],
    ['files/F04-Grandma Jo Pot Roast.docx', '', /^Grandma Jo's Pot Roast$/, 8, 5],
    ['files/F05-Pecan Pie.rtf', 'text/rtf', /^Southern Pecan Pie$/, 7, 5],
    ['files/F08-Fwd Lemon Bars.eml', 'message/rfc822', /^Lemon Bars$/, 7, 3],
    ['files/F10-Chicken and Dumplings.paprikarecipe', '', /^Chicken and Dumplings$/, 11, 4]
  ];
  for (const [name, type, title, ingredients, steps] of cases) {
    const { recipe } = await readFile(fileOf(name, type));
    assert.match(recipe.title, title, name);
    assert.equal(recipe.found.ingredients, ingredients, `${name}: ${recipe.ingredients}`);
    assert.equal(recipe.found.steps, steps, `${name}: ${recipe.steps}`);
  }
  const lemon = (await readFile(fileOf('files/F08-Fwd Lemon Bars.eml'))).recipe;
  assert.deepEqual(lines(lemon.ingredients).filter(line => line.endsWith(':')), ['Crust:', 'Filling:'], 'the bold group names in the email become groups');
  const paprika = (await readFile(fileOf('files/F10-Chicken and Dumplings.paprikarecipe'))).recipe;
  assert.deepEqual([paprika.servings, paprika.prepTime, paprika.cookTime], ['6 servings', '20 mins', '1 hr']);
  const both = await readFiles([fileOf('files/F10b-My Recipes.paprikarecipes')]);
  assert.deepEqual([both.title, both.more.map(recipe => recipe.title)], ['Chicken and Dumplings', ['Deviled Eggs']], 'a bulk export brings every recipe');
  await assert.rejects(readFile(fileOf('files/F12-Fudge (old Word).doc')), error => error.reason === 'kind');
  await assert.rejects(readFiles([new File(['Dear Nancy,\nSee you Sunday!'], 'note.txt', { type: 'text/plain' })]), error => error.reason === 'empty');
  const untitled = await readFiles([new File(['2 cups flour\n1 cup sugar\nMix and bake for 20 minutes.'], 'Grandma’s Shortbread.txt')]);
  assert.equal(untitled.title, 'Grandma’s Shortbread', 'the file’s name is the title when the words give none');
});

test('an emailed picture of a recipe card goes to the photo reader', async () => {
  const picture = Buffer.alloc(600, 7).toString('base64');
  const eml = `MIME-Version: 1.0\r\nSubject: Snickerdoodles\r\nContent-Type: multipart/mixed; boundary="b1"\r\n\r\n--b1\r\nContent-Type: text/plain\r\n\r\nSent from my iPhone\r\n--b1\r\nContent-Type: image/jpeg; name="IMG_4471.jpeg"\r\nContent-Disposition: attachment; filename="IMG_4471.jpeg"\r\nContent-Transfer-Encoding: base64\r\n\r\n${picture}\r\n--b1--\r\n`;
  const got = await readFile(new File([eml], 'Snickerdoodles.eml', { type: 'message/rfc822' }));
  assert.equal(got.pictures?.length, 1);
  assert.equal(got.pictures[0].type, 'image/jpeg');
  assert.equal(got.pictures[0].size, 600);
});

test('a recipe with no name is named from its first foods, so it can be saved at once', async () => {
  const { nameFrom } = await import('../../cookbook/importer.js');
  assert.equal(nameFrom('1 cup sugar\n2 eggs\nstick of butter'), 'Sugar, eggs and butter');
  assert.equal(nameFrom('1 tsp salt\n3 ripe bananas, mashed\n1/2 cup (1 stick) butter\n2 cups flour'), 'Ripe bananas, butter and flour');
  assert.equal(nameFrom(''), '');
});

test('a designed card’s little script line gives way to the name in capitals under it', async () => {
  const { readRecipe: read } = await import('../../cookbook/importer.js');
  const card = read('the best ever\nPEANUT BUTTER\nCOOKIES\nONLY 3 INGREDIENTS!\nINGREDIENTS\n1 cup peanut butter\n1 cup sugar\n1 egg\nDIRECTIONS\n1. Heat oven to 350°F.\n2. Mix everything until smooth.');
  assert.equal(card.title, 'Peanut Butter Cookies');
  assert.match(card.notes, /the best ever/i);
  const church = read('SWEET POTATO CASSEROLE\nMARY JONES\n3 CUPS MASHED SWEET POTATOES\n1 CUP SUGAR\nMIX AND BAKE AT 350 FOR 30 MINUTES.');
  assert.equal(church.title, 'Sweet Potato Casserole');
});

test('a screenshot of an AI answer: Google AI Overview, ChatGPT and the like', () => {
  const google = readRecipe('Here is a classic 10-step Garlic Butter Chicken & Rice Skillet recipe—a simple, hearty one-pan dinner since no specific dish was requested.\nIngredients\n- 1½ lbs chicken breasts\n- ½ tsp black pepper\nInstructions');
  assert.equal(google.title, 'Garlic Butter Chicken & Rice Skillet');
  assert.equal(google.ingredients, '1½ lbs chicken breasts\n½ tsp black pepper');
  assert.equal(google.steps, '');
  const chat = readRecipe("easy pancakes recipe pls\nSure! Here's a simple Fluffy Buttermilk Pancakes recipe you can make in 20 minutes.\nIngredients\n2 cups flour\nInstructions\n1. Whisk the flour.");
  assert.equal(chat.title, 'Fluffy Buttermilk Pancakes');
  // The second screenshot of a recipe starts at its heading.
  const steps = readRecipe('Instructions\n1. Season the chicken: toss it with salt.\n2. Sear the chicken in butter.');
  assert.equal(steps.steps, 'Season the chicken: toss it with salt.\nSear the chicken in butter.');
  for (const line of ['AlMode All Shortvideos Videos Images Forums', '4 Al Overview', '+ Ask anything', 'AI responses may include mistakes. Learn more', 'ChatGPT can make mistakes. Check important info.', 'Message ChatGPT'])
    assert.ok(SEARCH_UI.test(line), line);
  for (const line of ['All-purpose flour', 'Show the dough who is boss', 'Images of the cake'])
    assert.ok(!SEARCH_UI.test(line), line);
  assert.equal(tidy('e 1% lbs chicken'), 'e 1½ lbs chicken');
  assert.equal(tidy('50% off'), '50% off');
});
