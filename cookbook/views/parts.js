import { h } from '../../app-kit/ui.js';
import { recipeArt } from '../art/scene.js';
import { clock, stepTimes } from '../method.js';
import { convertStep, nativeSystem, splitLine } from '../measure.js';
import { bySoonest, secondsLeft } from '../timers.js';
import { kitchen } from '../kitchen.js';
import { anyRecipe, view } from '../state.js';

const GLYPHS = {
  plan: '<rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>', clock: '<circle cx="12" cy="12" r="8.500"/><path d="M12 7v5l3.500 2"/>', pause: '<path d="M8.500 5v14M15.500 5v14"/>', play: '<path d="M8 5l11 7-11 7V5Z"/>', next: '<path d="M4 12h16M14 6l6 6-6 6"/>', back: '<path d="M20 12H4M10 6l-6 6 6 6"/>',
  down: '<path d="M12 4v16M6 14l6 6 6-6"/>', check: '<path d="m5 12.500 4.500 4.500L19 7"/>', minus: '<path d="M5 12h14"/>', plus: '<path d="M12 5v14M5 12h14"/>', close: '<path d="m6 6 12 12M18 6 6 18"/>', basket: '<path d="M4 9h16l-1.6 9.2a2 2 0 0 1-2 1.8H7.6a2 2 0 0 1-2-1.8L4 9Z"/><path d="m8.500 9 3.500-5 3.500 5M9.500 13v3M14.500 13v3"/>', pencil: '<path d="M4 20h4L19 9l-4-4L4 16v4Z"/><path d="m13.500 6.500 4 4"/>', more: '<circle cx="6" cy="12" r="1.300"/><circle cx="12" cy="12" r="1.300"/><circle cx="18" cy="12" r="1.300"/>', paste: '<path d="M9 4.500h6V7H9z"/><path d="M9 5.500H6v15h12v-15h-3M9.500 12h5M9.500 15.500h5"/>', camera: '<path d="M4 8h3l1.500-2.500h7L17 8h3v11H4V8Z"/><circle cx="12" cy="13.500" r="3.500"/>', save: '<path d="M6 3h12v18l-6-4.500L6 21V3Z"/>', ring: '<circle cx="12" cy="12" r="11"/><circle cx="12" cy="12" r="11" pathLength="1"/>'
};
export function glyph(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', 'icon');
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = GLYPHS[name];
  return svg;
}
/** A button that cannot be used yet keeps its place and its focus: it says so instead of being switched off. */
export const iconButton = (name, label, onclick, { ring, disabled, ...props } = {}) => h('button', { type: 'button', class: 'icon-button', 'aria-label': label, title: label, 'aria-disabled': disabled ? 'true' : null, onclick: disabled ? null : onclick, ...props }, ring, glyph(name));

/**
 * Go to a screen from inside a window. Closing the window gives back the history entry it held, so the new screen takes
 * that entry's place, and one press of Back returns to where the window was opened.
 */
export function goTo(hash) {
  if (location.hash === hash || (!location.hash && hash === '#')) return;
  if (history.state?.sheet) location.replace(hash); else location.hash = hash;
}

export const linkButton = (label, onclick, key) => h('button', { type: 'button', class: 'link', key, onclick }, label);

export const ORIGINAL_SIZE = 'Amounts written inside the steps are for the original size.';
/** A title set large. Short hyphenated words stay whole, so "1-2-3-4 Cake" never breaks as "1-2-3- / 4 Cake". */
export const titleText = title => title.split(/(\S+-\S+)/).map(part => (/^\S+-\S+$/.test(part) && part.length <= 14 ? h('span', { class: 'whole' }, part) : part)).filter(Boolean);
export const picture = (recipe, layout, props = {}) => h('div', { ...props, class: `picture ${props.class ?? ''}`.trim() }, recipeArt(recipe, layout));
/** A value that rolls over when it changes. `at` is how much it stands for, so it knows which way to roll. */
export const rolling = (key, at, text) => h('span', { class: 'roll', 'data-roll': key, 'data-at': at }, h('span', {}, text));
/** An ingredient line whose amount rolls while its food stays put. */
export function rollingLine(key, at, line) {
  const [amount] = splitLine(line);
  return amount && line.startsWith(amount) ? [rolling(key, at, amount), ' ', h('span', { 'data-trail': true }, line.slice(amount.length).trimStart())] : line;
}
export const unitsFor = recipe => kitchen.units || nativeSystem(recipe);
export const timingOf = recipe => [recipe.prepTime && `${recipe.prepTime} prep`, recipe.cookTime && `${recipe.cookTime} cook`].filter(Boolean);

