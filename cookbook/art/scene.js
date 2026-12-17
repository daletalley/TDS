import { INK, randomFrom, at, circle } from './shapes.js';
import { ingredientDrawing } from './ingredients.js';
import { DISHES } from './dishes.js';
import { dishNamed } from '../dish.js';
import { foodNamed } from '../food.js';
import { parseLine } from '../measure.js';

/** Paper colours, each with the darker tone its shadows are cut from and the ink that reads on it. */
export const PAPERS = {
  red: { label: 'Red', paper: '#b3261e', shadow: '#8c1a14', ink: '#fbf5ea' }, mustard: { label: 'Mustard', paper: '#e0a43a', shadow: '#c0842a', ink: '#2a1c16' },
  olive: { label: 'Olive', paper: '#56633a', shadow: '#414c2a', ink: '#fbf5ea' }, blush: { label: 'Blush', paper: '#edbda4', shadow: '#d69c80', ink: '#2a1c16' },
  ink: { label: 'Ink', paper: '#2f211b', shadow: '#1b110d', ink: '#fbf5ea' }, stone: { label: 'Stone', paper: '#c9c3a8', shadow: '#aaa486', ink: '#2a1c16' }
};
const FAVOURITES = { pie: ['olive', 'red', 'stone'], cake: ['olive', 'blush', 'red'], bake: ['olive', 'mustard', 'stone'], jar: ['red', 'olive', 'stone'], dip: ['red', 'olive', 'mustard'], pudding: ['mustard', 'olive', 'blush'], squares: ['blush', 'stone', 'olive'], muffins: ['red', 'blush', 'olive'], served: ['red', 'olive', 'mustard', 'stone', 'blush'], pasta: ['red', 'olive'], soup: ['mustard', 'blush'], sauce: ['mustard', 'stone', 'blush'], pancakes: ['olive', 'blush'], tray: ['blush', 'mustard'], salad: ['mustard', 'blush'], tart: ['stone', 'mustard'], loaf: ['olive', 'red'], cookies: ['stone', 'red'], skillet: ['stone', 'mustard'], rice: ['red', 'ink'], drink: ['olive', 'red'], tacos: ['red', 'olive'], stew: ['mustard', 'olive'], biscuits: ['olive', 'red'], plate: ['red', 'olive', 'mustard'], board: ['red', 'olive', 'stone'] };
export const DISH_LABELS = { pasta: 'Pasta', soup: 'Soup', stew: 'Stew or goulash', sauce: 'Saucepan', skillet: 'Skillet', pancakes: 'Pancakes', tray: 'Sheet pan', salad: 'Salad', tart: 'Tart or pie', loaf: 'Loaf', cookies: 'Cookies', biscuits: 'Biscuits', cake: 'Cake', pie: 'Pie or quiche', bake: 'Baking dish', jar: 'Jar', dip: 'Dip', pudding: 'Pudding or porridge', squares: 'Squares', muffins: 'Muffins', served: 'Plated', rice: 'Rice bowl', drink: 'Drink', tacos: 'Tacos', plate: 'Plain plate', board: 'Cutting board' };

