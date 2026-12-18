/** Recipes from elsewhere: a dish looked up online, or a recipe page behind a link. Both end up shaped like pasted text does. */
import { readRecipe, sentences } from './importer.js';
import { isHeading } from './measure.js';

const MEALS = 'https://www.themealdb.com/api/json/v1/1/search.php?s=';
const READER = 'https://r.jina.ai/';
const PATIENCE = 25000;


async function get(url, signal, headers) {
  const response = await fetch(url, { signal: AbortSignal.any?.([signal, AbortSignal.timeout(PATIENCE)]) ?? signal, headers, credentials: 'omit', referrerPolicy: 'no-referrer' });
  if (!response.ok) throw new Unreadable(`Answered ${response.status}`);
  return response;
}

const capital = text => text.charAt(0).toUpperCase() + text.slice(1);
const squeeze = text => String(text ?? '').replace(/\s+/g, ' ').trim();
/** Cook mode shows one step at a time, so a paragraph of method is cut at its sentences. */
function inSteps(paragraph) {
  if (paragraph.length < 280) return [paragraph];
  return sentences(paragraph).reduce((steps, sentence) => {
    const last = steps.at(-1);
    if (last && last.length + sentence.length < 200) steps[steps.length - 1] = `${last} ${sentence}`; else steps.push(sentence);
    return steps;
  }, []);
}
function shaped(fields, ingredients, steps, notes) {
  return {
    title: '', category: '', servings: '', prepTime: '', cookTime: '', tags: '', ...fields,
    ingredients: ingredients.join('\n'), steps: steps.join('\n'), notes,
    found: { ingredients: ingredients.filter(line => !isHeading(line)).length, steps: steps.length, notes: 0, skipped: 0 }
  };
}

// ---- A dish by name, from TheMealDB

