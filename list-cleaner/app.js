import { h, button, render, openDialog, dialogHeader, toast, download, copyText, icon, plural } from '../app-kit/ui.js';
import { FIXES, FORMATS, allFixes, readTable, cleanTable, writeTable } from './engine.js';
import { demoName, demoText } from './demo.js';

const ROW_LIMIT = 300;
const FILE_LIMIT = 20 * 1024 * 1024;
const main = document.querySelector('#main');
const state = { name: '', source: null, columns: [], fixes: allFixes(), edits: new Map(), show: 'all', format: 'csv' };
let result;

function load(text, name) {
  const source = readTable(text);
  Object.assign(state, { source, name, edits: new Map(), show: 'all', columns: source.columns.map((column, index) => ({ index, name: column, included: true })) });
  update();
}

async function openFile(file) {
  if (!file) return false;
  try {
    if (file.size > FILE_LIMIT) throw new Error('That file is over 20 MB. Split it up and try again.');
    load(await file.text(), file.name);
    toast(`${file.name} is open.`);
    return true;
  } catch (error) { toast(error.message); return false; }
}

/** Spreadsheet column letters: A to Z, then AA. */
const letter = index => (index >= 26 ? letter(Math.floor(index / 26) - 1) : '') + String.fromCharCode(65 + (index % 26));
const chosenColumns = () => state.columns.filter(column => column.included);

function update() {
  result = cleanTable(state.source, state.fixes, state.edits);
  const columns = chosenColumns();
  const views = {
    all: ['All rows', result.rows],
    changed: ['Changed', result.rows.filter(row => columns.some(({ index }) => row.changed[index]))],
    problems: ['Needs a look', result.rows.filter(row => columns.some(({ index }) => row.problems[index]))]
  };
  const rows = views[state.show][1];
  render(main,
    h('div', { class: 'page-head' },
      h('div', {}, h('h1', {}, state.name), h('p', { role: 'status' }, `${plural(state.source.rows.length, 'row')} in, ${result.rows.length.toLocaleString()} out · ${plural(result.changes, 'change')} made`)),
      h('div', { class: 'actions' },
        button('Open a file', openDialogForFile, { icon: 'upload', key: 'open' }),
        button('Columns', columnsDialog, { icon: 'columns', key: 'columns' }),
        button('Download', downloadDialog, { kind: 'primary', icon: 'download', key: 'download', disabled: !result.rows.length }))),
    h('div', { class: 'studio' },
      h('section', { class: 'card' }, h('header', { class: 'card-head' }, h('h2', {}, 'Fixes')),
        h('ul', { class: 'rows fixes' }, Object.entries(FIXES).map(([name, { label, detail }]) => h('li', {}, h('label', {},
          h('input', { type: 'checkbox', key: `fix-${name}`, checked: state.fixes[name], onchange: event => { state.fixes[name] = event.target.checked; update(); } }),
          h('span', {}, label), h('span', { class: 'count' }, state.fixes[name] ? result.counts[name].toLocaleString() : 'Off'),
          h('span', { class: 'small muted fix-detail' }, detail)))))),
      h('section', { class: 'card data', 'aria-label': 'Cleaned data' },
        h('header', { class: 'card-head' },
          h('div', { class: 'tabs', role: 'group', 'aria-label': 'Rows to show' }, Object.entries(views).map(([name, [label, list]]) => h('button', { type: 'button', key: `show-${name}`, 'aria-pressed': String(state.show === name), onclick: () => { state.show = name; update(); } }, `${label} ${list.length.toLocaleString()}`))),
          h('span', { class: 'small muted' }, 'Select any cell to edit it')),
        !columns.length ? h('div', { class: 'empty' }, h('h2', {}, 'No columns chosen'), button('Choose columns', columnsDialog, { key: 'choose-columns' }))
          : !rows.length ? h('div', { class: 'empty' }, icon('check'), h('h2', {}, state.show === 'problems' ? 'Nothing needs a look' : 'No changes needed'))
            : [h('div', { class: 'table-wrap' }, h('table', {},
              h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, h('span', { class: 'sr-only' }, 'Original row')), columns.map((column, position) => h('th', { scope: 'col' }, h('span', { class: 'letter', 'aria-hidden': 'true' }, letter(position)), column.name)))),
              h('tbody', {}, rows.slice(0, ROW_LIMIT).map(row => h('tr', {}, h('td', { class: 'line number' }, row.index + 2), columns.map(column => {
                const value = row.cells[column.index];
                const problem = row.problems[column.index];
                const original = state.source.rows[row.index][column.index];
                return h('td', {}, h('button', { type: 'button', key: `cell-${row.index}-${column.index}`, class: `cell ${problem ? 'problem' : row.changed[column.index] ? 'changed' : ''}`, title: problem || null, 'aria-label': `${column.name}: ${value || 'empty'}${problem ? `. ${problem}` : ''}`, onclick: () => cellDialog(row, column) }, !problem && row.changed[column.index] && original.trim() && h('del', {}, original), value || ' '));
              })))))),
            rows.length > ROW_LIMIT && h('p', { class: 'card-body small muted' }, `Showing the first ${ROW_LIMIT}. Your download includes all ${result.rows.length.toLocaleString()}.`)])));
}

