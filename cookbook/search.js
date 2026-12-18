/** Finding recipes from a few typed words. Plurals, accents and one slip of the finger still find them. */
import { singular } from './pantry.js';

const fold = text => String(text ?? '').toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
/** The words of a text, folded to plain singular forms: "Crème Brûlées" becomes creme, brulee. */
export const wordsIn = text => (fold(text).match(/[\p{L}\d]+/gu) ?? []).map(singular);

/** One letter added, dropped, changed, or two swapped. */
function oneOff(a, b) {
  let i = 0;
  while (i < a.length && a[i] === b[i]) i += 1;
  if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
  return a.length < b.length ? a.slice(i) === b.slice(i + 1) : a.slice(i + 1) === b.slice(i);
}
/** How well a typed word fits a word: 3 the same, 2 the start of it, 1 a slip away, 0 not at all. Short words must be exact, or "pie" would find "pig". */
export function fit(typed, word) {
  if (typed === word) return 3;
  if (word.startsWith(typed)) return 2;
  return typed.length > 3 && Math.abs(word.length - typed.length) < 2 && oneOff(typed, word) ? 1 : 0;
}

/** Does a text hold every typed word? Used for the cook's own recipes, which are few. */
export function holds(text, query) {
  const words = wordsIn(text);
  const plain = fold(text);
  return wordsIn(query).every(typed => plain.includes(typed) || words.some(word => fit(typed, word)));
}

/** Words that mean the same dish, so "mac and cheese" finds Macaroni and Cheese. */
const ALSO = { mac: ['macaroni'], noodle: ['pasta'], bbq: ['barbecue'], choc: ['chocolate'], spag: ['spaghetti'] };
const formsOf = word => [word, ...(ALSO[word] ?? [])];
const fitAny = (typed, word) => Math.max(...formsOf(typed).map((form, index) => Math.min(fit(form, word), index ? 2 : 3)));
/** Titles that sound like the everyday version, and ones made to suit a diet, which are rarely what a plain search means. */
const EVERYDAY = /\b(?:basic|classic|easy|simple|plain|traditional|homemade|old[- ]fashioned|american|north american|best|quick)\b/i;
const SPECIAL = /\b(?:vegan|vegetarian|gluten[- ]free|meatless|dairy[- ]free|sugar[- ]free|low[- ]\w+|keto|paleo|raw|mock|microwaved?|diet)\b/i;

