import { h, button, dialogHeader, icon, openDialog, plural } from '../../app-kit/ui.js';
import { paperFor } from '../art/scene.js';
import { coverRecipe } from '../plan.js';
import { findRecipes, inOrder, isSample, totalTime, yieldText } from '../domain.js';
import { bringBack, deleted, deleteRecipes, plan, recipes, view } from '../state.js';
import { linkButton, picture, timingOf, titleText } from './parts.js';
import { openAdd } from './add.js';
import { browseLibrary, libraryFound, libraryResults, libraryWaiting } from './library.js';

/** Below this many recipes, the contents offer the library to look through. */
const SMALL = 12;

function cover() {
  const { recipe, planned } = coverRecipe(inOrder(recipes.data), plan.data, new Date());
  const { paper, ink } = paperFor(recipe);
  const length = recipe.title.length;
  return h('section', { class: 'cover', 'aria-labelledby': 'cover-title', style: { '--paper': paper, '--on-paper': ink, '--fit': length < 22 ? 1 : length < 34 ? .8 : length < 80 ? .62 : .42 } },
    picture(recipe, 'cover', { 'data-art': recipe.id, 'data-picture': 'cover' }),
    h('div', { class: 'cover-text' },
      h('p', { class: 'kicker', 'data-arrive': true }, planned ? 'On the menu today' : 'From your cookbook'),
      h('h1', { id: 'cover-title', 'data-arrive': true, 'data-ink': recipe.title }, h('a', { href: `#recipe/${recipe.id}` }, titleText(recipe.title))),
      h('p', { class: 'cover-facts', 'data-arrive': true, 'data-ink': `facts of ${recipe.title}` }, [recipe.servings && yieldText(recipe.servings), ...timingOf(recipe)].filter(Boolean).join(', ')),
      h('div', { class: 'actions', 'data-arrive': true },
        h('a', { class: 'button solid', href: `#cook/${recipe.id}`, key: 'cover-cook' }, 'Start cooking'),
        h('a', { class: 'cover-read', href: `#recipe/${recipe.id}`, key: 'cover-read' }, 'See the recipe'))));
}

/** A clean board with a few things on it, waiting for the first recipe. */
const BLANK = { title: 'Your cookbook', ingredients: ['1 lemon', '2 eggs', 'olive oil', 'flour', 'salt', 'parsley'], dish: 'board', paper: 'olive' };

const EMPTY_PLATE = { title: 'Nothing here', ingredients: [], dish: 'plate', paper: 'stone' };

const entry = (recipe, page, lead) => h('li', { class: lead ? 'lead' : '' }, h('a', { class: 'entry listing', href: `#recipe/${recipe.id}`, key: `recipe-${recipe.id}` },
  picture(recipe, 'tile', { 'data-art': recipe.id, 'data-move': `tile-${recipe.id}`, 'data-fit': true, 'data-arrive': true }),
  h('span', { class: 'folio', 'aria-hidden': 'true', 'data-move': `folio-${recipe.id}`, 'data-arrive': true }, page),
  h('span', { class: 'entry-text', 'data-move': `name-${recipe.id}`, 'data-reset': true, 'data-arrive': true }, h('strong', {}, recipe.title), h('span', {}, [recipe.category, totalTime(recipe) && `${totalTime(recipe)} total`].filter(Boolean).join(', ')))));

/** Deleted recipes, each with a way back. */
function deletedDialog() {
  openDialog({ label: 'Deleted recipes', className: 'picker', build: ({ close }) => [
    dialogHeader('Deleted recipes', 'The last 30 stay here in case you want one back.', close),
    h('div', { class: 'dialog-body' }, h('ul', { class: 'gone' }, deleted.data.map(recipe => h('li', {}, picture(recipe, 'dish'), h('strong', {}, recipe.title),
      button('Put back', () => { close(); bringBack(recipe); }, { key: `back-${recipe.id}`, 'aria-label': `Put back ${recipe.title}` })))))
  ] });
}
const deletedLink = () => deleted.data.length > 0 && h('p', { class: 'samples', 'data-move': 'deleted' }, linkButton(`Deleted recipes (${deleted.data.length})`, deletedDialog, 'deleted'));

