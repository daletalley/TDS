/* TDS Cookbook: the rules, without a browser. Run with: node --test tests/apps/cookbook-domain.mjs */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as cookbook from '../../cookbook/domain.js';
import { convertStep, isUnscaled, nativeSystem, parseLine, scaleLine, splitLine } from '../../cookbook/measure.js';
import { ingredientName } from '../../cookbook/food.js';
import { mergeBackup, packBackup, readBackup } from '../../cookbook/backup.js';
import { ingredientDrawing } from '../../cookbook/art/ingredients.js';
import { clock, ingredientsByStep, pickText, stepTimes } from '../../cookbook/method.js';
import { addRecipes, combine, dropRecipe, emptyList, normalizeList, toggleChecked } from '../../cookbook/shopping.js';
import { readRecipe } from '../../cookbook/importer.js';
import { duration, fromMeal, ingredientLine, linkIn } from '../../cookbook/online.js';
import { unwrap } from '../../cookbook/photo.js';
import * as plan from '../../cookbook/plan.js';
import * as timers from '../../cookbook/timers.js';
import { drawings, lookup } from '../../cookbook/pantry.js';
import { dishNamed } from '../../cookbook/dish.js';
import { measureText } from '../../cookbook/units.js';

/** Three recipes as people really paste them: from a blog, from a text message, and with British units and fractions. */
const blogChili = `Grandma Jo's Best Ever Weeknight Beef Chili

This chili has been in our family for over 30 years! I make it every Sunday.
Jump to Recipe

Prep Time: 15 minutes
Cook Time: 1 hour 30 minutes
Total Time: 1 hour 45 minutes
Servings: 6-8 people
Author: Jo

Ingredients

For the chili:
▢ 2 lbs. ground beef (80/20)
▢ 1 ½ cups yellow onion, chopped (about 1 large)
▢ 3-4 cloves garlic, minced
▢ 1 (28-ounce) can crushed tomatoes
▢ 2 15-oz cans kidney beans, drained and rinsed
▢ 2 tablespoons plus 1 teaspoon chili powder
▢ 1/2 teaspoon cayenne (optional)
▢ Salt and pepper to taste
For the topping:
▢ 1 cup shredded cheddar
▢ ½–¾ cup sour cream

Instructions

1. Brown the beef in a large pot over medium-high heat, 6 to 8 minutes. Drain.
2. Add the onion and garlic and cook for 5 mins.
3. Stir in the tomatoes, beans, chili powder and cayenne. Simmer, partly covered, for 1 hour and 15 minutes.
4. Top with the cheddar and sour cream.

Notes
Freezes well for up to 3 months.

Nutrition
Calories: 450kcal | Carbohydrates: 20g`;

const textedBananaBread = `hey!! ok so the banana bread
3 really ripe bananas
1/3 cup melted butter
3/4 cup sugar (i use a bit less)
1 egg beaten
1 tsp vanilla
1 tsp baking soda
pinch of salt
1 1/2 cups flour
mash the bananas w the butter then mix in sugar egg n vanilla
add the baking soda and salt then flour
bake 350 for 50-60 min in a greased loaf pan
let me know how it goes xx`;

const dalWithFractions = `Dal makhani style lentils
Serves 4 to 6
Ingredients
1 1/4 cups black lentils
1–2 green chillies, slit
2 ½ tbsp ghee
1 inch piece ginger, grated
400g tin chopped tomatoes
1/2–1 tsp salt
100 ml double cream
4 cups water + 1 cup extra
a few sprigs of coriander

Method:
Soak the lentils for 8-10 hours. Drain and rinse.
Simmer the lentils in the water for 1½ hours, or pressure cook for 30–35 minutes.
Fry the ginger and chillies in half the ghee for 2-3 mins, add the tomatoes and cook 10 minutes more.
Stir into the lentils with the rest of the ghee and the cream. Cook for a further 20 min.`;