/** Each word once, with where it appears: in a title it counts for more than among the ingredients. */
export function makeIndex(entries) {
  const vocabulary = new Map();
  const titles = entries.map(entry => {
    const [head, aside = ''] = entry.title.split(/\s*\(/);
    return { head: wordsIn(head), main: wordsIn(head.split(/\s+(?:with|in|on|over|from)\s+/i)[0]), all: wordsIn(`${head} ${aside}`), leaning: (EVERYDAY.test(entry.title) ? 1 : 0) - (SPECIAL.test(entry.title) ? 2 : 0) };
  });
  entries.forEach((entry, position) => {
    const add = (word, weight) => { const found = vocabulary.get(word) ?? vocabulary.set(word, new Map()).get(word); found.set(position, Math.max(found.get(position) ?? 0, weight)); };
    wordsIn(entry.category).forEach(word => add(word, 1));
    entry.ingredients.flatMap(wordsIn).forEach(word => add(word, 1));
    titles[position].all.forEach(word => add(word, 3));
  });
  return { entries, titles, vocabulary: [...vocabulary] };
}

/** How closely a title is the dish asked for: 0 it is exactly that, 1 that is its last word or its first, 2 every word is in its name, 3 in its aside, 4 only among the ingredients. */
function tierOf({ head, main, all }, typed) {
  const matches = words => typed.every(word => words.some(known => fitAny(word, known)));
  const runs = (words, from) => typed.every((word, index) => words[from + index] && fitAny(word, words[from + index]));
  // A title that only matches with a slip ("Lasagne" for lasagna) comes after one spelled as typed.
  const slip = typed.some(word => !all.some(known => fitAny(word, known) > 1)) ? 1 : 0;
  if (main.length === typed.length && runs(main, 0)) return slip;
  if (runs(main, main.length - typed.length)) return 1 + slip;
  if (runs(head, 0)) return 1.5 + slip;
  if (matches(head)) return 2;
  return matches(all) ? 3 : 4;
}

/**
 * Entries holding every typed word, the plain dish first: an exact title, then titles ending or starting with the
 * words, then the rest. The list is marked `near` when nothing is called what was typed.
 */
export function search({ entries, titles, vocabulary }, query) {
  const typed = wordsIn(query);
  if (!typed.length) return [];
  let scores = null;
  for (const word of typed) {
    const here = new Map();
    for (const [known, places] of vocabulary) {
      const how = fitAny(word, known);
      if (how) for (const [position, weight] of places) here.set(position, Math.max(here.get(position) ?? 0, how * weight));
    }
    scores = scores ? new Map([...scores].filter(([position]) => here.has(position)).map(([position, score]) => [position, score + here.get(position)])) : here;
    if (!scores.size) break;
  }
  const found = [...scores].map(([position, score]) => ({ position, score, tier: tierOf(titles[position], typed) }))
    .sort((a, b) => a.tier - b.tier || titles[b.position].leaning - titles[a.position].leaning || b.score - a.score || entries[a.position].title.length - entries[b.position].title.length || entries[a.position].title.localeCompare(entries[b.position].title));
  const list = found.map(({ position }) => entries[position]);
  list.near = found.length > 0 && found[0].tier >= 2;
  return list;
}

/** Words said around a thing in the kitchen that are not part of it: "some eggs", "a bit of feta". */
const FILLER = new Set(['a', 'an', 'the', 'some', 'few', 'bit', 'little', 'of', 'leftover', 'my', 'also', 'too']);
/** Recipes that use what is already in the kitchen, most of it first. "chicken, rice and lemons" counts three things. */
export function fits(entries, have) {
  const things = String(have).split(/,|;|&|\+|\b(?:and|or|plus)\b|\n/i).map(thing => wordsIn(thing).filter(word => !FILLER.has(word))).filter(words => words.length);
  if (!things.length) return [];
  return entries.map(entry => {
    const foods = entry.ingredients.map(wordsIn);
    const used = things.filter(thing => foods.some(food => thing.every(typed => food.some(word => fit(typed, word) > 1))));
    const covered = foods.filter(food => things.some(thing => thing.every(typed => food.some(word => fit(typed, word) > 1)))).length;
    return { entry, used: used.length, missing: foods.length - covered };
  }).filter(({ used }) => used).sort((a, b) => b.used - a.used || a.missing - b.missing || a.entry.title.localeCompare(b.entry.title));
}

/** "I have", "what can I make with" and the like, in front of a list of what is in the kitchen. */
const ASKING = /^\s*(?:(?:what|which)(?:\s+recipes?)?\s+(?:can|could|should|do|to)\s+(?:i\s+|we\s+)?(?:make|cook|do)\s+(?:with|using|from)|(?:i|we)\s*(?:'|’)?ve\s+got|(?:i|we)\s+(?:have|got)(?:\s+got)?|got|using|use\s+up|cook\s+with)\b\s*:?/i;
/**
 * What someone typed as what they have, ready for fits(): "eggs, spinach, feta", "I have chicken", "what can I make
 * with eggs?". Null for a plain search, so "mac and cheese" stays a dish.
 */
export function kitchenList(query) {
  const text = String(query ?? '');
  const asked = text.match(ASKING);
  if (asked) return wordsIn(text.slice(asked[0].length)).length ? text.slice(asked[0].length) : null;
  return text.includes(',') && wordsIn(text).length ? text : null;
}