export function contentsView({ update }) {
  if (!recipes.data.length) {
    const { paper, ink } = paperFor(BLANK);
    return [h('section', { class: 'cover blank', 'aria-labelledby': 'blank-title', style: { '--paper': paper, '--on-paper': ink, '--fit': .62 } },
      picture(BLANK, 'cover', { 'data-picture': 'cover' }),
      h('div', { class: 'cover-text' },
        h('h1', { id: 'blank-title', 'data-arrive': true, 'data-ink': 'blank' }, 'Your cookbook is empty'),
        h('p', { class: 'cover-facts', 'data-arrive': true, 'data-ink': 'blank facts' }, 'Look one up, paste a link, or use a photo. The cover is drawn from its ingredients.'),
        h('div', { class: 'actions', 'data-arrive': true }, button('Add recipe', () => openAdd(), { kind: 'solid', icon: 'plus', key: 'first' })),
        deletedLink())), browseLibrary(update)];
  }
  const all = inOrder(recipes.data);
  const categories = [...new Set(all.map(recipe => recipe.category).filter(Boolean))].sort();
  if (!categories.includes(view.category)) view.category = '';
  const shown = findRecipes(all, view);
  const query = view.query.trim();
  const found = query ? libraryFound(query, { category: view.category, own: new Set(all.map(recipe => recipe.id)), update }) : [];
  const more = found?.length ? libraryResults(query, found, update) : (!found || found.pending) && libraryWaiting();
  const pick = category => { view.category = category; update(); };
  return [
    cover(),
    h('section', { class: 'contents', 'aria-labelledby': 'contents-title' },
      h('header', { class: 'contents-head', 'data-arrive': true, 'data-ink': 'contents' },
        h('h2', { id: 'contents-title' }, 'Recipes'),
        h('label', { class: 'search' }, icon('search'), h('span', { class: 'sr-only' }, 'Search recipes'), h('input', { type: 'search', key: 'search', keep: 'search', placeholder: 'Search recipes', value: view.query, oninput: event => { view.query = event.target.value; update(); } })),
        categories.length > 1 && h('div', { class: 'sections', role: 'group', 'aria-label': 'Show a section' }, ['', ...categories].map(category => h('button', { type: 'button', key: `section-${category}`, keep: `section-${category}`, 'aria-pressed': String(view.category === category), onclick: () => pick(category) }, category || 'All')))),
      h('p', { class: 'sr-only', role: 'status' }, `${plural(shown.length, 'recipe')} shown`),
      shown.length ? h('nav', { class: 'recipe-list', 'aria-label': 'Recipes' }, h('ul', {}, shown.map((recipe, index) => entry(recipe, all.indexOf(recipe) + 1, index === 0 && shown.length > 4))))
        : more ? h('p', { class: 'library-note', 'data-move': 'none-yours' }, 'None of yours match.')
        : h('div', { class: 'none', 'data-move': 'none' }, picture(EMPTY_PLATE, 'dish'), h('p', {}, `Nothing in your cookbook or the recipe library matches “${view.query}”. `, view.query.trim() && linkButton('Look for it online', () => openAdd({ query: view.query.trim() }), 'search-online'), ' ', linkButton('Show every recipe', () => { view.query = ''; pick(''); }, 'clear-search'))),
      more,
      !query && all.length < SMALL && browseLibrary(update),
      all.some(isSample) && h('p', { class: 'samples', 'data-move': 'samples' }, 'These are sample recipes. ', linkButton('Remove them', () => deleteRecipes(recipes.data.filter(isSample), 'Sample recipes removed.'), 'remove-samples')),
      deletedLink())
  ];
}
