import { h, button, render, toast, plural } from '../app-kit/ui.js';
import { backupDialog } from '../app-kit/backup.js';
import { mergeBackup, packBackup, readBackup } from './backup.js';
import { combine } from './shopping.js';
import { kitchen } from './kitchen.js';
import { draftOf, loadDrafts } from './drafts.js';
import { openEditor } from './views/editor.js';
import { bringBack, deleted, recipes, shopping, plan, anyRecipe, changeAll } from './state.js';
import { couldNotOpen, isLibrary, openLibrary } from './library.js';
import { arrive, clearGoing, remember, settle, still } from './motion.js';
import { closeMenus, iconButton, openTimer, rolling, timerStrip, updateClocks } from './views/parts.js';
import { contentsView } from './views/contents.js';
import { narrow, recipeView } from './views/recipe.js';
import { shoppingView } from './views/shopping.js';
import { weekView } from './views/week.js';
import { openCook } from './views/cook.js';
import { openAdd } from './views/add.js';
import { missingView, openingView } from './views/opening.js';
import './ambient.js';

const main = document.querySelector('#main');
const nav = document.querySelector('#nav');
const dock = document.querySelector('#dock');
const VIEWS = { '': ['Recipes', contentsView], week: ['This week', weekView], shopping: ['Shopping list', shoppingView] };
let cooking = null;
let cookingId = '';
let turning = null;
let drawnAt = null;

function readAddress() {
  const [page, id = ''] = location.hash.slice(1).split('/');
  const wanted = decodeURIComponent(id);
  const recipe = anyRecipe(wanted);
  if ((page === 'recipe' || page === 'cook') && recipe) return { page: page === 'cook' && !recipe.steps.length ? 'recipe' : page, recipe };
  // A library recipe not opened yet this visit: say so while it comes, then draw it.
  if ((page === 'recipe' || page === 'cook') && isLibrary(wanted)) return { page: 'opening', opening: wanted };
  if ((page === 'recipe' || page === 'cook') && wanted) return { page: 'missing', missing: wanted };
  return { page: VIEWS[page] ? page : '' };
}

function drawNav(page) {
  const waiting = combine(shopping.data, recipes.data).flatMap(group => group.items).filter(item => !item.checked).length;
  render(nav, Object.entries(VIEWS).map(([name, [label]]) => h('a', { href: `#${name}`, key: `nav-${name}`, keep: `nav-${name}`, 'aria-current': page === name ? 'page' : !name && ['recipe', 'cook', 'opening'].includes(page) && 'true' }, label, name === 'shopping' && waiting > 0 && h('span', { class: 'count', 'data-move': 'waiting', 'data-enter': 'pop' }, h('span', { class: 'sr-only' }, ', '), rolling('waiting', waiting, String(waiting)), h('span', { class: 'sr-only' }, ' to buy')))));
}
/** Away from cook mode, running timers and your place in a recipe stay at the foot of the page. */
function drawDock(page) {
  const place = kitchen.cooking;
  const recipe = place && page !== 'cook' && anyRecipe(place.recipeId);
  dock.hidden = page === 'cook' || (!recipe && !kitchen.timers.length);
  render(dock,
    recipe && h('div', { class: 'resume', 'data-move': 'resume', 'data-enter': 'up' },
      h('a', { href: `#cook/${recipe.id}`, key: 'resume' }, h('strong', {}, 'Back to cooking'), h('span', {}, `Step ${place.step + 1}, ${recipe.title}`)),
      iconButton('close', 'Stop cooking this', () => { kitchen.stopCooking(); toast(`Stopped cooking ${recipe.title}.`, { label: 'Undo', run: () => kitchen.cookAt(place.recipeId, place.step) }); }, { key: 'stop-cooking' })),
    page !== 'cook' && timerStrip(openTimer, recipe && innerWidth > 800 ? 300 : 0));
}

function draw() {
  const { page, recipe, opening, missing } = readAddress();
  const gone = missing && deleted.data.find(entry => entry.id === missing);
  document.body.classList.toggle('cooking', page === 'cook');
  document.title = `${page === 'cook' ? `Cooking ${recipe.title}` : recipe?.title ?? (opening ? 'Opening a recipe' : missing ? 'Recipe not found' : page ? VIEWS[page][0] : 'Keep your recipes')} · TDS Cookbook`;
  if (page !== 'cook' || cookingId !== recipe.id) { cooking?.close(); cooking = null; cookingId = ''; }
  if (page === 'cook' && cookingId) cooking?.update();
  else if (page === 'cook') { cookingId = recipe.id; cooking = openCook(main, recipe); }
  else if (opening) { main.removeAttribute('style'); render(main, openingView(opening, couldNotOpen(opening), () => openLibrary(opening).then(update, update))); }
  else if (missing) { main.removeAttribute('style'); render(main, missingView(gone, bringBack)); }
  else { main.removeAttribute('style'); render(main, page === 'recipe' ? recipeView(recipe) : VIEWS[page][1]({ update })); }
  drawNav(opening || missing ? 'recipe' : page);
  drawDock(page);
  drawnAt = location.hash;
}
/** Something on this screen changed. If the address has too, a new screen is already on its way. */
function update() {
  if (drawnAt !== location.hash) return;
  const before = remember();
  draw();
  settle(before);
}

