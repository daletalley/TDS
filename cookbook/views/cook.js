import { h, button, render } from '../../app-kit/ui.js';
import { ingredientArt, paperFor } from '../art/scene.js';
import { ingredientsByStep, pickText } from '../method.js';
import { splitLine, stepHasAmounts } from '../measure.js';
import { amountText } from '../units.js';
import { isoDate } from '../plan.js';
import { markCooked, yieldText } from '../domain.js';
import { kitchen } from '../kitchen.js';
import { recipes, change } from '../state.js';
import { ORIGINAL_SIZE, glyph, picture, openTimer, stepText, timerStrip, unitsFor } from './parts.js';

const SWIPE = 70;
/** Short steps are set larger, so every step fills the page without scrolling. */
const sizeFor = text => (text.length < 60 ? 1 : text.length < 100 ? .84 : text.length < 150 ? .7 : text.length < 230 ? .57 : .46);

const ROWS = ['few', 'some', 'many'];
/** "Serves 12", or "3× the recipe" when it does not say what it makes. */
const sizeText = (recipe, factor) => {
  if (recipe.servings) return yieldText(recipe.servings, factor);
  return factor === 1 ? '' : `${amountText(factor)}× the recipe`;
};

/** Full-screen cooking. Returns a function that tidies up when you leave. */
export function openCook(root, recipe) {
  const saved = kitchen.cooking?.recipeId === recipe.id ? kitchen.cooking : null;
  const factor = kitchen.sizeOf(recipe.id);
  let drawn = -1;
  let step = Math.min(saved?.step ?? 0, recipe.steps.length - 1);
  let direction = '';
  let awake = null;
  let finished = false;
  const last = recipe.steps.length - 1;
  const { sorted, steps: picks } = ingredientsByStep(recipe);
  const { paper, shadow, ink } = paperFor(recipe);
  const leave = () => { location.hash = `#recipe/${recipe.id}`; };

  function go(next, focusKey) {
    if (next < 0 || next > last || next === step) return;
    direction = next > step ? 'forward' : 'backward';
    step = next;
    kitchen.cookAt(recipe.id, step); // Saving your place also redraws the page.
    direction = '';
    if (focusKey) root.querySelector(`[data-key="${focusKey}"]`)?.focus({ preventScroll: true });
  }
  async function finish() {
    finished = true;
    kitchen.stopCooking();
    leave();
    await change(recipes, list => markCooked(list, recipe.id, isoDate(new Date())), 'Marked as cooked today.');
  }

  function panel() {
    const units = unitsFor(recipe);
    const lines = picks[step].map(({ index, share }) => ({ line: recipe.ingredients[index], ...pickText(recipe.ingredients[index], share, factor, units) }));
    if (!lines.length) return h('div', { class: 'pulled bare' }, picture(recipe, 'tile'));
    return h('aside', { class: 'pulled', 'aria-label': 'Ingredients' },
      h('h2', {}, sorted ? 'For this step' : 'All the ingredients'),
      h('ul', { class: ROWS[lines.length > 6 ? 2 : lines.length > 3 ? 1 : 0] }, lines.map(({ line, text, note }) => {
        const [amount, food] = splitLine(text);
        return h('li', {}, h('span', { class: 'specimen' }, ingredientArt(line, shadow)), h('span', { class: 'pull' }, amount && h('strong', {}, amount), ' ', h('span', {}, food), note && h('em', {}, note)));
      })));
  }

  function draw() {
    const text = recipe.steps[step];
    const { scrollTop = 0 } = drawn === step ? root.querySelector('.stage') ?? {} : {};
    render(root,
      h('header', { class: 'cook-head' },
        h('div', { class: 'cook-title' }, h('h1', {}, recipe.title), h('p', { class: 'size' }, sizeText(recipe, factor))),
        h('p', { class: 'progress' }, `Step ${step + 1} of ${recipe.steps.length}`),
        button('Close', leave, { kind: 'quiet', key: 'leave', 'aria-label': 'Close cooking view' })),
      h('div', { class: `stage ${direction}` },
        h('section', { class: 'step', 'aria-label': `Step ${step + 1} of ${recipe.steps.length}` },
          h('span', { class: 'numeral', 'aria-hidden': 'true' }, step + 1),
          h('p', { style: { '--fit': sizeFor(text) } }, stepText(recipe, step)),
          factor !== 1 && stepHasAmounts(text) && h('p', { class: 'caution' }, ORIGINAL_SIZE)),
        panel()),
      h('button', { type: 'button', class: 'scroll-on', key: 'scroll-on', hidden: true, onclick: () => scroller().scrollBy({ top: scroller().clientHeight * .8, behavior: 'smooth' }) }, glyph('down'), 'More below'),
      h('p', { class: 'sr-only', role: 'status' }, `Step ${step + 1} of ${recipe.steps.length}`),
      timerStrip(timer => (timer.recipeId === recipe.id ? go(timer.step) : openTimer(timer))),
      h('footer', { class: 'cook-foot' },
        button('Back', () => go(step - 1, step === 1 ? 'next' : 'back'), { key: 'back', disabled: step === 0 }),
        h('button', { type: 'button', class: 'button primary', key: 'next', onclick: () => (step === last ? finish() : go(step + 1, 'next')) }, h('span', {}, step === last ? 'Finish' : 'Next step'), step !== last && glyph('next'))));
    fit();
    root.querySelector('.stage').scrollTop = scrollTop;
    drawn = step;
  }
  /** On a wide screen the ingredients scroll alone. On a phone the whole step does. */
  const scroller = () => { const stage = root.querySelector('.stage'); const pulled = root.querySelector('.pulled'); return getComputedStyle(stage).overflowY === 'auto' ? stage : pulled; };
  /** Use the largest ingredient rows that fit, then smaller words, and only then scroll. */
  function fit() {
    const stage = root.querySelector('.stage');
    const list = stage.querySelector('.pulled ul');
    const box = scroller();
    const overflows = () => box.scrollHeight > box.clientHeight + 1;
    stage.classList.remove('tight');
    if (list) for (let size = ROWS.indexOf(list.className) + 1; size < ROWS.length && overflows(); size += 1) list.className = ROWS[size];
    if (overflows()) stage.classList.add('tight');
    box.addEventListener('scroll', showMore, { passive: true });
    showMore();
  }
  function showMore() {
    const box = scroller();
    root.querySelector('.scroll-on').hidden = box.scrollHeight - box.clientHeight - box.scrollTop < 12;
  }

  const onKey = event => {
    if (event.target.closest('dialog, input, textarea') || event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.key === 'ArrowRight' || event.key === 'PageDown') { event.preventDefault(); go(step + 1, 'next'); }
    if (event.key === 'ArrowLeft' || event.key === 'PageUp') { event.preventDefault(); go(step - 1, 'back'); }
    if (event.key === 'Escape') leave();
  };
  // The page follows the finger, and turns once it has gone far enough.
  let swipe = null;
  const moveStage = distance => { const section = root.querySelector('.stage .step'); if (section) section.style.translate = distance ? `${distance}px` : ''; };
  const onStart = event => { swipe = event.touches.length === 1 && event.target.closest('.stage') ? { x: event.touches[0].clientX, y: event.touches[0].clientY, distance: 0 } : null; };
  const onMove = event => {
    if (!swipe) return;
    const x = event.touches[0].clientX - swipe.x;
    if (Math.abs(event.touches[0].clientY - swipe.y) > Math.abs(x)) return;
    const blocked = (x > 0 && step === 0) || (x < 0 && step === last);
    swipe.distance = x;
    moveStage(blocked ? x / 5 : x);
  };
  const onEnd = () => {
    if (!swipe) return;
    const { distance } = swipe;
    swipe = null;
    moveStage(0);
    if (Math.abs(distance) > SWIPE) go(step + (distance < 0 ? 1 : -1));
  };

  const stayAwake = async () => {
    if (document.visibilityState !== 'visible' || awake) return;
    try {
      const lock = await navigator.wakeLock.request('screen');
      if (finished) { lock.release(); return; }
      awake = lock;
      lock.addEventListener('release', () => { awake = null; });
    } catch { /* Not supported, or refused to save battery. Cooking works the same without it. */ }
  };

  root.style.setProperty('--paper', paper);
  root.style.setProperty('--on-paper', ink);
  kitchen.cookAt(recipe.id, step);
  draw();
  stayAwake();
  const touch = { passive: true };
  document.addEventListener('keydown', onKey);
  document.addEventListener('visibilitychange', stayAwake);
  root.addEventListener('touchstart', onStart, touch);
  root.addEventListener('touchmove', onMove, touch);
  root.addEventListener('touchend', onEnd);
  root.addEventListener('touchcancel', onEnd);
  return {
    update: draw,
    close() {
      finished = true;
      awake?.release();
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('visibilitychange', stayAwake);
      root.removeEventListener('touchstart', onStart);
      root.removeEventListener('touchmove', onMove);
      root.removeEventListener('touchend', onEnd);
      root.removeEventListener('touchcancel', onEnd);
    }
  };
}
