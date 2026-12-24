import { plural } from './pantry.js';

/** Units, and setting an amount in the one a cook would reach for. Volumes are in millilitres, weights in grams. */
const one = (kind, size, system, also) => ({ kind, size, system, also });
const COUNTS = 'can jar clove slice stick sprig bunch head package packet stalk rib piece pinch dash handful bag box tin bottle carton knob';
const UNITS = {
  tsp: one('volume', 4.92892, 'us', 'teaspoon teaspoons tsps'), tbsp: one('volume', 14.78676, 'us', 'tablespoon tablespoons tbsps tbs tbl'), cup: one('volume', 236.588, 'us', 'cups'),
  'fl oz': one('volume', 29.5735, 'us', ''), pint: one('volume', 473.176, 'us', 'pints pt'), quart: one('volume', 946.353, 'us', 'quarts qt'),
  ml: one('volume', 1, 'metric', 'milliliter milliliters millilitre millilitres'), cl: one('volume', 10, 'metric', ''), l: one('volume', 1000, 'metric', 'liter liters litre litres'),
  oz: one('weight', 28.3495, 'us', 'ounce ounces'), lb: one('weight', 453.592, 'us', 'lbs pound pounds'), g: one('weight', 1, 'metric', 'gram grams gr'), kg: one('weight', 1000, 'metric', 'kilogram kilograms kilo kilos'),
  inch: one('count', 1, undefined, ''),
  ...Object.fromEntries(COUNTS.split(' ').map(name => [name, one('count', 1, undefined, plural(name) + (name === 'package' ? ' pkg pkgs pkge' : ''))]))
};
const ALIASES = new Map(Object.entries(UNITS).flatMap(([name, unit]) => [name, ...unit.also.split(' ')].map(alias => [alias, name])));
/** On a recipe card a capital T is a tablespoon and a small t is a teaspoon, so these are read before case is dropped. */
const LETTERS = { T: 'tbsp', Tb: 'tbsp', TB: 'tbsp', t: 'tsp', c: 'cup', C: 'cup' };
export const unitNamed = word => { const bare = word.replace(/\.$/, ''); return LETTERS[bare] ?? ALIASES.get(bare.toLowerCase()) ?? ''; };
export const unitInfo = name => UNITS[name] ?? { kind: 'count', size: 1 };

export const GLYPHS = { '¼': 1 / 4, '½': 1 / 2, '¾': 3 / 4, '⅓': 1 / 3, '⅔': 2 / 3, '⅛': 1 / 8, '⅜': 3 / 8, '⅝': 5 / 8, '⅞': 7 / 8 };
const near = (a, b) => Math.abs(a - b) < .02;
const steps = (...names) => [0, ...names.map(name => GLYPHS[name]), 1];
const KITCHEN = steps('¼', '⅓', '½', '⅔', '¾');
const QUARTERS = steps('¼', '½', '¾');
const HALVES = steps('½');
const SPOON = steps('⅛', '¼', '½', '¾');
const snap = (value, marks) => { const whole = Math.floor(value + 1e-6); return whole + marks.reduce((best, step) => (Math.abs(value - whole - step) < Math.abs(value - whole - best) ? step : best)); };
const about = (text, exact) => (exact ? text : `about ${text}`);
/** Joins amounts that may each say "about", so it is said once, at the start. */
export const sayAbout = text => (/\babout /.test(text) ? `about ${text.replace(/\babout /g, '')}` : text);

/** 1.5 becomes "1½", using only the fractions printed on measuring cups. */
export function amountText(value, marks = KITCHEN) {
  const rounded = snap(value, marks) || value;
  const whole = Math.floor(rounded + .01);
  const glyph = Object.keys(GLYPHS).find(key => near(rounded - whole, GLYPHS[key]));
  return glyph ? `${whole || ''}${glyph}` : String(Math.round(rounded * 100) / 100);
}
const marksFor = unit => (unit === 'tsp' ? SPOON : ['tbsp', 'oz', 'lb', 'stick'].includes(unit) ? QUARTERS : ['clove', 'slice', 'sprig', 'pinch', 'dash'].includes(unit) ? HALVES : KITCHEN);
const unitText = (unit, count) => (unit === 'inch' ? '-inch piece' : count > 1.01 && (['cup', 'pint', 'quart'].includes(unit) || unitInfo(unit).kind === 'count') ? plural(unit) : unit);

/** A number of things. Nobody can crack a quarter of an egg, so eggs go to the nearest half and the text says "about". */
export function countOf(value, whole = false) {
  const half = Math.round(value * 2 + (value % 1 > .5 ? .01 : -.01)) / 2;
  const shown = (whole ? Math.max(half, .5) : snap(value, KITCHEN)) || value;
  return { value: shown, text: about(amountText(shown), near(shown, value)) };
}
/** "2 heaping tsp", "1½ small cans". A size word such as "heaping" sits between the amount and the unit. */
export function withUnit(value, unit, size = '') {
  const shown = snap(value, marksFor(unit)) || marksFor(unit)[1];
  return about(`${amountText(shown, marksFor(unit))}${unit === 'inch' ? '' : ' '}${size && `${size} `}${unitText(unit, shown)}`, Math.abs(shown - value) < Math.max(.01, value * .01));
}