/** A step as text, with each time turned into a button that starts a named timer. */
export function stepText(recipe, step) {
  const text = convertStep(recipe.steps[step], unitsFor(recipe));
  const nodes = [];
  let position = 0;
  stepTimes(text).forEach(({ start, end, text: words, name, seconds }, time) => {
    const running = kitchen.timers.find(timer => timer.recipeId === recipe.id && timer.step === step && timer.time === time);
    const begin = () => kitchen.start({ name, seconds, recipeId: recipe.id, title: recipe.title, step, time, factor: kitchen.sizeOf(recipe.id) });
    const [mark] = text.slice(end).match(/^[,.;:)!]*/); // Kept beside the time, so a comma never starts a line.
    nodes.push(text.slice(position, start), h('span', { class: 'unbroken' }, running
      ? h('span', { class: 'time running', 'data-move': `pill-${running.id}`, 'data-enter': 'wipe' }, glyph('clock'), h('span', { class: 'sr-only' }, `${words}, `), h('span', { 'data-timer': running.id }, clock(secondsLeft(running, Date.now()))))
      : h('button', { type: 'button', class: 'time', key: `time-${step}-${time}`, 'data-move': `time-${step}-${time}`, 'data-enter': 'fade', 'aria-label': `${words}: start timer`, title: 'Start a timer', onclick: begin }, glyph('clock'), words), mark));
    position = end + mark.length;
  });
  return [...nodes, text.slice(position)];
}