const SECTIONS = { Dessert: 'Dessert', Breakfast: 'Breakfast', Side: 'Sides', Starter: 'Starters' };
const PREPARED = /^(.*?\S)\s+((?:(?:finely|roughly|thinly|freshly|coarsely)\s+)?(?:chopped|sliced|diced|minced|grated|crushed|peeled|beaten|shredded|melted|cubed|ground|softened|torn|halved|quartered)\b.*)$/i;
/** "2 cloves chopped" of "Garlic" is written "2 cloves garlic, chopped", so amounts scale and the shopping list can add it up. */
export function ingredientLine(measure, name) {
  const amount = squeeze(measure).replace(/\b(?:tblsp|tbls|tbs|tbspn)\b\.?/gi, 'tbsp').replace(/^(\d+)\s*(?:x|X)\s+(?=\d)/, '$1 x ');
  const food = squeeze(name).replace(/^[A-Z](?=[a-z])|\s[A-Z](?=[a-z])/g, letter => letter.toLowerCase()).replace(/\b(?:worcestershire|dijon|parmesan|greek|cajun|italian|thai|chinese|french|english|tabasco)\b/g, capital);
  if (!amount) return food;
  if (!/^[\d¼½¾⅓⅔⅛]/.test(amount)) return /^(?:a |pinch|dash|handful|bunch|knob|splash|drizzle|sprig)/i.test(amount) ? `${amount.toLowerCase()} ${food}` : `${food}, ${amount.toLowerCase()}`;
  const [, plain, prepared] = amount.match(PREPARED) ?? [];
  return plain ? `${plain} ${food}, ${prepared.toLowerCase()}` : `${amount.replace(/(?<=\d )[A-Z](?=[a-z])/, letter => letter.toLowerCase())} ${food}`;
}
export function fromMeal(meal) {
  const ingredients = Array.from({ length: 20 }, (_, index) => [meal[`strMeasure${index + 1}`], squeeze(meal[`strIngredient${index + 1}`])]).filter(([, name]) => name).map(([measure, name]) => ingredientLine(measure, name));
  const steps = String(meal.strInstructions ?? '').split(/\r?\n/)
    .map(line => squeeze(line).replace(/^[▢•*-]\s*/, '').replace(/^(?:step\s*)?\d{1,2}\s*[.):]?\s*(?=[A-Z]|$)/i, '').replace(/^step\s*\d*\s*$/i, ''))
    .filter(line => /\p{L}{2}/u.test(line)).flatMap(inSteps);
  const source = /^https?:\/\//.test(meal.strSource ?? '') ? ` ${meal.strSource}` : '';
  return shaped({ title: squeeze(meal.strMeal), category: SECTIONS[meal.strCategory] ?? 'Dinner', tags: squeeze(meal.strArea).toLowerCase() }, ingredients, steps, `From TheMealDB.${source}`);
}
/** The service matches names only, so "chocolate chip cookies" is tried whole, then by its words, best matches first. */
export async function searchMeals(query, signal) {
  const ask = async words => (await (await get(MEALS + encodeURIComponent(words), signal)).json()).meals ?? [];
  const tidy = squeeze(query).replace(/\brecipes?\b/gi, '').trim() || squeeze(query);
  const exact = await ask(tidy);
  if (exact.length) return { meals: exact, close: false };
  const words = [...new Set(tidy.toLowerCase().split(/[^\p{L}]+/u).filter(word => word.length > 2 && !/^(?:the|and|with|for|easy|best|quick|homemade)$/.test(word)).map(word => word.replace(/(?<=[^s])s$/, '')))].slice(0, 4);
  const found = new Map((await Promise.all(words.map(ask))).flat().map(meal => [meal.idMeal, meal]));
  const score = meal => words.filter(word => meal.strMeal.toLowerCase().includes(word)).length;
  return { meals: [...found.values()].sort((a, b) => score(b) - score(a)), close: true };
}
export const mealPhoto = meal => (/^https:\/\/www\.themealdb\.com\/images\//.test(meal.strMealThumb ?? '') ? `${meal.strMealThumb}/small` : '');

// ---- A recipe page behind a link

/** Why a link could not be read: 'gone' (dead or missing page), 'locked' (members only), 'social' (Facebook and the like), or 'blocked'. */
export class Unreadable extends Error { constructor(message, reason = 'blocked', guess = '') { super(message); this.reason = reason; this.guess = guess; } }
const JUNK = /^(?:utm_\w*|fbclid|gclid|gbraid|wbraid|dclid|msclkid|yclid|srsltid|mbid|igsh|igshid|mibextid|epik|_ga|_gl|mc_cid|mc_eid|_hsenc|_hsmi|cmpid|smid|rdt|share_id|sh|si|ref|ref_src|ref_url|campaign_id|ad_id|ito)$/i;
/** Links that only pass you on to the real page: Google results and AMP, Facebook, Outlook and Instagram link wrappers. */
function unwrap(url) {
  const host = url.hostname.replace(/^www\./, '');
  const inner = (/^google\.[a-z.]+$/.test(host) && url.pathname === '/url' && (url.searchParams.get('url') || url.searchParams.get('q')))
    || (/^(?:l|lm)\.(?:facebook|instagram)\.com$/.test(host) && url.searchParams.get('u'))
    || (/safelinks\.protection\.outlook\.com$/.test(host) && url.searchParams.get('url'));
  if (inner && /^https?:\/\//i.test(inner)) return unwrap(new URL(inner));
  const amp = /^google\.[a-z.]+$/.test(host) && url.pathname.match(/^\/amp\/s\/(.+)$/);
  if (amp) return unwrap(new URL(`https://${decodeURIComponent(amp[1]).replace(/[?&]amp(?:=1)?$/, '').replace(/\/amp\/?$/, '/')}`));
  return url;
}
const WEB = /(?:https?:\/\/|\bwww\.)[^\s<>"'“”‘’]+|\b(?:pin\.it|bit\.ly|tinyurl\.com|t\.co|goo\.gl)\/[^\s<>"'“”]+/i;
/** A web address, alone or written inside a few lines of chat ("Nancy look at this one!! https://..."), or ''. */
export function linkIn(text) {
  const only = text.trim();
  let found = '';
  if (!/\s/.test(only) && /^(?:https?:\/\/)?[\w-]+(?:\.[\w-]+)+(?:[/?#:]\S*)?$/i.test(only)) found = only;
  else {
    const match = only.match(WEB);
    // A whole recipe that names its source at the bottom is still the recipe.
    if (match && (only.match(/\n/g) ?? []).length < 6 && readRecipe(only.replace(WEB, ' ')).found.ingredients < 2) found = match[0].replace(/[).,!?:;]+$/, '');
  }
  if (!found) return '';
  try {
    const url = unwrap(new URL(/^https?:/i.test(found) ? found : `https://${found}`));
    url.hash = '';
    for (const name of [...url.searchParams.keys()]) if (JUNK.test(name)) url.searchParams.delete(name);
    return url.href;
  } catch { return ''; }
}
const plain = html => squeeze(new DOMParser().parseFromString(String(html ?? ''), 'text/html').body.textContent);
export function duration(value) {
  const [, days = 0, hours = 0, minutes = 0] = String(value ?? '').match(/^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?.*)?$/) ?? [];
  const total = days * 1440 + hours * 60 + Number(minutes);
  return [total >= 60 && `${Math.floor(total / 60)} hr`, total % 60 && `${total % 60} min`].filter(Boolean).join(' ');
}
function recipeNode(value) {
  if (Array.isArray(value)) { for (const item of value) { const found = recipeNode(item); if (found) return found; } return null; }
  if (!value || typeof value !== 'object') return null;
  return [value['@type']].flat().includes('Recipe') ? value : recipeNode(value['@graph']) ?? recipeNode(value.mainEntity);
}
function stepsOf(method, group = '') {
  return [method].flat().flatMap(step => {
    if (!step) return [];
    if (typeof step === 'string') return step.split(/\r?\n|<\/(?:p|li)>|<br\s*\/?>/i).map(plain).filter(Boolean).flatMap(inSteps);
    if (step.itemListElement) return stepsOf(step.itemListElement, squeeze(step.name));
    return inSteps(plain(step.text ?? step.name)).filter(Boolean);
  }).map((step, index) => (group && index === 0 ? `${group.replace(/:$/, '')}: ${step}` : step));
}
const FRACTIONS = { 25: '¼', 5: '½', 75: '¾', 33: '⅓', 333: '⅓', 67: '⅔', 667: '⅔', 66: '⅔', 125: '⅛' };
/** "0.25 teaspoon salt" and "2.33 cups" as a cook writes them. */
const fractions = line => line.replace(/^(\d*)\.(\d{1,3})\b/, (all, whole, part) => (FRACTIONS[part] ? `${whole && whole !== '0' ? `${whole} ` : ''}${FRACTIONS[part]}` : all));
/** ["12", "1 9x5-inch loaf"] is 12 servings; ["16", "16 bars"] is 16 bars. */
function servingsOf(value) {
  const all = [value].flat().map(item => plain(String(item ?? ''))).filter(Boolean);
  const count = all.find(item => /^\d+$/.test(item));
  const words = all.find(item => !/^\d+$/.test(item))?.replace(/^(?:serves|makes|yields?)\s*:?\s*/i, '') ?? '';
  if (count && !words.startsWith(count)) return `${count} ${count === '1' ? 'serving' : 'servings'}`;
  return words || (count ? `${count} servings` : '');
}
const KINDS = [['Dinner', /dinner|main|entr[ée]e|supper/i], ['Dessert', /dessert|cake|cookie|(?<!pot )\bpies?\b|sweet|candy|\bbars?\b|pudding|fudge|brownie/i], ['Breakfast', /breakfast|brunch/i], ['Baking', /bread|baking|muffin|scone|biscuit/i], ['Soups', /soup|stew|chowder|chili/i], ['Salads', /salad/i], ['Sides', /side/i], ['Starters', /appetizer|starter|snack|dip/i], ['Sauces', /sauce|dressing|condiment/i], ['Drinks', /drink|beverage|cocktail|smoothie/i], ['Dinner', /lunch|chicken|beef|pork|casserole|pot pie/i]];
/** The site's own words for the course, put into the cookbook's sections. The first word that fits wins. */
const sectionOf = value => [value].flat().flatMap(item => String(item ?? '').split(',')).map(item => KINDS.find(([, pattern]) => pattern.test(plain(item)))?.[0]).find(Boolean) ?? '';
const hostOf = url => new URL(url).hostname.replace(/^www\./, '');
const meta = (page, name) => page.querySelector(`meta[property="${name}"], meta[name="${name}"]`)?.getAttribute('content') ?? '';
/** The recipe's own photo, when the site gives one: an address, a list of them, or an ImageObject. Only https, so it can be shown. */
const photoOf = value => [value].flat().map(item => (typeof item === 'string' ? item : item?.url ?? item?.contentUrl ?? '')).find(item => /^https:\/\/\S+$/.test(item ?? '')) ?? '';
const CARD = '.wprm-recipe, .tasty-recipes, .mv-create-card, .wpzoom-recipe-card, .recipe-card, .easyrecipe, [itemtype*="schema.org/Recipe"]';
const CARD_TITLE = '.wprm-recipe-name, .tasty-recipes-title, .mv-create-title, .recipe-card-title, [itemprop="name"], .post-title, .entry-title';
const NOT_RECIPE = 'script,style,nav,header,footer,noscript,svg,form,aside,button,input,select,#comments,.comments,.comment-list,[class*="comment"],[class*="sidebar"],[class*="related"],[class*="share"],.post-footer,#wprm-print-header,.wprm-recipe-nutrition-header,.wprm-nutrition-label-container,.wprm-recipe-calories-container,[class*="rating"],[class*="newsletter"],[class^="ad-"],[class*=" ad-"],[id^="ad-"],[class*="adthrive"],[id*="sidebar" i],[class*="widget" i],[class*="footer" i]';
/** Instagram, TikTok and Facebook show a login wall, but the post's words are often still in its description. */
function fromDescription(page) {
  const meta = name => page.querySelector(`meta[property="${name}"], meta[name="${name}"]`)?.getAttribute('content') ?? '';
  const told = meta('og:description').replace(/^[\d.,KkMm]+ likes?, [\d.,KkMm]+ comments? - [^:]+:\s*["“]?/, '').replace(/["”]\.?\s*$/, '').replace(/(?:\s*#[\p{L}\d_]+)+\s*$/u, '');
  if (told.split('\n').length < 4) return null;
  const result = readRecipe(told);
  if (result.found.ingredients < 3 || result.found.steps < 1) return null;
  const quoted = meta('og:title').match(/["“](.+?)["”]/)?.[1];
  return { ...result, title: result.title.replace(/\s*\p{Extended_Pictographic}.*$/u, '') || quoted || '', steps: result.steps.split('\n').map(step => step.replace(/(?:\s*#[\p{L}\d_]+)+\s*$/u, '')).filter(step => !/^Makes \d/i.test(step)).join('\n') };
}
const GONE = /page (?:you were looking for|you requested)?.{0,24}(?:does not|doesn['’]t|could not|couldn['’]t) (?:exist|be found)|page not found|\b404\b|no longer available|has been removed/i;
const LOCKED = /\b(?:subscribe|subscribers?|members?(?:-| )only|available to members|free trial|unlock (?:this|the) recipe|log in to (?:see|continue|read)|sign in to (?:see|continue|read)|create (?:a )?free account)\b/i;
const SOCIAL = /(?:^|\.)(?:facebook\.com|fb\.watch|fb\.com|instagram\.com|tiktok\.com|threads\.net|x\.com|twitter\.com)$/;
/** A dish name to search for when the page itself can't be read: from the page title, or the address ("sour-cream-coffee-cake"). */
export function guessName(url, page) {
  const slug = (new URL(url).pathname.split('/').filter(part => /^[a-z]+(?:[-_][a-z0-9]+)+(?:\.html?)?$/i.test(part)).pop() ?? '').replace(/\.html?$/, '').replace(/[-_]+/g, ' ').replace(/\b(?:recipe|\d+)\b/gi, '').replace(/\s+/g, ' ').trim();
  if (slug.split(' ').length > 1) return slug;
  const titled = squeeze(page?.querySelector('meta[property="og:title"]')?.getAttribute('content') || page?.querySelector('h1')?.textContent || '').replace(/\s*[|–—-]\s.*$/, '').replace(/\s*\brecipe\b/gi, '').trim();
  return titled && titled.split(' ').length < 8 && !SOCIAL.test(hostOf(url)) && !/instagram|facebook|log ?in|redirect|not found|404|kitchen$|recipe box/i.test(titled) ? titled : '';
}
export function fromPage(html, address) {
  const page = new DOMParser().parseFromString(html, 'text/html');
  // A short link (bit.ly) is followed by the reader, so the page's own address is the one to keep.
  const canonical = page.querySelector('link[rel=canonical]')?.getAttribute('href') || page.querySelector('meta[property="og:url"]')?.getAttribute('content') || '';
  const url = /^https:\/\//.test(canonical) && !/(?:pinterest|facebook|instagram|google)\./.test(canonical) && hostOf(canonical) !== hostOf(address) && /^(?:bit\.ly|tinyurl\.com|t\.co|goo\.gl|ow\.ly|buff\.ly|trib\.al|flip\.it|rb\.gy|is\.gd|shorturl\.at|amzn\.to)$/.test(hostOf(address)) ? linkIn(canonical) : address;
  const from = `From ${hostOf(url)}. ${url}`;
  for (const script of page.querySelectorAll('script[type="application/ld+json"]')) {
    let recipe = null;
    try { recipe = recipeNode(JSON.parse(script.textContent.replace(/[\u0000-\u001f]+/g, ' '))); } catch { continue; }
    if (!recipe) continue;
    const ingredients = [recipe.recipeIngredient ?? recipe.ingredients ?? []].flat().map(plain).map(fractions).filter(Boolean);
    const steps = stepsOf(recipe.recipeInstructions);
    const [prepTime, cookTime] = [duration(recipe.prepTime), duration(recipe.cookTime)];
    const total = !prepTime && !cookTime ? duration(recipe.totalTime) : '';
    if (ingredients.length) return { ...shaped({ title: plain(recipe.name), category: sectionOf(recipe.recipeCategory) || sectionOf(recipe.keywords ?? ''), servings: servingsOf(recipe.recipeYield), prepTime, cookTime }, ingredients, steps, from), time: total, source: url, photo: photoOf(recipe.image) || photoOf(meta(page, 'og:image')) };
  }
  const social = fromDescription(page);
  if (social?.found.ingredients) return { ...social, notes: [social.notes, from].filter(Boolean).join('\n'), source: url, photo: photoOf(meta(page, 'og:image')) };
  // No recipe data on the page, so read its words the way pasted text is read, starting from the recipe card when there is one.
  // The recipe card's own name, the page's heading, or its title without the site's name ("Nana's Kitchen: Hot Milk Cake").
  const site = text => squeeze(text).split(/\s+[|–—]\s+|\s+-\s+|:\s+/).filter(part => part.split(' ').length < 12).sort((a, b) => b.length - a.length)[0] ?? '';
  const titled = (CARD_TITLE.split(', ').map(pick => squeeze(page.querySelector(pick)?.textContent)).find(Boolean) || squeeze(page.querySelector('h1')?.textContent) || site(page.querySelector('meta[property="og:title"]')?.getAttribute('content'))).replace(/\s*\([^)]*\)\s*$/, '');
  const pageTitle = site(page.title);
  page.querySelectorAll(NOT_RECIPE).forEach(node => node.remove());
  page.querySelectorAll('p,li,h1,h2,h3,h4,br,div,tr,dt,dd').forEach(node => node.append('\n'));
  const words = (page.querySelector(CARD) ?? page.querySelector('.post-body, .entry-content, article, main') ?? page.body).textContent;
  const result = readRecipe(words);
  if (result.found.ingredients < 3 || result.found.steps < 2) {
    const all = `${page.title} ${page.body.textContent}`;
    const reason = SOCIAL.test(hostOf(url)) ? 'social' : GONE.test(all) ? 'gone' : LOCKED.test(all) ? 'locked' : 'blocked';
    throw new Unreadable('No recipe on the page', reason, guessName(url, page));
  }
  return { ...result, title: titled || result.title || pageTitle, notes: [result.notes, from].filter(Boolean).join('\n'), source: url, photo: photoOf(meta(page, 'og:image')) };
}
/** Pinterest and other pin pages point at the recipe's own site. */
function sourceLink(html, url) {
  if (!/(?:^|\.)(?:pinterest\.[a-z.]+|pin\.it)$/.test(hostOf(url))) return '';
  const page = new DOMParser().parseFromString(html, 'text/html');
  const named = page.querySelector('meta[property="og:see_also"], meta[property="pinterestapp:source"]')?.getAttribute('content') || html.match(/"link":"(https?:[^"]+)"/)?.[1]?.replace(/\\\//g, '/') || '';
  return /^https?:\/\//.test(named) && !/pinterest\.|pin\.it/.test(named) ? linkIn(named) : '';
}
async function readerPage(url, signal) {
  try { return await (await get(READER + url, signal, { 'X-Return-Format': 'html' })).text(); } catch (error) {
    if (signal.aborted || !(error instanceof Unreadable)) throw error;
    const status = Number(error.message.match(/\d+/)?.[0]);
    throw new Unreadable(error.message, status === 422 || status === 404 || status === 410 ? 'gone' : 'blocked', guessName(url));
  }
}
export async function readLink(url, signal) {
  const html = await readerPage(url, signal);
  const onward = sourceLink(html, url);
  if (onward) { const recipe = fromPage(await readerPage(onward, signal), onward); return { ...recipe, via: url }; }
  return fromPage(html, url);
}
