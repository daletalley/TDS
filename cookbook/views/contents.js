import { h, button, dialogHeader, icon, openDialog, plural } from '../../app-kit/ui.js';
import { paperFor } from '../art/scene.js';
import { coverRecipe } from '../plan.js';
import { findRecipes, inOrder, isSample, totalTime, yieldText } from '../domain.js';
import { bringBack, deleted, deleteRecipes, plan, recipes, view } from '../state.js';
import { linkButton, picture, timingOf } from './parts.js';
import { openAdd } from './add.js';

function cover() {
  const { recipe, planned } = coverRecipe(inOrder(recipes.data), plan.data, new Date());
  const { paper, ink } = paperFor(recipe);
  const length = recipe.title.length;
  return h('section', { class: 'cover', 'aria-labelledby': 'cover-title', style: { '--paper': paper, '--on-paper': ink, '--fit': length < 22 ? 1 : length < 34 ? .8 : length < 80 ? .62 : .42 } },
    picture(recipe, 'cover', { 'data-art': recipe.id }),
    h('div', { class: 'cover-text' },
      h('p', { class: 'kicker' }, planned ? 'On the menu today' : 'From your cookbook'),
      h('h1', { id: 'cover-title' }, h('a', { href: `#recipe/${recipe.id}` }, recipe.title)),
      h('p', { class: 'cover-facts' }, [recipe.servings && yieldText(recipe.servings), ...timingOf(recipe)].filter(Boolean).join(', ')),
      h('div', { class: 'actions' },
        h('a', { class: 'button solid', href: `#cook/${recipe.id}`, key: 'cover-cook' }, 'Start cooking'),
        h('a', { class: 'cover-read', href: `#recipe/${recipe.id}`, key: 'cover-read' }, 'See the recipe'))));
}

const entry = (recipe, page, lead) => h('li', { class: lead ? 'lead' : '' }, h('a', { class: 'entry', href: `#recipe/${recipe.id}`, key: `recipe-${recipe.id}` },
  picture(recipe, 'tile', { 'data-art': recipe.id }),
  h('span', { class: 'folio', 'aria-hidden': 'true' }, page),
  h('span', { class: 'entry-text' }, h('strong', {}, recipe.title), h('span', {}, [recipe.category, totalTime(recipe) && `${totalTime(recipe)} total`].filter(Boolean).join(', ')))));

/** Deleted recipes, each with a way back. */
function deletedDialog() {
  openDialog({ label: 'Deleted recipes', className: 'picker', build: ({ close }) => [
    dialogHeader('Deleted recipes', 'The last 30 stay here in case you want one back.', close),
    h('div', { class: 'dialog-body' }, h('ul', { class: 'gone' }, deleted.data.map(recipe => h('li', {}, picture(recipe, 'dish'), h('strong', {}, recipe.title),
      button('Put back', () => { close(); bringBack(recipe); }, { key: `back-${recipe.id}`, 'aria-label': `Put back ${recipe.title}` })))))
  ] });
}
const deletedLink = () => deleted.data.length > 0 && h('p', { class: 'samples' }, linkButton(`Deleted recipes (${deleted.data.length})`, deletedDialog, 'deleted'));

export function contentsView({ update }) {
  if (!recipes.data.length) {
    return [h('section', { class: 'blank' }, h('h1', {}, 'Your cookbook is empty'), h('p', {}, 'Look one up, paste a link, or use a photo. The cover is drawn from its ingredients.'), button('Add recipe', () => openAdd(), { kind: 'primary', icon: 'plus', key: 'first' }), deletedLink())];
  }
  const all = inOrder(recipes.data);
  const categories = [...new Set(all.map(recipe => recipe.category).filter(Boolean))].sort();
  if (!categories.includes(view.category)) view.category = '';
  const shown = findRecipes(all, view);
  const pick = category => { view.category = category; update(); };
  return [
    cover(),
    h('section', { class: 'contents', 'aria-labelledby': 'contents-title' },
      h('header', { class: 'contents-head' },
        h('h2', { id: 'contents-title' }, 'Recipes'),
        h('label', { class: 'search' }, icon('search'), h('span', { class: 'sr-only' }, 'Search recipes'), h('input', { type: 'search', key: 'search', placeholder: 'Search recipes', value: view.query, oninput: event => { view.query = event.target.value; update(); } })),
        categories.length > 1 && h('div', { class: 'sections', role: 'group', 'aria-label': 'Show a section' }, ['', ...categories].map(category => h('button', { type: 'button', key: `section-${category}`, 'aria-pressed': String(view.category === category), onclick: () => pick(category) }, category || 'All')))),
      h('p', { class: 'sr-only', role: 'status' }, `${plural(shown.length, 'recipe')} shown`),
      shown.length ? h('nav', { class: 'recipe-list', 'aria-label': 'Recipes' }, h('ul', {}, shown.map((recipe, index) => entry(recipe, all.indexOf(recipe) + 1, index === 0 && shown.length > 4))))
        : h('p', { class: 'none' }, `Nothing in your cookbook matches “${view.query}”. `, view.query.trim() && linkButton('Look for it online', () => openAdd({ query: view.query.trim() }), 'search-online'), ' ', linkButton('Show every recipe', () => { view.query = ''; pick(''); }, 'clear-search')),
      all.some(isSample) && h('p', { class: 'samples' }, 'These are sample recipes. ', linkButton('Remove them', () => deleteRecipes(recipes.data.filter(isSample), 'Sample recipes removed.'), 'remove-samples')),
      deletedLink())
  ];
}
