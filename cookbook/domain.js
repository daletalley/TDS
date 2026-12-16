/** TDS Cookbook rules. Recipes are a plain list, in the same shape earlier versions saved. */
const id = () => crypto.randomUUID();
const text = value => String(value ?? '').trim();
const list = value => (Array.isArray(value) ? value : String(value ?? '').split(/\r?\n/)).map(text).filter(Boolean);
const tagList = value => [...new Set((Array.isArray(value) ? value : String(value ?? '').split(',')).map(tag => text(tag).toLowerCase()).filter(Boolean))];

export function normalizeRecipe(recipe) {
  if (!recipe || typeof recipe !== 'object' || !text(recipe.title)) return null;
  const createdAt = recipe.createdAt || new Date().toISOString();
  return {
    id: text(recipe.id) || id(), title: text(recipe.title).slice(0, 90), category: text(recipe.category).slice(0, 40), servings: text(recipe.servings).slice(0, 32), prepTime: text(recipe.prepTime).slice(0, 32), cookTime: text(recipe.cookTime).slice(0, 32),
    tags: tagList(recipe.tags), ingredients: list(recipe.ingredients), steps: list(recipe.steps), notes: text(recipe.notes), createdAt, updatedAt: recipe.updatedAt || createdAt
  };
}
/** Accepts the saved list or an exported file. Null means there was nothing usable. */
export function normalize(saved) {
  const source = Array.isArray(saved) ? saved : saved?.recipes;
  return Array.isArray(source) ? source.map(normalizeRecipe).filter(Boolean) : null;
}

export function saveRecipe(recipes, input, recipeId) {
  const existing = recipes.find(recipe => recipe.id === recipeId);
  const recipe = normalizeRecipe({ ...existing, ...input, id: recipeId, updatedAt: new Date().toISOString() });
  if (!recipe) throw new Error('Give the recipe a title.');
  if (!recipe.ingredients.length) throw new Error('Add at least one ingredient.');
  if (!recipe.steps.length) throw new Error('Add at least one step.');
  return existing ? recipes.map(entry => (entry.id === recipeId ? recipe : entry)) : [recipe, ...recipes];
}
export const removeRecipe = (recipes, recipeId) => recipes.filter(recipe => recipe.id !== recipeId);

/** Add recipes from a backup. A matching id or title is replaced, everything else stays. */
export function mergeRecipes(recipes, incoming) {
  const same = (a, b) => a.id === b.id || a.title.toLowerCase() === b.title.toLowerCase();
  return incoming.reduce((all, recipe) => (all.some(entry => same(entry, recipe)) ? all.map(entry => (same(entry, recipe) ? { ...recipe, id: entry.id } : entry)) : [...all, recipe]), recipes);
}

export function findRecipes(recipes, { query = '', category = '' } = {}) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return recipes.filter(recipe => {
    const everything = [recipe.title, recipe.category, recipe.notes, ...recipe.tags, ...recipe.ingredients].join(' ').toLowerCase();
    return (!category || recipe.category === category) && words.every(word => everything.includes(word));
  }).sort((a, b) => a.title.localeCompare(b.title));
}

// ---------- Scaling ----------

const GLYPHS = { '¼': 1 / 4, '½': 1 / 2, '¾': 3 / 4, '⅓': 1 / 3, '⅔': 2 / 3, '⅛': 1 / 8, '⅜': 3 / 8, '⅝': 5 / 8, '⅞': 7 / 8 };
const AMOUNT = `\\d+\\s+\\d+/\\d+|\\d+/\\d+|\\d+\\s*[${Object.keys(GLYPHS).join('')}]|[${Object.keys(GLYPHS).join('')}]|\\d+(?:\\.\\d+)?`;
const LEADING = new RegExp(`^(${AMOUNT})(?:(\\s*(?:-|–|to)\\s*)(${AMOUNT}))?(?![\\d/])`);

const toNumber = amount => amount.replace(/[¼½¾⅓⅔⅛⅜⅝⅞]/g, glyph => ` ${GLYPHS[glyph]}`).trim().split(/\s+/).reduce((sum, part) => {
  const [top, bottom = 1] = part.split('/').map(Number);
  return sum + top / bottom;
}, 0);

function toAmount(value) {
  const whole = Math.floor(value + .02);
  const rest = value - whole;
  if (Math.abs(rest) < .03) return String(whole);
  const glyph = Object.entries(GLYPHS).find(([, size]) => Math.abs(rest - size) < .03)?.[0];
  return glyph ? `${whole || ''}${glyph}` : String(Math.round(value * 100) / 100);
}

