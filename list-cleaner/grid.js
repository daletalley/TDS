/**
 * A spreadsheet grid that only builds the rows on screen. It knows about position, focus and typing;
 * what each cell says comes from `read`, and what an edit means is up to `onCommit`.
 */
import { h } from '../app-kit/ui.js';
import { play, writeIn } from './motion.js';

const OVERSCAN = 6;
const PAD = 25;
/** Each row is one line tall, so a line break inside a cell is drawn as an arrow. The real value is never changed. */
const oneLine = text => text.replace(/\r?\n/g, ' ↵ ');
/** A text box that keeps line breaks, and only reports a value someone actually changed. */
function watchValue(box, value) {
  box.value = value;
  const shown = box.value;
  return () => (box.value === shown ? null : /\r\n/.test(value) ? box.value.replace(/\n/g, '\r\n') : box.value);
}
/** Alt+Enter adds a line, as it does in a spreadsheet. */
function addLine(event) {
  if (event.key !== 'Enter' || !event.altKey) return false;
  event.preventDefault();
  event.target.setRangeText('\n', event.target.selectionStart, event.target.selectionEnd, 'end');
  return true;
}

export function createGrid({ label, read, describeRow, canEdit, onSelect, onCommit }) {
  const head = h('div', { class: 'sheet-row sheet-head', role: 'row', 'aria-rowindex': 1 });
  const body = h('div', { class: 'sheet-body', role: 'rowgroup' });
  const probe = h('span', { class: 'sheet-probe', 'aria-hidden': 'true' }, '0'.repeat(20));
  const sheet = h('div', { class: 'sheet', role: 'grid', 'aria-label': label }, h('div', { role: 'rowgroup', class: 'sheet-top' }, head), body, probe);
  const root = h('div', { class: 'sheet-frame' }, sheet);
  const built = new Map();
  let columns = [];
  let rows = [];
  let rowHeight = 44;
  let headHeight = 34;
  let active = { row: 0, column: 0 };
  let editor = null;
  let edge = 0;
  let firstMovable = 0;
  /** While a change to the list is being shown: how far the table was scrolled before it. */
  let movingFrom = null;

  const place = row => rows.indexOf(row);
  const activeRow = () => built.get(active.row);
  const cellAt = column => activeRow()?.cells[column];

  // ---------- Drawing ----------

  function buildRow(row) {
    const number = h('div', { class: 'sheet-number', role: 'rowheader' });
    const cells = columns.map((column, position) => h('div', { class: 'sheet-cell', role: 'gridcell', 'aria-colindex': position + 2, tabindex: -1, 'data-column': position }, h('span', {})));
    const element = h('div', { class: 'sheet-row', role: 'row', 'data-row': row }, number, cells);
    return { element, number, cells, drawn: [] };
  }

  function drawCell(cell, drawn, next) {
    if (drawn && drawn.value === next.value && drawn.was === next.was && drawn.kind === next.kind) return;
    cell.className = `sheet-cell ${next.kind}`.trimEnd();
    cell.firstChild.textContent = oneLine(next.value);
    cell.setAttribute('aria-label', [next.value || 'Empty', next.was ? `was ${next.was}` : '', next.note].filter(Boolean).join(', '));
  }

  /** Rows that make room for another, or close up after one, slide there. */
  function slideRow(entry, top, scrolled, height) {
    const start = entry.top - movingFrom + scrolled;
    if (Math.abs(start - top) < height) play(entry.element, { transform: [`translateY(${start}px)`, `translateY(${top}px)`] });
  }

  function draw() {
    const height = sheet.clientHeight - headHeight;
    // After the list gets shorter the browser reports the old scroll position for a moment.
    const scrolled = Math.min(sheet.scrollTop, Math.max(0, rows.length * rowHeight - height));
    const first = Math.max(0, Math.floor(scrolled / rowHeight) - OVERSCAN);
    const last = Math.min(rows.length - 1, Math.ceil((scrolled + height) / rowHeight) + OVERSCAN);
    const wanted = new Map();
    for (let position = first; position <= last; position += 1) wanted.set(rows[position], position);
    // The focused row stays built while it is scrolled out of sight, so keyboard focus is never lost.
    if (!wanted.has(active.row)) { const position = place(active.row); if (position >= 0) wanted.set(active.row, position); }
    for (const [row, entry] of built) if (!wanted.has(row)) { entry.element.remove(); built.delete(row); }
    const fresh = new Set();
    const rewritten = [];
    for (const [row, position] of wanted) {
      let entry = built.get(row);
      if (!entry) { entry = buildRow(row); built.set(row, entry); fresh.add(row); if (movingFrom !== null) play(entry.element, { opacity: [0, 1] }, { delay: 80 }); }
      const top = position * rowHeight;
      if (entry.top !== top) { if (movingFrom !== null && !fresh.has(row)) slideRow(entry, top, scrolled, height); entry.top = top; entry.element.style.transform = `translateY(${top}px)`; entry.element.setAttribute('aria-rowindex', position + 2); }
      const about = describeRow(row);
      if (entry.number.textContent !== about.number) entry.number.textContent = about.number;
      entry.number.setAttribute('aria-label', about.label);
      entry.element.classList.toggle('gone', about.gone);
      columns.forEach((column, index) => {
        const next = read(row, column.index);
        if (movingFrom !== null && entry.drawn[index] && entry.drawn[index].value !== next.value) rewritten.push(entry.cells[index].firstChild);
        drawCell(entry.cells[index], entry.drawn[index], next);
        entry.drawn[index] = next;
      });
    }
    // New rows slot in by position, so the page reads in order. Existing ones stay put and keep focus.
    let next = null;
    for (const [row] of [...wanted].sort((a, b) => b[1] - a[1])) {
      const { element } = built.get(row);
      if (fresh.has(row)) body.insertBefore(element, next);
      next = element;
    }
    rewritten.slice(0, 80).forEach(text => writeIn(text));
    markActive();
  }

  function markActive() {
    body.querySelectorAll('.active').forEach(cell => { cell.classList.remove('active'); cell.tabIndex = -1; cell.removeAttribute('aria-selected'); });
    const cell = cellAt(active.column);
    if (!cell) return;
    cell.classList.add('active');
    cell.tabIndex = 0;
    cell.setAttribute('aria-selected', 'true');
  }

  function measure() {
    const size = probe.getBoundingClientRect();
    if (!size.width) return;
    const character = size.width / 20;
    rowHeight = Math.round(size.height);
    headHeight = head.offsetHeight;
    const widest = innerWidth < 640 ? 28 : 34;
    const widths = columns.map(column => Math.ceil(Math.min(widest, column.width) * character + PAD));
    const gutter = Math.ceil(character * rows.reduce((longest, row) => Math.max(longest, describeRow(row).number.length), 2) + 18);
    sheet.style.setProperty('--columns', `${gutter}px ${widths.map((width, index) => (index === widths.length - 1 ? `minmax(${width}px, 1fr)` : `${width}px`)).join(' ')}`);
    sheet.style.setProperty('--row', `${rowHeight}px`);
    body.style.height = `${rows.length * rowHeight}px`;
    body.style.minWidth = head.style.minWidth = `${gutter + widths.reduce((sum, width) => sum + width, 0)}px`;
    // On a narrow screen the first column stays put, as long as it leaves room to read the next one.
    const pinned = innerWidth < 640 && columns.length > 1 && gutter + widths[0] <= sheet.clientWidth * .52;
    sheet.classList.toggle('pinned', pinned);
    sheet.style.setProperty('--gutter', `${gutter}px`);
    edge = pinned ? gutter + widths[0] : gutter;
    firstMovable = Number(pinned);
    draw();
  }

  // ---------- Moving and typing ----------

  /** How far to scroll to bring a column up against the part that never moves. */
  const leftOf = cell => {
    const position = [...head.children].indexOf(cell);
    let left = 0;
    for (let index = 1 + firstMovable; index < position; index += 1) left += head.children[index].offsetWidth;
    return left;
  };

  function reveal() {
    const top = place(active.row) * rowHeight;
    const height = sheet.clientHeight - headHeight;
    if (top < sheet.scrollTop) sheet.scrollTop = top;
    else if (top + rowHeight > sheet.scrollTop + height) sheet.scrollTop = top + rowHeight - height;
    const cell = head.children[active.column + 1];
    if (!cell || active.column < firstMovable) return;
    const left = leftOf(cell);
    if (left < sheet.scrollLeft) sheet.scrollLeft = left;
    else if (left + edge + cell.offsetWidth > sheet.scrollLeft + sheet.clientWidth) sheet.scrollLeft = Math.min(left, left + edge + cell.offsetWidth - sheet.clientWidth);
  }

  function select(row, column) {
    if (!rows.length) return;
    active = { row: place(row) < 0 ? rows[0] : row, column: Math.max(0, Math.min(columns.length - 1, column)) };
    reveal();
    draw();
    cellAt(active.column)?.focus({ preventScroll: true });
    onSelect(active);
  }
  const move = (down, across) => select(rows[Math.max(0, Math.min(rows.length - 1, place(active.row) + down))], active.column + across);

  function edit(text) {
    const cell = cellAt(active.column);
    if (!cell || editor || !canEdit()) return;
    const { row } = active;
    const column = columns[active.column];
    const input = h('textarea', { class: 'sheet-editor', rows: 1, spellcheck: 'false', 'aria-label': `${column.name}, row ${describeRow(row).number}` });
    const changed = watchValue(input, read(row, column.index).value);
    if (text !== undefined) input.value = text;
    const finish = (save, down = 0, across = 0) => {
      if (editor !== input) return;
      editor = null;
      const value = changed();
      input.remove();
      const moved = save && value !== null && onCommit(row, column.index, value);
      if (save === 'stay' || moved) return;
      // An edit can take the row out of the current view. Then the grid has already moved on.
      if (active.row === row) move(down, across); else select(active.row, active.column);
    };
    input.addEventListener('keydown', event => {
      event.stopPropagation();
      if (addLine(event)) return;
      const go = { Enter: [true, event.shiftKey ? -1 : 1, 0], Tab: [true, 0, event.shiftKey ? -1 : 1], Escape: [false] }[event.key];
      if (!go || event.isComposing) return;
      event.preventDefault();
      finish(...go);
    });
    input.addEventListener('blur', () => finish('stay'));
    editor = input;
    cell.append(input);
    if (input.value.includes('\n')) input.classList.add('tall');
    input.focus({ preventScroll: true });
    if (text === undefined) input.select();
  }

  const page = () => Math.max(1, Math.floor((sheet.clientHeight - headHeight) / rowHeight) - 1);
  const KEYS = {
    ArrowUp: event => move(event.metaKey || event.ctrlKey ? -Infinity : -1, 0),
    ArrowDown: event => move(event.metaKey || event.ctrlKey ? Infinity : 1, 0),
    ArrowLeft: event => move(0, event.metaKey || event.ctrlKey ? -Infinity : -1),
    ArrowRight: event => move(0, event.metaKey || event.ctrlKey ? Infinity : 1),
    Home: event => move(event.metaKey || event.ctrlKey ? -Infinity : 0, -Infinity),
    End: event => move(event.metaKey || event.ctrlKey ? Infinity : 0, Infinity),
    PageUp: () => move(-page(), 0),
    PageDown: () => move(page(), 0),
    Enter: () => edit(),
    F2: () => edit(),
    Delete: () => canEdit() && onCommit(active.row, columns[active.column].index, ''),
    Backspace: () => canEdit() && onCommit(active.row, columns[active.column].index, '')
  };
  body.addEventListener('keydown', event => {
    const typing = event.key.length === 1 && !event.metaKey && !event.ctrlKey && !event.altKey;
    const run = KEYS[event.key] ?? (typing && (() => edit(event.key)));
    if (!run || editor) return;
    event.preventDefault();
    run(event);
  });
  const locate = event => {
    const cell = event.target.closest('.sheet-cell');
    return cell && !editor && [Number(cell.parentElement.dataset.row), Number(cell.dataset.column)];
  };
  // The chosen cell is only outlined once someone has used the table, not the moment it appears.
  const touched = () => sheet.classList.add('touched');
  sheet.addEventListener('pointerdown', touched);
  sheet.addEventListener('focusin', touched);
  body.addEventListener('click', event => { const found = locate(event); if (found) { select(...found); edit(); } });

  let queued = 0;
  const redraw = () => { queued ||= requestAnimationFrame(() => { queued = 0; draw(); }); };
  sheet.addEventListener('scroll', redraw, { passive: true });
  new ResizeObserver(measure).observe(probe);
  new ResizeObserver(redraw).observe(sheet);

  return {
    root,
    get active() { return active; },

    /** @param nextColumns [{ index, name, width }] with width in characters
     *  @param lively whether to show what changed since the last time */
    show(nextColumns, nextRows, lively) {
      const focused = body.contains(document.activeElement);
      const scrolled = sheet.scrollTop;
      const reshaped = nextColumns.length !== columns.length || nextColumns.some((column, index) => column.index !== columns[index].index);
      const position = Math.max(0, place(active.row));
      columns = nextColumns;
      rows = nextRows;
      if (reshaped) { built.forEach(entry => entry.element.remove()); built.clear(); }
      if (place(active.row) < 0) active.row = rows[Math.min(position, rows.length - 1)];
      active.column = Math.max(0, Math.min(columns.length - 1, active.column));
      sheet.setAttribute('aria-rowcount', rows.length + 1);
      sheet.setAttribute('aria-colcount', columns.length + 1);
      head.replaceChildren(h('div', { class: 'sheet-corner', role: 'columnheader' }, h('span', { class: 'sr-only' }, 'Row')),
        ...columns.map((column, index) => h('div', { class: 'sheet-name', role: 'columnheader', 'aria-colindex': index + 2, title: column.name }, column.name)));
      movingFrom = lively && !reshaped ? scrolled : null;
      measure();
      movingFrom = null;
      if (focused) cellAt(active.column)?.focus({ preventScroll: true });
    }
  };
}
