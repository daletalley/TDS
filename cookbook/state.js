import { createStore } from '../app-kit/store.js';
import { toast } from '../app-kit/ui.js';
import * as cookbook from './domain.js';
import { emptyList, normalizeList } from './shopping.js';
import { normalizePlan } from './plan.js';
import { libraryRecipe } from './library.js';

const storage = window.TDSStorage;

export const recipes = createStore({ storage, key: 'tds:cookbook:recipes:v1', initial: cookbook.starter, restore: async saved => cookbook.normalize(saved) });
export const shopping = createStore({ storage, key: 'tds:cookbook:shopping:v1', restore: async saved => normalizeList(saved), initial: emptyList });
export const plan = createStore({ storage, key: 'tds:cookbook:plan:v1', restore: async saved => normalizePlan(saved), initial: () => ({}) });
/** The last recipes deleted, newest first, so one can come back long after the message has gone. */
export const deleted = createStore({ storage, key: 'tds:cookbook:deleted:v1', initial: () => [], restore: async saved => cookbook.normalize(saved) });

/** What is on screen but not worth saving, such as half-typed text. */
export const view = { query: '', category: '', weekOffset: 0, extra: '', allTimers: false, browse: '', have: '', more: '' };
export const findRecipe = id => recipes.data.find(recipe => recipe.id === id);
/** A saved recipe, or one from the library opened this visit. */
export const anyRecipe = id => findRecipe(id) ?? libraryRecipe(id);
export const isSaved = recipe => Boolean(findRecipe(recipe.id));
/** The change that saves a library recipe, when it is not saved yet: put it in the week or on the list and it is kept. */
export const keeping = recipe => (isSaved(recipe) ? [] : [[recipes, list => cookbook.saveRecipe(list, recipe, recipe.id)]]);
/** Save one change, keeping the recipe it needs, and say both happened. */
export function changeKeeping(recipe, store, update, message) {
  const save = keeping(recipe);
  return save.length ? changeAll([...save, [store, update]], `${recipe.title} is saved to your cookbook. ${message}`) : change(store, update, message);
}

/** Save to several stores as one change. If any of them refuses, the ones already saved go back. */
export async function changeAll(updates, message, { undone } = {}) {
  const done = [];
  const undo = () => Promise.all(done.map(store => store.undo())).catch(error => toast(error.message));
  try {
    for (const [store, update] of updates) { await store.commit(update); done.push(store); }
    toast(message, { label: 'Undo', run: () => undo().then(undone) });
    return true;
  } catch (error) { await undo(); toast(error.message); return false; }
}
const DELETED_LIMIT = 30;
/** `undone` runs after Undo, such as going back to the recipe that was deleted from its own page. */
export function deleteRecipes(gone, message, undone) {
  const ids = new Set(gone.map(recipe => recipe.id));
  return changeAll([[deleted, list => [...gone, ...list.filter(recipe => !ids.has(recipe.id))].slice(0, DELETED_LIMIT)], [recipes, list => list.filter(recipe => !ids.has(recipe.id))]], message, { undone });
}
export const bringBack = recipe => changeAll([[recipes, list => [recipe, ...list.filter(entry => entry.id !== recipe.id)]], [deleted, list => list.filter(entry => entry.id !== recipe.id)]], `${recipe.title} is back in your cookbook.`);
/** Save a change, then offer to undo it. If the browser refuses, say so and change nothing. */
export async function change(store, update, message) {
  try {
    await store.commit(update);
    if (message) toast(message, { label: 'Undo', run: () => store.undo().catch(error => toast(error.message)) });
    return true;
  } catch (error) { toast(error.message); return false; }
}
