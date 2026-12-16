import { h, button, openDialog, dialogHeader } from '../../app-kit/ui.js';
import { addDays, addMeal, isoDate, planned, removeMeal, weekOf } from '../plan.js';
import { inOrder } from '../domain.js';
import { addRecipes } from '../shopping.js';
import { kitchen } from '../kitchen.js';
import { plan, recipes, shopping, view, change } from '../state.js';
import { iconButton, picture } from './parts.js';

const dayName = (date, weekday = 'long') => date.toLocaleDateString(undefined, { weekday });
const dayAndDate = date => date.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
const shownWeek = () => weekOf(addDays(new Date(), view.weekOffset * 7));
const pickList = entries => h('ul', { class: 'pick' }, entries.map(({ key, text, detail, art, run }) => h('li', {}, h('button', { type: 'button', key, onclick: run }, art, h('span', {}, h('strong', {}, text), detail && h('span', {}, detail))))));

/** Choose a day for a recipe, starting from today. */
export function planDialog(recipe) {
  openDialog({ label: `Plan ${recipe.title}`, className: 'picker', build: ({ close }) => [
    dialogHeader('Which day?', recipe.title, close),
    h('div', { class: 'dialog-body' }, pickList(Array.from({ length: 7 }, (_, index) => addDays(new Date(), index)).map((date, index) => ({
      key: `day-${index}`, text: index === 0 ? 'Today' : dayAndDate(date), detail: planned(plan.data, isoDate(date), recipes.data).map(meal => meal.title).join(', '),
      run: () => { close(); change(plan, week => addMeal(week, isoDate(date), recipe.id), `Planned for ${index === 0 ? 'today' : dayName(date)}.`); }
    })))) ] });
}
function recipeDialog(date) {
  openDialog({ label: `Add to ${dayAndDate(date)}`, className: 'picker', build: ({ close }) => [
    dialogHeader(dayAndDate(date), 'Choose a recipe.', close),
    h('div', { class: 'dialog-body' }, pickList(inOrder(recipes.data).map(recipe => ({ key: `pick-${recipe.id}`, text: recipe.title, detail: recipe.category, art: picture(recipe, 'dish'), run: () => { close(); change(plan, week => addMeal(week, isoDate(date), recipe.id)); } })))) ] });
}
function meal(recipe, date) {
  const day = isoDate(date);
  return h('li', { class: 'meal' },
    h('a', { href: `#recipe/${recipe.id}`, key: `meal-${day}-${recipe.id}` }, picture(recipe, 'dish'), h('strong', {}, recipe.title)),
    h('div', { class: 'meal-actions' },
      h('button', { type: 'button', class: 'text-button', key: `remove-${day}-${recipe.id}`, 'aria-label': `Remove ${recipe.title} from ${dayName(date)}`, onclick: () => change(plan, week => removeMeal(week, day, recipe.id), `${recipe.title} removed.`) }, 'Remove')));
}

export function weekView({ update }) {
  const days = shownWeek();
  const today = isoDate(new Date());
  const meals = days.flatMap(date => planned(plan.data, isoDate(date), recipes.data));
  const turn = amount => { view.weekOffset = amount ? view.weekOffset + amount : 0; update(); };
  const month = date => date.toLocaleDateString(undefined, { month: 'long', day: 'numeric' });
  const shop = () => change(shopping, list => addRecipes(list, [...new Set(meals.map(recipe => recipe.id))].map(recipeId => ({ recipeId, factor: kitchen.sizeOf(recipeId) * meals.filter(entry => entry.id === recipeId).length }))), 'The week is on your shopping list.');
  return [h('div', { class: 'sheet' },
    h('header', { class: 'sheet-head' },
      h('div', {}, h('h1', {}, view.weekOffset === 0 ? 'This week' : view.weekOffset === 1 ? 'Next week' : `Week of ${month(days[0])}`), h('p', { role: 'status' }, `${month(days[0])} to ${month(days[6])}`)),
      h('div', { class: 'actions' },
        iconButton('back', 'Week before', () => turn(-1), { key: 'week-back' }), view.weekOffset !== 0 && button('Today', () => turn(0), { key: 'week-today' }), iconButton('next', 'Week after', () => turn(1), { key: 'week-next' }),
        button('Shop for this week', shop, { kind: 'primary', key: 'week-shop', disabled: !meals.length }))),
    h('ol', { class: 'days' }, days.map(date => {
      const day = isoDate(date);
      return h('li', { class: day === today ? 'today' : day < today ? 'past' : '', 'aria-current': day === today && 'date' },
        h('h2', {}, h('span', {}, dayName(date)), h('span', { class: 'numeral' }, date.getDate())),
        h('ul', {}, planned(plan.data, day, recipes.data).map(recipe => meal(recipe, date))),
        h('button', { type: 'button', class: 'add-meal', key: `add-${day}`, 'aria-label': `Add a recipe to ${dayName(date)}`, disabled: !recipes.data.length, onclick: () => recipeDialog(date) }, 'Add meal'));
    })))];
}
