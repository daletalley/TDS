import { plural, singular } from './pantry.js';
import { GLYPHS, amountText, countOf, measureText, sayAbout, unitInfo, unitNamed, withUnit } from './units.js';
import { foodNamed } from './food.js';

/** Reading an ingredient line, then rewriting it for another size or system. */
const marks = Object.keys(GLYPHS).join('');
const AMOUNT = `\\d+\\s+\\d+/\\d+|\\d+/\\d+|\\d+\\s*[${marks}]|[${marks}]|\\d+(?:\\.\\d+)?`;
const RANGE = `(${AMOUNT})(?:(\\s*(?:-|–|—|to)\\s*)(${AMOUNT}))?(?![\\d/])`;
const LEADING = new RegExp(`^(about\\s+)?${RANGE}\\s*`, 'i');
const UNIT_WORD = /^(fl\.?\s*oz|fluid ounces?|[a-z]+)\.?(?=\s|$|\(|,)\s*/i;
/** Words such as "heaping" between the amount and the unit stay in the text but change nothing. */
const SIZE = /^((?:(?:heaping|heaped|rounded|level|scant|generous|good|full|small|sm\.?|medium|med\.?|large|lg\.?|big)\s+)+)(?=([a-z]+))/i;
const PACK = `(${AMOUNT})\\s*-?\\s*(oz|ounces?|lbs?|pounds?|g|grams?|kg|ml|l)\\.?`;
const HOLDER = '(cans?|tins?|jars?|packages?|packets?|pkgs?\\.?|boxe?s?|bags?|bottles?|cartons?)';
const PACKED = new RegExp(`^(?:[x×]\\s*)?\\(?\\s*${PACK}\\s*\\)?\\s+${HOLDER}(?=\\s|$)\\s*`, 'i');
/** "2 - 15 oz cans" is two cans. "8-10 oz bag" is one bag. */
const DASHED = new RegExp(`^(\\d+)\\s*[-–—]\\s*${PACK}\\s*${HOLDER}(?=\\s|$)\\s*`, 'i');
const PACK_AFTER = new RegExp(`^\\(\\s*((?:${AMOUNT})\\s*[-–]\\s*)?${PACK}\\s*(?:each)?\\s*\\)\\s*`, 'i');
const INCH = /^\s*-?\s*(?:inch(?:es)?|in\.|")\s+(?:(?:piece|knob|chunk|length)s?\s+)?(?:of\s+)?/i;
const PRINTED = new RegExp(`^\\(\\s*(${AMOUNT})\\s*(g|kg|ml|l|oz|lb)\\.?\\s*\\)\\s*`, 'i');
const VAGUE = /^((?:a\s+)?(?:few|couple(?:\s+of)?|some|several)(?:\s+(?:sprigs?|leaves|slices?|drops?|dashes|handfuls?))?|a\s+(?:splash|drizzle|little|bit|knob|squeeze)|(?:splash|drizzle|squeeze))\s+(?:of\s+)?/i;
const IMPLIED = /^(?:an?\s+|one\s+)?(?:(?:small|large|big|good|generous)\s+)?(pinch|dash|handful|bunch|sprig|can|tin|jar|stick|clove|cup|package|packet|pkg)\s+(?:of\s+)?(?=\S)/i;
const SECOND = new RegExp(`^(.*?)(\\s*,?\\s*(?:\\+|\\bplus\\b|\\bor\\b|\\band\\b|&)\\s+)(${AMOUNT})(?![\\d/])\\s*(.*)$`, 'i');
const PLUS = new RegExp(`^\\s*(?:\\+|plus\\b|and\\b|&)\\s*(${AMOUNT})\\s*([a-z]+)\\.?(?=\\s|$)\\s*`, 'i');
const LOOSE_AMOUNT = new RegExp(`(?:^|\\s)(?!\\d{3})(?:${AMOUNT})\\s*(?:c|cups?|t|tbsps?|tsps?|tablespoons?|teaspoons?|oz|ounces?|lbs?|pounds?|g|grams?|kg|ml|cans?|tins?|pkgs?)\\b`, 'i');

export const toNumber = amount => amount.replace(new RegExp(`[${marks}]`, 'g'), glyph => ` ${GLYPHS[glyph]}`).trim().split(/\s+/).reduce((sum, part) => {
  const [top, bottom = 1] = part.split('/').map(Number);
  return sum + top / bottom;
}, 0);

/** "For the topping:" names a group. It is not something to buy or to weigh. */
export const isHeading = line => !LEADING.test(line) && (/^[^.]{2,60}:$/.test(line.trim()) || /^for the [\p{L}\s-]{2,40}$/iu.test(line.trim()));
export const headingText = line => line.trim().replace(/:$/, '');

/** The "+ 1 T + 1 t" in "1/3 cup + 1 T + 1 t sugar", as a number of the first unit. */
function addSpoons(text, first) {
  let amount = 0;
  let rest = text;
  for (let next; (next = rest.match(PLUS)); rest = rest.slice(next[0].length)) {
    const unit = unitInfo(unitNamed(next[2]));
    if (unit.kind !== first.kind || unit.kind === 'count') break;
    amount += toNumber(next[1]) * unit.size / first.size;
  }
  return amount ? { amount, rest } : null;
}

/**
 * "1 (28-ounce) can crushed tomatoes, drained" becomes an amount, a unit, the size of the can and the rest.
 * "1/3 cup + 1 T" is one amount. `size` is a word like "heaping". `more` holds a second amount ("+ 1 cup extra"). `unsure` means there is an amount in here we could not place.
 */
export function parseLine(line) {
  const none = { low: 0, high: 0, joiner: '', about: false, size: '', unit: '', pack: '', rest: line, more: null, vague: '', unsure: false };
  if (isHeading(line)) return none;
  if (/\bthe size of\b/i.test(line)) return { ...none, unsure: true };
  const dashed = line.match(DASHED);
  if (dashed && (/s\.?$/i.test(dashed[4]) || Number(dashed[1]) === 1 || toNumber(dashed[2]) >= dashed[1] * 3)) {
    return { ...none, low: Number(dashed[1]), high: Number(dashed[1]), unit: unitNamed(dashed[4]), pack: `(${dashed[2]} ${unitNamed(dashed[3])})`, rest: line.slice(dashed[0].length) };
  }
  const amount = line.match(LEADING);
  if (!amount) {
    const vague = line.match(VAGUE);
    if (vague) return { ...none, vague: vague[1], rest: line.slice(vague[0].length) };
    const implied = line.match(IMPLIED);
    return implied ? { ...none, low: 1, high: 1, unit: unitNamed(implied[1]), rest: line.slice(implied[0].length), implied: true } : { ...none, unsure: LOOSE_AMOUNT.test(line.replace(/\([^)]*\)/g, '')) };
  }
  const result = { ...none, about: Boolean(amount[1]), low: toNumber(amount[2]), high: toNumber(amount[4] ?? amount[2]), joiner: amount[4] ? amount[3] : '' };
  let rest = line.slice(amount[0].length);
  const ounces = /^(?:lbs?|pounds?)\.?\s*(?:and\s+)?/i.test(rest) && rest.match(new RegExp(`^(?:lbs?|pounds?)\\.?\\s*(?:and\\s+)?(${AMOUNT})\\s*(?:oz|ounces?)\\b\\.?\\s*`, 'i'));
  if (ounces) return { ...result, low: result.low + toNumber(ounces[1]) / 16, high: result.high + toNumber(ounces[1]) / 16, unit: 'lb', rest: rest.slice(ounces[0].length) };
  const sized = rest.match(SIZE);
  if (sized && unitNamed(sized[2])) { result.size = sized[1].trim(); rest = rest.slice(sized[0].length); }
  const packed = rest.match(PACKED);
  const word = rest.match(UNIT_WORD);
  if (INCH.test(rest)) { result.unit = 'inch'; rest = rest.replace(INCH, ''); }
  else if (packed) { Object.assign(result, { unit: unitNamed(packed[3]), pack: `(${packed[1]} ${unitNamed(packed[2])})` }); rest = rest.slice(packed[0].length); }
  else if (word) {
    const unit = /^fl/i.test(word[1]) ? 'fl oz' : unitNamed(word[1]);
    if (unit) { result.unit = unit; rest = rest.slice(word[0].length); }
    const holder = rest.match(new RegExp(`^${HOLDER}\\s+(?:of\\s+)?`, 'i'));
    const after = rest.match(PACK_AFTER);
    if (unit && unitInfo(unit).kind !== 'count' && holder) { // "400g tin" is one tin
      Object.assign(result, { pack: `(${[...new Set([result.low, result.high])].map(value => amountText(value)).join('–')} ${unit})`, low: 1, high: 1, joiner: '', unit: unitNamed(holder[1]) });
      rest = rest.slice(holder[0].length);
    } else if (unit && unitInfo(unit).kind === 'count' && after) { result.pack = `(${after[1] ?? ''}${after[2]} ${unitNamed(after[3])})`; rest = rest.slice(after[0].length); }
  }
  const second = rest.replace(/\([^)]*\)/g, whole => ' '.repeat(whole.length)).match(SECOND);
  if (second && !second[1].trim() && !result.joiner && !/or/i.test(second[2])) {
    const sum = addSpoons(rest, unitInfo(result.unit));
    if (sum) return { ...result, low: result.low + sum.amount, high: result.high + sum.amount, rest: sum.rest, unsure: LOOSE_AMOUNT.test(sum.rest.replace(/\([^)]*\)/g, '')) };
  }
  if (second) {
    const at = second[1].length;
    const tail = rest.slice(at + second[2].length + second[3].length).trimStart();
    const tailUnit = tail.match(UNIT_WORD);
    const unit = tailUnit ? unitNamed(tailUnit[1]) : '';
    result.more = { before: rest.slice(0, at), joiner: second[2], amount: toNumber(second[3]), unit, rest: unit ? tail.slice(tailUnit[0].length) : tail };
    result.rest = result.more.before.trim() || result.more.rest;
    result.unsure = LOOSE_AMOUNT.test(result.more.rest.replace(/\([^)]*\)/g, ''));
    return result;
  }
  result.rest = rest;
  result.unsure = LOOSE_AMOUNT.test(rest.replace(/\([^)]*\)/g, '')) || /^\d/.test(rest);
  return result;
}

