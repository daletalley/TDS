import { h, copyText, plural } from '../../app-kit/ui.js';
import { BY_HAND, addExtra, combine, dropExtra, dropRecipe, emptyList, listText, toggleChecked } from '../shopping.js';
import { yieldText } from '../domain.js';
import { kitchen } from '../kitchen.js';
import { recipes, shopping, view, findRecipe, change } from '../state.js';
import { iconButton, moreMenu, picture, rolling } from './parts.js';
import { ingredientArt } from '../art/scene.js';

/** A board of things to buy, until the list has some. */
const BASKET = { title: 'Nothing yet', ingredients: ['2 lemons', '1 onion', '3 tomatoes', 'garlic', 'basil', 'carrot'], dish: 'board', paper: 'stone' };

/** `named` is set when the list comes from two or more recipes; with one, saying which under every item adds nothing. */
const row = (item, named) => h('li', { class: item.checked ? 'got' : '', 'data-move': `row-${item.key}`, 'data-arrive': true },
  h('label', {}, h('input', { type: 'checkbox', key: `item-${item.key}`, keep: `item-${item.key}`, checked: item.checked, onchange: () => change(shopping, list => toggleChecked(list, item)) }),
    h('span', { class: 'specimen', 'aria-hidden': 'true' }, ingredientArt(item.label)),
    h('span', { class: 'item' }, h('strong', {}, h('span', { class: 'stroke', 'data-strike': item.key }, item.label.charAt(0).toLocaleUpperCase() + item.label.slice(1))), named && item.from.length > 0 && h('span', { class: 'from' }, item.from.join(', ')), item.more && h('span', { class: 'needed', 'data-ink': `needed ${item.key}` }, `You need ${item.more} more`)),
    h('span', { class: 'amount' }, item.amount && h('span', { class: 'stroke', 'data-strike': `amount of ${item.key}` }, rolling(`amount-${item.key}`, 0, item.amount)))),
  item.id && iconButton('close', `Remove ${item.label}`, () => change(shopping, list => dropExtra(list, item.id), `${item.label} removed.`), { key: `drop-${item.id}` }));

const source = ({ recipeId, factor }) => {
  const recipe = findRecipe(recipeId);
  return recipe && h('li', { 'data-move': `source-${recipe.id}`, 'data-arrive': true },
    h('a', { href: `#recipe/${recipe.id}`, key: `from-${recipe.id}`, 'aria-label': recipe.title }, picture(recipe, 'dish', { 'data-art': recipe.id })),
    h('div', {}, h('a', { href: `#recipe/${recipe.id}`, tabindex: '-1' }, recipe.title), recipe.servings && h('p', {}, yieldText(recipe.servings, factor))),
    iconButton('close', `Take ${recipe.title} off the list`, () => change(shopping, list => dropRecipe(list, recipeId), `${recipe.title} taken off the list.`), { key: `off-${recipeId}` }));
};

export function shoppingView() {
  const list = shopping.data;
  const groups = combine(list, recipes.data, kitchen.units || 'us');
  const items = groups.flatMap(group => group.items);
  const byHand = groups.find(group => group.aisle === BY_HAND);
  const got = items.filter(item => item.checked).length;
  const named = list.recipes.filter(entry => findRecipe(entry.recipeId)).length > 1;
  const add = async event => {
    event.preventDefault();
    const text = view.extra;
    if (!text.trim()) { event.currentTarget.elements.extra.focus(); return; }
    view.extra = '';
    if (await change(shopping, current => addExtra(current, text), `${text.trim()} added.`)) document.querySelector('[name=extra]')?.focus();
    else view.extra = text;
  };
  const empty = !items.length && !list.recipes.some(entry => findRecipe(entry.recipeId));
  const extraForm = h('form', { class: 'extra', 'data-move': 'extra', onsubmit: add }, h('label', { class: 'field' }, h('span', {}, empty ? 'Or jot something down' : 'Anything else?'), h('input', { name: 'extra', type: 'text', value: view.extra, oninput: event => { view.extra = event.target.value; }, key: 'extra', keep: 'extra', maxlength: 80, autocomplete: 'off', enterkeyhint: 'done', placeholder: 'Add an item, like coffee' })), h('button', { class: 'button primary', type: 'submit', key: 'add-extra', keep: 'add-extra' }, 'Add'));
  return [h('div', { class: 'sheet shopping' },
    h('header', { class: 'sheet-head' },
      h('div', {}, h('h1', { 'data-arrive': true }, 'Shopping list'), h('p', { role: 'status' }, items.length ? [rolling('got', got, String(got)), ` of ${items.length} checked`] : '')),
      items.length > 0 && h('div', { class: 'actions', 'data-move': 'list-actions', 'data-enter': 'fade' },
        moreMenu([['Copy as text', () => copyText(listText(groups), 'Shopping list copied.'), 'copy'], ['Print', () => window.print(), 'print'], ['Clear list', () => change(shopping, emptyList, 'List cleared.'), 'clear']]))),
    empty ? h('div', { class: 'shopping-body nothing' },
      h('section', { class: 'empty-list', 'aria-labelledby': 'empty-title', 'data-move': 'basket', 'data-enter': 'fade' },
        picture(BASKET, 'tile', { class: 'basket' }),
        h('div', { class: 'empty-text' },
          h('h2', { id: 'empty-title' }, 'Your list is empty'),
          h('p', {}, 'Open any recipe and choose Add to list. Or plan a few meals and add the whole week in one go. Amounts are added up for you and sorted by aisle.'),
          h('div', { class: 'actions' }, h('a', { class: 'button primary', href: '#week', key: 'to-week' }, 'Plan the week'), h('a', { class: 'button', href: '#', key: 'to-recipes' }, 'Browse recipes')))),
      extraForm)
    : h('div', { class: 'shopping-body' },
      h('aside', { class: 'sources' },
        h('h2', {}, 'From these recipes'),
        list.recipes.some(entry => findRecipe(entry.recipeId)) ? h('ul', {}, list.recipes.map(source)) : h('p', { 'data-move': 'no-sources', 'data-enter': 'fade' }, 'Open a recipe and choose Add to list, or add a whole week at once. ', h('a', { class: 'link', href: '#week', key: 'to-week' }, 'Go to the week'))),
      h('div', { class: 'by-hand' }, extraForm,
        byHand && h('section', { 'aria-label': BY_HAND }, h('ul', { class: 'to-buy' }, byHand.items.map(item => row(item, named))))),
      h('div', { class: 'aisles' }, !items.length && picture(BASKET, 'tile', { class: 'basket', 'data-move': 'basket', 'data-enter': 'fade' }), groups.filter(group => group !== byHand).map(({ aisle, items: rows }) => h('section', { 'aria-label': aisle }, h('h2', { 'data-move': `aisle-${aisle}`, 'data-arrive': true }, aisle), h('ul', { class: 'to-buy' }, rows.map(item => row(item, named))))))))];
}