const drawingFor = line => foodNamed(line)?.drawing ?? null;
const FRUIT = ['plum', 'peach', 'berries', 'blueberries', 'apple', 'lemon', 'sweetPotato'];
const MAINS = ['meat', 'chicken', 'fish', 'shrimp'];
const SWEET = ['sugar', 'honey', 'chocolate', 'berries', 'blueberries', 'banana', 'apple', 'peach', 'plum'];
const has = (recipe, names) => recipe.ingredients.some(line => names.includes(drawingFor(line)));
/** What a kind of recipe is usually served in, when its title doesn't say. */
function byKind(recipe, text) {
  const meaty = has(recipe, MAINS);
  switch (recipe.category) {
    case 'Soups': return 'soup';
    case 'Salads': return 'salad';
    case 'Drinks': return 'drink';
    case 'Sauces': return /\b(?:dip|spread)\b/.test(text) ? 'dip' : /\b(?:dressing|vinaigrette|mix|rub|blend|seasoning|powder|paste|pickle|syrup|butter|oil)\b/.test(text) ? 'jar' : 'sauce';
    case 'Dessert': return /fudge|candy|sweets|toffee|brittle|truffle|balls/.test(text) ? 'squares' : has(recipe, ['flour']) && has(recipe, ['egg', 'butter', 'oil']) && /bake|oven/.test(text) ? (has(recipe, FRUIT) && /pastry|crust/.test(text) ? 'tart' : 'cake') : 'pudding';
    case 'Baking': return /cookie|biscuit|crackers?/.test(text) ? 'cookies' : /\b(?:rolls?|buns?|scones?|bagels?|pretzels?|puffs?|croissants?)\b/.test(text) ? 'biscuits' : has(recipe, SWEET) && has(recipe, ['egg']) ? 'cake' : 'loaf';
    case 'Breakfast': return has(recipe, ['egg']) && !has(recipe, ['flour']) ? 'skillet' : has(recipe, ['oats', 'rice']) || /porridge|grits|cereal|oat/.test(text) ? 'pudding' : has(recipe, ['flour']) ? 'pancakes' : 'served';
    case 'Starters': return /\b(?:dip|spread|p[aâ]t[eé])\b/.test(text) ? 'dip' : 'served';
    case 'Sides': return has(recipe, ['rice']) && !meaty ? 'rice' : /roast|baked/.test(text) && has(recipe, ['potato', 'sweetPotato', 'carrot', 'mushroom', 'redPepper', 'onion', 'tomato']) ? 'tray' : 'served';
    case 'Dinner': return has(recipe, ['rice']) ? 'rice' : has(recipe, ['pasta']) || /noodle|spaghetti|macaroni|udon|soba/.test(text) ? 'pasta' : /stew|braise|ragout|fricass|tagine|goulash|curry|chili|casserole|hotpot|pot roast/.test(text) ? 'stew' : /\b(?:roast|roasted|baked)\b/.test(text) && meaty ? 'tray' : /stir[- ]?fr|saut[eé]|pan[- ]fr|fried rice|hash\b/.test(recipe.title.toLowerCase()) ? 'skillet' : 'served';
    default: return 'served';
  }
}
/** A dish gets a picture that fits what is in it: by its own choice, its title, then what kind of recipe it is. */
export function dishFor(recipe) {
  if (DISHES[recipe.dish]) return recipe.dish;
  const title = recipe.title.toLowerCase();
  let kind = dishNamed(recipe.title);
  const savoury = has(recipe, MAINS) || /crab|fish|potato|salmon|corn\b|bean|savou?ry|yorkshire|black pudding/.test(title);
  if (kind === 'tart' && recipe.ingredients.length && !has(recipe, FRUIT)) kind = 'pie';
  if (kind === 'pie' && has(recipe, FRUIT) && !savoury && !/pumpkin|pecan|custard|cream|meringue|chess|sweet potato/.test(title)) kind = 'tart';
  if ((kind === 'cake' || kind === 'pudding') && savoury) kind = 'served';
  if (kind === 'jar' && recipe.category === 'Dessert') kind = 'pudding';
  if (kind === 'jar' && recipe.category === 'Dinner') kind = '';
  // "Masala Chai" and "Egg Soda" are drinks, whatever else their titles name; "Margarita Grilled Chicken" is not.
  if (recipe.category === 'Drinks' && /\b(?:chai|lassi|soda|sour mix|juice|smoothie)\b/.test(title)) return 'drink';
  if (kind === 'drink' && recipe.category !== 'Drinks' && savoury) kind = '';
  if (DISHES[kind] && kind !== 'tray') return kind;
  if (kind === 'tray' && has(recipe, [...MAINS, 'potato', 'sweetPotato', 'carrot', 'mushroom', 'redPepper', 'onion', 'tomato'])) return kind;
  return dishNamed(recipe.category ?? '') || byKind(recipe, [title, ...recipe.ingredients].join(' ').toLowerCase());
}
export function paperFor(recipe) {
  if (PAPERS[recipe.paper]) return PAPERS[recipe.paper];
  const options = FAVOURITES[dishFor(recipe)];
  return PAPERS[options[Math.floor(randomFrom(recipe.title)(0, options.length))]];
}

