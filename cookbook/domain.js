/** TDS Cookbook rules. Recipes are a plain list, in the same shape earlier versions saved. */
import { samples } from './starter.js';
import { isHeading, parseLine, scaleLine } from './measure.js';
import { stepTimes } from './method.js';
import { holds } from './search.js';

const text = value => String(value ?? '').trim();
const list = value => (Array.isArray(value) ? value : String(value ?? '').split(/\r?\n/)).map(text).filter(Boolean);
const tagList = value => [...new Set((Array.isArray(value) ? value : String(value ?? '').split(',')).map(tag => text(tag).toLowerCase()).filter(Boolean))];

/** `dish`, `paper`, `cooked`, `time` and `source` are newer and optional, so a recipe without them stays exactly as it was saved. */
function normalizeRecipe(recipe) {
  if (!recipe || typeof recipe !== 'object' || !text(recipe.title)) return null;
  const createdAt = recipe.createdAt || new Date().toISOString();
  return {
    id: text(recipe.id) || crypto.randomUUID(), title: text(recipe.title), category: text(recipe.category), servings: text(recipe.servings), prepTime: text(recipe.prepTime), cookTime: text(recipe.cookTime),
    tags: tagList(recipe.tags), ingredients: list(recipe.ingredients), steps: list(recipe.steps), notes: text(recipe.notes), createdAt, updatedAt: recipe.updatedAt || createdAt,
    ...(text(recipe.dish) && { dish: text(recipe.dish) }), ...(text(recipe.paper) && { paper: text(recipe.paper) }), ...(Array.isArray(recipe.cooked) && recipe.cooked.length && { cooked: recipe.cooked.map(text) }),
    ...(text(recipe.time) && { time: text(recipe.time) }), ...(/^https:\/\//.test(text(recipe.source)) && { source: text(recipe.source) })
  };
}
/** Accepts the saved list or an exported file. Null means there was nothing usable. */
export function normalize(saved) {
  const source = Array.isArray(saved) ? saved : saved?.recipes;
  return Array.isArray(source) ? source.map(normalizeRecipe).filter(Boolean) : null;
}
export const starter = () => normalize(samples());
export const isSample = recipe => recipe.id.startsWith('sample-');

export const TITLE_LIMIT = 140;
/** What stops a recipe being saved, by field. A long title saved earlier may stay as it is. */
export function problemsIn(input, existing) {
  const title = text(input.title);
  return {
    ...(!title && { title: 'Give the recipe a title.' }),
    ...(title.length > TITLE_LIMIT && title !== existing?.title && { title: `Shorten the title to ${TITLE_LIMIT} characters. It has ${title.length}.` }),
    ...(!list(input.ingredients).some(line => !isHeading(line)) && { ingredients: 'Add at least one ingredient.' }),
    ...(!list(input.steps).length && { steps: 'Add at least one step.' })
  };
}

export function saveRecipe(recipes, input, recipeId) {
  const existing = recipes.find(recipe => recipe.id === recipeId);
  const recipe = normalizeRecipe({ ...existing, ...input, id: recipeId, updatedAt: new Date().toISOString() });
  const [problem] = Object.values(problemsIn(input, existing));
  if (problem) throw new Error(problem);
  return existing ? recipes.map(entry => (entry.id === recipeId ? recipe : entry)) : [recipe, ...recipes];
}
export const markCooked = (recipes, recipeId, day) => recipes.map(recipe => (recipe.id === recipeId ? { ...recipe, cooked: [...new Set([...(recipe.cooked ?? []), day])] } : recipe));

/** Add recipes from a backup. A matching id or title is replaced, everything else stays. */
export function mergeRecipes(recipes, incoming) {
  const same = (a, b) => a.id === b.id || a.title.toLowerCase() === b.title.toLowerCase();
  return incoming.reduce((all, recipe) => (all.some(entry => same(entry, recipe)) ? all.map(entry => (same(entry, recipe) ? { ...recipe, id: entry.id } : entry)) : [...all, recipe]), recipes);
}

export const inOrder = recipes => [...recipes].sort((a, b) => a.title.localeCompare(b.title));
export function findRecipes(recipes, { query = '', category = '' } = {}) {
  return inOrder(recipes.filter(recipe => (!category || recipe.category === category) && holds([recipe.title, recipe.category, recipe.notes, ...recipe.tags, ...recipe.ingredients].join(' '), query)));
}

/** "Serves 4" or "Makes 12 cookies" typed in full: the word in front is set aside, so the amount can still be scaled. */
const SAYS = /^(serves|feeds|makes|yields?|enough for)\s*:?\s*(?=(?:about\s+)?[\d½¼¾⅓⅔⅛]|(?:a dozen|one|two|three|four|five|six|seven|eight|nine|ten|twelve)\b)/i;
function yieldParts(servings) {
  const said = String(servings ?? '').match(SAYS);
  return { making: Boolean(said && !/^(?:serves|feeds|enough)/i.test(said[1])), amount: said ? servings.slice(said[0].length) : servings };
}
/** "Serves 6" for people and "Makes 4 dozen" for things, so a number never stands alone. */
export function yieldText(servings, factor = 1) {
  const { making, amount } = yieldParts(servings);
  const scaled = scaleLine(amount, factor);
  const { low, unit, rest } = parseLine(amount);
  const people = !making && low && !unit && /^(?:servings?|people|persons?|portions?|guests)?$/i.test(rest.trim());
  // "Feeds a crowd" already says it, and has no number to scale.
  if (!low && /^(?:serves|feeds|makes|yields?|enough for)\b/i.test(servings)) return servings[0].toUpperCase() + servings.slice(1);
  return people ? `Serves ${scaled.replace(/\s*\p{L}+$/u, '')}` : `Makes ${scaled}`;
}
/** Prep and cooking together, as "1 hr 25 min". A time we cannot read is shown as it was written. Some recipes only give a total. */
export function totalTime({ prepTime, cookTime, time = '' }) {
  const times = [prepTime, cookTime].filter(Boolean);
  if (!times.length) return time;
  const read = times.map(time => stepTimes(time)[0]?.seconds);
  if (!read.every(Boolean)) return times.join(' + ');
  const minutes = Math.round(read.reduce((sum, seconds) => sum + seconds, 0) / 60);
  return [minutes >= 60 && `${Math.floor(minutes / 60)} hr`, minutes % 60 && `${minutes % 60} min`].filter(Boolean).join(' ');
}

/** "4 servings" can be stepped up and down. "A big pot" cannot, so it returns 0. */
export const servingCount = recipe => { const { low, high } = parseLine(yieldParts(recipe.servings).amount); return low === high ? low : 0; };