const TABS = Object.keys(VIEWS);
/** The picture to carry from one screen to the next: the one that was tapped, or whichever is in view. */
function carried(id, tapped) {
  const shown = node => { const box = node.getBoundingClientRect(); return box.width > 0 && box.bottom > 0 && box.top < innerHeight; };
  const pictures = [...main.querySelectorAll(id ? `[data-art="${CSS.escape(id)}"]` : '.pulled')].filter(shown);
  return pictures.find(picture => tapped?.contains(picture)) ?? pictures[0] ?? main.querySelector('.pulled');
}

/** Moving between screens carries the dish across, where the browser can. */
let tapped = null;
let plate = null;
function carry(node) {
  if (plate) plate.style.viewTransitionName = '';
  plate = node ?? null;
  if (plate) plate.style.viewTransitionName = 'plate';
}
/** When the last message was put up, so a change of screen can tell an old one from one that came with it. */
const FRESH = 1200;
let toastAt = -Infinity;
new MutationObserver(changes => { if (changes.some(({ target, addedNodes }) => target.closest?.('.toast') || [...addedNodes].some(node => node.classList?.contains('toast')))) toastAt = performance.now(); })
  .observe(document.body, { childList: true, subtree: true });
function navigate(event) {
  const [, page, id] = new URL(event.oldURL).hash.match(/^#(\w*)\/?(.*)$/) ?? [];
  const next = readAddress();
  const shared = next.recipe?.id ?? (id && decodeURIComponent(id));
  const link = tapped;
  tapped = null;
  // A fresh entry remembers the screen it was opened from, so Close in cook mode can step back to it rather than pile up history.
  const fresh = !history.state;
  if (fresh) history.replaceState({ from: new URL(event.oldURL).hash }, '');
  const turn = () => {
    // A message belongs to the screen it was said on. One said just now, as the screen changes ("Recipe saved."), comes along.
    if (readAddress().page === 'cook' || performance.now() - toastAt > FRESH) document.querySelector('.toast:popover-open')?.hidePopover();
    clearGoing();
    draw();
    window.scrollTo(0, history.state?.top ?? 0);
    // Back from cooking, focus returns to the button that started it.
    (main.querySelector('.cook-foot [data-key=next]') ?? (page === 'cook' ? main.querySelector('[data-key=cook]') : null) ?? main).focus({ preventScroll: true });
    const landing = shared ? carried(shared) : null;
    if (fresh) arrive(main, { except: landing }); // A page gone back to is just as it was left.
    return landing;
  };
  turning?.skipTransition();
  if (!document.startViewTransition || still()) { turn(); return; }
  carry(shared ? carried(shared, link) : null);
  const toward = TABS.indexOf(next.page) - TABS.indexOf(page);
  document.documentElement.dataset.turn = next.recipe || id || !toward ? '' : toward > 0 ? 'on' : 'back';
  const mine = turning = document.startViewTransition(() => carry(turn()));
  mine.ready.catch(() => {});
  mine.finished.catch(() => {}).finally(() => { if (turning === mine) { turning = null; carry(null); } });
}

kitchen.on({
  tick: updateClocks,
  done: timer => { update(); toast(`${timer.name} is done.`); },
  unsaved: () => toast('This browser isn’t saving, so timers will be lost if the page reloads.')
});

// On a phone it says only “Add”, so it fits beside the name of the book; its name stays “Add recipe”.
document.querySelector('#new').append(button('Add recipe', () => openAdd(), { icon: 'plus', key: 'new' }));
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
    // Say by name which of this device's recipes the backup's copy will replace, so nothing goes quietly.
    const titles = new Set(backup.recipes.map(recipe => recipe.title.toLowerCase()));
    const replaced = recipes.data.filter(recipe => titles.has(recipe.title.toLowerCase())).map(recipe => `“${recipe.title}”`);
    const swap = replaced.length ? ` It replaces ${replaced.length > 3 ? `${replaced.slice(0, 3).join(', ')} and ${plural(replaced.length - 3, 'more recipe')}` : new Intl.ListFormat('en').format(replaced)} here with the backup’s copy.` : '';
    return { summary: `This backup has ${new Intl.ListFormat('en').format(holds)}.${swap} Everything else you have stays.`, apply };
  }
}));
document.addEventListener('click', closeMenus);
document.addEventListener('keydown', closeMenus);
document.querySelector('.skip').addEventListener('click', event => { event.preventDefault(); main.focus(); });

