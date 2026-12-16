import { words, lookup } from './pantry.js';
import { foodNamed, ingredientName } from './food.js';
import { isHeading, isUnscaled, parseLine, scaleLine, splitLine, toNumber } from './measure.js';

// ---------- Times written in a step ----------

const NUMBER = '\\d+\\s+\\d+/\\d+|\\d+/\\d+|\\d+\\s*[¼½¾]|[¼½¾]|\\d+(?:\\.\\d+)?';
const UNIT = '(hours?|hrs?|minutes?|mins?|seconds?|secs?)';
const TIME = new RegExp(`(${NUMBER})(?:\\s*(?:-|–|to)\\s*(?:${NUMBER}))?[\\s-]*${UNIT}\\b(?:\\s*(?:and\\s+)?(${NUMBER})\\s*(minutes?|mins?|seconds?|secs?)\\b)?`, 'gi');
const secondsIn = unit => (/^h/i.test(unit) ? 3600 : /^m/i.test(unit) ? 60 : 1);
const COOKING = 'simmer boil toss roast bake fry sear rest chill cook stir toast steam braise marinate soak proof rise knead whisk blend cool broil grill reduce sauté saute warm heat blanch poach infuse stand refrigerate freeze leave let press drain';
const VERB = new RegExp(`\\b(${COOKING.replaceAll(' ', '|')})\\b(?:\\s+(?!for\\b|until\\b|in\\b|over\\b|with\\b|it\\b|them\\b|on\\b|at\\b)(?:the\\s+)?((?:(?:bell|red|green|black|white|sweet)\\s+)?[a-z-]+))?`, 'gi');
const SKIP = new Set('uncovered covered gently for another about until and or to rest rise cool stand everything overnight undisturbed slowly'.split(' '));

/** Every time in a step, with where it sits in the text and a name for its timer. A range uses the shorter time. */
export function stepTimes(step) {
  return [...step.matchAll(TIME)].map(match => {
    const before = step.slice(0, match.index).split(/[.!?]\s/).at(-1).replace(/\b(low|medium|high|gentle)(-\w+)? heat\b/gi, '');
    const verb = [...before.matchAll(VERB)].filter(found => !/^(let|leave|heat)$/i.test(found[1]) || !/\b(rest|cool|stand|rise)\b/i.test(before)).at(-1);
    // "Boil the spaghetti" names itself. "Toss the potatoes with oil, then roast" borrows the first food mentioned.
    const object = verb?.[2] && !SKIP.has(verb[2].toLowerCase()) ? verb[2] : before.match(/[\p{L}-]+/gu)?.find(word => lookup(word)) ?? '';
    const name = [verb?.[1] ?? (object ? '' : 'timer'), object].filter(Boolean).join(' ').toLowerCase().replace(/^./, letter => letter.toUpperCase());
    return { start: match.index, end: match.index + match[0].length, text: match[0], name, seconds: Math.round(toNumber(match[1]) * secondsIn(match[2]) + (match[3] ? toNumber(match[3]) * secondsIn(match[4]) : 0)) };
  }).filter(time => time.seconds > 0);
}
export const clock = seconds => {
  const parts = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60];
  return (parts[0] ? parts : parts.slice(1)).map((part, index) => (index ? String(part).padStart(2, '0') : part)).join(':');
};

// ---------- Which ingredients a step uses ----------

const DESCRIPTIVE = new Set('small large medium fresh dried ground chopped grated sliced diced minced crushed melted softened toasted whole ripe bone-in boneless skinless all-purpose extra-virgin plain unsalted salted cold warm hot black white red green smoked flat-leaf olive vegetable baking can jar of and or with the a'.split(' '));
const FAMILIES = { pasta: 'pasta noodle', cheese: 'cheese', herb: 'herb', basil: 'herb', sprig: 'herb', milk: 'milk', oil: 'oil', chicken: 'meat', meat: 'meat', greens: 'green', blackBeans: 'bean', whiteBeans: 'bean', redBeans: 'bean', broth: 'stock broth', flour: 'flour' };
const SHARE = { half: .5, 'a third': 1 / 3, 'one third': 1 / 3, 'a quarter': .25 };
const SHARED = /\b(half|a third|one third|a quarter|the rest|the remaining|remaining)\s+(?:of\s+)?(?:the\s+)?([\p{L}-]+(?:\s+[\p{L}-]+)??(?:,?\s+and\s+(?!the\b)[\p{L}-]+)?)(?=\s+(?:and\b|then\b|in\b|into\b|until\b|to\b|over\b|for\b|with\b|on\b)|[,.;]|$)/giu;

function termsFor(line) {
  if (isHeading(line)) return { head: '', others: [], family: [], dry: false, heading: true };
  const name = ingredientName(line);
  const all = words(name);
  const own = all.filter(word => !DESCRIPTIVE.has(word));
  const food = foodNamed(line);
  return { head: own.at(-1) ?? all.at(-1), others: all.slice(0, -1), family: (FAMILIES[food?.drawing] ?? '').split(' ').filter(Boolean), dry: food?.aisle === 'Spices and baking' && !/vanilla|chocolate/.test(food.name) };
}

