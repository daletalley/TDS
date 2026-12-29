import { aisles } from './pantry.js';
import { shoppingNames } from './food.js';
import { gramsIn, isHeading, matchCount, parseLine, totalText } from './measure.js';
import { amountText, unitInfo, withUnit } from './units.js';

/**
 * The shopping list keeps which recipes are on it, not a copy of their lines, so edits carry through.
 * A tick keeps how much was needed at the time, so a bigger need later shows up.
 */
export const emptyList = () => ({ recipes: [], extras: [], checked: [] });
export function normalizeList(saved) {
  if (!saved || typeof saved !== 'object') return null;
  const listOf = value => (Array.isArray(value) ? value : []);
  return {
    recipes: listOf(saved.recipes).filter(entry => entry?.recipeId).map(entry => ({ recipeId: String(entry.recipeId), factor: Number(entry.factor) > 0 ? Number(entry.factor) : 1 })),
    extras: listOf(saved.extras).filter(extra => extra?.id && extra.text).map(({ id, text }) => ({ id: String(id), text: String(text) })),
    checked: listOf(saved.checked).map(entry => (typeof entry === 'string' ? { key: entry, had: null } : entry)).filter(entry => entry?.key).map(({ key, had }) => ({ key: String(key), had: had && typeof had === 'object' ? had : null }))
  };
}
export const addRecipes = (list, entries) => entries.reduce((next, { recipeId, factor = 1 }) => {
  const present = next.recipes.some(entry => entry.recipeId === recipeId);
  return { ...next, recipes: present ? next.recipes.map(entry => (entry.recipeId === recipeId ? { recipeId, factor } : entry)) : [...next.recipes, { recipeId, factor }] };
}, list);
export const dropRecipe = (list, recipeId) => ({ ...list, recipes: list.recipes.filter(entry => entry.recipeId !== recipeId) });
export function addExtra(list, text) {
  if (!text.trim()) throw new Error('Type something to add.');
  return { ...list, extras: [...list.extras, { id: crypto.randomUUID(), text: text.trim().slice(0, 80) }] };
}
export const dropExtra = (list, id) => ({ ...list, extras: list.extras.filter(extra => extra.id !== id) });
export function toggleChecked(list, { key, need, checked }) {
  const others = list.checked.filter(entry => entry.key !== key);
  return { ...list, checked: checked ? others : [...others, { key, had: need }] };
}

/** Things typed in by hand sit together, beside the box they were typed in. */
export const BY_HAND = 'Added by you';
const FROM_TAP = new Set(['water', 'ice water', 'tap water', 'boiling water', 'ice']);

/** Each food on a line with its amount. "2 eggs plus 1 yolk" is two foods, and "3 cups flour or spelt" is one. */
function foodsIn(line) {
  const { high, unit, size, pack, more, unsure, vague } = parseLine(line);
  const foods = shoppingNames(line);
  const named = foods[0]?.key === 'garlic' && !unit && high ? 'clove' : unit;
  const first = foods.map(food => ({ ...food, unsure, vague, amounts: high && !unsure ? [{ amount: high, unit: named, size: pack ? '' : size, pack }] : [] }));
  if (!more || unsure || /\bor\b/i.test(more.joiner)) return first;
  const second = { amount: more.amount, unit: more.unit, size: '', pack: '' };
  const [other] = shoppingNames(more.rest);
  if (!more.before.trim() || !other || /^(extra|more)$/i.test(other.label) || other.key === first[0]?.key) { first[0]?.amounts.push(second); return first; }
  return [...first, { ...other, unsure: false, amounts: [second] }];
}

function amountOf({ kind, unit, size, pack, amount, mixed }, label, food, system, alone) {
  // A total is read at the shop, not measured, so a sum only appears when both its parts matter ("6 tbsp", not "⅓ cup + 1¼ tsp").
  if (kind !== 'count') return totalText(amount, kind, food, system, mixed, true);
  if (unit === 'inch') return withUnit(amount, unit);
  const whole = Math.ceil(amount - .01); // Nobody sells part of a can or two thirds of an onion.
  if (unit) return `${withUnit(whole, unit, size)} ${pack}`.trim();
  return alone ? amountText(whole) : `${whole} ${matchCount(label, whole)}`; // "1 onion + 3 cups"
}
/** Adds up every line for the same food. Volumes add to volumes and weights to weights; a can stays a can. */
export function combine(list, recipes, system = 'us') {
  const foods = new Map();
  for (const { recipeId, factor } of list.recipes) {
    const recipe = recipes.find(entry => entry.id === recipeId);
    for (const line of recipe?.ingredients ?? []) {
      if (isHeading(line)) continue;
      for (const { key, label, food, aisle, amounts, unsure, vague } of foodsIn(line)) {
        if (FROM_TAP.has(key)) continue;
        const item = foods.get(key) ?? { key, label, food, aisle, from: [], totals: new Map(), unsure: false, vague };
        for (const { amount, unit, size: word, pack } of amounts) {
          const { kind, size, system: native } = unitInfo(unit);
          const group = kind === 'count' ? `${unit}|${pack || word}` : kind;
          const total = item.totals.get(group) ?? { kind, unit, size: word, pack, amount: 0, mixed: false };
          item.totals.set(group, { ...total, amount: total.amount + amount * size * factor, mixed: total.mixed || Boolean(native && native !== system) });
        }
        item.unsure ||= unsure;
        if (!item.from.includes(recipe.title)) item.from.push(recipe.title);
        foods.set(key, item);
      }
    }
  }
  const items = [...foods.values()].map(({ key, label, food, aisle, from, totals, unsure, vague }) => {
    const need = Object.fromEntries([...totals].map(([group, total]) => [group, total.amount]));
    const show = amounts => {
      const parts = new Map(amounts);
      // Cups of flour and grams of flour are the same flour.
      const volume = parts.get('volume');
      const weight = parts.get('weight');
      const grams = volume && weight && gramsIn(volume.amount, food);
      if (grams) { parts.set('weight', { ...weight, amount: weight.amount + grams, mixed: true }); parts.delete('volume'); }
      return [...parts.values()].map(total => amountOf(total, label, food, system, parts.size === 1)).join(' + ');
    };
    const tick = list.checked.find(entry => entry.key === key);
    const short = tick?.had ? [...totals].map(([group, total]) => [group, { ...total, amount: total.amount - (tick.had[group] ?? 0) }]).filter(([group, total]) => total.amount > need[group] * .01) : [];
    const only = totals.size === 1 && [...totals.values()][0];
    const loose = only && only.kind === 'count' && !only.unit;
    return { key, label: loose ? matchCount(label, Math.ceil(only.amount - .01)) : label, amount: [show(totals), unsure && 'see recipe'].filter(Boolean).join(' + ') || vague || '', need, checked: Boolean(tick) && !short.length, more: short.length ? show(short) : '', from, aisle };
  });
  const extras = list.extras.map(({ id, text }) => ({ key: `extra:${id}`, id, label: text, amount: '', need: {}, more: '', checked: list.checked.some(entry => entry.key === `extra:${id}`), from: [], aisle: BY_HAND })).reverse();
  const byName = (a, b) => a.label.localeCompare(b.label);
  return [{ aisle: BY_HAND, items: extras }, ...aisles.map(aisle => ({ aisle, items: items.filter(item => item.aisle === aisle).sort(byName) }))].filter(group => group.items.length);
}
export const listText = groups => groups.map(({ aisle, items }) => [aisle, ...items.map(item => `- ${[item.amount, item.label].filter(Boolean).join(' ')}`)].join('\n')).join('\n\n');