/** "1 1/2 cups flour" doubled is "3 cups flour". Lines without a leading amount are left alone. */
export function scaleLine(line, factor) {
  if (factor === 1) return line;
  return line.replace(LEADING, (_, from, joiner, to) => toAmount(toNumber(from) * factor) + (to ? joiner + toAmount(toNumber(to) * factor) : ''));
}

/** Minutes mentioned in a step, so cook mode can offer a timer. */
export function stepMinutes(step) {
  const match = step.match(/(\d+)(?:\s*(?:-|–|to)\s*\d+)?\s*(minutes?|mins?|hours?|hrs?)\b/i);
  return match ? Number(match[1]) * (/^h/i.test(match[2]) ? 60 : 1) : 0;
}

export const shoppingList = (recipe, factor) => [recipe.title, '', ...recipe.ingredients.map(line => `- ${scaleLine(line, factor)}`)].join('\n');

export const starter = () => normalize([
  { title: 'Lemon pantry pasta', category: 'Dinner', servings: '4 servings', prepTime: '10 min', cookTime: '15 min', tags: 'weeknight, vegetarian', ingredients: ['12 oz spaghetti', '2 lemons, zested and juiced', '3 tbsp olive oil', '1/2 cup grated parmesan', '1/4 cup chopped parsley', '1 tsp black pepper'], steps: ['Boil the pasta in salted water for 9 minutes, then save a cup of the water before draining.', 'Whisk the lemon zest, juice, oil, parmesan, and pepper in a wide pan.', 'Toss the pasta through the sauce, adding pasta water until it turns glossy.', 'Finish with the parsley and serve right away.'], notes: 'A handful of arugula at the end makes it a full dinner.' },
  { title: 'Saturday pancakes', category: 'Breakfast', servings: '10 pancakes', prepTime: '10 min', cookTime: '20 min', tags: 'weekend, kids', ingredients: ['1 1/2 cups all-purpose flour', '2 tbsp sugar', '2 tsp baking powder', '1/2 tsp salt', '1 1/4 cups milk', '2 eggs', '3 tbsp melted butter'], steps: ['Whisk the dry ingredients in one bowl and the wet in another.', 'Fold together until no dry streaks remain. A few lumps are good.', 'Rest the batter for 5 minutes while the griddle heats up.', 'Cook until the bubbles set, then flip and finish.'], notes: 'Keep them warm on a sheet pan at 200°F.' },
  { title: 'Red sauce', category: 'Sauces', servings: '6 cups', prepTime: '10 min', cookTime: '45 min', tags: 'freezer, batch', ingredients: ['2 tbsp olive oil', '1 onion, diced', '4 garlic cloves, sliced', '1 can (28 oz) crushed tomatoes', '1 tsp salt', '1/2 tsp chili flakes'], steps: ['Cook the onion in the oil until soft and lightly golden.', 'Add the garlic and chili flakes and stir for 1 minute.', 'Add the tomatoes and salt, then simmer for 40 minutes.', 'Cool before you refrigerate or freeze it.'], notes: 'Blend it smooth for pizza.' },
  { title: 'Sheet-pan chicken and potatoes', category: 'Dinner', servings: '4 servings', prepTime: '15 min', cookTime: '40 min', tags: 'weeknight, one pan', ingredients: ['2 lb bone-in chicken thighs', '1 1/2 lb small potatoes, halved', '2 tbsp olive oil', '1 tbsp smoked paprika', '2 tsp salt', '1 lemon, sliced'], steps: ['Heat the oven to 425°F.', 'Toss the potatoes with half the oil and salt, then roast for 10 minutes.', 'Rub the chicken with the rest of the oil and salt and the paprika.', 'Add the chicken and lemon to the pan and roast for 30 minutes, until the chicken reaches 165°F.'], notes: '' },
  { title: 'Black bean soup', category: 'Soups', servings: '6 servings', prepTime: '10 min', cookTime: '30 min', tags: 'freezer, vegetarian', ingredients: ['1 tbsp olive oil', '1 onion, diced', '2 tsp cumin', '3 cans black beans, drained', '4 cups vegetable broth', '1 lime, juiced'], steps: ['Cook the onion in the oil until soft.', 'Stir in the cumin, then add the beans and broth.', 'Simmer for 20 minutes.', 'Blend half of it, stir it back in, and finish with the lime.'], notes: 'Good with avocado and crushed tortilla chips.' }
]);
