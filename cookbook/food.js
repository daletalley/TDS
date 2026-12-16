import { aisles, lookup, words } from './pantry.js';
import { parseLine, isHeading } from './measure.js';

/** Which food a line is about, once the amount, the preparation and the asides are gone. */
const PREPARATION = /\b(finely|freshly(?: ground)?|roughly|thinly|coarsely|lightly|chopped|grated|sliced|diced|minced|crushed|melted|softened|toasted|beaten|whisked|mashed|rinsed|trimmed|cubed|halved|quartered|shredded|crumbled|juiced|zested|pitted|small|medium(?:-sized)?|large|big|ripe|overripe|really|very|quite|cold|warm|hot|fresh|peeled|cooked|uncooked|drained|packed|heaping|heaped|rounded|scant|level|good quality|good|optional|bone-in|boneless|skinless|skin-on|room temperature|extra)\b/gi;
const SAME = { 'all-purpose flour': 'flour', 'plain flour': 'flour', 'extra-virgin olive oil': 'olive oil', 'garlic clove': 'garlic', 'parmesan cheese': 'parmesan', 'feta cheese': 'feta', 'kosher salt': 'salt', 'sea salt': 'salt', 'granulated sugar': 'sugar', 'ground cumin': 'cumin', 'yellow onion': 'onion', 'brown onion': 'onion', 'spring onion': 'scallion', 'green onion': 'scallion', 'vanilla extract': 'vanilla', 'unsalted butter': 'butter', 'salted butter': 'butter', 'coriander leaf': 'coriander' };
const HOLDERS = new Set(['can', 'tin', 'jar']);
const LEAFY = new Set(['sprig', 'bunch', 'handful']);

/** Just the words for the food: nothing in brackets, after a comma, or after "for" and "to". */
export const ingredientName = line => parseLine(line).rest.replace(/\([^)]*\)/g, ' ').replace(/\s*,.*$/, '').replace(/^\s*of\s+/i, '').replace(/\s+the size of\s.*$/i, '').replace(/\s+(for|to|plus|at|or|with \d\S*)\s+.*$/i, '').replace(/\s+/g, ' ').trim();

/** "2 tsp soda" is baking soda. A can of soda is a drink. */
const isBakingSoda = line => ['tsp', 'tbsp'].includes(parseLine(line).unit) && /^soda$/i.test(ingredientName(line));
/** What the pantry knows about a line. A tin of tomatoes is a pantry tin, and sprigs of coriander are a fresh herb. */
export function foodNamed(line) {
  if (isHeading(line)) return null;
  const { unit, vague } = parseLine(line);
  const food = lookup(isBakingSoda(line) ? 'baking soda' : ingredientName(line));
  if (HOLDERS.has(unit)) return { ...food, aisle: 'Pantry', drawing: food?.drawing === 'tomato' ? 'tinTomato' : food?.drawing ?? 'tin' };
  if (food?.name === 'coriander' && (LEAFY.has(unit) || /sprig|handful|leaves/i.test(vague) || /chopped|fresh|leaves/i.test(line))) return { ...lookup('cilantro') };
  return food;
}

/** Names to shop by. "Salt and pepper" is two things to buy. */
export function shoppingNames(line) {
  if (isHeading(line)) return [];
  const { low, unit } = parseLine(line);
  const name = isBakingSoda(line) ? 'baking soda' : ingredientName(line);
  const both = !low && name.split(/\s+(?:and|&|n|'n'?)\s+/i);
  if (both && both.length === 2 && both.every(part => lookup(part))) return both.flatMap(shoppingNames);
  // "Diced tomatoes" in a can are not fresh tomatoes, so a can keeps its description.
  const label = (HOLDERS.has(unit) ? name : name.replace(PREPARATION, ' ')).replace(/\s+/g, ' ').trim().replace(/\s+(leaf|leaves)$/i, '') || name;
  const key = words(label).join(' ');
  const plain = label.charAt(0).toLowerCase() + label.slice(1);
  return key ? [{ label: SAME[key] ?? plain, key: SAME[key] ?? key, food: foodNamed(line), aisle: foodNamed(line)?.aisle ?? aisles.at(-1) }] : [];
}