/** Six more, exactly as a first-time tester pasted them. Every one of these once went wrong. */
const momsGoulash = `Hi hon here's the goulash you asked for
1 lb ground beef
1 onion chopped
2 cloves garlic
2 cans diced tomatoes
1 small can tomato paste
2 cups water
1 T paprika
salt n pepper
2 cups elbow macaroni
Brown the beef with the onion and garlic and drain it. Add everything but the macaroni and simmer 20 min. Throw in the macaroni and cook till soft, about 15 min
Feeds 6
Love mom`;
const goulashInOneParagraph = `Goulash - brown 1 lb ground beef w 1 chopped onion and 2 cloves garlic, drain. Add 2 cans tomatoes, 1 sm can tomato paste, 2 cups water, 1 T paprika, salt n pepper. Simmer 20 min. Throw in 2 cups elbow macaroni, cook till soft about 15 min. Feeds 6`;
const blogBananaBread = `Grandma Rose's Best Ever Banana Bread
By Katie | Published March 3, 2021 | 248 Comments
Jump to Recipe   Print Recipe

There is nothing like the smell of banana bread on a rainy Sunday. When I was 7 years old my grandma Rose would let me mash the 3 bananas with a fork, and I have been hooked ever since!

This post may contain affiliate links.

Why you'll love this recipe
It's moist, it only takes 1 bowl, and it freezes for up to 3 months.

Grandma Rose's Best Ever Banana Bread
4.9 from 112 votes
Prep Time: 15 minutes
Cook Time: 1 hour
Total Time: 1 hour 15 minutes
Servings: 10 slices

Ingredients
▢ 3 very ripe bananas (about 1 1/2 cups mashed)
▢ 1/2 cup (113 g) unsalted butter, melted
▢ 3/4 cup packed brown sugar
▢ 2 large eggs, beaten
▢ 1 tsp vanilla extract
▢ 1 1/2 cups all-purpose flour
▢ 1 tsp baking soda
▢ 1/4 tsp salt
▢ 1/2 cup chopped walnuts (optional)

Instructions
1. Preheat oven to 350°F. Grease a 9x5 inch loaf pan.
2. Mash the bananas in a large bowl, then stir in the melted butter.
3. Mix in the sugar, eggs and vanilla.
4. Fold in the flour, baking soda and salt until just combined. Stir in the walnuts.
5. Bake for 55-60 minutes, until a toothpick comes out clean.
6. Cool in the pan for 10 minutes before slicing.

Notes
Keeps 3 days at room temperature.

Did you make this? Tag me on Instagram!`;
const recipeCard = `Aunt Dot's Molasses Cookies

3/4 c. shortening
1 c. sugar
1 egg
1/4 c. molasses
2 1/4 c. flour
2 tsp. soda
1/2 tsp. cloves
1 heaping tsp. cinnamon
pinch of salt
butter the size of a walnut

Cream shortening and sugar. Add egg and molasses, beat well.
Sift dry ingredients and add.
Chill 1 hr. Roll in balls, dip in sugar.
Bake in mod. oven (375) 8-10 min.
Makes 4 doz.`;
const tacoSoup = `taco soup!!
1.5 lbs hamburger, browned
1 pkg taco seasoning
1 pkg ranch dressing mix
2 - 15 oz cans corn
1 can rotel
2-3 c broth
dump it all in crockpot low 6 hrs
top w cheese and fritos`;
const nanasBiscuits = `NANA'S BISCUITS
2 C flour
1 Tbs baking powder
1 t salt
1/3 cup + 1 T Crisco
¾ c buttermilk
dash of sugar
Cut Crisco into flour till crumbly. Add milk. Pat out, cut.
450° for 12 min
Yield: 1 dozen`;

const sample = title => cookbook.starter().find(recipe => recipe.title === title);
const shop = (recipes, system, factors = {}) => Object.fromEntries(combine(addRecipes(emptyList(), recipes.map(recipe => ({ recipeId: recipe.id, factor: factors[recipe.id] ?? 1 }))), recipes, system).flatMap(group => group.items).map(item => [item.label, item.amount]));
const recipe = (id, ...ingredients) => ({ id, title: id, ingredients, steps: ['Cook.'] });