// x, y and size of the loose ingredients around the dish, most important first. Some run off the edge on purpose.
const LAYOUTS = {
  cover: { size: [1600, 900], dish: [1125, 455, 3.65], slots: [[690, 800, 2.3], [1515, 130, 2.5], [690, 120, 2], [1525, 770, 2.4], [1590, 440, 1.7], [880, 890, 1.4], [890, 22, 1.4], [1370, 900, 1.3], [1370, 8, 1.3]] },
  page: { size: [900, 1200], dish: [450, 600, 3.5], slots: [[150, 180, 2.1], [742, 1030, 2.2], [735, 165, 2], [165, 1030, 2], [450, 105, 1.5], [455, 1125, 1.6], [870, 330, 1.4], [30, 400, 1.4], [40, 830, 1.4], [872, 830, 1.3]] },
  // A phone's recipe banner: wide, with the whole dish in it and room around it, so nothing is cut off at the top or bottom.
  banner: { size: [1400, 1000], dish: [700, 500, 3.2], slots: [[185, 235, 2.1], [1215, 770, 2.2], [1210, 230, 2], [190, 770, 2], [60, 500, 1.4], [1342, 500, 1.4], [400, 62, 1.2], [1000, 940, 1.2], [1000, 60, 1.15], [400, 945, 1.15]] },
  tile: { size: [800, 800], dish: [400, 400, 2.6], slots: [[105, 120, 1.55], [700, 690, 1.65], [690, 110, 1.5], [110, 690, 1.5], [400, 52, 1.1], [405, 765, 1.1], [775, 400, 1], [25, 400, 1]] },
  dish: { size: [400, 400], dish: [200, 200, 1.75], slots: [] }
};
const WIDE = { drink: 1.08, bake: .76, squares: .8, muffins: .8, jar: .9, tray: .8, loaf: .9, cookies: .85, biscuits: .85, plate: .88, board: .86, tacos: .9 };
const svg = (width, height, markup, fit = 'xMidYMid slice') => {
  const element = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  element.setAttribute('viewBox', `0 0 ${width} ${height}`);
  element.setAttribute('preserveAspectRatio', fit);
  element.setAttribute('aria-hidden', 'true');
  element.innerHTML = markup; // Only numbers and colours from this folder, never recipe text.
  return element;
};
/** A drawing on its shadow. Both carry the piece's name, so they can be found and moved together. */
const cutOut = (drawing, x, y, turn, scale, shadow, piece = '') => {
  const drop = 3.2 * scale;
  const parts = [at(x + drop * 1.6, y + drop * 2.2, turn, scale, `<g fill="${shadow}" color="${shadow}">${drawing.outline}</g>`), at(x, y, turn, scale, drawing.body)];
  return parts.map(part => (piece ? part.replace('<g', `<g data-piece="${piece}"`) : part)).join('');
};

/** The picture for a recipe: its dish from above, with its own ingredients laid out around it. */
const drawn = new WeakMap();
/** A recipe's picture is the same every time, so each one is drawn once and copied after that. */
export function recipeArt(recipe, layout = 'tile') {
  const kept = drawn.get(recipe) ?? drawn.set(recipe, new Map()).get(recipe);
  if (!kept.has(layout)) kept.set(layout, drawArt(recipe, layout));
  return kept.get(layout).cloneNode(true);
}
function drawArt(recipe, layout) {
  const { size: [width, height], dish: [x, y, scale], slots } = LAYOUTS[layout];
  const { paper, shadow } = paperFor(recipe);
  const random = randomFrom(recipe.title);
  const drawings = [...new Set(recipe.ingredients.map(drawingFor).filter(Boolean))];
  const kind = dishFor(recipe);
  const dish = DISHES[kind]({ random, drawings, title: recipe.title, has: name => drawings.includes(name),
    count: name => recipe.ingredients.filter(line => drawingFor(line) === name).reduce((sum, line) => sum + parseLine(line).high, 0),
    mentions: pattern => pattern.test([recipe.title, ...recipe.ingredients].join(' ').toLowerCase()) });
  const around = drawings.length ? slots.slice(0, Math.max(6, drawings.length)).map(([left, top, size], index) => `<g class="${layout === 'cover' && left < 760 ? 'beside-title' : 'loose'}">${
    cutOut(ingredientDrawing(drawings[index % drawings.length]), left + random(-14, 14), top + random(-12, 12), random(-28, 28), size, shadow, `${drawings[index % drawings.length]} ${Math.floor(index / drawings.length)}`)}</g>`).join('') : '';
  const crumbs = layout === 'dish' ? '' : slots.map(([left, top]) => circle(left + random(-150, 150), top + random(-120, 120), random(4, 8), shadow)).join('');
  return svg(width, height, `<rect width="${width}" height="${height}" fill="${paper}"/>${crumbs}${around}${cutOut(dish, x, y, kind === 'pasta' || kind === 'soup' || kind === 'drink' ? 0 : random(-9, 9), scale * (WIDE[kind] ?? 1), shadow, 'dish')}`, layout === 'cover' ? 'xMaxYMid slice' : undefined);
}
/** One ingredient on its own, or null when there is no drawing for it. */
export function ingredientArt(line, shadow = INK.shade) {
  const drawing = ingredientDrawing(drawingFor(line));
  return drawing && svg(120, 120, cutOut(drawing, 57, 56, 0, .98, shadow), 'xMidYMid meet');
}
