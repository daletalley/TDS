import { h, button, openDialog, dialogHeader } from '../../app-kit/ui.js';
import { addDays, addMeal, isoDate, planned, removeMeal, weekOf } from '../plan.js';
import { inOrder } from '../domain.js';
import { addRecipes } from '../shopping.js';
import { kitchen } from '../kitchen.js';
import { plan, recipes, shopping, view, change, changeKeeping } from '../state.js';
import { launchFrom, turnTo } from '../motion.js';
import { glyph, iconButton, linkButton, picture } from './parts.js';
import { openAdd } from './add.js';

const dayName = (date, weekday = 'long') => date.toLocaleDateString(undefined, { weekday });
const dayAndDate = date => date.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
/** "Wed, Dec 30": short enough to stay on one line in the day picker on the smallest phones. */
const shortDate = date => date.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
/** "Dec 21 – 27", or "Dec 28 – Jan 3" when the week runs into the next month. */
const weekSpan = (first, last) => {
  const month = date => date.toLocaleDateString(undefined, { month: 'short' });
  return `${month(first)} ${first.getDate()} – ${month(first) === month(last) ? '' : `${month(last)} `}${last.getDate()}`;
};
const shownWeek = () => weekOf(addDays(new Date(), view.weekOffset * 7));
const pickList = entries => h('ul', { class: 'pick' }, entries.map(({ key, text, detail, art, run }) => h('li', {}, h('button', { type: 'button', key, onclick: run }, art, h('span', {}, h('strong', {}, text), detail && h('span', {}, detail))))));

/** Choose a day for a recipe, starting from today. */
export function planDialog(recipe) {
  openDialog({ label: `Plan ${recipe.title}`, className: 'picker', build: ({ close }) => [
    dialogHeader('Which day?', recipe.title, close),
    h('div', { class: 'dialog-body' }, pickList(Array.from({ length: 7 }, (_, index) => addDays(new Date(), index)).map((date, index) => ({
      key: `day-${index}`, art: h('span', { class: 'numeral', 'aria-hidden': 'true' }, date.getDate()), text: index === 0 ? 'Today' : shortDate(date), detail: planned(plan.data, isoDate(date), recipes.data).map(meal => meal.title).join(', '),
      run: () => { close(); changeKeeping(recipe, plan, week => addMeal(week, isoDate(date), recipe.id), `Planned for ${index === 0 ? 'today' : dayName(date)}.`); }
    })))) ] });
}
function recipeDialog(date) {
  openDialog({ label: `Add to ${dayAndDate(date)}`, className: 'picker', build: ({ close }) => [
    dialogHeader(dayAndDate(date), 'Choose a recipe.', close),
    h('div', { class: 'dialog-body' }, pickList(inOrder(recipes.data).map(recipe => ({ key: `pick-${recipe.id}`, text: recipe.title, detail: recipe.category, art: picture(recipe, 'dish'), run: event => { launchFrom(event.currentTarget.querySelector('.picture'), `meal-${isoDate(date)}-${recipe.id}`); close(); change(plan, week => addMeal(week, isoDate(date), recipe.id)); } })))) ] });
}
/** A place laid in pencil on a day with nothing planned yet. */
function setting() {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 120 80');
  svg.innerHTML = '<circle cx="60" cy="40" r="29"/><circle cx="60" cy="40" r="20"/><path d="M14 12v13c0 3 2 5 5 5s5-2 5-5V12M19 12v56M101 68V12c5 4 8 13 8 25h-8"/>';
  return h('span', { class: 'setting', 'aria-hidden': 'true' }, svg);
}
function meal(recipe, date) {
  const day = isoDate(date);
  return h('li', { class: 'meal', 'data-move': `meal-${day}-${recipe.id}` },
    h('a', { href: `#recipe/${recipe.id}`, key: `meal-${day}-${recipe.id}` }, picture(recipe, 'dish', { 'data-art': recipe.id }), h('strong', {}, recipe.title)),
    h('div', { class: 'meal-actions' },
      h('button', { type: 'button', class: 'text-button', key: `remove-${day}-${recipe.id}`, 'aria-label': `Remove ${recipe.title} from ${dayName(date)}`, onclick: () => change(plan, week => removeMeal(week, day, recipe.id), `${recipe.title} removed.`) }, 'Remove')));
}

