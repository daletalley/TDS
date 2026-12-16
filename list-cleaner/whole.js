/** The whole list as a table, before and after. Click a cell to change it. */
import { h, button, render, toast } from '../app-kit/ui.js';
import { rowNumber } from './engine.js';
import { createGrid } from './grid.js';
import { withEdits } from './session.js';
import { describeFixes } from './summary.js';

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
  const bar = h('div', { class: 'whole-bar' });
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
    return render(note, showing === 'before' ? 'This is your list as it came in.' : [h('span', { class: 'key changed' }, 'Green'), ' was changed. ', session.result.problems > 0 && [h('span', { class: 'key problem' }, 'Pink'), ' may be wrong. '], 'Click a cell to change it.'].flat());
  }
  function keep(row) {
    const merged = new Map(session.list.merged);
    merged.delete(row);
    session.change({ merged, kept: new Set(session.list.kept).add(row) });
    toast(`Row ${number(row)} is back in your list.`);
  }
  const showAs = name => () => { if (name === 'removed') filter = null; showing = name; update(); };

  function update() {
    const { list, result } = session;
    render(bar,
      h('div', { class: 'choice', role: 'group', 'aria-label': 'Show your list' }, ['before', 'after'].map(name => button(name === 'before' ? 'Before' : 'After', showAs(name), { key: name, 'aria-pressed': String(showing === name) }))),
      button('Undo', () => { if (!session.undo()) toast('There’s nothing to undo.'); }, { kind: 'text', key: 'undo' }),
      result.removed.length > 0 && button(`Show removed rows (${result.removed.length.toLocaleString()})`, showAs('removed'), { kind: 'text', key: 'removed' }),
      list.source.choosable && button(list.source.header ? 'My first row is a customer, not headings' : 'My first row is headings', () => { session.readAgain({ header: !list.source.header }); toast('We read your list again from the start.', { label: 'Undo', run: session.undo }); }, { kind: 'text', key: 'header' }));
    const widths = columnWidths(list, result);
    const rows = { before: () => list.source.rows.map((_, index) => index).filter(row => !filter || isFiltered(row)), after: () => result.rows.map(row => row.index).filter(row => !filter || isFiltered(row)), removed: () => result.removed.map(row => row.index) }[showing]();
    grid.show(list.source.columns.map((name, index) => ({ name, index, width: widths[index] })), rows);
    drawNote();
  }
  const root = h('div', { class: 'whole' }, h('div', { class: 'whole-head' }, app.stepHead(0), h('h1', { tabindex: -1 }, 'Your whole list'), bar, note), grid.root);
  return { root, update };
}
