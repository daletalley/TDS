import { h, copyText, plural } from '../../app-kit/ui.js';
import { BY_HAND, addExtra, combine, dropExtra, dropRecipe, emptyList, listText, toggleChecked } from '../shopping.js';
import { yieldText } from '../domain.js';
import { kitchen } from '../kitchen.js';
import { recipes, shopping, view, findRecipe, change } from '../state.js';
import { iconButton, moreMenu, picture } from './parts.js';

const row = item => h('li', { class: item.checked ? 'got' : '' },
  h('label', {}, h('input', { type: 'checkbox', key: `item-${item.key}`, checked: item.checked, onchange: () => change(shopping, list => toggleChecked(list, item)) }),
    h('span', { class: 'item' }, h('strong', {}, item.label), item.from.length > 0 && h('span', { class: 'from' }, item.from.join(', ')), item.more && h('span', { class: 'needed' }, `You need ${item.more} more`)),
    h('span', { class: 'amount' }, item.amount)),
  item.id && iconButton('close', `Remove ${item.label}`, () => change(shopping, list => dropExtra(list, item.id), `${item.label} removed.`), { key: `drop-${item.id}` }));

const source = ({ recipeId, factor }) => {
  const recipe = findRecipe(recipeId);
  return recipe && h('li', {},
    h('a', { href: `#recipe/${recipe.id}`, key: `from-${recipe.id}`, 'aria-label': recipe.title }, picture(recipe, 'dish')),
    h('div', {}, h('a', { href: `#recipe/${recipe.id}`, tabindex: '-1' }, recipe.title), recipe.servings && h('p', {}, yieldText(recipe.servings, factor))),
    iconButton('close', `Take ${recipe.title} off the list`, () => change(shopping, list => dropRecipe(list, recipeId), `${recipe.title} taken off the list.`), { key: `off-${recipeId}` }));
};

export function shoppingView() {
  const list = shopping.data;
  const groups = combine(list, recipes.data, kitchen.units || 'us');
  const items = groups.flatMap(group => group.items);
  const byHand = groups.find(group => group.aisle === BY_HAND);
  const got = items.filter(item => item.checked).length;
  const add = async event => {
    event.preventDefault();
    const text = view.extra;
    if (!text.trim()) { event.currentTarget.elements.extra.focus(); return; }
    view.extra = '';
    if (await change(shopping, current => addExtra(current, text), `${text.trim()} added.`)) document.querySelector('[name=extra]')?.focus();
    else view.extra = text;
  };
  return [h('div', { class: 'sheet shopping' },
    h('header', { class: 'sheet-head' },
      h('div', {}, h('h1', {}, 'Shopping list'), h('p', { role: 'status' }, items.length ? `${got} of ${plural(items.length, 'item')} in the basket` : 'Nothing on it yet.')),
      items.length > 0 && h('div', { class: 'actions' },
        moreMenu([['Copy as text', () => copyText(listText(groups), 'Shopping list copied.'), 'copy'], ['Print', () => window.print(), 'print'], ['Clear list', () => change(shopping, emptyList, 'List cleared.'), 'clear']]))),
    h('div', { class: 'shopping-body' },
      h('aside', { class: 'sources' },
        h('h2', {}, 'From these recipes'),
        list.recipes.some(entry => findRecipe(entry.recipeId)) ? h('ul', {}, list.recipes.map(source)) : h('p', {}, 'Open a recipe and choose Add to shopping list, or add a whole week at once. ', h('a', { class: 'link', href: '#week', key: 'to-week' }, 'Go to the week'))),
      h('div', { class: 'by-hand' }, h('form', { class: 'extra', onsubmit: add }, h('label', { class: 'field' }, h('span', {}, 'Anything else?'), h('input', { name: 'extra', type: 'text', value: view.extra, oninput: event => { view.extra = event.target.value; }, key: 'extra', maxlength: 80, autocomplete: 'off', placeholder: 'Coffee' })), h('button', { class: 'button primary', type: 'submit', key: 'add-extra' }, 'Add')),
        byHand && h('section', { 'aria-label': BY_HAND }, h('ul', { class: 'to-buy' }, byHand.items.map(row)))),
      h('div', { class: 'aisles' }, groups.filter(group => group !== byHand).map(({ aisle, items: rows }) => h('section', { 'aria-label': aisle }, h('h2', {}, aisle), h('ul', { class: 'to-buy' }, rows.map(row)))))))];
}
