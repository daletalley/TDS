import { h, button } from '../../app-kit/ui.js';
import { paperFor } from '../art/scene.js';
import { servingCount, yieldText } from '../domain.js';
import { convertStep, headingText, isHeading, isUnscaled, scaleLine, stepHasAmounts } from '../measure.js';
import { addRecipes } from '../shopping.js';
import { kitchen } from '../kitchen.js';
import { shopping, change } from '../state.js';
import { ORIGINAL_SIZE, glyph, iconButton, moreMenu, picture, scaleButtons, stepText, unitsFor } from './parts.js';
import { openEditor } from './editor.js';
import { planDialog } from './week.js';

const niceDate = day => new Date(`${day}T12:00`).toLocaleDateString(undefined, { month: 'long', day: 'numeric' });
const cookedText = cooked => `Cooked ${cooked.length === 1 ? 'once' : `${cooked.length} times`}, last on ${niceDate([...cooked].sort().at(-1))}.`;

function facts(recipe, factor, setFactor) {
  const count = servingCount(recipe);
  const step = change => setFactor(Math.max(1, Math.round(count * factor) + change) / count);
  const makes = recipe.servings && h('div', { class: `makes ${count > 0 ? 'stepper' : ''}` }, h('dt', {}, 'How much'), h('dd', {},
    count > 0 && iconButton('minus', 'Make less', () => step(-1), { key: 'less', disabled: count * factor <= 1 }),
    h('span', { role: 'status' }, yieldText(recipe.servings, factor)),
    count > 0 && iconButton('plus', 'Make more', () => step(1), { key: 'more' })));
  const times = [['Prep', recipe.prepTime], ['Cook', recipe.cookTime]].filter(([, value]) => value);
  return (makes || times.length > 0) && h('dl', { class: 'facts' }, makes, times.map(([term, value]) => h('div', {}, h('dt', {}, term), h('dd', {}, value))));
}

const unitSwitch = recipe => h('div', { class: 'scale', role: 'group', 'aria-label': 'Units' }, [['us', 'US'], ['metric', 'Metric']].map(([value, label]) =>
  h('button', { type: 'button', key: `units-${value}`, 'aria-pressed': String(unitsFor(recipe) === value), onclick: () => kitchen.setUnits(value) }, label)));

export function recipeView(recipe) {
  const factor = kitchen.sizeOf(recipe.id);
  const { paper, ink } = paperFor(recipe);
  const setFactor = next => kitchen.setSize(recipe.id, next);
  const underway = kitchen.cooking?.recipeId === recipe.id && kitchen.cooking.step > 0;
  return [h('article', { class: 'spread', style: { '--paper': paper, '--on-paper': ink } },
    picture(recipe, 'page', { class: 'plate', 'data-art': recipe.id }),
    h('div', { class: 'page' },
      h('header', { class: 'recipe-head' },
        h('p', { class: 'kicker' }, [recipe.category, ...recipe.tags].filter(Boolean).join(', ')),
        h('h1', { style: { '--fit': recipe.title.length < 22 ? 1 : recipe.title.length < 40 ? .82 : recipe.title.length < 80 ? .64 : .48 } }, recipe.title),
        facts(recipe, factor, setFactor),
        h('div', { class: 'actions' },
          h('a', { class: 'button primary', href: `#cook/${recipe.id}`, key: 'cook' }, underway ? `Continue from step ${kitchen.cooking.step + 1}` : 'Start cooking'),
          button('Add to shopping list', () => change(shopping, list => addRecipes(list, [{ recipeId: recipe.id, factor }]), 'Added to the shopping list.'), { key: 'shop' }),
          button('Edit', () => openEditor(recipe), { key: 'edit', 'aria-label': 'Edit recipe' }),
          moreMenu([['Plan for a day', () => planDialog(recipe), 'plan'], ['Print', () => window.print(), 'print']]))),
      h('section', { 'aria-labelledby': 'ingredients-title' },
        h('header', { class: 'section-head' }, h('h2', { id: 'ingredients-title' }, 'Ingredients'), h('div', { class: 'switches' }, unitSwitch(recipe), !servingCount(recipe) && scaleButtons(factor, setFactor, 'How much to make'))),
        h('ul', { class: 'ingredients' }, recipe.ingredients.map(line => (isHeading(line)
          ? h('li', { class: 'group' }, h('h3', {}, headingText(line)))
          : h('li', {}, scaleLine(line, factor, unitsFor(recipe)), isUnscaled(line, factor) && h('em', { class: 'unscaled' }, ' not scaled')))))),
      h('section', { 'aria-labelledby': 'method-title' },
        h('header', { class: 'section-head' }, h('h2', { id: 'method-title' }, 'Method'), h('p', { class: 'hint' }, glyph('clock'), 'Tap a time to start a timer')),
        h('ol', { class: 'method' }, recipe.steps.map((_, index) => h('li', {}, h('p', {}, stepText(recipe, index))))),
        factor !== 1 && recipe.steps.some(stepHasAmounts) && h('p', { class: 'caution' }, ORIGINAL_SIZE)),
      recipe.notes && h('section', { class: 'notes', 'aria-labelledby': 'notes-title' }, h('h2', { id: 'notes-title' }, 'Notes'), h('p', {}, convertStep(recipe.notes, unitsFor(recipe)))),
      recipe.cooked && h('p', { class: 'cooked' }, cookedText(recipe.cooked))))];
}
