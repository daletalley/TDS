/** Step 1: add a list. */
import { h, button } from '../app-kit/ui.js';

const FILE_TYPES = '.xlsx,.csv,.tsv,.txt,.json,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv,text/plain';

export function addScreen(app) {
  const { view } = app;
  const file = h('input', { type: 'file', class: 'sr-only', tabindex: -1, 'aria-hidden': 'true', accept: FILE_TYPES, onchange: event => app.openFile(event.target.files[0]) });
  const pasted = h('textarea', { key: 'pasted', rows: 6, spellcheck: 'false', 'aria-label': 'Your rows', placeholder: 'Click here and paste your rows' });
  // A paste is the whole answer, so there is no need to press anything after it.
  pasted.addEventListener('paste', event => { event.preventDefault(); app.openText(event.clipboardData.getData('text/plain')); });
  const choosing = [
    h('p', { class: 'drop-hint' }, 'Drag your spreadsheet here'),
    button('Choose a file', () => file.click(), { kind: 'primary large', key: 'choose' }),
    button('or paste from Excel or Google Sheets', () => app.set({ pasting: true, problem: '' }, 'pasted'), { kind: 'text', key: 'paste' })
  ];
  const pasting = [pasted, h('div', { class: 'buttons' }, button('Clean these rows', () => app.openText(pasted.value), { kind: 'primary', key: 'use-pasted' }), button('Choose a file instead', () => app.set({ pasting: false, problem: '' }, 'choose'), { kind: 'text', key: 'stop-pasting' }))];
  return h('div', { class: 'page add' },
    h('h1', { tabindex: -1 }, 'Clean up a messy customer list'),
    h('p', { class: 'lead' }, 'Fixes names, phone numbers, emails and dates, removes repeats, and asks you about anything it isn’t sure of.'),
    h('section', { class: 'drop', 'aria-label': 'Add your list', 'aria-busy': view.busy && 'true' },
      view.problem && h('p', { class: 'trouble', role: 'alert' }, view.problem),
      view.busy ? h('p', { class: 'drop-hint', role: 'status' }, 'Reading your list…') : view.pasting ? pasting : choosing,
      file, !view.pasting && h('p', { class: 'fine' }, 'Opens Excel files (.xlsx) and .csv files.')),
    h('p', { class: 'sample' }, 'Just looking? ', button('Try it with a sample list', app.openSample, { kind: 'text', key: 'sample' })),
    h('p', { class: 'promise' }, 'Your list stays on this computer.'));
}
