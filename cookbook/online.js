/** Recipes from elsewhere: a dish looked up online, or a recipe page behind a link. Both end up shaped like pasted text does. */
import { readRecipe } from './importer.js';
import { isHeading } from './measure.js';

const MEALS = 'https://www.themealdb.com/api/json/v1/1/search.php?s=';
const READER = 'https://r.jina.ai/';
const PATIENCE = 25000;

/** A problem worth telling the cook about, in words they can act on. */
export class Unreadable extends Error {}

async function get(url, signal, headers) {
  const response = await fetch(url, { signal: AbortSignal.any?.([signal, AbortSignal.timeout(PATIENCE)]) ?? signal, headers, credentials: 'omit', referrerPolicy: 'no-referrer' });
  if (!response.ok) throw new Unreadable(`Answered ${response.status}`);
  return response;
}

const capital = text => text.charAt(0).toUpperCase() + text.slice(1);
const squeeze = text => String(text ?? '').replace(/\s+/g, ' ').trim();
const sentences = text => text.split(/(?<=[.!])\s+(?=[A-Z])/);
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

/** A web address on its own, with or without https, or ''. */
export function linkIn(text) {
  const only = text.trim();
  if (/\s/.test(only) || !/^(?:https?:\/\/)?[\w-]+(?:\.[\w-]+)+(?:[/?#:]\S*)?$/i.test(only)) return '';
  try { const url = new URL(/^https?:/i.test(only) ? only : `https://${only}`); url.hash = ''; for (const name of [...url.searchParams.keys()]) if (/^(?:utm_|fbclid|gclid)/.test(name)) url.searchParams.delete(name); return url.href; } catch { return ''; }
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
export function fromPage(html, url) {
  const page = new DOMParser().parseFromString(html, 'text/html');
  const notes = `From ${new URL(url).hostname.replace(/^www\./, '')}. ${url}`;
  for (const script of page.querySelectorAll('script[type="application/ld+json"]')) {
    let recipe = null;
    try { recipe = recipeNode(JSON.parse(script.textContent.replace(/[\u0000-\u001f]+/g, ' '))); } catch { continue; }
    if (!recipe) continue;
    const ingredients = [recipe.recipeIngredient ?? recipe.ingredients ?? []].flat().map(plain).filter(Boolean);
    const steps = stepsOf(recipe.recipeInstructions);
    const makes = plain([recipe.recipeYield].flat().map(String).sort((a, b) => b.length - a.length)[0]);
    if (ingredients.length) return shaped({ title: plain(recipe.name), category: capital(plain([recipe.recipeCategory].flat()[0]).split(',')[0]), servings: /^\d+$/.test(makes) ? `${makes} servings` : makes.replace(/^(?:serves|makes|yields?)\s*:?\s*/i, ''), prepTime: duration(recipe.prepTime), cookTime: duration(recipe.cookTime) }, ingredients, steps, notes);
  }
  // No recipe data on the page, so read its words the way pasted text is read.
  page.querySelectorAll('script,style,nav,header,footer,noscript,svg,form,aside').forEach(node => node.remove());
  page.querySelectorAll('p,li,h1,h2,h3,h4,br,div,tr').forEach(node => node.append('\n'));
  const result = readRecipe(page.body.textContent);
  if (result.found.ingredients < 3 || result.found.steps < 2) throw new Unreadable('No recipe on the page');
  return { ...result, title: squeeze(page.querySelector('h1')?.textContent) || result.title, notes };
}
export async function readLink(url, signal) {
  return fromPage(await (await get(READER + url, signal, { 'X-Return-Format': 'html' })).text(), url);
}
