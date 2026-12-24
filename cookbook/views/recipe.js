import { h } from '../../app-kit/ui.js';
import { paperFor } from '../art/scene.js';
import { saveRecipe, servingCount, yieldText } from '../domain.js';
import { convertStep, headingText, isHeading, isUnscaled, scaleLine, stepHasAmounts } from '../measure.js';
import { addRecipes } from '../shopping.js';
import { kitchen } from '../kitchen.js';
import { recipes, shopping, plan, change, changeKeeping, isSaved } from '../state.js';
import { isoDate } from '../plan.js';
import { actionButton, glyph, iconButton, moreMenu, picture, rolling, rollingLine, scaleButtons, stepText, titleText, unitsFor } from './parts.js';
import { openEditor } from './editor.js';
import { planDialog } from './week.js';
import { credit } from './library.js';
import { creditFor } from '../library.js';

/** Narrow screens show the dish in a wide banner above the recipe; wider ones beside it, as a tall page. Same width as the layout switch in cookbook.css. */
export const narrow = matchMedia('(max-width: 800px)');

const niceDate = day => new Date(`${day}T12:00`).toLocaleDateString(undefined, { month: 'long', day: 'numeric' });
const cookedText = cooked => `Cooked ${cooked.length === 1 ? 'once' : `${cooked.length} times`}, last on ${niceDate([...cooked].sort().at(-1))}.`;

/** The steps that say an amount of their own, such as "add 1 cup of the water", by number. */
const amountsIn = recipe => recipe.steps.map((step, index) => stepHasAmounts(step) && index + 1).filter(Boolean);
/** Only the steps that hold an amount are named, so the note never points at a step with nothing to change. */
const cautionText = numbers => (numbers.length === 1 ? `Amounts written in step ${numbers[0]} are for the original size.` : `Amounts written in steps ${new Intl.ListFormat('en').format(numbers.map(String))} are for the original size.`);

function facts(recipe, factor, setFactor) {
  const count = servingCount(recipe);
  const step = change => setFactor(Math.max(1, Math.round(count * factor) + change) / count);
  const makes = recipe.servings && h('div', { class: `makes ${count > 0 ? 'stepper' : ''}` }, h('dt', {}, 'How much'), h('dd', {},
    count > 0 && iconButton('minus', 'Make less', () => step(-1), { key: 'less', keep: 'less', disabled: count * factor <= 1 }),
    h('span', { role: 'status' }, rolling('makes', factor, yieldText(recipe.servings, factor))),
    count > 0 && iconButton('plus', 'Make more', () => step(1), { key: 'more', keep: 'more', 'data-move': 'make-more' })));
  const times = [['Prep', recipe.prepTime], ['Cook', recipe.cookTime], ['Time', !recipe.prepTime && !recipe.cookTime && recipe.time]].filter(([, value]) => value);
  return (makes || times.length > 0) && h('dl', { class: 'facts', 'data-arrive': true }, makes, times.map(([term, value]) => h('div', { 'data-move': term }, h('dt', {}, term), h('dd', {}, value))));
}

