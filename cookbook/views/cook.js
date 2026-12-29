import { h, button, render, toast } from '../../app-kit/ui.js';
import { ingredientArt, paperFor } from '../art/scene.js';
import { ingredientsByStep, pickText } from '../method.js';
import { splitLine, stepHasAmounts } from '../measure.js';
import { amountText } from '../units.js';
import { isoDate } from '../plan.js';
import { markCooked, saveRecipe, yieldText } from '../domain.js';
import { kitchen } from '../kitchen.js';
import { MOVE, play, still, turnTo } from '../motion.js';
import { recipes, change, isSaved } from '../state.js';
import { ORIGINAL_SIZE, glyph, picture, openTimer, rolling, stepText, timerStrip, titleText, unitsFor } from './parts.js';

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
  let hadMore = false;
  let awake = null;
  let finished = false;
  let served = null;
  const last = recipe.steps.length - 1;
  const { sorted, steps: picks } = ingredientsByStep(recipe);
  const { paper, shadow, ink } = paperFor(recipe);
  // Opened from the recipe, Close goes back to it, so Back afterwards doesn't open cooking again.
  const leave = () => {
    const page = `#recipe/${recipe.id}`;
    if (history.state?.from && decodeURIComponent(history.state.from) === page && decodeURIComponent(location.hash) === `#cook/${recipe.id}`) history.back();
    else location.hash = page;
  };

  function go(next, focusKey) {
    if (next < 0 || next > last || next === step) return;
    turnTo(next - step);
    step = next;
    kitchen.cookAt(recipe.id, step); // Saving your place also redraws the page.
    if (focusKey) root.querySelector(`[data-key="${focusKey}"]`)?.focus({ preventScroll: true });
  }
  /** The last step done: the dish is put on the table, and stays there until the cook goes back to the recipe. */
  function finish() {
    if (served) return;
    finished = true;
    awake?.release();
    // A library recipe cooked all the way through is worth keeping, so it is saved as well.
    const fresh = !isSaved(recipe);
    served = { fresh, undone: false, saved: change(recipes, list => markCooked(fresh ? saveRecipe(list, recipe, recipe.id) : list, recipe.id, isoDate(new Date()))) };
    kitchen.stopCooking(); // Redraws, and the page becomes the finished dish.
  }
  /** Leaving the table, by its button, Escape, or going elsewhere. It says once that the dish was marked, on the table itself. */
  function done(going = leave) {
    if (!served || served.left) return;
    served.left = true;
    going();
  }
  /** Marked by mistake: take it back, right there on the table. */
  async function unmark() {
    if (served.undone || !await served.saved) return;
    served.undone = true;
    try { await recipes.undo(); } catch (error) { served.undone = false; toast(error.message); return; }
    const note = root.querySelector('.served-note');
    if (note) render(note, served.fresh ? 'Not saved, and not marked as cooked.' : 'Not marked as cooked.');
  }
  function table() {
    if (root.querySelector('.served')) return;
    render(root, h('section', { class: 'served', 'aria-labelledby': 'served-title' },
      picture(recipe, 'tile', { class: 'served-dish', 'data-art': recipe.id }),
      h('div', { class: 'served-text' },
        h('p', { class: 'served-kicker' }, 'Enjoy.'),
        h('h1', { id: 'served-title', style: { '--fit': sizeFor(recipe.title) } }, titleText(recipe.title)),
        h('p', { class: 'served-note', role: 'status' }, served.fresh ? 'Saved to your cookbook and marked as cooked today. ' : 'Marked as cooked today. ',
          h('button', { type: 'button', class: 'link', key: 'served-undo', onclick: unmark }, 'Undo')),
        button('Back to recipe', () => done(), { kind: 'solid', key: 'served-close' }))));
    root.querySelector('[data-key=served-close]').focus({ preventScroll: true });
    // The ingredients are set down around the plate, then the plate, then the words.
    const art = root.querySelector('.served-dish svg');
    [...art.querySelectorAll(':scope > .loose')].forEach((group, index) => play(group, [{ opacity: 0, transform: 'translateY(18px)' }, {}], { duration: 420, delay: 80 + index * 70 }));
    play(art.lastElementChild, [{ opacity: 0, transform: 'scale(.86)' }, {}], { duration: 620, delay: 260 });
    // The way back is there at once, never faded in behind the words.
    [...root.querySelectorAll('.served-text > :not([data-key=served-close])')].forEach((line, index) => play(line, [{ opacity: 0, transform: 'translateY(14px)' }, {}], { duration: 420, delay: 520 + index * 90 }));
  }

  function panel() {
    const units = unitsFor(recipe);
    const lines = picks[step].map(({ index, share }) => ({ index, line: recipe.ingredients[index], ...pickText(recipe.ingredients[index], share, factor, units) }));
    if (!lines.length) return h('div', { class: 'pulled bare', 'data-move': 'pulled' }, picture(recipe, 'tile', { 'data-move': 'cook-picture', 'data-enter': 'fade' }));
    return h('aside', { class: 'pulled', 'data-move': 'pulled', 'aria-label': 'Ingredients' },
      h('h2', { 'data-move': 'pulled-title', 'data-enter': 'fade' }, sorted ? 'For this step' : 'All the ingredients'),
      h('ul', { class: ROWS[lines.length > 6 ? 2 : lines.length > 3 ? 1 : 0] }, lines.map(({ index, line, text, note }) => {
        const [amount, food] = splitLine(text);
        return h('li', {}, h('span', { class: 'specimen', 'data-move': `specimen-${index}`, 'data-fit': true }, ingredientArt(line, shadow)), h('span', { class: 'pull', 'data-move': `pull-${index}` }, amount && h('strong', {}, rolling(`pull-${index}`, 0, amount)), ' ', h('span', {}, food), note && h('em', {}, note)));
      })));
  }

  function draw() {
    if (served) { table(); return; }
    const text = recipe.steps[step];
    const { scrollTop = 0 } = drawn === step ? root.querySelector('.stage') ?? {} : {};
    render(root,
      h('header', { class: 'cook-head', style: { '--done': (step + 1) / recipe.steps.length } },
        h('div', { class: 'cook-title' }, h('h1', {}, recipe.title), h('p', { class: 'size' }, sizeText(recipe, factor))),
        h('div', { class: 'cook-tools' },
          h('p', { class: 'progress' }, 'Step ', rolling('step', step, String(step + 1)), ` of ${recipe.steps.length}`),
          button('Close', leave, { kind: 'quiet', key: 'leave', 'aria-label': 'Close cooking view' }))),
      h('div', { class: 'stage', 'data-frame': true },
        h('section', { class: 'step', 'aria-label': `Step ${step + 1} of ${recipe.steps.length}` },
          h('span', { class: 'numeral', 'aria-hidden': 'true', 'data-move': `numeral-${step}` }, step + 1),
          h('p', { 'data-move': `step-${step}`, style: { '--fit': sizeFor(text) } }, stepText(recipe, step)),
          factor !== 1 && stepHasAmounts(text) && h('p', { class: 'caution', 'data-move': `caution-${step}` }, ORIGINAL_SIZE)),
        panel()),
      h('button', { type: 'button', class: 'scroll-on', key: 'scroll-on', keep: 'scroll-on', hidden: true, onclick: () => scroller().scrollBy({ top: scroller().clientHeight * .8, behavior: 'smooth' }) }, glyph('down'), 'More below'),
      h('p', { class: 'sr-only', role: 'status', key: 'step-said', keep: 'step-said' }, `Step ${step + 1} of ${recipe.steps.length}: ${text}`),
      timerStrip(timer => (timer.recipeId === recipe.id ? go(timer.step) : openTimer(timer))),
      h('footer', { class: 'cook-foot' },
        button('Back', () => go(step - 1, step === 1 ? 'next' : 'back'), { key: 'back', keep: 'back', disabled: step === 0 }),
        h('button', { type: 'button', class: 'button primary', key: 'next', keep: 'next', onclick: () => (step === last ? finish() : go(step + 1, 'next')) }, h('span', {}, step === last ? 'Finish' : 'Next step'), step !== last && glyph('next'))));
    fit();
    root.querySelector('.stage').scrollTop = scrollTop;
    if (drawn !== step && drawn >= 0 && !still()) root.querySelector('.cook-head').animate({ '--done': [(drawn + 1) / recipe.steps.length, (step + 1) / recipe.steps.length] }, { duration: 500, easing: MOVE });
    drawn = step;
  }
  /** On a wide screen the ingredients scroll alone. On a phone the whole step does. */
  const scroller = () => { const stage = root.querySelector('.stage'); const pulled = root.querySelector('.pulled'); return getComputedStyle(stage).overflowY === 'auto' ? stage : pulled; };
  /** Use the largest ingredient rows that fit, then smaller words, and only then scroll. */
  function fit() {
    const stage = root.querySelector('.stage');
    const list = stage.querySelector('.pulled ul');
    const box = scroller();
    // The ingredients card clips what doesn't fit on a phone, so it is measured as well as what scrolls.
    const pulled = stage.querySelector('.pulled');
    const overflows = () => [box, pulled].some(part => part && part.scrollHeight > part.clientHeight + 1);
    stage.classList.remove('tight');
    if (list) for (let size = ROWS.indexOf(list.className) + 1; size < ROWS.length && overflows(); size += 1) list.className = ROWS[size];
    if (overflows()) stage.classList.add('tight');
    box.addEventListener('scroll', showMore, { passive: true });
    showMore();
  }
  function showMore() {
    const box = scroller();
    const more = root.querySelector('.scroll-on');
    more.hidden = box.scrollHeight - box.clientHeight - box.scrollTop < 12;
    if (!more.hidden && !hadMore) play(more, [{ opacity: 0, transform: 'translateY(10px)' }, {}]);
    hadMore = !more.hidden;
  }

  const onKey = event => {
    if (event.target.closest('dialog, input, textarea') || event.metaKey || event.ctrlKey || event.altKey) return;
    if (served) { if (event.key === 'Escape') done(); return; }
    if (event.key === 'ArrowRight' || event.key === 'PageDown') { event.preventDefault(); go(step + 1, 'next'); }
    if (event.key === 'ArrowLeft' || event.key === 'PageUp') { event.preventDefault(); go(step - 1, 'back'); }
    if (event.key === 'Escape') leave();
  };
  // The page follows the finger, and turns once it has gone far enough.
  let swipe = null;
  const moveStage = distance => { const section = root.querySelector('.stage .step'); if (section) section.style.translate = distance ? `${distance}px` : ''; };
  const onStart = event => { swipe = event.touches.length === 1 && event.target.closest('.stage') ? { x: event.touches[0].clientX, y: event.touches[0].clientY, distance: 0, pulled: 0 } : null; };
  const onMove = event => {
    if (!swipe) return;
    const x = event.touches[0].clientX - swipe.x;
    if (Math.abs(event.touches[0].clientY - swipe.y) > Math.abs(x)) return;
    const blocked = (x > 0 && step === 0) || (x < 0 && step === last);
    swipe.distance = x;
    swipe.pulled = blocked ? x / 5 : x;
    moveStage(swipe.pulled);
  };
  const onEnd = () => {
    if (!swipe) return;
    const { distance, pulled } = swipe;
    const next = step + (distance < 0 ? 1 : -1);
    swipe = null;
    if (Math.abs(distance) > SWIPE && next >= 0 && next <= last) go(next);
    else if (pulled) play(root.querySelector('.stage .step'), [{ translate: `${pulled}px` }, { translate: '0px' }], { duration: 420 });
    moveStage(0);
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
      done(() => {});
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