const MEASURE = `(?:${AMOUNT}) (?:cups?|tbsp|tsp|oz|lb|g|kg|ml|L)`;
const SUM = `${MEASURE}(?: \\+ ${MEASURE})*`;
const MEASURES = new RegExp(`^(?:about )?(?:${SUM} to ${SUM}|${MEASURE} \\+ ${SUM})(?=\\s)\\s*`);
/** Splits "¼ cup + 2 tsp flour" into the amount and the food, so the amount can be set large. */
export function splitLine(line) {
  const spoons = line.match(MEASURES);
  if (spoons) return [spoons[0].trim(), line.slice(spoons[0].length)];
  const { rest, more } = parseLine(line);
  const second = more?.before.trim();
  const at = second ? line.indexOf(second) : line.length - rest.length;
  return [line.slice(0, at).trim().replace(/\s+of$/i, ''), line.slice(at).replace(/^of\s+/i, '')];
}

const COUNTED = new Set('egg onion lemon lime orange clove carrot potato tomato pepper shallot apple pear peach plum banana avocado leaf stalk rib breast thigh fillet yolk white zucchini cucumber leek jalapeño jalapeno chili tortilla bun pancake cookie serving muffin loaf slice piece bowl taco scallion radish fig wedge square bar tart pie glass drink portion person mushroom sausage sprig can tin jar steak chop cracker date bagel scone biscuit brownie dumpling waffle'.split(' '));
/** "1 onion, diced" doubled needs "2 onions, diced". Only nouns we know are touched. */
export function matchCount(rest, count) {
  const [food] = rest.split(/,|\(| for /);
  const spot = [...food.matchAll(/[\p{L}]+/gu)].filter(([word]) => COUNTED.has(singular(word.toLowerCase()))).at(-1);
  if (!spot) return rest;
  const single = singular(spot[0].toLowerCase());
  if ((single !== spot[0].toLowerCase()) === (count > 1)) return rest;
  const next = count > 1 ? plural(single) : single;
  const cased = /^\p{Lu}/u.test(spot[0]) ? next[0].toUpperCase() + next.slice(1) : next;
  return rest.slice(0, spot.index) + cased + rest.slice(spot.index + spot[0].length);
}
/** "(about 1 large)" is the same amount said again, so it scales too. "(6 oz each)" does not. */
const scaleAside = (rest, factor) => rest.replace(new RegExp(`\\(((?:about|approx\\.?|roughly|around|or|~)\\s*)?${RANGE}(\\s*([a-z]*)[^)]*)\\)`, 'gi'), (whole, lead = '', low, joiner, high, after, word) => {
  const unit = unitNamed(word);
  if (/\beach\b|^\s*%|^\s*-?\s*inch/i.test(after) || (!lead && !unit)) return whole;
  const tail = unit ? after.trimStart().slice(word.length) : after;
  const amounts = [low, high].filter(Boolean).map(value => (unit ? quantityText(toNumber(value) * factor, unit) : countOf(toNumber(value) * factor).text));
  const text = high ? `${amountText(toNumber(low) * factor)}${joiner}${amounts[1]}` : amounts[0];
  return `(${lead ? lead + text.replace(/\babout /g, '') : sayAbout(text)}${tail})`;
});

/** Can this be shown in the other system without guessing? Cups of chopped parsley cannot. */
function converted(total, kind, food, system) {
  if (kind === 'weight') return measureText(total, kind, system, true);
  if (system === 'us') return measureText(total, kind, system, true);
  const butter = food?.drawing === 'butter' && total > 14;
  if (total < unitInfo('tbsp').size * 2.9 && !butter) return null;
  if (food?.wet) return measureText(total, kind, system, true);
  return food?.gramsPerCup ? measureText(total / unitInfo('cup').size * food.gramsPerCup, 'weight', system, true) : null;
}
/** One amount in one unit, scaled, and converted where that is honest. */
function quantityText(amount, unit, food = null, system = '', size = '') {
  const { kind, size: one, system: native } = unitInfo(unit);
  if (kind === 'count') return unit ? withUnit(amount, unit, size) : countOf(amount, food?.drawing === 'egg').text;
  const other = system && native !== system && converted(amount * one, kind, food, system);
  if (size) return other ? `about ${other}` : withUnit(amount, unit, size);
  return other || measureText(amount * one, kind, native);
}
/** "120 ml–180 ml" reads better as "120–180 ml". */
function rangeText(low, high, joiner, unit, food, system, size) {
  const from = quantityText(low, unit, food, system, size);
  const to = quantityText(high, unit, food, system, size);
  const unitOf = text => text.replace(/^(?:about )?[^\p{L}-]+/u, '');
  if (/\+/.test(from + to) || singular(unitOf(from)) !== singular(unitOf(to))) return sayAbout(`${from} to ${to}`);
  return sayAbout(`${from.slice(0, from.length - unitOf(from).length).trim()}${joiner}${to}`);
}

/** Typed fractions set as printed ones: "1 1/2 cups" reads "1½ cups". */
const neat = line => line.replace(/(?<![\d/])(?:(\d+)\s+)?(\d\/\d)(?![\d/])/g, (whole, units, part) => {
  const glyph = Object.keys(GLYPHS).find(key => Math.abs(toNumber(part) - GLYPHS[key]) < .001);
  return glyph ? `${units ?? ''}${glyph}` : whole;
});

/** True when the size changed but this line holds an amount we could not work out, so it stays as written. */
export const isUnscaled = (line, factor) => factor !== 1 && parseLine(line).unsure;

/** Rewrites an ingredient line for a new size, and a new system where that is honest. Anything unclear is left alone. */
export function scaleLine(line, factor, system = '') {
  const { low, high, joiner, about, size, unit, pack, rest, more, unsure, implied } = parseLine(line);
  const units = [unit, more?.unit].map(name => unitInfo(name).system);
  const switching = system && units.some(native => native && native !== system);
  if (!low || unsure || (factor === 1 && !switching)) return neat(line);
  const food = foodNamed(line);
  const target = switching ? system : '';
  // "1/2 cup (113 g) butter" already says what it weighs, so metric uses that and not the cup.
  const printed = target && !more && rest.match(PRINTED);
  if (printed && unitInfo(unitNamed(printed[2])).system === target) return `${quantityText(toNumber(printed[1]) * factor, unitNamed(printed[2]))} ${neat(rest.slice(printed[0].length))}`;
  const eggs = food?.drawing === 'egg';
  const amount = joiner ? rangeText(low * factor, high * factor, joiner, unit, food, target, size) : quantityText(low * factor, unit, food, target, size);
  const noun = text => scaleAside(unit ? text : matchCount(text, countOf(high * factor, eggs).value), factor);
  const start = [about ? sayAbout(`about ${amount}`) : amount, pack, noun(more ? more.before : implied ? `of ${rest}` : rest)].filter(Boolean).join(' ').trimEnd();
  if (!more) return neat(start);
  const tail = more.unit ? more.rest : matchCount(more.rest, countOf(more.amount * factor, eggs).value);
  return neat(`${start}${more.joiner}${quantityText(more.amount * factor, more.unit, food, target)} ${tail}`.trim());
}

/** A total for a named food, switched to the other system only where that is honest. */
export const totalText = (total, kind, food, system, rough, tidy = false) => (system === 'metric' && kind === 'volume' ? converted(total, kind, food, system) ?? measureText(total, kind, 'us', false, tidy) : measureText(total, kind, system, rough, tidy));
/** A volume of something with a known weight, such as flour, in grams. Otherwise 0. */
export const gramsIn = (millilitres, food) => millilitres / unitInfo('cup').size * (food?.gramsPerCup ?? 0);

/** The system a recipe is written in. Spoons are used everywhere, so they don't count. */
export function nativeSystem(recipe) {
  const votes = recipe.ingredients.map(line => parseLine(line)).map(({ unit, pack }) => (unit === 'tsp' || unit === 'tbsp' ? '' : pack ? unitInfo(pack.match(/([a-z]+)\)/)?.[1]).system : unitInfo(unit).system));
  const degrees = recipe.steps.some(step => /\d\s*°\s*C\b/.test(step)) ? ['metric'] : [];
  const all = [...votes, ...degrees].filter(Boolean);
  return all.filter(vote => vote === 'metric').length > all.length / 2 ? 'metric' : 'us';
}