await recipes.load();
await Promise.all([shopping.load(), plan.load(), deleted.load(), kitchen.load(), loadDrafts()]);
for (const store of [recipes, shopping, plan, deleted, kitchen]) store.subscribe(update);
draw();
history.scrollRestoration = 'manual';
window.scrollTo(0, history.state?.top ?? 0);
arrive(main, { served: true });
// A recipe someone was typing when they left is still waiting for them, as in Inventory.
const started = draftOf('new');
if (started) setTimeout(() => toast(started.title ? `You started “${started.title}” and haven’t saved it.` : 'You started a recipe and haven’t saved it.', { label: 'Finish it', run: () => openEditor() }), 600);
window.addEventListener('hashchange', navigate);
// Something handed to the cookbook: Android's share sheet, an iPhone Shortcut or a bookmarklet opens it with ?url=, ?text=
// or ?title=, and files shared on Android wait in a cache (see sw.js). Add opens with it, and the address is tidied so a
// reload doesn't add it twice.
async function sharedIn() {
  const given = new URLSearchParams(location.search);
  const [url, text, title] = ['url', 'text', 'title'].map(name => (given.get(name) ?? '').trim());
  const count = Number(given.get('shared') ?? 0);
  if (!url && !text && !title && !count) return;
  history.replaceState(history.state, '', location.pathname + location.hash);
  if (count && 'caches' in window) {
    const cache = await caches.open('tds:cookbook:shared').catch(() => null);
    const files = [];
    for (let index = 0; cache && index < count; index++) {
      const kept = await cache.match(new URL(`shared/${index}`, location.href).href).catch(() => null);
      if (kept) files.push(new File([await kept.blob()], decodeURIComponent(kept.headers.get('x-name') ?? `shared-${index}`), { type: kept.headers.get('content-type') ?? '' }));
    }
    caches.delete('tds:cookbook:shared').catch(() => {});
    if (files.length) { openAdd({ files }); return; }
  }
  const link = url || (text.length < 300 && text.match(/https?:\/\/\S+/)?.[0]) || '';
  const words = text.includes('\n') || text.length > 90 ? [title, text].filter(Boolean).join('\n') : text || title;
  const shared = link ? (url ? url : text) : words;
  if (shared) openAdd({ query: shared });
}
sharedIn();
// A file dropped anywhere on the page opens Add with it, rather than the browser leaving the cookbook to show the file.
document.addEventListener('dragover', event => { if (event.dataTransfer?.types.includes('Files')) event.preventDefault(); });
document.addEventListener('drop', event => {
  if (event.defaultPrevented || !event.dataTransfer?.files.length) return;
  event.preventDefault();
  if (document.querySelector('dialog[open]')) return; // Add takes its own drops; the form is left as it is.
  openAdd({ files: [...event.dataTransfer.files] });
});
// Going back returns to the same place in the contents, so the dish has somewhere to land.
// Where the page came from stays with it. A window's hold on the entry doesn't outlive a reload, where no window is open.
const keepPlace = () => { const { sheet, ...kept } = history.state ?? {}; history.replaceState({ ...kept, top: window.scrollY }, ''); };
document.addEventListener('click', event => { tapped = event.target.closest('a[href^="#"]'); if (tapped) keepPlace(); }, true);
window.addEventListener('pagehide', keepPlace);
// A tap while a page is still turning lands on the picture of it. Finish the turn and pass the tap on to what is really there.
document.addEventListener('click', async ({ target, clientX, clientY }) => {
  if (!turning || target !== document.documentElement) return;
  turning.skipTransition();
  await turning.finished.catch(() => {});
  document.elementFromPoint(clientX, clientY)?.closest('a, button, input, summary')?.click();
});
// Messages sit above the dock, whatever its height, so they never cover a timer.
new ResizeObserver(() => document.documentElement.style.setProperty('--dock', `${dock.offsetHeight}px`)).observe(dock);
// Crossing into phone width swaps the recipe's tall picture for a wide one.
narrow.addEventListener('change', () => { if (readAddress().page === 'recipe') update(); });
let resizing = 0;
window.addEventListener('resize', () => { cancelAnimationFrame(resizing); resizing = requestAnimationFrame(() => { if (kitchen.timers.length || cookingId) draw(); }); });
