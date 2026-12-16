import { h, button, render, openDialog, dialogHeader, toast, copyText, icon, plural } from '../app-kit/ui.js';
import { createStore } from '../app-kit/store.js';
import { backupDialog } from '../app-kit/backup.js';
import * as cookbook from './domain.js';

const SCALES = [.5, 1, 2, 3];
const main = document.querySelector('#main');
const sidebar = document.querySelector('#sidebar');
const store = createStore({ storage: window.TDSStorage, key: 'tds:cookbook:recipes:v1', initial: cookbook.starter, restore: async saved => cookbook.normalize(saved) });
const view = { query: '', category: '', selected: '', scale: 1 };

async function change(update, message) {
  try {
    await store.commit(update);
    toast(message, { label: 'Undo', run: () => store.undo().catch(error => toast(error.message)) });
    return true;
  } catch (error) { toast(error.message); return false; }
}

function select(recipeId) {
  Object.assign(view, { selected: recipeId, scale: 1 });
  update();
  if (matchMedia('(max-width: 800px)').matches) main.scrollIntoView({ block: 'start' });
}

function update() {
  const recipes = store.data;
  const categories = [...new Set(recipes.map(recipe => recipe.category).filter(Boolean))].sort();
  if (!categories.includes(view.category)) view.category = '';
  const shown = cookbook.findRecipes(recipes, view);
  const recipe = recipes.find(entry => entry.id === view.selected) ?? shown[0] ?? recipes[0];
  view.selected = recipe?.id ?? '';
  render(sidebar,
    button('New recipe', () => editor(), { kind: 'primary', icon: 'plus', key: 'new' }),
    recipes.length > 0 && h('label', { class: 'search' }, icon('search'), h('span', { class: 'sr-only' }, 'Search recipes'), h('input', { type: 'search', key: 'search', placeholder: 'Search recipes', value: view.query, oninput: event => { view.query = event.target.value; update(); } })),
    categories.length > 1 && h('select', { key: 'category', 'aria-label': 'Category', onchange: event => { view.category = event.target.value; update(); } }, ['', ...categories].map(value => h('option', { value, selected: view.category === value }, value || 'All categories'))),
    h('nav', { class: 'recipe-list', 'aria-label': 'Recipes' }, shown.length ? shown.map(entry => h('button', { type: 'button', key: `recipe-${entry.id}`, 'aria-current': entry.id === view.selected && 'page', onclick: () => select(entry.id) }, h('strong', {}, entry.title), h('span', { class: 'small muted' }, [entry.category, entry.cookTime].filter(Boolean).join(' · ') || plural(entry.steps.length, 'step')))) : h('p', { class: 'small muted' }, recipes.length ? 'No matching recipes.' : '')));
  if (!recipe) {
    render(main, h('div', { class: 'card empty' }, h('h1', {}, 'Add your first recipe'), h('p', {}, 'Type it in, or paste the ingredients and steps.'), button('New recipe', () => editor(), { kind: 'primary', icon: 'plus', key: 'first' })));
    return;
  }
  const timing = [['Makes', recipe.servings && cookbook.scaleLine(recipe.servings, view.scale)], ['Prep', recipe.prepTime], ['Cook', recipe.cookTime]].filter(([, value]) => value);
  render(main,
    h('div', { class: 'page-head' },
      h('div', {}, h('h1', {}, recipe.title), recipe.tags.length > 0 && h('div', { class: 'tags' }, recipe.tags.map(tag => h('span', { class: 'tag' }, tag)))),
      h('div', { class: 'actions' },
        button('', () => window.print(), { kind: 'square', icon: 'print', key: 'print', 'aria-label': 'Print recipe' }),
        button('Edit', () => editor(recipe), { icon: 'edit', key: 'edit' }),
        button('Start cooking', () => cook(recipe), { kind: 'primary', key: 'cook', disabled: !recipe.steps.length }))),
    timing.length > 0 && h('dl', { class: 'timing' }, timing.map(([term, value]) => h('div', {}, h('dt', {}, term), h('dd', {}, value)))),
    h('div', { class: 'recipe' },
      h('section', { class: 'card' },
        h('header', { class: 'card-head' }, h('h2', {}, 'Ingredients'), h('div', { class: 'scale', role: 'group', 'aria-label': 'Scale the recipe' }, SCALES.map(scale => h('button', { type: 'button', key: `scale-${scale}`, 'aria-pressed': String(view.scale === scale), onclick: () => { view.scale = scale; update(); } }, scale === .5 ? '½×' : `${scale}×`)))),
        h('ul', { class: 'ingredients' }, recipe.ingredients.map(line => h('li', {}, cookbook.scaleLine(line, view.scale)))),
        h('div', { class: 'card-body actions' }, button('Copy shopping list', () => copyText(cookbook.shoppingList(recipe, view.scale), 'Shopping list copied.'), { key: 'copy' }))),
      h('section', { class: 'card' }, h('header', { class: 'card-head' }, h('h2', {}, 'Method')), h('ol', { class: 'method' }, recipe.steps.map(step => h('li', {}, step))), view.scale !== 1 && h('p', { class: 'card-body small muted' }, 'Amounts and times written inside the steps are for the original size.'))),
    recipe.notes && h('section', {}, h('h2', { class: 'notes-title' }, 'Notes'), h('p', { class: 'notes muted' }, recipe.notes)));
}

