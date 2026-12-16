import { mergeRecipes, normalize } from './domain.js';
import { normalizePlan } from './plan.js';
import { emptyList, normalizeList } from './shopping.js';

/** A backup holds the recipes, the week plan and the shopping list. Older ones were just the list of recipes. */
export const packBackup = (recipes, plan, shopping) => ({ app: 'TDS Cookbook', version: 2, recipes, plan, shopping });

export function readBackup(file) {
  const recipes = normalize(file);
  const plan = normalizePlan(file?.plan) ?? {};
  const shopping = normalizeList(file?.shopping) ?? emptyList();
  if (!recipes || (!recipes.length && !Object.keys(plan).length && !shopping.extras.length)) throw new Error('This file has no recipes in it.');
  return { recipes, plan, shopping };
}

/** Adds a backup to what is here. Nothing on the current plan or list is removed. */
export function mergeBackup(current, backup) {
  const recipes = mergeRecipes(current.recipes, backup.recipes);
  // A recipe matched by title keeps its id here, so the plan and the list have to follow it.
  const ids = new Map(backup.recipes.map(recipe => [recipe.id, (recipes.find(entry => entry.id === recipe.id) ?? recipes.find(entry => entry.title.toLowerCase() === recipe.title.toLowerCase())).id]));
  const here = id => ids.get(id) ?? id;
  const plan = { ...current.plan };
  for (const [day, meals] of Object.entries(backup.plan)) plan[day] = [...new Set([...(plan[day] ?? []), ...meals.map(here)])];
  const missing = (mine, theirs, key) => [...mine, ...theirs.filter(entry => !mine.some(own => own[key] === entry[key]))];
  const { shopping } = current;
  return { recipes, plan, shopping: {
    recipes: missing(shopping.recipes, backup.shopping.recipes.map(entry => ({ ...entry, recipeId: here(entry.recipeId) })), 'recipeId'),
    extras: missing(shopping.extras, backup.shopping.extras, 'id'),
    checked: missing(shopping.checked, backup.shopping.checked, 'key')
  } };
}