/** Where a recipe came from, as a link back to the page it was read from. */
const sourceLine = recipe => {
  if (!/^https:\/\//.test(recipe.source ?? '') || creditFor(recipe)) return null;
  const host = new URL(recipe.source).hostname.replace(/^www\./, '');
  return h('p', { class: 'source-credit', 'data-move': 'source' }, 'From ', h('a', { href: recipe.source, target: '_blank', rel: 'noopener noreferrer', key: 'source' }, host), '.');
};

const unitSwitch = recipe => h('div', { class: 'scale', role: 'group', 'aria-label': 'Units' }, [['us', 'US'], ['metric', 'Metric']].map(([value, label]) =>
  h('button', { type: 'button', key: `units-${value}`, keep: `units-${value}`, 'aria-pressed': String(unitsFor(recipe) === value), onclick: () => kitchen.setUnits(value) }, label)));

/** The next day this recipe is planned for, from today on, so Plan it can say it is done and still offer another day. */
function nextPlanned(recipe) {
  const today = isoDate(new Date());
  const day = Object.keys(plan.data ?? {}).filter(date => date >= today && plan.data[date].includes(recipe.id)).sort()[0];
  return day && { today: day === today, date: new Date(`${day}T12:00`) };
}
function planButton(recipe) {
  const next = nextPlanned(recipe);
  if (!next) return actionButton('plan', 'Plan it', () => planDialog(recipe), { key: 'plan-it', 'aria-label': 'Plan it for a day' });
  const day = next.today ? 'today' : next.date.toLocaleDateString(undefined, { weekday: 'short' });
  const long = next.today ? 'today' : next.date.toLocaleDateString(undefined, { weekday: 'long' });
  return h('button', { type: 'button', class: 'button planned', key: 'plan-it', 'aria-label': `Planned for ${long}. Plan it for another day`, onclick: () => planDialog(recipe) }, glyph('check'), h('span', {}, `Planned ${day}`));
}

export function recipeView(recipe) {
  const factor = kitchen.sizeOf(recipe.id);
  const { paper, ink } = paperFor(recipe);
  const setFactor = next => kitchen.setSize(recipe.id, next);
  const underway = kitchen.cooking?.recipeId === recipe.id && kitchen.cooking.step > 0;
  const saved = isSaved(recipe);
  const save = () => change(recipes, list => saveRecipe(list, recipe, recipe.id), `${recipe.title} is saved to your cookbook.`);
  return [h('article', { class: 'spread', style: { '--paper': paper, '--on-paper': ink } },
    picture(recipe, narrow.matches ? 'banner' : 'page', { class: 'plate', 'data-art': recipe.id, 'data-picture': `plate ${recipe.id}` }),
    h('div', { class: 'page' },
      h('header', { class: 'recipe-head' },
        h('a', { class: 'to-recipes', href: '#', key: 'to-recipes' }, glyph('back'), 'All recipes'),
        h('p', { class: 'kicker', 'data-arrive': true }, [!saved && 'From the recipe library', recipe.category, ...recipe.tags].filter(Boolean).join(', ')),
        h('h1', { 'data-arrive': true, 'data-ink': recipe.title, style: { '--fit': recipe.title.length < 22 ? 1 : recipe.title.length < 40 ? .82 : recipe.title.length < 80 ? .64 : .48 } }, titleText(recipe.title)),
        facts(recipe, factor, setFactor),
        h('div', { class: 'actions', 'data-arrive': true },
          h('a', { class: 'button primary', href: `#cook/${recipe.id}`, key: 'cook' }, underway ? `Continue from step ${kitchen.cooking.step + 1}` : 'Start cooking'),
          saved ? null : actionButton('save', 'Save recipe', save, { key: 'save', keep: 'save', class: 'button save' }),
          // Once it's on the list the button says so and leads there, so a second press can't quietly double the amounts.
          shopping.data?.recipes?.some(entry => entry.recipeId === recipe.id)
            ? h('a', { class: 'button on-list', href: '#shopping', key: 'shop-on' }, glyph('check'), 'On the list')
            : actionButton('basket', 'Add to list', () => changeKeeping(recipe, shopping, list => addRecipes(list, [{ recipeId: recipe.id, factor }]), 'Added to the shopping list.'), { key: 'shop', keep: 'shop', 'aria-label': 'Add to shopping list' }),
          planButton(recipe),
          moreMenu([saved && ['Edit recipe', () => openEditor(recipe), 'edit'], ['Print', () => window.print(), 'print']].filter(Boolean)))),
      h('section', { 'aria-labelledby': 'ingredients-title', 'data-move': 'ingredients', 'data-arrive': true },
        h('header', { class: 'section-head' }, h('h2', { id: 'ingredients-title' }, 'Ingredients'), h('div', { class: 'switches' }, unitSwitch(recipe), !servingCount(recipe) && scaleButtons(factor, setFactor, 'How much to make'))),
        h('ul', { class: 'ingredients' }, recipe.ingredients.map((line, index) => (isHeading(line)
          ? h('li', { class: 'group' }, h('h3', {}, headingText(line)))
          : h('li', {}, rollingLine(`line-${index}`, factor, scaleLine(line, factor, unitsFor(recipe))), isUnscaled(line, factor) && h('em', { class: 'unscaled', 'data-ink': `unscaled ${index}` }, ' not scaled')))))),
      h('section', { 'aria-labelledby': 'method-title', 'data-move': 'method', 'data-arrive': true },
        h('header', { class: 'section-head' }, h('h2', { id: 'method-title' }, 'Method'), h('p', { class: 'hint' }, glyph('clock'), 'Tap a time to start a timer')),
        h('ol', { class: 'method' }, recipe.steps.map((_, index) => h('li', {}, h('p', { 'data-ink': convertStep(recipe.steps[index], unitsFor(recipe)) }, stepText(recipe, index))))),
        factor !== 1 && amountsIn(recipe).length > 0 && h('p', { class: 'caution', 'data-ink': 'caution' }, cautionText(amountsIn(recipe)))),
      recipe.notes && h('section', { class: 'notes', 'aria-labelledby': 'notes-title', 'data-move': 'notes', 'data-arrive': true }, h('h2', { id: 'notes-title' }, 'Notes'), h('p', {}, convertStep(recipe.notes, unitsFor(recipe)))),
      recipe.cooked && h('p', { class: 'cooked', 'data-move': 'cooked' }, cookedText(recipe.cooked)),
      sourceLine(recipe),
      credit(recipe))),
    // A phone shows the picture first, so the way to keep a recipe found in the library stays in reach at the bottom of the screen.
    !saved && narrow.matches && h('div', { class: 'save-bar', 'data-move': 'save-bar' }, actionButton('save', 'Save to my cookbook', save, { key: 'save-bar', class: 'button primary' }))];
}