function editor(recipe) {
  const field = (name, label, props = {}) => h('label', { class: `field ${props.wide ? 'wide' : ''}` }, h('span', {}, label),
    props.rows ? h('textarea', { name, rows: props.rows, placeholder: props.placeholder, value: [recipe?.[name] ?? ''].flat().join('\n') })
      : h('input', { name, type: 'text', maxlength: props.max, placeholder: props.placeholder, value: [recipe?.[name] ?? ''].flat().join(', ') }));
  openDialog({ label: recipe ? 'Edit recipe' : 'New recipe', build: ({ close }) => [h('form', { novalidate: true, onsubmit: async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const input = Object.fromEntries(new FormData(form));
    const recipeId = recipe?.id ?? crypto.randomUUID();
    const save = recipes => cookbook.saveRecipe(recipes, input, recipeId);
    try { save(store.data); } catch (error) { const note = form.querySelector('.notice'); note.textContent = error.message; note.hidden = false; note.scrollIntoView({ block: 'nearest' }); return; }
    if (await change(save, 'Recipe saved.')) { close(); Object.assign(view, { query: '', category: '' }); select(recipeId); }
  } },
  dialogHeader(recipe ? 'Edit recipe' : 'New recipe', null, close),
  h('div', { class: 'dialog-body form-grid' },
    field('title', 'Title', { wide: true, max: 90 }), field('category', 'Category', { max: 40, placeholder: 'Dinner' }), field('servings', 'Makes', { max: 32, placeholder: '4 servings' }), field('prepTime', 'Prep time', { max: 32, placeholder: '15 min' }), field('cookTime', 'Cook time', { max: 32, placeholder: '30 min' }),
    field('ingredients', 'Ingredients, one per line', { wide: true, rows: 7 }), field('steps', 'Steps, one per line', { wide: true, rows: 7 }), field('tags', 'Tags, separated by commas', { wide: true, max: 140 }), field('notes', 'Notes', { wide: true, rows: 3 }),
    h('p', { class: 'notice wide', role: 'alert', hidden: true })),
  h('footer', { class: 'dialog-foot' }, recipe && button('Delete', () => { close(); change(recipes => cookbook.removeRecipe(recipes, recipe.id), `${recipe.title} deleted.`); }, { kind: 'quiet danger push' }), button('Cancel', close), h('button', { class: 'button primary', type: 'submit' }, 'Save recipe')))] });
}

/** Full-screen steps in large type, with timers read from the recipe. The screen stays awake where supported. */
function cook(recipe) {
  let step = 0;
  let ends = 0;
  let wakeLock;
  const remaining = () => Math.max(0, Math.ceil((ends - Date.now()) / 1000));
  const clock = seconds => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  const dialog = openDialog({ label: `Cooking ${recipe.title}`, className: 'cook', build: ({ close, refresh }) => {
    const go = next => { step = next; refresh(); };
    const minutes = cookbook.stepMinutes(recipe.steps[step]);
    const last = step === recipe.steps.length - 1;
    return [
      dialogHeader(recipe.title, `Step ${step + 1} of ${recipe.steps.length}`, close),
      h('div', { class: 'step' },
        h('div', { class: 'progress' }, h('span', { style: { '--done': `${((step + 1) / recipe.steps.length) * 100}%` } })),
        h('p', { role: 'status' }, recipe.steps[step]),
        ends ? button(`${clock(remaining())} left. Stop timer`, () => { ends = 0; refresh(); }, { key: 'timer' }) : minutes > 0 && button(`Start ${minutes}-minute timer`, () => { ends = Date.now() + minutes * 60000; refresh(); }, { key: 'timer' })),
      h('footer', { class: 'dialog-foot' }, button('Back', () => go(step - 1), { disabled: step === 0, key: 'back' }), button(last ? 'Finish' : 'Next step', () => (last ? close() : go(step + 1)), { kind: 'primary', key: 'next' }))
    ];
  } });
  dialog.element.querySelector('[data-key=next]').focus();
  const tick = setInterval(() => {
    if (!ends) return;
    if (remaining()) { dialog.element.querySelector('[data-key=timer] span').textContent = `${clock(remaining())} left. Stop timer`; return; }
    ends = 0;
    dialog.refresh();
    toast('Time’s up.');
  }, 250);
  navigator.wakeLock?.request('screen').then(lock => { wakeLock = lock; if (!dialog.element.isConnected) lock.release(); }).catch(() => {});
  dialog.element.addEventListener('keydown', event => {
    if (event.key === 'ArrowRight') dialog.element.querySelector('[data-key=next]').click();
    if (event.key === 'ArrowLeft') dialog.element.querySelector('[data-key=back]').click();
  });
  dialog.element.addEventListener('close', () => { clearInterval(tick); wakeLock?.release(); });
}

document.querySelector('#backup').addEventListener('click', () => backupDialog({
  name: 'TDS Cookbook', data: store.data,
  read: file => {
    const incoming = cookbook.normalize(file);
    if (!incoming?.length) throw new Error('No recipes');
    return { summary: `This backup has ${plural(incoming.length, 'recipe')}. Recipes with the same title are replaced, and the rest of yours stay.`, apply: () => change(recipes => cookbook.mergeRecipes(recipes, incoming), 'Backup restored.') };
  }
}));
document.querySelector('.skip').addEventListener('click', event => { event.preventDefault(); main.focus(); });
store.subscribe(update);
store.load();
