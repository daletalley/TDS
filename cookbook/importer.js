import { isHeading, parseLine } from './measure.js';
import { dishNamed } from './dish.js';
import { lookup } from './pantry.js';
import { fromEmail, splitRecipes } from './email.js';

/** Sorts pasted recipe text into fields. It follows headings when there are any and the shape of the lines when not. */
const HEADINGS = [['ingredients', /^(ingredients|what you need|you will need|you'll need)\b/i], ['steps', /^(instructions?|directions?|method|steps?|preparation|how to make( it)?|procedure)\b/i], ['notes', /^(notes?|tips?|cook'?s notes?|nutrition)\b/i]];
/**
 * "Prep Time 10 minutes" (no colon) needs the word "time", and "Prep 20 min" / "Cook 1 hr" a short time with no full stop,
 * so "Bake 350 for 50-60 min" and "Cook 30 minutes." stay steps.
 */
const DETAILS = [
  ['servings', /^(?:serves|servings?|makes|yields?|feeds|enough for)\b\s*:?\s*((?:about\s+)?(?:\d|[a-z]+\s+dozen|a dozen|one|two|three|four|six|eight).*?)(?:\.(?:\s.*)?)?$/i],
  ['prepTime', /^prep(?:aration)?(?:\s+time\s*:?\s*(?=\d)|(?:\s+time)?\s*:\s*|\s+(?=\d+\s*(?:min|hr|hour)[^.]*$))(.+)$/i],
  ['cookTime', /^(?:(?:cook(?:ing)?|bake|baking)(?:\s+time\s*:?\s*(?=\d)|(?:\s+time)?\s*:\s*)|cook(?:ing)?\s+(?=\d+\s*(?:min|hr|hour)[^.]*$))(.+)$/i],
  ['category', /^(?:category|course)\s*:\s*(.+)$/i], ['tags', /^tags\s*:\s*(.+)$/i], ['', /^(?:total(?:\s+time)?|author|rating)\s*:.*$/i]];