export function weekView({ update }) {
  const days = shownWeek();
  const today = isoDate(new Date());
  const meals = days.flatMap(date => planned(plan.data, isoDate(date), recipes.data));
  const turn = amount => { turnTo(amount || -view.weekOffset); view.weekOffset = amount ? view.weekOffset + amount : 0; update(); };
  const month = date => date.toLocaleDateString(undefined, { month: 'long', day: 'numeric' });
  const shop = () => change(shopping, list => addRecipes(list, [...new Set(meals.map(recipe => recipe.id))].map(recipeId => ({ recipeId, factor: kitchen.sizeOf(recipeId) * meals.filter(entry => entry.id === recipeId).length }))), 'The week is on your shopping list.');
  return [h('div', { class: 'sheet' },
    h('header', { class: 'sheet-head' },
      h('div', {}, h('h1', { 'data-arrive': true, 'data-move': `week-${view.weekOffset}` }, view.weekOffset === 0 ? 'This week' : view.weekOffset === 1 ? 'Next week' : `Week of ${month(days[0])}`), h('p', { role: 'status', 'data-move': `dates-${view.weekOffset}` }, weekSpan(days[0], days[6]))),
      h('div', { class: 'actions' },
        h('button', { type: 'button', class: 'button week-turn', key: 'week-back', keep: 'week-back', 'data-move': 'week-back', 'aria-label': 'Week before', onclick: () => turn(-1) }, glyph('back'), h('span', {}, 'Last week')), view.weekOffset !== 0 && button('Today', () => turn(0), { key: 'week-today', 'data-move': 'week-today', 'data-enter': 'fade' }), h('button', { type: 'button', class: 'button week-turn', key: 'week-next', keep: 'week-next', 'data-move': 'week-next', 'aria-label': 'Week after', onclick: () => turn(1) }, h('span', {}, 'Next week'), glyph('next')),
        // Only offered once there is something planned to shop for.
        meals.length > 0 && button('Shop for this week', shop, { kind: 'primary', key: 'week-shop', keep: 'week-shop', 'data-move': 'week-shop', 'data-enter': 'fade' }))),
    !recipes.data.length && h('p', { class: 'none', 'data-move': 'week-none' }, 'There are no recipes to plan yet. ', linkButton('Add recipe', () => openAdd(), 'week-add')),
    recipes.data.length > 0 && !meals.length && h('p', { class: 'week-hint', 'data-move': 'week-hint', 'data-enter': 'fade' }, view.weekOffset < 0 ? 'Nothing was planned that week.' : 'Nothing planned yet. Choose Add meal on a day, and once a few are in, put the whole week on your shopping list in one tap.'),
    h('ol', { class: 'days' }, days.map(date => {
      const day = isoDate(date);
      return h('li', { 'data-move': day, 'data-arrive': true, class: day === today ? 'today' : day < today ? 'past' : '', 'aria-current': day === today && 'date' },
        h('h2', {}, h('span', {}, day === today ? h('em', { class: 'today-tag' }, 'Today') : dayName(date)), h('span', { class: 'numeral' }, date.getDate())),
        h('ul', {}, planned(plan.data, day, recipes.data).map(recipe => meal(recipe, date))),
        day >= today && !planned(plan.data, day, recipes.data).length && setting(),
        // A day already gone can still be filled in, so the button stays, but quietly.
        h('button', { type: 'button', class: 'add-meal', key: `add-${day}`, 'aria-label': `Add a recipe to ${dayName(date)}`, disabled: !recipes.data.length, onclick: () => recipeDialog(date) }, glyph('plus'), h('span', {}, 'Add meal')));
    })))];
}
