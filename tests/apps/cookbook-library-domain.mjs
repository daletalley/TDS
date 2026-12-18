/* The recipe library's search and saving rules, without a browser. Run with: node --test tests/apps/cookbook-library-domain.mjs */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fit, fits, holds, kitchenList, makeIndex, search, wordsIn } from '../../cookbook/search.js';
import * as cookbook from '../../cookbook/domain.js';

const { shard, kinds, recipes } = JSON.parse(readFileSync(new URL('../../cookbook/library/index.json', import.meta.url)));
const entries = recipes.map(([id, title, category, foods]) => ({ id, title, category, ingredients: foods ? foods.split('|') : [] }));
const index = makeIndex(entries);
const first = query => search(index, query)[0]?.title;

export const PLAIN = [['banana bread', 'Banana Bread'], ['meatloaf', 'Meatloaf'], ['lasagna', 'Basic Lasagna'], ['chocolate chip cookies', 'Chocolate Chip Cookies'],
  ['pancakes', 'Pancakes (North American)'], ['beef stew', 'Beef Stew'], ['apple pie', 'Apple Pie'], ['macaroni and cheese', 'Macaroni and Cheese'], ['mac and cheese', 'Macaroni and Cheese'],
  ['coleslaw', 'Coleslaw'], ['guacamole', 'Guacamole'], ['pumpkin pie', 'Pumpkin Pie'], ['french toast', 'French Toast'], ['pot roast', 'Classic Pot Roast'],
  ['sloppy joes', 'Sloppy Joes'], ['green bean casserole', 'Green Bean Casserole'], ['eggnog', 'Eggnog']];

test('the library index is whole and small', () => {
  assert(recipes.length > 3000, 'Thousands of recipes');
  assert.equal(shard, 120);
  assert(kinds.includes('Dinner') && kinds.includes('Soups'));
  assert.equal(new Set(recipes.map(([id]) => id)).size, recipes.length, 'Every id is different');
  for (const [id] of recipes.slice(0, 50)) assert.match(id, /^[a-z0-9-]+$/);
});

test('the plain, expected dish comes first', () => {
  for (const [query, title] of PLAIN) assert.equal(first(query), title, query);
});

test('plurals, accents and small slips still find it', () => {
  assert.equal(first('banana breads'), 'Banana Bread');
  assert.equal(first('meatlof'), 'Meatloaf');
  assert.equal(first('guacamol'), 'Guacamole');
  assert.equal(first('COLESLAW'), 'Coleslaw');
  assert.equal(first('pho ga'), 'Phở Gà (Vietnamese Chicken Noodle Soup)');
  assert.deepEqual(wordsIn('Crème Brûlées'), ['creme', 'brulee']);
  assert.equal(fit('pie', 'pig'), 0, 'Short words must be exact');
  assert.equal(fit('lasagna', 'lasagne'), 1);
});

test('chili starts with a chili, not chili oil', () => {
  const found = search(index, 'chili').slice(0, 5).map(entry => entry.title);
  assert(found.every(title => /chili/i.test(title) && !/oil|powder|mix/i.test(title)), found.join('; '));
  assert.equal(search(index, 'chili').near, false);
});

test('when nothing is called what was typed, the list says it is only close', () => {
  const found = search(index, 'chicken noodle soup');
  assert(found.length >= 2);
  assert.equal(found.near, true);
  assert(found.slice(0, 3).every(entry => /chicken/i.test(entry.title)));
  assert.equal(search(index, 'zzzqqq').length, 0);
});

test('typing stays quick with the whole library', () => {
  const started = performance.now();
  for (const query of ['b', 'ba', 'ban', 'bana', 'banan', 'banana', 'banana b', 'banana br', 'banana bread']) search(index, query);
  assert(performance.now() - started < 200, 'Nine searches take under 200 ms here');
});

test('what you have finds recipes that use it', () => {
  const found = fits(entries, 'chicken, rice and lemon');
  assert(found.length > 10);
  assert.equal(found[0].used, 3);
  assert.deepEqual(fits(entries, ' , '), []);
});

test('a list or a question reads as what you have', () => {
  assert.equal(kitchenList('I have chicken').trim(), 'chicken');
  assert.equal(kitchenList('eggs, spinach, feta'), 'eggs, spinach, feta');
  assert.equal(kitchenList('mac and cheese'), null);
  assert.equal(kitchenList('i have'), null);
  // Filler words around a thing are not part of it: this counts two things, eggs and feta.
  const found = fits(entries, 'some eggs and a bit of feta');
  assert(found.length > 0);
  assert.equal(found[0].used, 2);
});

test('the cook’s own recipes are found the same forgiving way', () => {
  assert(holds('Sheet-pan chicken with potatoes', 'potato'));
  assert(holds('Sheet-pan chicken with potatoes', 'chiken'));
  assert(!holds('Sheet-pan chicken with potatoes', 'beef'));
  const own = [{ ...cookbook.starter()[0], title: 'Tomatoes on toast' }];
  assert.equal(cookbook.findRecipes(own, { query: 'tomato' }).length, 1);
});

test('a saved library recipe keeps where it came from and its total time', () => {
  const recipe = { id: 'wb-banana-bread', title: 'Banana Bread', category: 'Dessert', servings: '', prepTime: '', cookTime: '', time: '1 hr 30 min', tags: [], ingredients: ['2 bananas', '1 cup flour'], steps: ['Bake it.'], notes: '', source: 'https://en.wikibooks.org/wiki/Cookbook:Banana_Bread' };
  const saved = cookbook.saveRecipe([], recipe, recipe.id);
  assert.equal(saved[0].id, 'wb-banana-bread');
  assert.equal(saved[0].source, recipe.source);
  assert.equal(cookbook.totalTime(saved[0]), '1 hr 30 min');
  assert.equal(cookbook.normalize(JSON.parse(JSON.stringify(saved)))[0].source, recipe.source, 'It survives a reload and a backup');
  assert.equal(cookbook.normalize([{ ...recipe, source: 'javascript:alert(1)' }])[0].source, undefined, 'Only a web address is kept');
  assert.equal(cookbook.totalTime({ prepTime: '10 min', cookTime: '', time: '2 hr' }), '10 min', 'Prep and cook times win over a bare total');
});