test('amounts scale to fractions a measuring cup has', () => {
  for (const [line, factor, expected] of [
    ['1 1/2 cups flour', 2, '3 cups flour'], ['1/2 cup milk', 3, '1½ cups milk'], ['½ tsp salt', .5, '¼ tsp salt'], ['1/4 cup oil', .5, '2 tbsp oil'], ['1 tbsp oil', .5, '1½ tsp oil'], ['2 tbsp sugar', 2, '¼ cup sugar'],
    ['1 1/4 cups milk', .5, '½ cup + 2 tbsp milk'], ['1 can (28 oz) tomatoes', 2, '2 cans (28 oz) tomatoes'], ['2 lemons, zested', .5, '1 lemon, zested'], ['1 onion, diced', 2, '2 onions, diced'], ['2-3 cloves', 2, '4-6 cloves'],
    ['8 oz pasta', 2, '1 lb pasta'], ['10 pancakes', .5, '5 pancakes'], ['1 loaf', 2, '2 loaves'], ['Salt to taste', 2, 'Salt to taste'], ['1 1/2 cups flour', 1, '1½ cups flour']
  ]) assert.equal(scaleLine(line, factor), expected);
});
test('units convert only where that is honest', () => {
  for (const [line, expected] of [
    ['12 oz spaghetti', '340 g spaghetti'], ['1 1/2 cups all-purpose flour', '180 g all-purpose flour'], ['1 cup milk', '240 ml milk'], ['3 tbsp butter', '45 g butter'],
    ['1/4 cup chopped parsley', '¼ cup chopped parsley'], ['2 tsp salt', '2 tsp salt'], ['2 eggs', '2 eggs']
  ]) assert.equal(scaleLine(line, 1, 'metric'), expected);
  assert.equal(scaleLine('500 ml milk', 1, 'metric'), '500 ml milk');
  assert.equal(convertStep('Heat to 425°F, until the chicken reaches 165°F.', 'metric'), 'Heat to 220°C, until the chicken reaches 74°C.');
  assert.equal(nativeSystem({ ingredients: ['500 g flour', '1 tsp salt', '300 ml water'], steps: [] }), 'metric');
});
test('a line splits into amount, unit and food', () => {
  assert.deepEqual([parseLine('2 lb chicken').low, parseLine('2 lb chicken').unit, parseLine('2 lb chicken').rest], [2, 'lb', 'chicken']);
  assert.equal(ingredientName('1 can (28 oz) crushed tomatoes, drained'), 'crushed tomatoes');
  assert.equal(lookup('chicken broth').name, 'broth');
  assert.equal(lookup('garlic cloves').drawing, 'garlic');
});
test('times become named timers', () => {
  const [boil] = stepTimes('Boil the spaghetti in salted water for 9 minutes, then drain.');
  assert.deepEqual([boil.name, boil.seconds], ['Boil spaghetti', 540]);
  assert.equal(stepTimes('Toss the potatoes with oil, then roast for 15 minutes.')[0].name, 'Roast potatoes');
  assert.equal(stepTimes('Roast 1 hour 30 minutes at 350°F')[0].seconds, 5400);
  assert.equal(stepTimes('Simmer for 1½ hours.')[0].seconds, 5400);
  assert.equal(stepTimes('Bake 25 to 30 minutes.')[0].seconds, 1500);
  assert.deepEqual(stepTimes('Heat the oven to 425°F.'), []);
  assert.deepEqual([clock(65), clock(3600)], ['1:05', '1:00:00']);
});
test('each step lists what goes in, including halves and the rest', () => {
  const chicken = sample('Sheet-pan chicken and potatoes');
  const lines = ingredientsByStep(chicken).steps.map(picks => picks.map(({ index, share }) => pickText(chicken.ingredients[index], share, 2).text));
  assert.deepEqual(lines[1], ['3 lb small potatoes, halved', '2 tbsp olive oil', '2 tsp salt']);
  assert.deepEqual(lines[2], ['4 lb bone-in chicken thighs', '2 tbsp olive oil', '2 tbsp smoked paprika', '2 tsp salt']);
  assert.deepEqual(lines[4], []);
});
test('every sample ingredient is used in some step', () => {
  for (const entry of cookbook.starter()) {
    const used = new Set(ingredientsByStep(entry).steps.flat().map(pick => pick.index));
    assert(ingredientsByStep(entry).sorted, entry.title);
    assert.deepEqual(entry.ingredients.filter((_, index) => !used.has(index)), [], entry.title);
  }
});
test('the shopping list adds matching ingredients with correct units', () => {
  const list = shop([recipe('a', '3 tbsp olive oil', '2 lemons, zested', '8 oz feta', '4 garlic cloves, sliced', '1 cup ice water'), recipe('b', '1/4 cup olive oil', '1 lemon, sliced', '1/2 lb feta, crumbled', '2 cloves garlic', '1 can (14 oz) diced tomatoes'), recipe('c', '1 lb tomatoes, chopped', '1 tsp olive oil')]);
  assert.equal(list.lemons, '3');
  assert.equal(list.feta, '1 lb');
  assert.equal(list.garlic, '6 cloves');
  assert.equal(list['diced tomatoes'], '1 can (14 oz)', 'tinned and fresh stay apart');
  assert.equal(list.tomatoes, '1 lb');
  assert.equal(list['olive oil'], '⅓ cup + 2 tbsp', '7 tbsp and 1 tsp');
  assert.equal(list['ice water'], undefined);
  assert.equal(shop([recipe('a', '1 cup milk')], 'us', { a: 2 }).milk, '2 cups');
  assert.equal(shop([recipe('a', '1 cup flour'), recipe('b', '100 g flour')], 'metric').flour, '220 g');
});
test('a saved list is cleaned, and checking is reversible', () => {
  assert.equal(normalizeList(undefined), null);
  assert.deepEqual(normalizeList({ recipes: [{ recipeId: 'a', factor: -1 }, null] }), { recipes: [{ recipeId: 'a', factor: 1 }], extras: [], checked: [] });
  assert.deepEqual(normalizeList({ checked: ['milk'] }).checked, [{ key: 'milk', had: null }], 'ticks from before amounts were kept');
  const ticked = toggleChecked(emptyList(), { key: 'x', need: {}, checked: false });
  assert.deepEqual(toggleChecked(ticked, { key: 'x', need: {}, checked: true }), emptyList());
});
test('pasted text is sorted, with and without headings', () => {
  const headed = readRecipe('Corn bread\nServes 8 | Prep time: 10 min\n\nIngredients:\n- 1 cup cornmeal\n• 2 eggs\n\nDirections\n1. Heat the oven to 400°F.\n2) Bake for 25 minutes.\n\nNotes\nUse a hot pan.');
  assert.deepEqual([headed.title, headed.servings, headed.prepTime, headed.ingredients, headed.steps, headed.notes], ['Corn bread', '8 servings', '10 min', '1 cup cornmeal\n2 eggs', 'Heat the oven to 400°F.\nBake for 25 minutes.', 'Use a hot pan.']);
  const plain = readRecipe('Quick eggs\n2 eggs\n1 tbsp butter\nsalt to taste\nMelt the butter.\nCook the eggs for 2 minutes.');
  assert.deepEqual(plain.found, { ingredients: 3, steps: 2, notes: 0, skipped: 0 });
});
test('the week starts on Monday, and removing a meal leaves the rest', () => {
  const tuesday = new Date(2026, 11, 15);
  assert.equal(plan.isoDate(plan.weekOf(tuesday)[0]), '2026-12-14');
  const week = plan.addMeal({}, '2026-12-15', 'a');
  assert.deepEqual(plan.removeMeal(plan.addMeal(week, '2026-12-16', 'a'), '2026-12-15', 'a'), { '2026-12-16': ['a'] });
  assert.deepEqual(week, { '2026-12-15': ['a'] });
  assert.equal(plan.coverRecipe([{ id: 'a' }, { id: 'b' }], { '2026-12-15': ['b'] }, tuesday).recipe.id, 'b');
});
test('timers stay right through a reload and a pause', () => {
  const timer = timers.startTimer({ name: 'Simmer', seconds: 60, recipeId: 'a', title: 'A', step: 0, time: 0 }, 1000);
  assert.equal(timers.secondsLeft(timer, 31000), 30);
  const paused = timers.pauseOrResume(timer, 31000);
  assert.equal(timers.secondsLeft(paused, 999000), 30);
  assert.equal(timers.secondsLeft(timers.pauseOrResume(paused, 999000), 999000), 30);
  assert.equal(timers.secondsLeft(timers.addMinute(timer, 500000), 500000), 60, 'a finished timer restarts from now');
  assert.deepEqual(timers.normalizeTimers([null, { id: 'x' }]), []);
});
test('recipes saved by earlier versions load exactly as they were', () => {
  const old = { id: 'recipe_1', title: 'Soup', category: '', servings: '', prepTime: '', cookTime: '', tags: ['a'], ingredients: ['x'], steps: ['y'], notes: '', createdAt: '2026-01-01', updatedAt: '2026-01-02' };
  assert.deepEqual(cookbook.normalize([old]), [old]);
  assert.deepEqual(cookbook.normalize([]), []);
  const merged = cookbook.mergeRecipes(cookbook.starter(), cookbook.normalize([{ ...old, title: 'red sauce' }, { ...old, id: 'z', title: 'New' }]));
  assert.equal(merged.length, cookbook.starter().length + 1);
  assert.throws(() => cookbook.saveRecipe([], { title: 'T', ingredients: 'a', steps: '' }), /step/);
});

