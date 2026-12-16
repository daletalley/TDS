import { h, button, render, toast, plural } from '../app-kit/ui.js';
import { backupDialog } from '../app-kit/backup.js';
import { mergeBackup, packBackup, readBackup } from './backup.js';
import { combine } from './shopping.js';
import { kitchen } from './kitchen.js';
import { loadDrafts } from './drafts.js';
import { deleted, recipes, shopping, plan, findRecipe, changeAll } from './state.js';
import { closeMenus, iconButton, openTimer, timerStrip, updateClocks } from './views/parts.js';
import { contentsView } from './views/contents.js';
import { recipeView } from './views/recipe.js';
import { shoppingView } from './views/shopping.js';
import { weekView } from './views/week.js';
import { openCook } from './views/cook.js';
import { openEditor } from './views/editor.js';

const main = document.querySelector('#main');
const nav = document.querySelector('#nav');
const dock = document.querySelector('#dock');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const VIEWS = { '': ['Recipes', contentsView], week: ['This week', weekView], shopping: ['Shopping list', shoppingView] };
let cooking = null;
let cookingId = '';
let turning = null;

function readAddress() {
  const [page, id = ''] = location.hash.slice(1).split('/');
  const recipe = findRecipe(decodeURIComponent(id));
  if ((page === 'recipe' || page === 'cook') && recipe) return { page: page === 'cook' && !recipe.steps.length ? 'recipe' : page, recipe };
  return { page: VIEWS[page] ? page : '' };
}

function drawNav(page) {
  const waiting = combine(shopping.data, recipes.data).flatMap(group => group.items).filter(item => !item.checked).length;
  render(nav, Object.entries(VIEWS).map(([name, [label]]) => h('a', { href: `#${name}`, key: `nav-${name}`, 'aria-current': page === name && 'page' }, label, name === 'shopping' && waiting > 0 && h('span', { class: 'count' }, h('span', { class: 'sr-only' }, ', '), waiting, h('span', { class: 'sr-only' }, ' to buy')))));
}
/** Away from cook mode, running timers and your place in a recipe stay at the foot of the page. */
function drawDock(page) {
  const place = kitchen.cooking;
  const recipe = place && page !== 'cook' && findRecipe(place.recipeId);
  dock.hidden = page === 'cook' || (!recipe && !kitchen.timers.length);
  render(dock,
    recipe && h('div', { class: 'resume' },
      h('a', { href: `#cook/${recipe.id}`, key: 'resume' }, h('strong', {}, 'Back to cooking'), h('span', {}, `Step ${place.step + 1}, ${recipe.title}`)),
      iconButton('close', 'Stop cooking this', () => { kitchen.stopCooking(); toast(`Stopped cooking ${recipe.title}.`, { label: 'Undo', run: () => kitchen.cookAt(place.recipeId, place.step) }); }, { key: 'stop-cooking' })),
    page !== 'cook' && timerStrip(openTimer, recipe && innerWidth > 800 ? 300 : 0));
}

function update() {
  const { page, recipe } = readAddress();
  document.body.classList.toggle('cooking', page === 'cook');
  document.title = `${page === 'cook' ? `Cooking ${recipe.title}` : recipe?.title ?? (page ? VIEWS[page][0] : 'Keep your recipes')} · TDS Cookbook`;
  if (page !== 'cook' || cookingId !== recipe.id) { cooking?.close(); cooking = null; cookingId = ''; }
  if (page === 'cook' && cookingId) cooking?.update();
  else if (page === 'cook') { cookingId = recipe.id; cooking = openCook(main, recipe); }
  else { main.removeAttribute('style'); render(main, page === 'recipe' ? recipeView(recipe) : VIEWS[page][1]({ update })); }
  drawNav(page);
  drawDock(page);
}

/** Moving between the contents and a recipe carries the illustration across, where the browser can. */
function navigate(event) {
  const from = event?.oldURL?.split('#recipe/')[1];
  const { recipe, page } = readAddress();
  const shared = page === 'cook' ? null : recipe?.id ?? from;
  const name = id => { const art = id && document.querySelector(`[data-art="${CSS.escape(id)}"]`); if (art) art.style.viewTransitionName = 'plate'; };
  const turn = () => {
    if (page === 'cook') document.querySelector('.toast:popover-open')?.hidePopover(); // The step has to be readable.
    update();
    window.scrollTo(0, 0);
    if (page === 'cook') main.querySelector('[data-key=next]').focus({ preventScroll: true });
    else main.focus({ preventScroll: true });
  };
  turning?.skipTransition();
  if (!document.startViewTransition || calm.matches) { turn(); return; }
  name(shared);
  turning = document.startViewTransition(() => { turn(); name(shared); });
  turning.finished.catch(() => {}).finally(() => { turning = null; document.querySelectorAll('[data-art]').forEach(art => { art.style.viewTransitionName = ''; }); });
  turning.ready.catch(() => {});
}

kitchen.on({
  tick: updateClocks,
  done: timer => { update(); toast(`${timer.name} is done.`); },
  unsaved: () => toast('This browser isn’t saving, so timers will be lost if the page reloads.')
});

document.querySelector('#new').append(button('Add recipe', () => openEditor(), { icon: 'plus', key: 'new' }));
document.querySelector('#backup').addEventListener('click', () => backupDialog({
  name: 'TDS Cookbook', data: packBackup(recipes.data, plan.data, shopping.data),
  read: file => {
    const backup = readBackup(file);
    const meals = Object.values(backup.plan).flat().length;
    const listed = backup.shopping.recipes.length + backup.shopping.extras.length;
    const holds = [plural(backup.recipes.length, 'recipe'), meals && plural(meals, 'planned meal'), listed && `a shopping list with ${plural(listed, 'entry', 'entries')}`].filter(Boolean);
    const apply = () => {
      const merged = mergeBackup({ recipes: recipes.data, plan: plan.data, shopping: shopping.data }, backup);
      return changeAll([[recipes, () => merged.recipes], [plan, () => merged.plan], [shopping, () => merged.shopping]], 'Backup restored.');
    };
    return { summary: `This backup has ${new Intl.ListFormat('en').format(holds)}. Recipes with the same title are replaced. Everything else you have stays.`, apply };
  }
}));
document.addEventListener('click', closeMenus);
document.addEventListener('keydown', closeMenus);
document.querySelector('.skip').addEventListener('click', event => { event.preventDefault(); main.focus(); });

await recipes.load();
await Promise.all([shopping.load(), plan.load(), deleted.load(), kitchen.load(), loadDrafts()]);
for (const store of [recipes, shopping, plan, deleted, kitchen]) store.subscribe(update);
update();
window.addEventListener('hashchange', navigate);
// Messages sit above the dock, whatever its height, so they never cover a timer.
new ResizeObserver(() => document.documentElement.style.setProperty('--dock', `${dock.offsetHeight}px`)).observe(dock);
let resizing = 0;
window.addEventListener('resize', () => { cancelAnimationFrame(resizing); resizing = requestAnimationFrame(() => { if (kitchen.timers.length || cookingId) update(); }); });
