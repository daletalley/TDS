/** The whole list as a table, before and after. Click a cell to change it. */
import { h, button, render, toast } from '../app-kit/ui.js';
import { rowNumber } from './engine.js';
import { createGrid } from './grid.js';
import { withEdits } from './session.js';
import { highlightCells, wipeTable } from './motion.js';
import { countFixes, describeFixes } from './summary.js';
import { withGlyph } from './art.js';

/** Fingers tap and mice click, so the help says whichever this screen is for. */
const coarse = matchMedia('(pointer: coarse)');

/** How many characters wide a column needs to be, going by its longest ordinary values. */
function columnWidths({ source }, result) {
  const sample = [...source.rows.slice(0, 400), ...result.rows.slice(0, 400).map(row => row.cells)];
  return source.columns.map((name, column) => Math.max(name.length + 1, ...sample.map(row => row[column].length)));
}

export function createWholeList(app, only = null) {
  const { session } = app;
  let showing = only === 'duplicates' ? 'removed' : 'after';
  /** The fix whose changes are the only ones shown, from pressing it on the screen before. */
  let filter = only === 'duplicates' ? null : only;
  const isFiltered = row => session.list.first.all[row].steps.some(steps => steps.some(([name]) => name === filter));
  const number = row => rowNumber(session.list.source, row);
  const note = h('p', { class: 'whole-note', role: 'status' });
  const choices = ['before', 'after'].map(name => button(name === 'before' ? 'Before' : 'After', () => showAs(name), { key: name }));
  // The same link brings the clean list back, so there is always a way out of the removed rows.
  const removed = button('Show removed rows', () => showAs(showing === 'removed' ? 'after' : 'removed'), { kind: 'text', key: 'removed' });
  // Whether the first row holds the column names is a setting, so it is a switch that says which way it is.
  const headerSwitch = h('input', { type: 'checkbox', role: 'switch', class: 'switch', key: 'header', onchange: () => { session.readAgain({ header: headerSwitch.checked }); toast('We read your list again from the start.', { label: 'Undo', run: session.undo }); } });
  const header = h('label', { class: 'header-switch' }, h('span', {}, 'First row is column names'), headerSwitch);
  const undo = withGlyph(button('Undo', () => { if (!session.undo()) toast('There’s nothing to undo yet.'); }, { kind: 'text', key: 'undo', 'aria-label': 'Undo last change' }), 'undo');
  const bar = h('div', { class: 'whole-bar' },
    h('div', { class: 'choice', role: 'group', 'aria-label': 'Show your list' }, choices),
    h('div', { class: 'whole-actions' }, undo, removed), header);
  const grid = createGrid({
    label: 'Your list',
    canEdit: () => showing === 'after',
    describeRow: row => ({ number: String(number(row)), label: `Row ${number(row)}`, gone: showing === 'removed' }),
    read(row, column) {
      const { list, result } = session;
      const original = list.source.rows[row][column];
      if (showing === 'before') return { value: original, was: null, kind: '', note: '' };
      const { cells, problems, steps } = result.all[row];
      const changed = cells.map((cell, index) => cell !== list.source.rows[row][index] && (!filter || steps[index].some(([name]) => name === filter)));
      const problem = showing === 'after' && !filter && problems[column];
      return { value: cells[column], was: changed[column] ? original : null, kind: problem ? 'problem' : changed[column] ? 'changed' : '', note: problem ? problem.text : '' };
    },
    onSelect: drawNote,
    onCommit(row, column, value) {
      if (value !== session.result.all[row].cells[column]) session.change(withEdits(session.list, session.result, [{ row, column, value }]));
    }
  });

  function drawNote() {
    const row = showing === 'removed' && session.result.all[grid.active.row];
    if (row?.reason) return render(note, `Row ${number(row.index)} was ${row.reason === 'merged' ? 'combined with' : 'an exact copy of'} row ${number(row.into)}. `, button('Keep this row', () => keep(row.index), { kind: 'text', key: 'keep-row' }));
    if (showing === 'removed') return render(note, 'No rows were removed.');
    if (filter) return render(note, `Only rows where ${describeFixes(session).find(({ name }) => name === filter)?.text.replace(/^[\d,]+ /, '') ?? 'something changed'}. `, button('Show all rows', () => { filter = null; update(); }, { kind: 'text', key: 'show-all' }));
    const { list, result } = session;
    const changed = countFixes(result) > 0 || list.edits.size > 0;
    return render(note, showing === 'before' ? 'This is your list as it came in.' : [
      changed ? [h('span', { class: 'key changed' }, 'Green'), ' was changed. '] : 'Nothing needed changing. ',
      result.problems > 0 && [h('span', { class: 'key problem' }, 'Pink'), ' may be wrong. '],
      `${coarse.matches ? 'Tap' : 'Click'} a cell to change it.`].flat(2).filter(Boolean));
  }
  function keep(row) {
    const merged = new Map(session.list.merged);
    merged.delete(row);
    session.change({ merged, kept: new Set(session.list.kept).add(row) });
    toast(`Row ${number(row)} is back in your list.`);
  }
  function showAs(name) {
    if (name === showing) return;
    wipeTable(grid.root, name === 'before' || (name === 'after' && showing === 'removed') ? -1 : 1);
    if (name === 'removed') filter = null;
    showing = name;
    update({ lively: false });
  }

  /** On a phone, the column the fix changed can be off to the side, so the table starts scrolled to it. */
  function showFilteredColumn(rows) {
    const steps = session.list.first.all[rows[0]]?.steps ?? [];
    const column = steps.findIndex(cell => cell.some(([name]) => name === filter));
    const name = grid.root.querySelectorAll('.sheet-name')[column];
    const sheet = grid.root.querySelector('.sheet');
    if (column < 1 || !name || !sheet) return;
    requestAnimationFrame(() => {
      const pinned = sheet.classList.contains('pinned') ? sheet.querySelector('.sheet-name').offsetWidth : 0;
      const start = name.offsetLeft - pinned - sheet.querySelector('.sheet-corner').offsetWidth;
      if (name.offsetLeft + name.offsetWidth > sheet.scrollLeft + sheet.clientWidth) sheet.scrollLeft = Math.max(0, start);
    });
  }
  /** Rows and cells move to show what changed, except when the whole table is new. */
  function update({ arriving = false, lively = !arriving } = {}) {
    const { list, result } = session;
    // Keeping the last removed row leaves nothing to show here, so the clean list comes back.
    if (showing === 'removed' && !result.removed.length) showing = 'after';
    choices.forEach(choice => choice.setAttribute('aria-pressed', String(choice.dataset.key === showing)));
    removed.hidden = !result.removed.length;
    removed.setAttribute('aria-pressed', String(showing === 'removed'));
    removed.lastChild.textContent = showing === 'removed' ? 'Hide removed rows' : `Show removed rows (${result.removed.length.toLocaleString()})`;
    header.hidden = !list.source.choosable;
    headerSwitch.checked = list.source.header;
    // Nothing to take back until something has changed.
    undo.disabled = !session.canUndo;
    const widths = columnWidths(list, result);
    const rows = { before: () => list.source.rows.map((_, index) => index).filter(row => !filter || isFiltered(row)), after: () => result.rows.map(row => row.index).filter(row => !filter || isFiltered(row)), removed: () => result.removed.map(row => row.index) }[showing]();
    grid.show(list.source.columns.map((name, index) => ({ name, index, width: widths[index] })), rows, lively);
    if (arriving) highlightCells([...grid.root.querySelectorAll('.sheet-cell.changed')]);
    if (arriving && filter) showFilteredColumn(rows);
    drawNote();
  }
  const root = h('div', { class: 'whole' }, h('div', { class: 'whole-head' }, app.stepHead(app.from), h('h1', { tabindex: -1 }, 'Your whole list'), bar, note), grid.root);
  return { root, update };
}