/** The strip of running timers, shown on every step and at the foot of every other page. */
export function timerStrip(onopen, beside = 0) {
  if (!kitchen.timers.length) return null;
  const room = timerRoom(kitchen.timers.length, beside);
  const hidden = kitchen.timers.length - room;
  const open = hidden > 0 && view.allTimers;
  const toggle = () => { view.allTimers = !view.allTimers; kitchen.redraw(); };
  return h('div', { class: `timer-strip ${open ? 'open' : ''}`, 'data-move': 'timer-strip', 'data-enter': 'up', 'data-frame': true },
    h('ul', { class: 'timers', 'aria-label': 'Timers' }, bySoonest(kitchen.timers, Date.now()).slice(0, open ? undefined : room).map(timer => timerCard(timer, () => onopen(timer)))),
    // The button changes place and words as the list opens, so it fades in where it lands rather than crossing the timers.
    hidden > 0 && h('button', { type: 'button', class: 'more-timers', 'data-move': `more-timers-${open ? 'open' : 'shut'}`, 'data-enter': 'fade', key: 'all-timers', keep: 'all-timers', 'aria-expanded': String(open), onclick: toggle }, open ? 'Show fewer' : `${hidden} more`));
}
/** How many timers fit on one row. The rest wait behind a button, so they never push the recipe off the screen. */
const TIMER_WIDTH = 350;
const MORE_WIDTH = 170;
const timerRoom = (count, beside = 0) => {
  const width = innerWidth - beside;
  return Math.max(1, count * TIMER_WIDTH <= width ? count : Math.floor((width - MORE_WIDTH) / TIMER_WIDTH));
};
const GLOW = 7000;
const ringLeft = (timer, left) => 1 - Math.min(1, left / timer.seconds);
/** A thin ring around the pause button that empties as the time runs out. */
function ring(timer, left) {
  const svg = glyph('ring');
  svg.setAttribute('class', 'ring');
  svg.lastChild.dataset.ring = timer.id;
  svg.lastChild.style.strokeDashoffset = ringLeft(timer, left);
  return svg;
}
function timerCard(timer, onopen) {
  const left = secondsLeft(timer, Date.now());
  const state = left === 0 ? `done ${Date.now() - timer.endsAt < GLOW ? 'just-done' : ''}` : timer.endsAt ? 'running' : 'paused';
  return h('li', { class: `timer ${state}`, 'data-card': timer.id, 'data-move': `timer-${timer.id}`, 'data-enter': 'up' },
    h('button', { type: 'button', class: 'timer-name', key: `open-${timer.id}`, 'aria-label': `${timer.name}. Go to step ${timer.step + 1} of ${timer.title}`, onclick: onopen },
      h('strong', {}, timer.name), h('span', {}, `Step ${timer.step + 1}, ${timer.title}`)),
    h('span', { class: 'timer-clock', 'data-timer': timer.id }, left === 0 ? 'Done' : clock(left)),
    h('span', { class: 'timer-actions' },
      left > 0 && iconButton(timer.endsAt ? 'pause' : 'play', `${timer.endsAt ? 'Pause' : 'Resume'} ${timer.name}`, () => kitchen.toggle(timer.id), { key: `toggle-${timer.id}`, keep: `toggle-${timer.id}`, ring: ring(timer, left) }),
      left === 0 && h('button', { type: 'button', class: 'text-button', key: `more-${timer.id}`, 'aria-label': `Add 1 minute to ${timer.name}`, onclick: () => kitchen.addMinute(timer.id) }, 'Add 1 min'),
      iconButton('close', left === 0 ? `Clear ${timer.name}` : `Stop ${timer.name}`, event => clearTimer(timer, event.currentTarget), { key: `stop-${timer.id}` })));
}
/** Take a timer away. Focus goes on to the next timer, or with none left, to what you would use next. */
function clearTimer(timer, from) {
  const card = from.closest('.timer');
  const beside = (card.nextElementSibling ?? card.previousElementSibling)?.dataset.card;
  const had = from === document.activeElement || card.contains(document.activeElement);
  kitchen.remove(timer.id);
  if (!had) return;
  const next = (beside && document.querySelector(`[data-key="stop-${CSS.escape(beside)}"]`)) ?? document.querySelector('.timer [data-key^="stop-"]')
    ?? document.querySelector('.cook-foot [data-key=next], #dock [data-key=resume]') ?? document.querySelector('#main');
  next?.focus({ preventScroll: true });
}
/** Jump to the step a timer belongs to, in its own recipe. */
export function openTimer(timer) {
  const recipe = anyRecipe(timer.recipeId);
  if (!recipe) return;
  kitchen.cookAt(recipe.id, Math.min(timer.step, recipe.steps.length - 1), timer.factor);
  location.hash = `#cook/${recipe.id}`;
}
/** Update the numbers in place, so nothing is rebuilt four times a second. */
export function updateClocks(timers, now) {
  for (const timer of timers) {
    const left = secondsLeft(timer, now);
    for (const node of document.querySelectorAll(`[data-timer="${timer.id}"]`)) { const text = left === 0 ? 'Done' : clock(left); if (node.textContent !== text) node.textContent = text; }
    for (const node of document.querySelectorAll(`[data-ring="${timer.id}"]`)) node.style.strokeDashoffset = ringLeft(timer, left);
  }
}
export const scaleButtons = (value, onpick, label) => h('div', { class: 'scale', role: 'group', 'aria-label': label },
  [.5, 1, 2, 3].map(factor => h('button', { type: 'button', key: `scale-${factor}`, keep: `scale-${factor}`, 'aria-pressed': String(value === factor), onclick: () => onpick(factor) }, factor === .5 ? '½×' : `${factor}×`)));

/** A recipe action: a small drawing and its words. Words marked `long` give way to the drawing on the narrowest phones, and stay for screen readers. */
export const actionButton = (name, words, onclick, props = {}) => h('button', { type: 'button', class: 'button', onclick, ...props }, glyph(name), h('span', {}, words));

/** One quiet menu for everything that is not the main thing to do here. */
export const moreMenu = items => h('details', { class: 'more', keep: 'more-menu' },
  h('summary', { class: 'button', key: 'more-menu' }, glyph('more'), h('span', {}, 'More')),
  h('div', { class: 'more-items', keep: 'more-items' }, items.map(([label, run, key]) => h('button', { type: 'button', key, onclick: event => { event.currentTarget.closest('details').open = false; run(); } }, label))));
export function closeMenus(event) {
  for (const menu of document.querySelectorAll('.more[open]')) {
    if (event.type === 'keydown' ? event.key === 'Escape' : !menu.contains(event.target)) { menu.open = false; if (event.type === 'keydown') menu.querySelector('summary').focus(); }
  }
}