const pasted = (id, text) => { const read = readRecipe(text); return { id, ...read, ingredients: read.ingredients.split('\n'), steps: read.steps.split('\n') }; };
const everyStep = entry => ingredientsByStep(entry).steps.map(picks => picks.map(({ index }) => ingredientName(entry.ingredients[index])));

test('a recipe pasted from a blog comes out whole', () => {
  const chili = pasted('chili', blogChili);
  assert.equal(chili.title, 'Grandma Jo\'s Best Ever Weeknight Beef Chili');
  assert.deepEqual([chili.servings, chili.prepTime, chili.cookTime, chili.found.ingredients, chili.steps.length], ['6-8 people', '15 minutes', '1 hour 30 minutes', 10, 4]);
  assert.deepEqual(chili.ingredients.filter(line => /^For/.test(line)), ['For the chili:', 'For the topping:'], 'Group headings stay');
  assert(!everyStep(chili).flat().some(name => /^for/i.test(name)), 'and are never picked up in a step');
  assert.deepEqual(shop([chili]), { garlic: '4 cloves', onion: '1½ cups', 'ground beef': '2 lb', cheddar: '1 cup', 'sour cream': '¾ cup', 'crushed tomatoes': '1 can (28 oz)', 'kidney beans': '2 cans (15 oz)', cayenne: '½ tsp', 'chili powder': '2 tbsp + 1 tsp', pepper: '', salt: '' });
});
test('a recipe from a text message, with no headings at all', () => {
  const bread = pasted('bread', textedBananaBread);
  assert.deepEqual([bread.title, bread.ingredients.length, bread.steps.length, bread.notes], ['Banana bread', 8, 3, 'let me know how it goes xx']);
  assert.deepEqual(shop([bread]), { bananas: '3', butter: '⅓ cup', egg: '1', 'baking soda': '1 tsp', flour: '1½ cups', salt: '1 pinch', sugar: '¾ cup', vanilla: '1 tsp' });
});
test('a recipe with fractions, ranges, tins and inches', () => {
  const dal = pasted('dal', dalWithFractions);
  assert.deepEqual([dal.servings, dal.ingredients.length, dal.steps.length], ['4 to 6 servings', 9, 4]);
  assert.deepEqual(shop([dal]), { coriander: 'a few sprigs', ginger: '1-inch piece', 'green chillies': '2', 'double cream': '7 tbsp', ghee: '2½ tbsp', 'black lentils': '1¼ cups', 'chopped tomatoes': '1 tin (400 g)', salt: '1 tsp' }, 'Water comes from the tap');
  assert.equal(shop([dal], 'metric')['double cream'], '100 ml');
});
test('ingredients before a lone Method heading are kept', () => {
  const read = readRecipe('Flapjacks\n250 g oats\n125g butter\nsalt\ngolden syrup\nMethod\nMelt the butter.\nBake for 20 minutes.');
  assert.deepEqual([read.ingredients, read.steps], ['250 g oats\n125g butter\nsalt\ngolden syrup', 'Melt the butter.\nBake for 20 minutes.']);
  assert.deepEqual(readRecipe('Mystery cake\nMy favourite thing to make.\nMethod\nBake it for 20 minutes.').found, { ingredients: 0, steps: 1, notes: 1, skipped: 0 }, 'and other lines go to Notes');
});
test('sums scale as sums, and an amount we cannot place is left alone and marked', () => {
  for (const [line, factor, expected] of [
    ['2 tablespoons plus 1 teaspoon chili powder', 2, '¼ cup + 2 tsp chili powder'], ['4 cups water + 1 cup extra', 2, '8 cups water + 2 cups extra'], ['2 eggs plus 1 yolk', 2, '4 eggs plus 2 yolks'],
    ['1 (28-ounce) can crushed tomatoes', 2, '2 cans (28 oz) crushed tomatoes'], ['2 15-oz cans kidney beans', .5, '1 can (15 oz) kidney beans'], ['1 inch piece ginger', 2, '2-inch piece ginger'], ['pinch of salt', 2, '2 pinches of salt'],
    ['1 lb 4 oz carrots', 2, '2½ lb carrots'], ['½–¾ cup sour cream', 2, '1–1½ cups sour cream'], ['For the chili:', 2, 'For the chili:']
  ]) { assert.equal(scaleLine(line, factor), expected); assert(!isUnscaled(line, factor), line); }
  const odd = '1 cup rice with 2 cups stock';
  assert.equal(scaleLine(odd, 2), odd);
  assert(isUnscaled(odd, 2) && !isUnscaled(odd, 1));
});
test('amounts come out in units a cook would use', () => {
  assert.equal(shop([recipe('a', '6¾ tsp salt')]).salt, '2 tbsp + ¾ tsp');
  assert.equal(scaleLine('2000 g potatoes', 1, 'us'), '4 lb 6½ oz potatoes');
  assert.equal(scaleLine('1/3 cup milk', 1, 'metric'), '80 ml milk');
  assert.equal(shop([recipe('a', '1 cup olive oil'), recipe('b', '100 g olive oil')], 'metric')['olive oil'], '320 g', 'never ml and g together');
});
test('a ticked item comes back when more is needed', () => {
  const [salad, soup] = [recipe('salad', '3 tbsp olive oil'), recipe('soup', '2 tbsp olive oil')];
  const item = list => combine(list, [salad, soup]).flatMap(group => group.items)[0];
  let list = addRecipes(emptyList(), [{ recipeId: 'salad' }]);
  list = toggleChecked(list, item(list));
  assert(item(list).checked);
  list = addRecipes(list, [{ recipeId: 'soup' }]);
  assert.deepEqual([item(list).checked, item(list).more], [false, '2 tbsp']);
  list = toggleChecked(list, item(list));
  assert.deepEqual([item(list).checked, item(list).more], [true, '']);
  assert(item(dropRecipe(list, 'soup')).checked, 'needing less changes nothing');
});
test('letters, abbreviations and size words are read as a cook means them', () => {
  for (const [word, unit] of [['1 c. sugar', 'cup'], ['2 C flour', 'cup'], ['2-3 c broth', 'cup'], ['1 T paprika', 'tbsp'], ['1 T. oil', 'tbsp'], ['1 Tbs baking powder', 'tbsp'], ['1 t salt', 'tsp'], ['1 t. salt', 'tsp'], ['1 pkg taco seasoning', 'package'], ['1 heaping tsp. cinnamon', 'tsp'], ['1 small can tomato paste', 'can']]) assert.equal(parseLine(word).unit, unit, word);
  for (const [line, factor, expected, system] of [
    ['1 heaping tsp. cinnamon', 2, '2 heaping tsp cinnamon'], ['1 small can tomato paste', 2, '2 small cans tomato paste'], ['1 pkg taco seasoning', 2, '2 packages taco seasoning'],
    ['2 - 15 oz cans corn', 2, '4 cans (15 oz) corn'], ['2 - 15 oz cans corn', .5, '1 can (15 oz) corn'], ['2 - 15 oz cans corn', 1, '2 - 15 oz cans corn'], ['8-10 oz bag spinach', 2, '2 bags (8–10 oz) spinach'],
    ['1/3 cup + 1 T Crisco', 1, '⅓ cup + 1 T Crisco'], ['1/3 cup + 1 T Crisco', 2, '¾ cup + 2 tsp Crisco'], ['1/3 cup + 1 T Crisco', .5, '3 tbsp + ½ tsp Crisco'],
    ['1/3 cup + 1 T Crisco', 1, '75 g Crisco', 'metric'], ['2 1/4 c. flour', 1, '270 g flour', 'metric'], ['2-3 c broth', 1, '480-720 ml broth', 'metric'], ['¾ c buttermilk', 1, '180 ml buttermilk', 'metric'], ['2 - 15 oz cans corn', 1, '2 - 15 oz cans corn', 'us']
  ]) assert.equal(scaleLine(line, factor, system), expected);
  assert.deepEqual(splitLine('⅔ cup + 2 tbsp Crisco'), ['⅔ cup + 2 tbsp', 'Crisco']);
  assert.deepEqual(shop([recipe('a', '1 c. sugar'), recipe('b', '1 cup sugar')]), { sugar: '2 cups' });
  assert.deepEqual(shop([recipe('a', '1 onion, diced'), recipe('b', '1 cup onion, chopped')]), { onion: '1 onion + 1 cup' });
  assert(isUnscaled('butter the size of a walnut', 2));
});
test('scaling is measurable or says "about"', () => {
  for (const [line, factor, expected] of [
    ['1/4 cup oil', 1.5, '6 tbsp oil'], ['1/2 tsp salt', 1.25, '½ tsp + ⅛ tsp salt'], ['3 large eggs', .75, 'about 2 large eggs'], ['1 egg', 1.5, '1½ eggs'],
    ['1/2 cup (113 g) butter', 1.1, '½ cup + 2¼ tsp (125 g) butter'], ['1 pkg yeast', 1.2, 'about 1¼ packages yeast'], ['1 1/2-2 cups water', 1.25, '1¾ cups + 2 tbsp to 2½ cups water'], ['1/2 tsp salt', 1 / 3, 'about ⅛ tsp salt']
  ]) assert.equal(scaleLine(line, factor), expected);
  const sizes = { tsp: 4.92892, tbsp: 14.78676, cup: 236.588, cups: 236.588, oz: 28.3495, lb: 453.592, g: 1, ml: 1, kg: 1000, L: 1000 };
  const parts = { '¼': .25, '½': .5, '¾': .75, '⅓': 1 / 3, '⅔': 2 / 3, '⅛': .125 };
  const shown = text => [...text.matchAll(/(\d+(?:\.\d+)?)?([¼½¾⅓⅔⅛])?\s*(cups?|tbsp|tsp|oz|lb|kg|g|ml|L)\b/g)].reduce((sum, [, whole, part, unit]) => sum + (Number(whole ?? 0) + (parts[part] ?? 0)) * sizes[unit], 0);
  for (const [kind, system, unit, amounts] of [['volume', 'us', 'tsp', [.25, .5, 1, 1.5, 2]], ['volume', 'us', 'tbsp', [1, 2, 3]], ['volume', 'us', 'cup', [.25, 1 / 3, .5, 2 / 3, .75, 1, 2.25]], ['weight', 'us', 'oz', [1, 8, 15]], ['weight', 'us', 'lb', [1, 1.5]], ['weight', 'metric', 'g', [7, 113, 500]], ['volume', 'metric', 'ml', [15, 250]]]) {
    for (const amount of amounts) for (const factor of [.25, 1 / 3, .5, .75, .8, 1.1, 1.25, 1.5, 1.75, 2, 3]) {
      const total = amount * sizes[unit] * factor;
      const text = measureText(total, kind, system);
      if (text !== 'a pinch' && !text.startsWith('about')) assert(Math.abs(shown(text) / total - 1) < .026, `${amount} ${unit} at ${factor} says ${text}`);
    }
  }
});
test('the tester’s recipes are sorted into the right fields', () => {
  const goulash = pasted('goulash', momsGoulash);
  assert.deepEqual([goulash.title, goulash.servings, goulash.ingredients.length, goulash.steps.length, goulash.notes], ['Goulash', '6 servings', 9, 3, 'Love mom']);
  const told = pasted('told', goulashInOneParagraph);
  assert.deepEqual([told.title, told.servings, told.steps.length], ['Goulash', '6 servings', 4]);
  assert.deepEqual(told.ingredients, ['1 lb ground beef', '1 chopped onion', '2 cloves garlic', '2 cans tomatoes', '1 sm can tomato paste', '2 cups water', '1 T paprika', 'salt n pepper', '2 cups elbow macaroni']);
  const bread = pasted('bread', blogBananaBread);
  assert.deepEqual([bread.title, bread.servings, bread.ingredients.length, bread.steps.length, bread.notes], ['Grandma Rose\'s Best Ever Banana Bread', '10 slices', 9, 6, 'Keeps 3 days at room temperature.']);
  const card = pasted('card', recipeCard);
  assert.deepEqual([card.servings, card.ingredients.at(-1), card.steps.length], ['4 dozen', 'butter the size of a walnut', 4]);
  assert.deepEqual([pasted('soup', tacoSoup).title, pasted('biscuits', nanasBiscuits).servings], ['Taco soup', '1 dozen']);
  assert.equal(readRecipe('Hi, as promised!\n1 lb beef\n1 onion\nCook it all.').title, '', 'No dish is named, so the title is left to the cook');
});
test('cooking view never leaves an ingredient out', () => {
  const texts = { blogChili, textedBananaBread, dalWithFractions, momsGoulash, goulashInOneParagraph, blogBananaBread, recipeCard, tacoSoup, nanasBiscuits };
  for (const entry of [...cookbook.starter(), ...Object.entries(texts).map(([name, text]) => pasted(name, text))]) {
    const shown = new Set(ingredientsByStep(entry).steps.flat().map(({ index }) => index));
    assert.deepEqual(entry.ingredients.filter((line, index) => !shown.has(index) && !/^For /.test(line)), [], entry.title);
  }
  const [brown, rest, last] = everyStep(pasted('goulash', momsGoulash));
  assert.deepEqual(brown, ['ground beef', 'onion chopped', 'garlic']);
  assert.deepEqual(rest, ['diced tomatoes', 'tomato paste', 'water', 'paprika', 'salt n pepper'], 'Everything but the macaroni');
  assert.deepEqual(last, ['elbow macaroni']);
  assert.equal(everyStep(pasted('soup', tacoSoup))[0].length, 6, '"Dump it all in"');
  const card = pasted('card', recipeCard);
  assert.deepEqual([ingredientsByStep(card).sorted, everyStep(card).map(step => step.length)], [false, [10, 10, 10, 10]], 'The butter is in no step, so each shows the whole list');
  assert.deepEqual(everyStep({ ...card, ingredients: card.ingredients.slice(0, -1) })[1], ['flour', 'soda', 'cloves', 'cinnamon', 'salt'], 'Soda is a dry ingredient');
  assert.equal(ingredientsByStep(pasted('biscuits', nanasBiscuits)).sorted, false);
  assert.equal(pickText('2 tsp salt', .5, 1).note, 'half of the 2 tsp salt');
});
test('sizes, times and dishes are put in plain words', () => {
  assert.deepEqual(['6', '6 servings', '4 to 6 people', '4 dozen', '1 loaf'].map(text => cookbook.yieldText(text)), ['Serves 6', 'Serves 6', 'Serves 4 to 6', 'Makes 4 dozen', 'Makes 1 loaf']);
  assert.equal(cookbook.totalTime({ prepTime: '15 minutes', cookTime: '1 hour' }), '1 hr 15 min');
  assert.equal(cookbook.totalTime({ prepTime: '', cookTime: 'overnight' }), 'overnight');
  assert.deepEqual(['taco soup', 'Goulash', 'NANA\'S BISCUITS', 'Molasses Cookies', 'Fish tacos', 'Coffee cake', 'Pasta with meat sauce', 'Aunt May\'s surprise'].map(dishNamed), ['soup', 'stew', 'biscuits', 'cookies', 'tacos', 'other', 'pasta', '']);
});
test('problems are reported by field, and titles are never cut', () => {
  assert.deepEqual(Object.keys(cookbook.problemsIn({ title: '', ingredients: 'For the sauce:', steps: '' })), ['title', 'ingredients', 'steps']);
  const long = `My great-aunt’s ${'slow-roasted '.repeat(12)}lamb`;
  assert.equal(cookbook.normalize([{ title: long }])[0].title, long);
  assert.match(cookbook.problemsIn({ title: long, ingredients: 'a', steps: 'b' }).title, /140/);
  assert.deepEqual(cookbook.problemsIn({ title: long, ingredients: 'a', steps: 'b' }, { title: long }), {}, 'one saved earlier can still be edited');
});
test('a backup carries the plan and the list, and an old one still restores', () => {
  const mine = recipe('mine', '1 egg');
  const theirs = { ...recipe('theirs', '2 eggs'), title: 'Mine' };
  const list = { recipes: [{ recipeId: 'theirs', factor: 2 }], extras: [{ id: 'x', text: 'Coffee' }], checked: [] };
  const backup = readBackup(JSON.parse(JSON.stringify(packBackup([theirs], { '2026-12-15': ['theirs'] }, list))));
  const merged = mergeBackup({ recipes: [mine], plan: { '2026-12-16': ['mine'] }, shopping: emptyList() }, backup);
  assert.deepEqual(merged.recipes.map(entry => [entry.id, entry.ingredients[0]]), [['mine', '2 eggs']], 'same title, so it is replaced');
  assert.deepEqual(merged.plan, { '2026-12-16': ['mine'], '2026-12-15': ['mine'] }, 'and the plan follows it');
  assert.deepEqual(merged.shopping, { ...list, recipes: [{ recipeId: 'mine', factor: 2 }] });
  assert.equal(readBackup([theirs]).recipes.length, 1);
  assert.equal(readBackup({ recipes: [theirs] }).recipes.length, 1);
  assert.throws(() => readBackup({ shopping: {} }));
});
test('every food in the pantry has a drawing', () => {
  assert.deepEqual([...drawings, 'tin'].filter(name => !ingredientDrawing(name)), []);
});

