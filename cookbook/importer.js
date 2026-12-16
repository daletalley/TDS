import { isHeading, parseLine } from './measure.js';
import { dishNamed } from './dish.js';
import { lookup } from './pantry.js';

/** Sorts pasted recipe text into fields. It follows headings when there are any and the shape of the lines when not. */
const HEADINGS = [['ingredients', /^(ingredients|what you need|you will need|you'll need)\b/i], ['steps', /^(instructions?|directions?|method|steps?|preparation|how to make( it)?|procedure)\b/i], ['notes', /^(notes?|tips?|cook'?s notes?|nutrition)\b/i]];
const DETAILS = [['servings', /^(?:serves|servings?|makes|yields?|feeds|enough for)\b\s*:?\s*((?:about\s+)?(?:\d|[a-z]+\s+dozen|a dozen|one|two|three|four|six|eight).*?)\.?$/i], ['prepTime', /^prep(?:aration)?(?:\s+time)?\s*:\s*(.+)$/i], ['cookTime', /^(?:cook(?:ing)?|bake|baking)(?:\s+time)?\s*:\s*(.+)$/i], ['category', /^(?:category|course)\s*:\s*(.+)$/i], ['tags', /^tags\s*:\s*(.+)$/i], ['', /^(?:total(?:\s+time)?|author|rating)\s*:.*$/i]];
/** Web page furniture: buttons, bylines, ratings, comment counts and social lines. */
const PAGE_TEXT = /\bjump to (?:the )?recipe\b|^(?:print|pin|share|save|rate)(?: (?:this|the|it))?(?: recipe)?$|\b\d+\s+(?:comments?|reviews|ratings|votes|shares)\b|^by [\p{L}. ]+(?:\||$)|\b(?:published|updated|posted)(?: on)?:? \w+ \d|\baffiliate\b|^did you make this|\btag (?:me|us)\b|\b(?:instagram|pinterest|facebook|tiktok|youtube|newsletter|subscribe)\b|^(?:leave|write) a (?:comment|review|rating)|\bfollow (?:me|us)\b|^advertisement$|all rights reserved/iu;
const bullet = /^\s*(?:[-*•▢☐◦–]|\[\s?\])\s*/;
const numbering = /^\s*(?:step\s*)?\d{1,2}\s*[.):]\s+/i;
const unmarked = line => line.replace(/^#+\s*/, '').replace(/^\*\*(.+?)\*\*(:?)$/, '$1$2');
const headingOf = line => HEADINGS.find(([, pattern]) => pattern.test(line) && line.replace(/[:\s]+$/, '').split(/\s+/).length < 5 && !/[.,]/.test(line))?.[0];
const wordCount = line => line.split(/\s+/).length;

const hasAmount = line => { const { low, vague, rest } = parseLine(line); return low > 0 || Boolean(vague && lookup(rest)); };
const looksLikeIngredient = line => line.length < 90 && !/[.!]$/.test(line) && (hasAmount(line) || /\bto taste\b/i.test(line) || (wordCount(line) < 4 && Boolean(lookup(line))) || (/\bthe size of\b/i.test(line) && Boolean(lookup(line.replace(/\bthe size of\b.*/i, '')))));
const looksLikeStep = line => /[.!]$/.test(line) && wordCount(line) > 3;
const factsIn = line => {
  const facts = line.split(/\s*[|·]\s*/).map(piece => DETAILS.map(([field, pattern]) => [field, piece.match(pattern)?.[1] ?? '', pattern.test(piece)]).find(([, , matched]) => matched));
  return facts.every(Boolean) ? facts : null;
};
const CHATTY = /^(?:hey|hi|hello|dear|ok|okay|so|well|here'?s|here is|here you go|this is)\b|\b(?:you|u) (?:asked|wanted|were asking)\b|\bas promised\b/i;
const OPENERS = /^(?:(?:hey|hi|hello|dear|there|hon|honey|love|mom|dad|everyone|all|ok|okay|so|well|here'?s|here is|this is|it'?s|the|a|my|our|that|recipe for)\b[\s!,.:-]*)+/i;
const capital = text => text.charAt(0).toUpperCase() + text.slice(1);
/**
 * A title for a line, or '' when the line is only talk. "Hi hon here's the goulash you asked for" is "Goulash";
 * "Hi, as promised!" names no dish, so the title is left for the cook.
 */
function titleIn(line) {
  const plain = line.replace(/[\s!]+$/, '');
  if (!CHATTY.test(line)) return wordCount(plain) < 15 ? capital(plain) : '';
  const dish = plain.replace(/^.*\b(?:here'?s|here is|this is|recipe for)\b/i, '').trim().replace(OPENERS, '').replace(/\s+(?:recipe|(?:that|which|like)?\s*(?:you|u|i|we|she|he|they)\b|for (?:you|u)\b|as promised).*$/i, '').replace(/[\s,.!]+$/, '');
  return dish && wordCount(dish) < 9 && (dishNamed(dish) || lookup(dish)) ? capital(dish) : '';
}
/** The ingredients mentioned in a recipe told as one paragraph: "brown 1 lb ground beef w 1 chopped onion". */
const ingredientsWithin = text => text.split(/[,;]\s*|\.\s+|\s+(?:and|with|w\/?|plus|then)\s+/i).flatMap(part => {
  const from = part.match(/(?:\d|[¼½¾⅓⅔⅛]).*$/)?.[0].trim().replace(/\.$/, '') ?? '';
  if (from && hasAmount(from) && lookup(parseLine(from).rest)) return [from];
  return /^(?:salt|pepper)\b/i.test(part) && wordCount(part) < 4 ? [part.trim().replace(/\.$/, '')] : [];
});
const sentences = text => text.split(/(?<=[.!])\s+(?=[A-Z])/);

export function readRecipe(text) {
  const result = { title: '', category: '', servings: '', prepTime: '', cookTime: '', tags: '', ingredients: [], steps: [], notes: [] };
  const everyLine = text.replace(/\r/g, '').split('\n').map(line => unmarked(line.trim()).replace(/\s{2,}/g, ' ')).filter(Boolean);
  const fromPage = everyLine.some(line => PAGE_TEXT.test(line));
  const lines = everyLine.filter(line => !PAGE_TEXT.test(line));
  const named = new Set(lines.map(headingOf).filter(Boolean));
  // With no Ingredients heading, anything shaped like an ingredient before the method still counts as one.
  const guessIngredients = !named.has('ingredients');
  const guessSteps = !named.has('steps');
  let section = '';
  let group = '';
  // The story above a recipe on a web page is not a note to keep.
  const story = [];
  const keep = line => (fromPage && named.has('ingredients') && !section ? story : result.notes).push(line);
  const addFacts = facts => { for (const [field, value] of facts) if (field && !result[field]) result[field] = field === 'servings' ? value.replace(/^\d+(\s*(-|–|to)\s*\d+)?$/, number => `${number} ${number === '1' ? 'serving' : 'servings'}`).replace(/\bdoz\b\.?/i, 'dozen') : value; };
  lines.forEach((line, index) => {
    const heading = headingOf(line);
    if (heading && (index > 0 || lines.length === 1)) { section = heading; group = ''; return; }
    const facts = (section !== 'steps' || wordCount(line) < 6) && factsIn(line);
    if (facts) { addFacts(facts); return; }
    const numbered = numbering.test(line);
    const clean = line.replace(bullet, '').replace(numbering, '').trim();
    if (!clean) return;
    if (!result.title && !section && !result.ingredients.length && !result.steps.length) {
      // "Goulash - brown 1 lb ground beef..." is a name and then the whole recipe.
      const [, name, told] = clean.length > 80 && clean.match(/^([\p{L}'’ ]{3,40}?)\s*[-–—:]\s+(.+)$/u) || [];
      if (told || (looksLikeStep(clean) && sentences(clean).length > 2)) { result.title = name ? capital(name) : ''; result.steps.push(told ? capital(told) : clean); return; }
      const line = parseLine(clean);
      const title = line.low && line.unit ? '' : titleIn(clean);
      if (title) { result.title = title; return; }
      if (index === 0 && !line.low) { keep(clean); return; }
    }
    if (clean.toLowerCase() === result.title.toLowerCase()) return;
    if (section === 'ingredients' && guessSteps && result.ingredients.length && (numbered || looksLikeStep(clean))) section = 'steps';
    if (section === 'steps' && isHeading(clean)) { group = `${clean} `; return; }
    if (section) { result[section].push(section === 'steps' ? group + clean : clean); group = ''; return; }
    const next = lines[index + 1]?.replace(bullet, '') ?? '';
    const ingredient = !numbered && !result.steps.length && (looksLikeIngredient(clean) || (isHeading(clean) && looksLikeIngredient(next)));
    if (guessIngredients && ingredient) result.ingredients.push(clean);
    else if (guessSteps && /^(let me know|enjoy|hope you|love,?|xx?)\b/i.test(clean)) keep(clean);
    else if (guessSteps && (numbered || result.ingredients.length)) result.steps.push(clean);
    else if (guessSteps && !named.size && looksLikeStep(clean)) result.steps.push(clean);
    else keep(clean);
  });
  // One long paragraph of method reads better as steps.
  const told = result.steps.length === 1 && result.steps[0].length > 120;
  const steps = (told ? sentences(result.steps[0]) : result.steps).filter(step => { const facts = told && factsIn(step); if (facts) addFacts(facts); return !facts; });
  if (told && !result.ingredients.length) result.ingredients = ingredientsWithin(steps.join(' '));
  const count = result.ingredients.filter(line => !isHeading(line)).length;
  return { ...result, ingredients: result.ingredients.join('\n'), steps: steps.join('\n'), notes: result.notes.join('\n'), found: { ingredients: count, steps: steps.length, notes: result.notes.length, skipped: everyLine.length - lines.length + story.length } };
}
