/** Step 1: add a list. One big promise, one button, and a small picture of what happens to the list. */
import { h, button } from '../app-kit/ui.js';
import { appear, glide, leave, paper } from './motion.js';
import { glyph, withGlyph } from './art.js';

const FILE_TYPES = '.xlsx,.csv,.tsv,.txt,.json,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv,text/plain';

/** A few made-up rows, messy and then clean. Decoration only: the words beside it say the same thing. */
const ROWS = [
  [[' owen  PRATT ', 'Owen Pratt'], ['913.555.0142', '(913) 555-0142'], ['overland park', 'Overland Park']],
  [['MARIA DELGADO', 'Maria Delgado'], ['8165550163', '(816) 555-0163'], ['KANSAS CITY', 'Kansas City']],
  [['Maria Delgado', 'Maria Delgado'], ['(816) 555-0163', '(816) 555-0163'], ['Kansas City', 'Kansas City']]
];
function preview() {
  const cell = ([was, now], index) => h('span', { class: `cell${was === now ? ' same' : ''}`, style: { '--i': index } }, h('s', {}, was), h('b', {}, now));
  return h('figure', { class: 'preview', 'aria-hidden': 'true' },
    h('div', { class: 'preview-top' }, glyph('file'), h('span', {}, 'customers.xlsx'), h('span', { class: 'preview-tag' }, glyph('check'), 'Cleaned')),
    h('div', { class: 'preview-sheet' },
      h('div', { class: 'preview-row head' }, ['Name', 'Phone', 'City'].map(name => h('span', { class: 'cell' }, name))),
      ROWS.map((row, line) => h('div', { class: `preview-row${line === 2 ? ' repeat' : ''}` }, row.map((pair, column) => cell(pair, line * 3 + column)), line === 2 && h('span', { class: 'repeat-tag' }, 'Repeat removed')))),
    h('figcaption', { class: 'preview-foot' }, h('span', { class: 'fixes-word' }, 'Fixes'), h('span', { class: 'chip' }, glyph('names'), 'Names'), h('span', { class: 'chip' }, glyph('phones'), 'Phones'), h('span', { class: 'chip' }, glyph('emails'), 'Emails'), h('span', { class: 'chip' }, glyph('dates'), 'Dates'), h('span', { class: 'chip' }, glyph('duplicates'), 'Repeats')));
}

export function addScreen(app) {
  const { view } = app;
  const file = h('input', { type: 'file', hidden: true, accept: FILE_TYPES, onchange: event => { const [chosen] = event.target.files; event.target.value = ''; app.openFile(chosen); } });
  const trouble = h('p', { class: 'trouble', role: 'alert' });
  const body = h('div', { class: 'add-body' });
  const below = h('div', { class: 'add-foot' },
    h('p', { class: 'sample' }, 'Just looking? ', button('Try it with a sample list', app.openSample, { kind: 'text', key: 'sample' })));
  /** The whole screen is the place to drop a file. */
  const drop = h('section', { class: 'add drop', 'aria-label': 'Add your list' }, h('span', { class: 'wash', 'aria-hidden': 'true' }),
    h('div', { class: 'add-grid' }, body, preview()), file);

  const CONTENTS = {
    choosing: () => [
      h('div', { class: 'drop-card' },
        h('span', { class: 'drop-art', 'aria-hidden': 'true' }, glyph('file')),
        h('div', { class: 'drop-words' }, h('p', { class: 'drop-hint' }, 'Drop your spreadsheet here'), h('p', { class: 'fine' }, 'Excel (.xlsx) or .csv')),
        withGlyph(button('Choose a file', () => file.click(), { kind: 'primary large', key: 'choose' }), 'file')),
      withGlyph(button('Paste from a spreadsheet', () => app.set({ pasting: true, problem: '' }, 'pasted'), { kind: 'secondary', key: 'paste' }), 'paste')
    ],
    pasting() {
      const pasted = h('textarea', { key: 'pasted', rows: 6, spellcheck: 'false', 'aria-label': 'Your rows', placeholder: 'Paste your rows here, with the row of column names on top' });
      // A paste is the whole answer, so there is no need to press anything after it.
      pasted.addEventListener('paste', event => { event.preventDefault(); app.openText(event.clipboardData.getData('text/plain')); });
      return [h('div', { class: 'drop-card pasting' }, h('p', { class: 'drop-hint' }, 'Copy the rows in your spreadsheet, then paste them here.'), pasted,
        h('div', { class: 'buttons' }, button('Clean these rows', () => (pasted.value.trim() ? app.openText(pasted.value) : app.set({ problem: 'Paste your rows into the box first.' }, 'pasted')), { kind: 'primary', key: 'use-pasted' }), button('Choose a file instead', () => app.set({ pasting: false, problem: '' }, 'choose'), { kind: 'text', key: 'stop-pasting' })))];
    },
    reading: () => [h('div', { class: 'drop-card reading' }, h('p', { class: 'drop-hint', role: 'status' }, paper('marking'), 'Reading your list…'), h('p', { class: 'fine' }, 'Big lists take a few seconds.'))]
  };
  let showing = '';
  let inside = null;

  function change(next) {
    if (next !== showing) {
      const old = inside;
      inside = h('div', { class: 'inside' }, CONTENTS[next]());
      if (old) leave(old, {}, { duration: 120 });
      below.before(inside);
      if (old) appear(inside, { delay: 70 });
      showing = next;
      // While pasting, the picture beside the words is only in the way.
      drop.classList.toggle('pasting', next === 'pasting');
    }
    if (trouble.textContent !== view.problem) trouble.textContent = view.problem;
    if (!view.problem) { trouble.remove(); return; }
    // A problem with the pasted rows is said right under the box they go in.
    const box = inside.querySelector('textarea');
    if (box ? trouble.previousElementSibling !== box : trouble.nextElementSibling !== inside) {
      if (box) box.after(trouble); else body.insertBefore(trouble, inside);
      appear(trouble);
    }
  }
  function update({ arriving = false } = {}) {
    const next = view.busy ? 'reading' : view.pasting ? 'pasting' : 'choosing';
    if (view.busy) drop.setAttribute('aria-busy', 'true'); else drop.removeAttribute('aria-busy');
    if (arriving) change(next);
    else glide(next === showing ? [inside] : [], () => change(next));
  }
  body.append(
    h('div', { class: 'eyebrow' }, glyph('lock'), 'Free · Private · No sign-up'),
    h('h1', { tabindex: -1 }, 'Clean up a messy ', h('span', { class: 'marked' }, 'customer list')),
    h('p', { class: 'lead' }, 'Fixes names, phone numbers, emails, and dates, removes repeats, and asks you about anything it isn’t sure of.'), below);
  return { root: drop, update };
}