test('recipes found elsewhere are tidied before they reach the form', () => {
  for (const [measure, name, expected] of [['1 tblsp ', 'Olive Oil', '1 tbsp olive oil'], ['2 cloves chopped', 'Garlic', '2 cloves garlic, chopped'], ['1 finely chopped ', 'Onion', '1 onion, finely chopped'], ['To taste', 'Salt', 'salt, to taste'], ['', 'Basil', 'basil'], ['Pinch', 'Nutmeg', 'pinch nutmeg'], ['1 Stick', 'Celery', '1 stick celery']]) assert.equal(ingredientLine(measure, name), expected);
  const meal = fromMeal({ strMeal: 'Soup', strCategory: 'Starter', strInstructions: 'step 1\r\nBoil.\r\n2) Serve.\r\n3', strIngredient1: 'Water', strMeasure1: '1 cup' });
  assert.deepEqual([meal.category, meal.steps, meal.found.steps], ['Starters', 'Boil.\nServe.', 2]);
  assert.deepEqual(['PT1H20M', 'PT45M', 'P0DT2H', 'PT0M', '', undefined].map(duration), ['1 hr 20 min', '45 min', '2 hr', '', '', '']);
});
test('a link is told apart from a dish', () => {
  assert.equal(linkIn('example.com/a?utm_source=x&id=2#top'), 'https://example.com/a?id=2');
  for (const text of ['banana bread', 'soup', 'javascript:alert(1)', 'file:///etc/hosts', '1.5 cups']) assert.equal(linkIn(text), '', text);
});
test('lines a screenshot broke are put back together', () => {
  assert.equal(unwrap('o 1 cup cornmeal, medium grind if you\ncan find it\n» 2 eggs\n\n1. Bake until golden all over, for about\n25 minutes.\n2. Cool.'), '- 1 cup cornmeal, medium grind if you can find it\n- 2 eggs\n1. Bake until golden all over, for about 25 minutes.\n2. Cool.');
});
