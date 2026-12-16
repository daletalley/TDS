import { h } from '../../app-kit/ui.js';
import { recipeArt } from '../art/scene.js';
import { clock, stepTimes } from '../method.js';
import { convertStep, nativeSystem } from '../measure.js';
import { bySoonest, secondsLeft } from '../timers.js';
import { kitchen } from '../kitchen.js';
import { findRecipe, view } from '../state.js';

const GLYPHS = {
  clock: '<circle cx="12" cy="12" r="8.500"/><path d="M12 7v5l3.500 2"/>', pause: '<path d="M8.500 5v14M15.500 5v14"/>', play: '<path d="M8 5l11 7-11 7V5Z"/>', next: '<path d="M4 12h16M14 6l6 6-6 6"/>', back: '<path d="M20 12H4M10 6l-6 6 6 6"/>',
  down: '<path d="M12 4v16M6 14l6 6 6-6"/>', minus: '<path d="M5 12h14"/>', plus: '<path d="M12 5v14M5 12h14"/>', close: '<path d="m6 6 12 12M18 6 6 18"/>'
};
export function glyph(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', 'icon');
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = GLYPHS[name];
  return svg;
}
export const iconButton = (name, label, onclick, props = {}) => h('button', { type: 'button', class: 'icon-button', 'aria-label': label, title: label, onclick, ...props }, glyph(name));

export const linkButton = (label, onclick, key) => h('button', { type: 'button', class: 'link', key, onclick }, label);

export const ORIGINAL_SIZE = 'Amounts written inside the steps are for the original size.';
export const picture = (recipe, layout, props = {}) => h('div', { ...props, class: `picture ${props.class ?? ''}`.trim() }, recipeArt(recipe, layout));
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
      ? h('span', { class: 'time running' }, glyph('clock'), h('span', { class: 'sr-only' }, `${words}, `), h('span', { 'data-timer': running.id }, clock(secondsLeft(running, Date.now()))))
      : h('button', { type: 'button', class: 'time', key: `time-${step}-${time}`, 'aria-label': `${words}: start timer`, title: 'Start a timer', onclick: begin }, glyph('clock'), words), mark));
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
  return h('div', { class: `timer-strip ${open ? 'open' : ''}` },
    h('ul', { class: 'timers', 'aria-label': 'Timers' }, bySoonest(kitchen.timers, Date.now()).slice(0, open ? undefined : room).map(timer => timerCard(timer, () => onopen(timer)))),
    hidden > 0 && h('button', { type: 'button', class: 'more-timers', key: 'all-timers', 'aria-expanded': String(open), onclick: toggle }, open ? 'Show fewer' : `${hidden} more`));
}
/** How many timers fit on one row. The rest wait behind a button, so they never push the recipe off the screen. */
const TIMER_WIDTH = 350;
const MORE_WIDTH = 170;
const timerRoom = (count, beside = 0) => {
  const width = innerWidth - beside;
  return Math.max(1, count * TIMER_WIDTH <= width ? count : Math.floor((width - MORE_WIDTH) / TIMER_WIDTH));
};
function timerCard(timer, onopen) {
  const left = secondsLeft(timer, Date.now());
  const state = left === 0 ? 'done' : timer.endsAt ? 'running' : 'paused';
  return h('li', { class: `timer ${state}`, 'data-card': timer.id },
    h('button', { type: 'button', class: 'timer-name', key: `open-${timer.id}`, 'aria-label': `${timer.name}. Go to step ${timer.step + 1} of ${timer.title}`, onclick: onopen },
      h('strong', {}, timer.name), h('span', {}, `Step ${timer.step + 1}, ${timer.title}`)),
    h('span', { class: 'timer-clock', 'data-timer': timer.id }, left === 0 ? 'Done' : clock(left)),
    h('span', { class: 'timer-actions' },
      left > 0 && iconButton(timer.endsAt ? 'pause' : 'play', `${timer.endsAt ? 'Pause' : 'Resume'} ${timer.name}`, () => kitchen.toggle(timer.id), { key: `toggle-${timer.id}` }),
      left === 0 && h('button', { type: 'button', class: 'text-button', key: `more-${timer.id}`, 'aria-label': `Add 1 minute to ${timer.name}`, onclick: () => kitchen.addMinute(timer.id) }, 'Add 1 min'),
      iconButton('close', left === 0 ? `Clear ${timer.name}` : `Stop ${timer.name}`, () => kitchen.remove(timer.id), { key: `stop-${timer.id}` })));
}
/** Jump to the step a timer belongs to, in its own recipe. */
export function openTimer(timer) {
  const recipe = findRecipe(timer.recipeId);
  if (!recipe) return;
  kitchen.cookAt(recipe.id, Math.min(timer.step, recipe.steps.length - 1), timer.factor);
  location.hash = `#cook/${recipe.id}`;
}
/** Update the numbers in place, so nothing is rebuilt four times a second. */
export function updateClocks(timers, now) {
  for (const timer of timers) {
    const left = secondsLeft(timer, now);
    for (const node of document.querySelectorAll(`[data-timer="${timer.id}"]`)) { const text = left === 0 ? 'Done' : clock(left); if (node.textContent !== text) node.textContent = text; }
  }
}
export const scaleButtons = (value, onpick, label) => h('div', { class: 'scale', role: 'group', 'aria-label': label },
  [.5, 1, 2, 3].map(factor => h('button', { type: 'button', key: `scale-${factor}`, 'aria-pressed': String(value === factor), onclick: () => onpick(factor) }, factor === .5 ? '½×' : `${factor}×`)));

/** One quiet menu for everything that is not the main thing to do here. */
export const moreMenu = items => h('details', { class: 'more' },
  h('summary', { class: 'button', key: 'more-menu' }, 'More'),
  h('div', { class: 'more-items' }, items.map(([label, run, key]) => h('button', { type: 'button', key, onclick: event => { event.currentTarget.closest('details').open = false; run(); } }, label))));
export function closeMenus(event) {
  for (const menu of document.querySelectorAll('.more[open]')) {
    if (event.type === 'keydown' ? event.key === 'Escape' : !menu.contains(event.target)) { menu.open = false; if (event.type === 'keydown') menu.querySelector('summary').focus(); }
  }
}