function cellDialog(row, column) {
  const key = `${row.index}:${column.index}`;
  const original = state.source.rows[row.index][column.index];
  const problem = row.problems[column.index];
  const apply = (value, close) => { if (value === null) state.edits.delete(key); else state.edits.set(key, value); close(); update(); };
  openDialog({
    label: 'Edit cell',
    build: ({ close }) => [h('form', { onsubmit: event => { event.preventDefault(); apply(event.currentTarget.elements.value.value, close); } },
      dialogHeader(column.name, `Row ${row.index + 2}`, close),
      h('div', { class: 'dialog-body' },
        problem && h('p', { class: 'small' }, `${problem}. Fix it here, or leave it as it is.`),
        h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'In your file'), h('div', { class: 'was' }, original || 'Empty')),
        h('label', { class: 'field' }, h('span', {}, 'In the download'), h('input', { name: 'value', type: 'text', value: row.cells[column.index], autofocus: true }))),
      h('footer', { class: 'dialog-foot' }, state.edits.has(key) && button('Undo my edit', () => apply(null, close), { kind: 'quiet push' }), button('Cancel', close), h('button', { class: 'button primary', type: 'submit' }, 'Save')))]
  });
}

function openDialogForFile() {
  let problem = '';
  openDialog({
    label: 'Open a file',
    build: ({ close, refresh }) => [h('form', { onsubmit: event => {
      event.preventDefault();
      try { load(event.currentTarget.elements.pasted.value, 'Pasted data'); close(); } catch (error) { problem = error.message; refresh(); }
    } },
    dialogHeader('Open a file', 'CSV, TSV, JSON, or a Markdown table.', close),
    h('div', { class: 'dialog-body' },
      h('label', { class: 'field' }, h('span', {}, 'Choose a file'), h('input', { type: 'file', key: 'file', accept: '.csv,.tsv,.txt,.json,.md,text/*,application/json', onchange: async event => { if (await openFile(event.target.files[0])) close(); } })),
      h('label', { class: 'field' }, h('span', {}, 'Or paste rows from a spreadsheet'), h('textarea', { name: 'pasted', key: 'pasted', rows: 7, 'aria-invalid': problem && 'true' }), problem && h('small', { role: 'alert' }, problem))),
    h('footer', { class: 'dialog-foot' }, button('Use the sample', () => { load(demoText, demoName); close(); }, { kind: 'quiet push' }), button('Cancel', close), h('button', { class: 'button primary', type: 'submit' }, 'Clean rows')))]
  });
}

function columnsDialog() {
  openDialog({
    label: 'Columns',
    className: 'drawer',
    build: ({ close, refresh }) => {
      const change = action => { action(); update(); refresh(); };
      const move = (from, to) => change(() => state.columns.splice(to, 0, ...state.columns.splice(from, 1)));
      return [
        dialogHeader('Columns', 'Choose, rename, and reorder what gets downloaded.', close),
        h('ul', { class: 'rows columns-list' }, state.columns.map((column, index) => h('li', {},
          h('input', { type: 'checkbox', key: `include-${column.index}`, 'aria-label': `Include ${column.name}`, checked: column.included, onchange: event => change(() => { column.included = event.target.checked; }) }),
          h('input', { type: 'text', key: `name-${column.index}`, 'aria-label': `Name for ${state.source.columns[column.index]}`, value: column.name, onchange: event => change(() => { column.name = event.target.value.trim() || state.source.columns[column.index]; }) }),
          button('', () => move(index, index - 1), { kind: 'quiet square', icon: 'up', disabled: index === 0, key: `up-${column.index}`, 'aria-label': `Move ${column.name} up` }),
          button('', () => move(index, index + 1), { kind: 'quiet square', icon: 'down', disabled: index === state.columns.length - 1, key: `down-${column.index}`, 'aria-label': `Move ${column.name} down` })))),
        h('footer', { class: 'dialog-foot' }, button('Done', close, { kind: 'primary' }))
      ];
    }
  });
}

function downloadDialog() {
  const output = () => writeTable(result.rows, chosenColumns(), state.format);
  openDialog({
    label: 'Download',
    build: ({ close, refresh }) => [
      dialogHeader('Download', `${plural(result.rows.length, 'row')}, ${plural(chosenColumns().length, 'column')}`, close),
      h('div', { class: 'dialog-body' },
        result.problems > 0 && h('p', { class: 'small' }, `${plural(result.problems, 'cell still needs', 'cells still need')} a look. You can download anyway.`),
        h('fieldset', { class: 'formats' }, h('legend', { class: 'sr-only' }, 'Format'), Object.entries(FORMATS).map(([name, format]) => h('label', {}, h('input', { class: 'sr-only', type: 'radio', name: 'format', key: `format-${name}`, checked: state.format === name, onchange: () => { state.format = name; refresh(); } }), h('strong', {}, format.label), h('span', { class: 'small muted' }, format.detail))))),
      h('footer', { class: 'dialog-foot' }, button('Copy', () => copyText(output(), 'Copied.'), { key: 'copy', disabled: !chosenColumns().length }), button('Download', () => {
        const base = state.name.replace(/\.[^.]+$/, '').replace(/[^\w-]+/g, '-').toLowerCase();
        download(`${base}-clean.${state.format}`, output(), FORMATS[state.format].type);
        close();
      }, { kind: 'primary', icon: 'download', key: 'save', disabled: !chosenColumns().length }))
    ]
  });
}

// Drop a file anywhere on the page.
document.addEventListener('dragover', event => { if (event.dataTransfer?.types.includes('Files')) { event.preventDefault(); document.body.classList.add('drop'); } });
document.addEventListener('dragleave', event => { if (!event.relatedTarget) document.body.classList.remove('drop'); });
document.addEventListener('drop', event => {
  if (!event.dataTransfer?.files.length) return;
  event.preventDefault();
  document.body.classList.remove('drop');
  openFile(event.dataTransfer.files[0]);
});
document.querySelector('.skip').addEventListener('click', event => { event.preventDefault(); main.focus(); });

load(demoText, demoName);
