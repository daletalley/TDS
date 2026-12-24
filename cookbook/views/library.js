import { h, plural } from '../../app-kit/ui.js';
import { totalTime } from '../domain.js';
import { LICENSE, creditFor, findInLibrary, library, loadLibrary, ofKind, usingWhatYouHave } from '../library.js';
import { view } from '../state.js';
import { linkButton, picture } from './parts.js';
import { kitchenList, wordsIn } from '../search.js';

const SHOWN = 12;
let waiting = false;
let broken = false;
/** The library index, or null while it comes. The screen is drawn again once it is here. */
function ready(update) {
  if (library() || waiting) return library();
  waiting = true;
  loadLibrary().then(() => { broken = false; }, () => { broken = true; }).finally(() => { waiting = false; update(); });
  return null;
}

/** A library recipe in the same tile as the cook's own, marked as not saved yet. */
const entry = recipe => h('li', {}, h('a', { class: 'entry listing', href: `#recipe/${recipe.id}`, key: `library-${recipe.id}` },
  picture(recipe, 'tile', { 'data-art': recipe.id, 'data-fit': true }),
  h('span', { class: 'entry-text' }, h('strong', {}, recipe.title),
    h('span', {}, [recipe.category, totalTime(recipe) && `${totalTime(recipe)} total`, recipe.fit].filter(Boolean).join(', ')),
    h('em', { class: 'unsaved' }, 'From the library'))));

function list(found, key, update) {
  const shown = view.more === key ? found : found.slice(0, SHOWN);
  return [h('ul', { class: 'library-list' }, shown.map(entry)),
    found.length > shown.length && h('p', { class: 'more-found' }, linkButton(`Show all ${found.length}`, () => { view.more = key; update(); }, `more-${key}`))];
}

/**
 * Library recipes for what was typed, or null while the library is still coming. They wait for a pause in the typing,
 * so each key only redraws the cook's own recipes; while a word is still being typed the last results stay up.
 */
const PAUSE = 140;
let settled = { query: null, all: [] };
let pause = 0;
export function libraryFound(query, { category, own, update }) {
  if (!ready(update)) return null;
  if (query !== settled.query) {
    clearTimeout(pause);
    pause = setTimeout(() => { settled = { query, all: lookFor(query) }; update(); }, PAUSE);
  }
  const close = settled.query !== null && (query.startsWith(settled.query) || settled.query.startsWith(query));
  if (query !== settled.query && !close) return Object.assign([], { pending: true });
  const { all } = settled;
  return Object.assign(all.filter(recipe => !own.has(recipe.id) && (!category || recipe.category === category)), { near: all.near, have: all.have, query: settled.query, pending: query !== settled.query });
}
/** Library recipes using what is in the kitchen, each saying how much of it they use. */
const using = have => Object.assign(usingWhatYouHave(have).map(({ entry: recipe, used, missing }) => ({ ...recipe, fit: missing ? `uses ${used}, needs ${missing} more` : 'you have it all' })), { have: true });
/**
 * One box for both ways of looking: a list ("eggs, spinach, feta") or a question ("what can I make with eggs?") finds
 * recipes that use those things, and so do a few words that no recipe holds all of.
 */
function lookFor(query) {
  const have = kitchenList(query);
  if (have) return using(have);
  const found = findInLibrary(query);
  const words = wordsIn(query);
  return found.length || words.length < 2 ? found : using(words.join(','));
}
export const libraryWaiting = () => h('p', { class: 'library-note', role: 'status' }, broken ? 'The recipe library didn’t load. Check the connection and type again.' : 'Looking in the recipe library…');

/** Library recipes for what was typed, below the cook's own. */
export function libraryResults(query, found, update) {
  return h('section', { class: 'library', 'aria-labelledby': 'library-title', 'data-for': found.pending ? '' : found.query },
    h('h2', { id: 'library-title' }, found.have ? 'Recipes that use what you have' : 'From the recipe library'),
    h('p', { class: 'library-note', role: 'status' }, found.have ? `${plural(found.length, 'recipe')} from the library, the ones that use the most first.`
      : found.near ? `Nothing is called “${found.query}”. These are the closest of ${plural(found.length, 'recipe')}.` : `${plural(found.length, 'recipe')} you can open, cook and save.`),
    list(found, `search-${found.query}`, update));
}

/** For a cookbook with little in it: look through the library by kind, or by what is in the kitchen. */
const KINDS = ['Dinner', 'Soups', 'Salads', 'Sides', 'Starters', 'Breakfast', 'Baking', 'Dessert', 'Sauces', 'Drinks'];
export function browseLibrary(update) {
  // The index only comes once someone asks for something, so a first visit loads no faster or slower than before.
  const asked = Boolean(view.browse || view.have.trim());
  const index = asked ? ready(update) : library();
  const pick = kind => { view.browse = view.browse === kind ? '' : kind; view.more = ''; update(); };
  const found = !index ? [] : view.have.trim() ? using(kitchenList(view.have) ?? view.have) : view.browse ? ofKind(view.browse) : [];
  return h('section', { class: 'library browse', 'aria-labelledby': 'browse-title' },
    h('h2', { id: 'browse-title' }, 'Ideas from the library'),
    h('p', { class: 'library-note', role: 'status' }, asked && broken ? 'The recipe library didn’t load. Check the connection.' : asked && !index ? 'Opening the recipe library…' : 'Thousands of recipes from the Wikibooks Cookbook. Open one to cook it, then save the ones you like.'),
    h('div', { class: 'sections', role: 'group', 'aria-label': 'Choose a kind of dish' }, KINDS.map(kind => h('button', { type: 'button', key: `browse-${kind}`, keep: `browse-${kind}`, 'aria-pressed': String(view.browse === kind && !view.have.trim()), onclick: () => { view.have = ''; pick(kind); } }, kind))),
    h('label', { class: 'have' }, h('span', {}, 'What do you have?'), h('input', { type: 'text', key: 'have', keep: 'have', placeholder: 'chicken, rice, lemon', value: view.have, oninput: event => { view.have = event.target.value; view.more = ''; update(); } })),
    index && view.have.trim() && !found.length && h('p', { class: 'library-note', role: 'status' }, 'Nothing uses those. Try one thing, like “eggs”.'),
    found.length > 0 && list(found, view.have.trim() ? `have-${view.have}` : `kind-${view.browse}`, update));
}

/** The credit the Wikibooks license asks for, on the recipe page and in print. */
export function credit(recipe) {
  const found = creditFor(recipe);
  return found && h('p', { class: 'source-credit', 'data-move': 'credit' },
    `“${found.title}” is from the `, h('a', { href: found.source, target: '_blank', rel: 'noopener noreferrer' }, 'Wikibooks Cookbook'),
    ', written by its contributors and shared under ', h('a', { href: LICENSE, target: '_blank', rel: 'noopener noreferrer license' }, 'CC BY-SA 4.0'),
    '. Reformatted for TDS Cookbook.');
}
