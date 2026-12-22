/** Cmd or Ctrl+K: find a part, run an action, or type a change such as “use 3 oil filter”. */
import { h, openDialog, render } from '../../app-kit/ui.js';
import * as stock from '../domain.js';
import { commandDelta, readCommand, searchParts } from '../rules/commands.js';
import { change } from './changes.js';
import { notify, store } from './session.js';
import { itemForm } from './forms.js';
import { tools } from './tools.js';
import { countOf, whole } from './format.js';
import { draw, lasts, moves } from './motion.js';

const go = hash => () => { location.hash = hash; };
const actions = () => [
  ['See what to order', go('#/order')], ['Add a part', () => itemForm()], ...tools(), ['Go to parts', go('#/parts')], ['Go to shelves', go('#/shelves')]
].filter(Boolean).map(([label, run]) => ({ label, run, group: 'Actions' }));

const offer = ({ reason, amount }, { name }) => (reason === 'counted' ? `Set ${name} to ${whole(amount)}` : `${reason === 'used' ? 'Use' : 'Add'} ${whole(amount)} of ${name}`);
const outcome = ({ reason, amount }, { name }) => (reason === 'counted' ? `Set ${name} to ${whole(amount)}.` : `${reason === 'used' ? 'Used' : 'Added'} ${whole(amount)} of ${name}.`);

function changesFor(text) {
  const command = readCommand(text);
  if (!command) return [];
  return searchParts(store.data, command.query, 6).map(item => {
    const delta = commandDelta(command, item);
    const already = command.reason === 'counted' && command.amount === item.quantity;
    const detail = already ? `Already ${whole(item.quantity)}` : delta === null ? `${whole(item.quantity)} left, not possible` : `${whole(item.quantity)} → ${whole(item.quantity + delta)}`;
    const run = () => change(workspace => stock.recordMovement(workspace, { itemId: item.id, delta, reason: command.reason }), outcome(command, item), { itemId: item.id }).catch(error => notify(error.message));
    return { label: offer(command, item), detail, group: 'Change stock', disabled: delta === null, run, id: item.id };
  });
}

function resultsFor(text) {
  const words = text.trim().toLowerCase();
  if (!words) return actions();
  const changes = changesFor(text);
  if (changes.length) return changes;
  const parts = searchParts(store.data, text).map(item => ({ label: item.name, detail: `${countOf(item.quantity, item.unit)} left`, group: 'Parts', run: go(`#/part/${item.id}`), id: item.id }));
  return [...parts, ...actions().filter(action => words.split(/\s+/).every(word => action.label.toLowerCase().includes(word)))];
}

export function openPalette() {
  if (document.querySelector('.palette')) return;
  let active = 0;
  let results = [];
  const list = h('div', { class: 'results', role: 'listbox', id: 'palette-results', 'aria-label': 'Results' });
  const input = h('input', { type: 'text', role: 'combobox', 'aria-expanded': 'true', 'aria-controls': 'palette-results', 'aria-autocomplete': 'list', 'aria-label': 'Find a part or run an action', placeholder: 'Find a part, or type “use 3 oil filter”', autocomplete: 'off', spellcheck: 'false' });
  const palette = openDialog({ label: 'Search and commands', className: 'palette', build: () => [input, list, h('p', { class: 'keys', 'aria-hidden': 'true' }, 'Try use, add, or count with a number. A barcode scanner works here too.')] });

  const run = result => {
    if (!result || result.disabled) return;
    palette.close();
    result.run();
  };
  const paint = () => {
    let group = '';
    draw([list], () => render(list, results.flatMap((result, index) => {
      const heading = result.group !== group && h('p', { role: 'presentation', class: 'group', ...moves(`group-${result.group}`, 'fade') }, group = result.group);
      return [heading, h('div', { role: 'option', id: `result-${index}`, class: 'result', ...lasts(`result-${result.label}${result.id ? `-${result.id}` : ''}`), 'aria-selected': String(index === active), 'aria-disabled': result.disabled ? 'true' : null, onclick: () => run(result), onpointermove: () => { if (active !== index) { active = index; paint(); } } },
        h('span', { class: 'part' }, result.label), h('span', { class: 'amount' }, result.detail ?? ''))];
    }), !results.length && h('p', { class: 'group', ...moves('nothing-matches') }, 'Nothing matches.')));
    input.setAttribute('aria-activedescendant', results.length ? `result-${active}` : '');
    list.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' });
  };
  const search = () => { results = resultsFor(input.value); active = Math.max(0, results.findIndex(result => !result.disabled)); paint(); };
  input.addEventListener('input', search);
  input.addEventListener('keydown', event => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (step && results.length) { event.preventDefault(); active = (active + step + results.length) % results.length; paint(); }
    else if (event.key === 'Enter') { event.preventDefault(); run(results[active]); }
  });
  search();
  input.focus();
}
