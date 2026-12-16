/** Step 1: add a list. */
import { h, button } from '../app-kit/ui.js';
import { appear, glide, leave, paper } from './motion.js';

const FILE_TYPES = '.xlsx,.csv,.tsv,.txt,.json,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv,text/plain';

export function addScreen(app) {
  const { view } = app;
  const file = h('input', { type: 'file', hidden: true, accept: FILE_TYPES, onchange: event => { const [chosen] = event.target.files; event.target.value = ''; app.openFile(chosen); } });
  const fine = () => h('p', { class: 'fine' }, 'Opens Excel files (.xlsx) and .csv files.');
  const trouble = h('p', { class: 'trouble', role: 'alert' });
  const body = h('div', { class: 'add-body' });
  const below = [
    h('p', { class: 'sample' }, 'Just looking? ', button('Try it with a sample list', app.openSample, { kind: 'text', key: 'sample' })),
    h('p', { class: 'promise' }, 'Your list stays on this device.')
  ];
  /** The whole screen is the place to drop a file. */
  const drop = h('section', { class: 'add drop', 'aria-label': 'Add your list' }, h('span', { class: 'wash', 'aria-hidden': 'true' }), body, h('div', { class: 'add-foot' }, below), file);

  const CONTENTS = {
    choosing: () => [
      h('div', { class: 'add-row' },
        button('Choose a file', () => file.click(), { kind: 'primary large', key: 'choose' }),
        h('div', { class: 'drop-here' }, h('span', { class: 'sheet-art', 'aria-hidden': 'true' }, h('i'), h('i'), h('i'), h('i')), h('p', { class: 'drop-hint' }, 'Drag your spreadsheet here'), fine())),
      button('or paste from Excel or Google Sheets', () => app.set({ pasting: true, problem: '' }, 'pasted'), { kind: 'text', key: 'paste' })
    ],
    pasting() {
      const pasted = h('textarea', { key: 'pasted', rows: 6, spellcheck: 'false', 'aria-label': 'Your rows', placeholder: 'Click here and paste your rows' });
      // A paste is the whole answer, so there is no need to press anything after it.
      pasted.addEventListener('paste', event => { event.preventDefault(); app.openText(event.clipboardData.getData('text/plain')); });
      return [pasted, h('div', { class: 'buttons' }, button('Clean these rows', () => (pasted.value.trim() ? app.openText(pasted.value) : app.set({ problem: 'Paste your rows into the box first.' }, 'pasted')), { kind: 'primary', key: 'use-pasted' }), button('Choose a file instead', () => app.set({ pasting: false, problem: '' }, 'choose'), { kind: 'text', key: 'stop-pasting' }))];
    },
    reading: () => [h('p', { class: 'drop-hint reading', role: 'status' }, paper('marking'), 'Reading your list…'), fine()]
  };
  let showing = '';
  let inside = null;

  function change(next) {
    if (trouble.textContent !== view.problem) trouble.textContent = view.problem;
    if (!view.problem) trouble.remove();
    else if (!trouble.isConnected) { body.insertBefore(trouble, inside); appear(trouble); }
    if (next === showing) return;
    const old = inside;
    inside = h('div', { class: 'inside' }, CONTENTS[next]());
    if (old) leave(old, {}, { duration: 120 });
    body.append(inside);
    if (old) appear(inside, { delay: 70 });
    showing = next;
  }
  function update({ arriving = false } = {}) {
    const next = view.busy ? 'reading' : view.pasting ? 'pasting' : 'choosing';
    if (view.busy) drop.setAttribute('aria-busy', 'true'); else drop.removeAttribute('aria-busy');
    if (arriving) change(next);
    else glide(next === showing ? [inside] : [], () => change(next));
  }
  body.append(
    h('h1', { tabindex: -1 }, 'Clean up a messy ', h('span', { class: 'marked' }, 'customer list')),
    h('p', { class: 'lead' }, 'Fixes names, phone numbers, emails and dates, removes repeats, and asks you about anything it isn’t sure of.'));
  return { root: drop, update };
}