/** The ingredients named in some text, by position in the list. A shared word ("pepper") needs its partner to count. */
function named(text, terms) {
  const spoken = new Set(words(text));
  const heads = terms.map(term => term.head);
  const direct = terms.map(term => spoken.has(term.head));
  return terms.flatMap((term, index) => {
    if (direct[index]) {
      const rivals = terms.filter((other, place) => place !== index && other.head === term.head);
      const hinted = entry => entry.others.some(word => spoken.has(word));
      return !hinted(term) && rivals.some(hinted) ? [] : [index];
    }
    const byPart = term.others.some(word => !DESCRIPTIVE.has(word) && spoken.has(word) && !heads.includes(word));
    const byFamily = term.family.some(word => spoken.has(word) && !heads.includes(word));
    return byPart || byFamily ? [index] : [];
  });
}

/** "Add everything but the macaroni", "dump it all in", "combine the remaining ingredients". */
const EVERYTHING = /\b(?:everything|it all|all (?:of )?(?:the |your )?(?:other |remaining |rest of the )?ingredients|(?:the )?(?:remaining|rest of the|other) ingredients)\b(\s*,?\s*(?:but|except(?: for)?|besides|apart from|minus)\b[^.,;]*)?/i;
/** Words that put something in, so a later "top with the cheese" keeps the cheese out of an earlier "mix it all". */
const ADDED = /\b(?:add|stir in|throw in|fold in|mix in|toss in|sprinkle|garnish|serve|finish|top)\b[^.;]*/gi;

/** "The dry ingredients" and "mix the dry, then the wet", but not "pat it dry". */
const GROUP = name => new RegExp(`\\b${name} (?:ingredients|mix|mixture|stuff|things|goods)\\b|\\b(?:the|your) ${name}(?= *(?:[.,;]|$)| (?:and|into|to|with|then)\\b)`);
/** For each step, the ingredients to pick up and the share used, where an ingredient appears where it goes in. */
function picksByStep(recipe) {
  const terms = recipe.ingredients.map(termsFor);
  const used = terms.map(() => 0);
  const texts = recipe.steps.map(step => step.toLowerCase());
  const addedAfter = step => new Set(texts.slice(step + 1).flatMap(text => [...text.matchAll(ADDED)].flatMap(([clause]) => named(clause, terms))));
  return texts.map((step, position) => {
    const everything = step.match(EVERYTHING);
    const butFor = everything?.[1] ? named(everything[1], terms) : [];
    const text = everything ? step.replace(everything[0], ' ') : step;
    const picks = new Map();
    for (const [, amount, foods] of text.matchAll(SHARED)) {
      for (const index of named(foods, terms)) {
        const rest = /rest|remaining/.test(amount);
        if (rest && used[index] > .99) continue;
        picks.set(index, rest ? 1 - used[index] : SHARE[amount]);
      }
    }
    const whole = [...named(text, terms)];
    const include = wanted => terms.forEach((term, index) => !term.heading && wanted(term, index) && whole.push(index));
    if (GROUP('dry').test(text)) include(term => term.dry);
    if (GROUP('wet').test(text)) include(term => !term.dry);
    if (everything) { const later = addedAfter(position); include((term, index) => !butFor.includes(index) && !later.has(index)); }
    for (const index of whole) if (!picks.has(index) && used[index] === 0) picks.set(index, 1);
    for (const [index, share] of picks) used[index] = Math.min(1, used[index] + share);
    return [...picks].sort(([a], [b]) => a - b).map(([index, share]) => ({ index, share }));
  });
}
/**
 * What to show beside each step. `sorted` is false when an ingredient could not be placed in any step, or only part of
 * it was: a short list would then look complete and not be, so every step gets the whole list.
 */
export function ingredientsByStep(recipe) {
  const steps = picksByStep(recipe);
  const all = recipe.ingredients.flatMap((line, index) => (isHeading(line) ? [] : [{ index, share: 1 }]));
  const usedOf = place => steps.flat().filter(({ index }) => index === place).reduce((sum, { share }) => sum + share, 0);
  const sorted = all.every(({ index }) => usedOf(index) > .99);
  return { sorted, steps: sorted ? steps : steps.map(() => all) };
}

const SHARE_WORDS = [[.5, 'half'], [1 / 3, 'a third'], [.25, 'a quarter']];
/** The line for one step, already scaled to the share it uses, so nobody does sums at the stove. */
export function pickText(line, share, factor, system) {
  // An amount we cannot place is shown as written, so the note has to say what to do with it.
  if (parseLine(line).unsure) return { text: line, note: [isUnscaled(line, factor) && 'not scaled', share < .99 && 'use part of this'].filter(Boolean).join(', ') };
  if (share > .99) return { text: scaleLine(line, factor, system), note: '' };
  const part = SHARE_WORDS.find(([size]) => Math.abs(size - share) < .01)?.[1] ?? 'part';
  const [amount] = splitLine(scaleLine(line, factor, system));
  return { text: scaleLine(line, factor * share, system), note: amount ? `${part} of the ${amount} ${ingredientName(line)}` : `use ${part} now` };
}