/** Oven temperatures round to the dial. Lower ones, such as a safe chicken temperature, stay exact. */
const DEGREES = String.raw`(\d{2,3})\s*(?:°|º|degrees?)?\s*(F|C|Fahrenheit|Celsius)\b`;
/** "175 °C (350 °F)" already says both. Keep the one for the cook's units, so it never reads "350°F (350 °F)". */
const BOTH = new RegExp(`${DEGREES}(\\s*(?:\\(\\s*|\\/\\s*|or\\s+))${DEGREES}(\\s*\\))?`, 'g');
const pickOne = (step, system) => step.replace(BOTH, (whole, first, a, between, second, b, close = '') => {
  if (a[0] === b[0] || between.includes('(') !== Boolean(close)) return whole;
  const want = system === 'metric' ? 'C' : 'F';
  return a[0] === want ? `${first}°${want}` : b[0] === want ? `${second}°${want}` : whole;
});
/**
 * The other scale in brackets, however it is written: "350°F (~175°C)", "350 °F (180 °C / gas mark 4)", "160°C (325°F or gas mark 3)".
 * One temperature is kept, and anything else the brackets said, such as the gas mark, stays with it.
 */
const ASIDE = new RegExp(String.raw`${DEGREES}\s*\(\s*((?:~|about|around|approx\.?|roughly)\s*)?(\d{2,3}(?:\.\d+)?(?:\s*[–-]\s*\d{2,3}(?:\.\d+)?)?)\s*(?:°|º|degrees?)?\s*(F|C|Fahrenheit|Celsius)\b([^()]*)\)`, 'g');
const pickAside = (step, system) => step.replace(ASIDE, (whole, first, a, lead = '', second, b, rest) => {
  const want = system === 'metric' ? 'C' : 'F';
  if (a[0] === b[0] || /\d\s*(?:°|º)/.test(rest)) return whole;
  const kept = a[0] === want ? `${first}°${want}` : `${lead}${second.replace(/\s+/g, '')}°${want}`;
  const more = rest.replace(/^\s*(?:[,;/]|or\b|and\b)?\s*/i, '').trim();
  return more ? `${kept} (${more})` : kept;
});
export const convertStep = (step, system) => pickOne(pickAside(step, system), system).replace(new RegExp(DEGREES, 'g'), (whole, degrees, name) => {
  const scale = name[0];
  if ((scale === 'C') === (system === 'metric')) return whole;
  const value = scale === 'F' ? (degrees - 32) * 5 / 9 : degrees * 9 / 5 + 32;
  const step = (scale === 'F' ? degrees >= 200 : degrees >= 95) ? (scale === 'F' ? (degrees >= 250 ? 10 : 5) : degrees >= 120 ? 25 : 5) : 1;
  return `${Math.round(value / step) * step}°${scale === 'F' ? 'C' : 'F'}`;
});
/** Amounts written inside a step are not rewritten, so the page says so when the size changes. */
export const stepHasAmounts = step => LOOSE_AMOUNT.test(step) || /\b(?:a|one|two|half a) (?:cup|tablespoon|teaspoon|pound)s?\b/i.test(step);