/** Web page furniture: buttons, bylines, ratings, comment counts and social lines. */
const PAGE_TEXT = /\bjump to (?:the )?recipe\b|^(?:print|pin|share|save|rate)(?: (?:this|the|it))?(?: recipe)?$|\b\d+\s+(?:comments?|reviews|ratings|votes|shares)\b|^by [\p{L}. ]+(?:\||$)|\b(?:published|updated|posted)(?: on)?:? \w+ \d|\baffiliate\b|^did you make this|\btag (?:me|us)\b|\b(?:instagram|pinterest|facebook|tiktok|youtube|newsletter|subscribe)\b|^(?:leave|write) a (?:comment|review|rating)|\bfollow (?:me|us)\b|^advertisement$|all rights reserved/iu;
/** Calls to like, share, save or follow, and lines of hashtags, from Facebook, Instagram and TikTok captions. */
const SOCIAL = /^(?:#[\p{L}\p{N}_]+[\s,]*)+$|\bsave (?:this|it|for later)\b|\blike\b.*\bshare\b|\bshare\b.*\b(?:like|comment)\b|\btype (?:yum|yes|amen|\S+ if)\b|\bfollow @|^@[\w.]+|\blink in (?:my )?bio\b|\btag (?:a|someone|your|a friend)\b|\bshared from\b|\bfull recipe (?:below|in)\b|\bcomment ["“]?\w+["”]? (?:below|for)\b/iu;
/** Emoji, keycap numbers and check marks in front of a line: "👉 Mix", "✔ 2 eggs", "1️⃣ Season". */
const PICTURES = /[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\uFE0F\u200D\u20E3]/gu;
const bullet = /^\s*(?:[-*•▢☐◦–✓✔☑▪▫■□●○◆◇➤➢→⁃·]|\[\s?\])\s*/u;
const numbering = /^\s*(?:step\s*)?\d{1,2}(?:\s*[.):]\s+|\uFE0F?\u20E3\s*)/iu;
const leadingPictures = line => line.replace(/^(?:\d\uFE0F?\u20E3\s*)?/u, keycap => keycap.replace(/\uFE0F?\u20E3\s*/u, '. ')).replace(/^[\s\p{Extended_Pictographic}\uFE0F\u200D]+(?=\S)/u, '');
/** A post's first line as a title: "🍋 LEMON BARS that disappear in MINUTES 🍋 SAVE THIS 📌" is "LEMON BARS". */
const headline = line => line.replace(PICTURES, ' ').replace(/\bshared from\b.*$/i, '').replace(/\((?:[^)]*[!]|[^)]*\bsave\b)[^)]*\)/gi, '')
  .replace(/\s+(?:that|which|you'?ll|you will|ready in|in (?:just|under|only)?\s*\d+\s*min|full recipe|recipe below|save (?:this|it|for later))\b.*$/i, '').replace(/[\s!.:,-]+$/, '').replace(/\s{2,}/g, ' ').trim();
const unmarked = line => line.replace(/^#+\s*/, '').replace(/^\*{1,2}([^*]+?)\*{1,2}(:?)$/, '$1$2');
const headingOf = line => HEADINGS.find(([, pattern]) => pattern.test(line) && line.replace(/[:\s]+$/, '').split(/\s+/).length < 5 && !/[.,]/.test(line))?.[0];
const wordCount = line => line.split(/\s+/).length;

const hasAmount = line => { const { low, vague, rest } = parseLine(line); return low > 0 || Boolean(vague && lookup(rest)); };
const looksLikeIngredient = line => line.length < 90 && !/[.!]$/.test(line) && (hasAmount(line) || /\bto taste\b/i.test(line) || (wordCount(line) < 4 && Boolean(lookup(line))) || (/\bthe size of\b/i.test(line) && Boolean(lookup(line.replace(/\bthe size of\b.*/i, '')))));
const looksLikeStep = line => /[.!]$/.test(line) && wordCount(line) > 3;
/** "Serves 6 | Prep: 10 min", "Serves 6 · Prep 20 min · Cook 1 hr" and a card's "Prep: 10 min Bake: 45 min Serves 10" are all facts. */
const factsIn = line => {
  const facts = line.split(/\s*[|·•]\s*|\s+(?=(?:Prep|Cook|Bake|Total|Serves|Makes|Yield)s?\b)/).map(piece => DETAILS.map(([field, pattern]) => [field, piece.match(pattern)?.slice(1).find(Boolean) ?? '', pattern.test(piece)]).find(([, , matched]) => matched));
  return facts.every(Boolean) ? facts : null;
};
/** A tip after the method: "Tip - let it rest", "You can freeze the leftovers", "Keeps 3 days". */
const AFTERWORD = /^(?:tips?|notes?|p\.?\s?s\.?|hint|variations?|optional)\b\s*[-:–—!]|^(?:you can (?:also )?(?:freeze|double|halve|use|substitute|swap|make)|(?:it |they |this )?(?:freezes|keeps)\b|leftovers\b|store (?:it|in|leftovers))/i;
const CHATTY = /^(?:hey|hi|hello|dear|ok|okay|so|well|sure|absolutely|of course|certainly|great|here'?s|here is|here you go|this is)\b|\bhere (?:it|this|that) is\b|\b(?:everybody|everyone) (?:asked|wanted)\b|\b(?:you|u) (?:asked|wanted|were asking)\b|\bas promised\b/i;
const OPENERS = /^(?:(?:hey|hi|hello|dear|there|hon|honey|love|mom|dad|everyone|all|ok|okay|so|well|here'?s|here is|this is|it'?s|the|a|my|our|that|recipe for)\b[\s!,.:-]*)+/i;
/** An AI answer names its dish in capitals: "Here is a classic 10-step Garlic Butter Chicken & Rice Skillet recipe—a simple…". */
const aiNamed = line => { const named = line.match(/\b(?:[Hh]ere'?s|[Hh]ere is|[Tt]his is|[Tt]ry (?:this|my))\b[^.!?]*?((?:\p{Lu}[\p{L}'’-]*)(?:\s+(?:&|and|with|or|of|the|in|on|a|au|de|la|\p{Lu}[\p{L}'’-]*))*\s+\p{Lu}[\p{L}'’-]*)\s+recipe\b/u)?.[1]; return named && wordCount(named) < 10 ? named : ''; };
const capital = text => text.charAt(0).toUpperCase() + text.slice(1);
const SMALL = /^(?:a|an|and|or|of|the|in|on|with|for|to|de|la)$/;
/** "PEANUT BUTTER BLOSSOMS" is "Peanut Butter Blossoms": a title in capitals reads as shouting on a card. */
const calm = title => (title = title.replace(/\s*:$/, ''), /\p{Lu}{2}/u.test(title) && !/\p{Ll}/u.test(title)
  ? title.toLowerCase().replace(/[\p{L}\d'’]+/gu, (word, at) => (at && SMALL.test(word) ? word : capital(word))) : title);
/**
 * A title for a line, or '' when the line is only talk. "Hi hon here's the goulash you asked for" is "Goulash";
 * "Hi, as promised!" names no dish, so the title is left for the cook.
 */
function titleIn(line) {
  const plain = line.replace(/[\s!]+$/, '');
  // "🍋 LEMON BARS 🍋 My mother's recipe, everyone asks for it!!" is "Lemon bars".
  const shouted = plain.match(/(?:^|[^\p{L}])(\p{Lu}[\p{Lu}'’&-]+(?:\s+\p{Lu}[\p{Lu}'’&-]+){1,5})(?=[^\p{L}]+\p{Lu}?\p{Ll})/u)?.[1];
  if (shouted && /\p{Ll}{3}/u.test(plain)) return capital(shouted.toLowerCase());
  if (!CHATTY.test(line)) return wordCount(plain) < 15 ? capital(plain) : '';
  const named = aiNamed(plain);
  if (named) return named;
  const dish = plain.replace(/^.*\b(?:here'?s|here is|here it is|this is|recipe for)\b/i, '').replace(/^[\s,:-]+/, '').replace(OPENERS, '').replace(/\s+(?:recipe|(?:that|which|like)?\s*(?:you|u|i|we|she|he|they)\b|for (?:you|u)\b|as promised).*$/i, '').replace(/[\s,.!]+$/, '');
  return dish && wordCount(dish) < 9 && (dishNamed(dish) || lookup(dish)) ? capital(dish) : '';
}
/** "Ok so you need a box of vanilla wafers, ..." is the shopping list. */
const NEED = /^(?:\w+[\s,]+){0,3}you(?:'ll| will)? need\s+/i;
const PACKED = /^(?:a|an|one)\s+(?:box|bag|can|tub|jar|stick|package|pkg|bottle|bunch|carton|container|pint|quart|loaf|head)\s+of\s+\p{L}/iu;
/** The ingredients mentioned in a recipe told as one paragraph: "brown 1 lb ground beef w 1 chopped onion". */
const ingredientsWithin = text => text.split(/[,;]\s*|\.\s+|\s+(?:and|with|w\/?|plus|then)\s+/i).flatMap(whole => {
  const part = whole.replace(NEED, '').trim();
  if (PACKED.test(part)) return [part.replace(/\.$/, '')];
  const from = part.match(/(?:\d|[¼½¾⅓⅔⅛]).*$/)?.[0].trim().replace(/\.$/, '') ?? '';
  if (from && hasAmount(from) && lookup(parseLine(from).rest)) return [from];
  return /^(?:salt|pepper)\b/i.test(part) && wordCount(part) < 4 ? [part.trim().replace(/\.$/, '')] : [];
});
const looksLikeName = line => wordCount(line) <= 6 && !/[.,:;!?]$/.test(line) && !hasAmount(line) && line.split(/\s+/).every(word => /^[\p{Lu}\d'’&-]/u.test(word) || /^(?:and|or|with|of|the|a|in|on|for|de|la)$/.test(word));
/** "Put in a greased 2 qt. dish." is one sentence. */
const SHORTENED = /\b(?:qts?|pts?|oz|lbs?|tsp|tbsp|tbs|pkgs?|approx|doz|no|mrs?|dr|deg|ft|vs|st|mod|sq|lg|med|sm)\.$/i;
export const sentences = text => text.split(/(?<=[.!])\s+(?=[A-Z])/).reduce((all, part) => { if (all.length && SHORTENED.test(all.at(-1))) all[all.length - 1] += ` ${part}`; else all.push(part); return all; }, []);

/** Cooking words that start a new instruction in a text typed as one line. */
const DOING = /^(?:mix|stir|bake|dump|pour|sprinkle|add|combine|cook|heat|preheat|whisk|beat|fold|spread|top|serve|chill|cool|put|place|press|roll|melt|boil|simmer|fry|brown|layer|cover|blend|cream|knead|shape|toss|season|microwave|refrigerate|freeze|let|then)\b/i;
const QUANTITY = /^(?:\d+(?:[/.]\d+)?|[¼½¾⅓⅔⅛](?!\S)|\d+\s*[¼½¾⅓⅔⅛]|(?:a|one|half a)\s+(?:stick|pinch|dash|can|cup|box|bag|handful)\b|(?:stick|pinch|dash|can|box|bag)s?\s+of\b)/i;
/**
 * "1 cup sugar 2 eggs stick of butter mix it all bake 350 for 30 min" as lines: the ingredients, then each instruction.
 * Only a line that starts with its ingredients is cut up. Numbers inside the method ("bake 350 for 30 min") stay put.
 */
function runOn(line) {
  const [, said = '', rest = line] = line.match(/^((?:hi|hey|hello|ok|okay|so|here)\b[^.!?]{0,60}[.!?:]+)\s+(.*)$/i) ?? [];
  const words = rest.split(/\s+/);
  if (!QUANTITY.test(rest) || (rest.match(/(?:^|\s)(?:\d|[¼½¾⅓⅔⅛]|stick of|pinch of)/gi) ?? []).length < 2) return null;
  const pieces = [];
  let method = false;
  words.forEach((word, index) => {
    const from = words.slice(index).join(' ');
    const previous = words[index - 1]?.toLowerCase() ?? '';
    const doing = index > 0 && DOING.test(from) && !/^(?:dont|don't|not|and|to|then|or|it|you|the|until|til|on|over|in|at|for|with|cake|muffin|brownie|pancake|biscuit|cornbread|soup|dip|ranch|seasoning|drink|trail|pudding)$/.test(previous.replace(/[.,!]+$/, ''));
    const starts = !index || doing || (!method && QUANTITY.test(from) && !/^(?:of|a|x|by|to|-)$/.test(previous));
    if (doing) method = true;
    if (starts) pieces.push(doing ? capital(word) : word); else pieces[pieces.length - 1] += ` ${word}`;
  });
  const lines = pieces.map(piece => piece.replace(/(?<=\p{L})[.,;]+$/u, '').trim()).filter(Boolean);
  return lines.length > 2 ? [said.replace(/[.!?:]+$/, ''), ...lines].filter(Boolean) : null;
}

/** A name to look up, or the recipe itself? Several lines, a long one, or a line with two amounts and something to do is a recipe. */
export const isRecipe = text => /\S\s*\n\s*\S/.test(text) || text.length > 90 || Boolean(runOn(text.trim()));

/** One recipe's text, sorted into fields. */
function readText(text) {
  const result = { title: '', category: '', servings: '', prepTime: '', cookTime: '', tags: '', ingredients: [], steps: [], notes: [] };
  const typed = text.replace(/\r/g, '').replace(/[\u00a0\u202f]/g, ' ').split('\n').map(line => line.trim()).filter(Boolean);
  // A post's first line is its title, however much else is in it. Later social lines are dropped.
  const posted = typed.length > 0 && (SOCIAL.test(typed[0]) || /\p{Extended_Pictographic}/u.test(typed[0]));
  const social = typed.filter((line, index) => SOCIAL.test(line) && (index > 0 || /^[#@]/.test(line)));
  const kept = typed.filter(line => !social.includes(line)).map((line, index) => (index === 0 && posted ? headline(line) || line : line));
  const split = kept.length <= 2 ? kept.flatMap(line => runOn(line) ?? [line]) : kept;
  const everyLine = split.map(line => unmarked(leadingPictures(line)).replace(/\s{2,}/g, ' ')).filter(Boolean);
  const fromPage = everyLine.some(line => PAGE_TEXT.test(line));
  const lines = everyLine.filter(line => !PAGE_TEXT.test(line));
  const named = new Set(lines.map(headingOf).filter(Boolean));
  // With no Ingredients heading, anything shaped like an ingredient before the method still counts as one.
  const guessIngredients = !named.has('ingredients');
  const guessSteps = !named.has('steps');
  let section = '';
  let group = '';
  let tagline = false; // The name in capitals came after a line in script.
  let tail = false; // After "Tip -" or "You can freeze it", the rest are notes too.
  let rest = ''; // The name of a second recipe on the same page
  const after = [];
  // The story above a recipe on a web page is not a note to keep.
  const story = [];
  const keep = line => (fromPage && named.has('ingredients') && !section ? story : result.notes).push(line);
  const addFacts = facts => { for (const [field, value] of facts) if (field && !result[field]) result[field] = field === 'servings' ? value.replace(/^\d+(\s*(-|–|to)\s*\d+)?$/, number => `${number} ${number === '1' ? 'serving' : 'servings'}`).replace(/\bdoz\b\.?/i, 'dozen') : value; };
  lines.forEach((line, index) => {
    if (rest) { after.push(line); return; }
    const heading = headingOf(line);
    // A screenshot can start at its "Instructions" heading: the second picture of a recipe.
    if (heading && (index > 0 || lines.length === 1 || (heading !== 'notes' && lines.length > 1))) { section = heading; group = ''; return; }
    const facts = (section !== 'steps' || wordCount(line) < 6) && factsIn(line);
    if (facts) { addFacts(facts); return; }
    const numbered = numbering.test(line);
    const clean = line.replace(bullet, '').replace(numbering, '').trim();
    if (!clean) return;
    // A site's or app's name can sit above the recipe ("Taste of Home"). The dish's name is the short line just before its servings or its Ingredients.
    const below = lines[index + 1] ?? '';
    if (!section && !result.ingredients.length && !result.steps.length && !numbered && wordCount(clean) < 9 && !/[.!?:]$/.test(clean) && !parseLine(clean).low && !/^(?:serves|servings?|makes|yields?|feeds|prep|cook|bake|total|by)\b/i.test(clean) && (headingOf(below) === 'ingredients' || factsIn(below))) {
      if (result.title && result.title.toLowerCase() !== clean.toLowerCase()) keep(result.title);
      result.title = capital(clean);
      return;
    }
    // A chat app shows the question first ("easy pancakes recipe pls"), then the answer names the dish: the answer's name wins.
    const answered = !section && !result.ingredients.length && !result.steps.length && result.title && CHATTY.test(clean) && aiNamed(clean);
    if (answered) { result.title = answered; return; }
    if (!result.title && !section && !result.ingredients.length && !result.steps.length) {
      // "Goulash - brown 1 lb ground beef..." is a name and then the whole recipe. A story above an Ingredients heading is not.
      const [, name, told] = clean.length > 80 && clean.match(/^([\p{L}'’ ]{3,40}?)\s*[-–—:]\s+(.+)$/u) || [];
      if (!named.has('ingredients') && (told || (looksLikeStep(clean) && sentences(clean).length > 2))) { result.title = name ? capital(name) : ''; result.steps.push(told ? capital(told) : clean); return; }
      const parsed = parseLine(clean);
      const title = parsed.low && parsed.unit ? '' : titleIn(clean);
      if (title) { result.title = title; return; }
      if (index === 0 && !parsed.low) { keep(clean); return; }
    }
    if (clean.toLowerCase() === result.title.toLowerCase()) return;
    // A designed card puts a little line in script above the name in capitals ("the best ever", then "PEANUT BUTTER" "COOKIES").
    const shouted = !section && !result.ingredients.length && !result.steps.length && !numbered && /\p{Lu}{3}/u.test(clean) && !/\p{Ll}/u.test(clean) && !/[.,:;!?]/.test(clean) && !hasAmount(clean) && !headingOf(clean) && !/^BY\b/.test(clean);
    if (shouted && wordCount(clean) < 6 && result.title && !/\p{Lu}/u.test(result.title.slice(1))) { keep(result.title); result.title = clean; tagline = true; return; }
    if (shouted && tagline && wordCount(clean) === 1 && !/\p{Ll}/u.test(result.title)) { result.title = `${result.title} ${clean}`; return; }
    tagline = false;
    // "Potato salad" from "here's the potato salad", then "Carol's Potato Salad" on the next line: the fuller name wins.
    if (result.title && !result.ingredients.length && !result.steps.length && !section && clean.toLowerCase().includes(result.title.toLowerCase()) && wordCount(clean) < 8 && !hasAmount(clean)) { result.title = clean; return; }
    // A printed page can hold the start of the next recipe: a short name, then its servings or first ingredient.
    if (result.steps.length && result.ingredients.length && looksLikeName(clean) && (factsIn(below) || looksLikeIngredient(below.replace(bullet, '')))) { rest = clean; return; }
    if (section === 'ingredients' && guessSteps && result.ingredients.length && (numbered || looksLikeStep(clean))) section = 'steps';
    if (section === 'steps' && isHeading(clean)) { group = `${clean} `; return; }
    const next = below.replace(bullet, '');
    // "Topping" or "Filling" with no colon, between ingredients or under the title, names the next group of them.
    const subhead = !isHeading(clean) && (result.ingredients.length || result.title || section === 'ingredients') && !result.steps.length && wordCount(clean) < 4 && !/[.!?,:]$/.test(clean) && !/\d/.test(clean) && !looksLikeIngredient(clean) && looksLikeIngredient(next) && !headingOf(clean);
    if (section === 'ingredients' && subhead) { result.ingredients.push(`${calm(clean)}:`); return; }
    if (section) { result[section].push(section === 'steps' ? group + clean : clean); group = ''; return; }
    const ingredient = !numbered && !result.steps.length && (looksLikeIngredient(clean) || ((isHeading(clean) || subhead) && looksLikeIngredient(next)));
    if (guessIngredients && ingredient) result.ingredients.push(subhead ? `${calm(clean)}:` : clean);
    else if (guessSteps && (/^(let me know|enjoy|hope you|love,?|xx?)\b/i.test(clean) || (result.steps.length && (tail || AFTERWORD.test(clean))))) { tail = Boolean(result.steps.length); keep(clean); }
    else if (guessSteps && (numbered || result.ingredients.length)) result.steps.push(clean);
    else if (guessSteps && !named.size && looksLikeStep(clean)) result.steps.push(clean);
    else keep(clean);
  });
  // One long paragraph of method reads better as steps.
  const told = result.steps.length === 1 && result.steps[0].length > 120;
  let steps = (told ? sentences(result.steps[0]) : result.steps).filter(step => {
    const facts = told && factsIn(step);
    if (facts) addFacts(facts);
    if (/^(?:enjoy|yum+|so good)\b[\s!.]*$/i.test(step)) { result.notes.push(step); return false; }
    return !facts;
  });
  if (told && !result.ingredients.length) {
    result.ingredients = ingredientsWithin(steps.join(' '));
    // "Ok so you need a box of wafers, 3 cups milk..." is the shopping list, now in Ingredients, not a step.
    if (result.ingredients.length) steps = steps.filter(step => !NEED.test(step));
  }
  if (rest) result.notes.push(`Also on this page: ${rest}`, ...after);
  const count = result.ingredients.filter(line => !isHeading(line)).length;
  return { ...result, title: calm(result.title), ingredients: result.ingredients.join('\n'), steps: steps.join('\n'), notes: result.notes.join('\n'), found: { ingredients: count, steps: steps.length, notes: result.notes.length, skipped: everyLine.length - lines.length + story.length + social.length, ...(rest && { also: rest }) } };
}

const subjectTitle = subject => { const dish = subject.replace(/\s*\b(?:recipes?|from\b.*|x\s?\d+)\s*$/i, '').replace(/\s*\([^)]*\)\s*$/, '').trim(); return dish && wordCount(dish) < 8 ? calm(capital(dish)) : ''; };
/**
 * Pasted text, an email copied or saved whole, or several recipes in one. The first recipe comes back, and any after it
 * wait in `more`, each ready for the form.
 */
export function readRecipe(text) {
  const mail = fromEmail(String(text ?? ''));
  const [first, ...rest] = splitRecipes(mail.text).map(readText);
  if (mail.email) {
    const named = !first.title && mail.chatter.filter(line => CHATTY.test(line)).map(titleIn).find(Boolean);
    if (!first.title) first.title = named || subjectTitle(mail.subject);
    const told = mail.chatter.filter(line => !named || titleIn(line) !== named);
    if (told.length) { first.notes = [first.notes, ...told].filter(Boolean).join('\n'); first.found = { ...first.found, notes: first.found.notes + told.length }; }
  }
  // "Nancy honey my potato soup is easy. Fry 6 slices bacon..." names the dish in its first sentence.
  const [opening, ...method] = first.steps.split('\n');
  const dish = !first.title && opening?.match(/\b(?:my|our|her|his)\s+([\p{L}'’ ]{3,30}?)\s+(?:is|was|recipe)\b/iu)?.[1];
  if (dish && (dishNamed(dish) || lookup(dish)) && method.length) Object.assign(first, { title: capital(dish), steps: method.join('\n'), found: { ...first.found, steps: method.length } });
  return { ...first, more: rest.filter(recipe => recipe.found.ingredients + recipe.found.steps > 1) };
}

const PLAIN = /^(?:salt|pepper|salt and pepper|salt & pepper|water|ice|oil|cooking spray)$/i;
/** A recipe with no name gets one from its first foods ("Sugar, eggs and butter"), so Save works at once and the name can still be changed. */
export function nameFrom(ingredients) {
  const foods = [];
  for (const line of [ingredients ?? ''].flat().join('\n').split('\n').map(part => part.trim()).filter(Boolean)) {
    const food = parseLine(line).rest.replace(/\([^)]*\)/g, '').split(/,|\bfor\b|\bto taste\b/)[0].replace(/^\s*(?:of|a|an)\s+/i, '').replace(/[^\p{L}\s'&-]/gu, '').replace(/\s+/g, ' ').trim().toLowerCase();
    if (food && food.length < 30 && !PLAIN.test(food) && !foods.includes(food)) foods.push(food);
    if (foods.length === 3) break;
  }
  if (!foods.length) return '';
  const named = foods.length === 1 ? foods[0] : `${foods.slice(0, -1).join(', ')} and ${foods.at(-1)}`;
  return named[0].toUpperCase() + named.slice(1);
}