const TSP = UNITS.tsp.size;
const range = (from, to, step) => Array.from({ length: Math.round((to - from) / step) + 1 }, (_, index) => from + index * step);
/** Everything a set of measuring spoons can make below half a cup, in teaspoons, with how many measures it takes. */
const tsp = value => ({ value, parts: 1, text: withUnit(value, 'tsp') });
const tbsp = value => ({ value: value * 3, parts: 1, text: withUnit(value, 'tbsp') });
const both = (a, b) => ({ value: a.value + b.value, parts: a.parts + b.parts, least: Math.min(a.least ?? a.value, b.least ?? b.value), text: `${a.text} + ${b.text}` });
const WHOLE_TBSP = range(1, 7, 1).map(tbsp);
/** One number of tablespoons, to the quarter, reads better than a sum: "4½ tbsp", not "¼ cup + 1½ tsp". */
const SPOONS = [
  ...[.125, ...range(.25, 2.75, .25), 4, 5].map(tsp), ...range(.25, 2.75, .25).map(value => both(tsp(value), tsp(.125))),
  ...range(1, 5.25, .25).map(tbsp), ...[6, 7].map(tbsp), ...WHOLE_TBSP.flatMap(spoon => [.25, .5, .75, 1, 1.5, 2].map(value => both(spoon, tsp(value))))
];
/** Cups are reached for from a third of a cup up. A quarter cup on its own is one scoop, but never the start of a sum. */
const THIRD = 16;
/** The fewest cups and spoons that make an amount: 3/8 cup is "6 tbsp". When none do, the closest is marked "about". */
/** `tidy` is for a total to buy, not to measure: a sum is only offered when its smaller part is a tenth of the whole or more. */
function usVolume(millilitres, rough, tidy = false) {
  const total = millilitres / TSP;
  if (total < .1) return 'a pinch';
  const whole = Math.floor(total / 48);
  const cups = [1.25, ...[...KITCHEN].reverse()].map(part => whole + part).filter(Boolean).map(value => ({ value: value * 48, parts: 1, text: withUnit(value, 'cup') }));
  const all = [...cups, ...SPOONS, ...cups.filter(cup => cup.value >= THIRD - .01).flatMap(cup => (rough ? WHOLE_TBSP : SPOONS).filter(spoon => spoon.value < 12).map(spoon => both(cup, spoon)))];
  const choices = tidy ? all.filter(choice => choice.parts === 1 || choice.least >= total * .1) : all;
  const off = ({ value }) => Math.abs(value - total) / total;
  const exact = choices.filter(choice => off(choice) < (rough ? .06 : .01));
  // Nothing exact once the fiddly sums are gone: the closest easy amount, said as "about", is near enough to buy.
  const close = (exact.length || !tidy ? exact : choices.filter(choice => off(choice) < .06)).sort((a, b) => a.parts - b.parts || (rough || !exact.length ? off(a) - off(b) : (off(a) > .002) - (off(b) > .002)));
  if (close[0] && !exact.length && tidy) return about(close[0].text, false);
  return close[0]?.text ?? `about ${choices.filter(({ parts }) => parts < 3).sort((a, b) => off(a) - off(b))[0].text}`;
}
function usWeight(grams, rough) {
  const ounces = grams / UNITS.oz.size;
  const pounds = ounces / 16;
  if (ounces > 15.9 && near(snap(pounds, QUARTERS), pounds)) return withUnit(snap(pounds, QUARTERS), 'lb');
  const rounded = Math.round(ounces * (ounces < 4 ? 4 : 2)) / (ounces < 4 ? 4 : 2) || .25;
  const text = rounded < 16 ? withUnit(rounded, 'oz') : `${Math.floor(rounded / 16)} lb${rounded % 16 ? ` ${withUnit(rounded % 16, 'oz')}` : ''}`;
  return about(text, rough || Math.abs(rounded - ounces) / ounces < .015);
}
/** A metric recipe keeps its precision when scaled. One converted from cups is only as exact as the cup was. */
const metricRound = (value, rough) => {
  const step = value < (rough ? 10 : 20) ? .5 : value < (rough ? 20 : 100) ? 1 : rough && value >= 250 ? 10 : 5;
  return Math.round(value / step) * step || step;
};
const metric = (value, rough, small, large) => {
  const rounded = value >= 1000 ? Math.round(value / 50) * 50 : metricRound(value, rough);
  return about(rounded >= 1000 ? `${rounded / 1000} ${large}` : `${rounded} ${small}`, rough || Math.abs(rounded - value) / value < .025);
};

/** `rough` means the total came from the other system. A US cup is taken as 240 ml, as labels do. */
export function measureText(total, kind, system, rough = false, tidy = false) {
  if (kind === 'weight') return system === 'metric' ? metric(total, rough, 'g', 'kg') : usWeight(total, rough);
  return system === 'metric' ? metric(rough ? Math.round(total * 240 / UNITS.cup.size / 5) * 5 : total, rough && total < 1, 'ml', 'L') : usVolume(total, rough, tidy);
}
