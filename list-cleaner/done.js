/** Step 3: download the clean list. */
import { h, button, download } from '../app-kit/ui.js';
import { BYTE_ORDER_MARK, FORMATS, changeLog, guardedValues, uniqueNames, writeTable } from './engine.js';
import { WORKBOOK_TYPE, typedRows, writeWorkbook } from './workbook.js';
import { appear, followNumber, glide, handOver, play, roll, stroke, tally } from './motion.js';
import { describeDecisions, describeFixes, describeGuarded, describeLater, describeRows, rowCounts } from './summary.js';
import { glyph, withGlyph } from './art.js';

export function doneScreen(app) {
  const { session, view } = app;
  const title = h('h1', { class: 'result', tabindex: -1 });
  const said = h('span', { class: 'stroke' });
  const status = h('p', { role: 'status' }, said);
  const trouble = h('p', { class: 'trouble', role: 'alert' });
  const heading = h('h2', {}, 'What we fixed');
  const changes = h('ul', { class: 'changes' });
  const offer = h('p', { class: 'custom' }, 'Have a bigger mess than this? ', h('a', { href: '../?interest=software#contact' }, 'I build custom tools.'));

  const base = () => session.list.name.replace(/\.[^.]+$/, '').replace(/[^\p{L}\p{N}_-]+/gu, '-').toLowerCase();
  const finish = (pressed, name, data, type, extra = '') => {
    download(name, data, type);
    app.set({ saved: `Saved as ${name}. Look in your Downloads folder. ${extra}`.trim(), problem: '' });
    handOver(pressed);
    stroke(said);
  };
  async function saveWorkbook() {
    const { list } = session;
    try {
      finish(get, `${base()}-clean.xlsx`, await writeWorkbook(uniqueNames(list.source.columns), typedRows(session)), WORKBOOK_TYPE);
      session.markSaved(list);
    } catch (error) { app.set({ problem: error.message }); }
  }
  function saveCsv() {
    const { list, result } = session;
    finish(csv, `${base()}-clean.csv`, BYTE_ORDER_MARK + writeTable(result.rows, list.source.columns.map((name, index) => ({ name, index }))), FORMATS.csv.type, describeGuarded(guardedValues(result.rows)));
    session.markSaved(list);
  }
  /** The list of changes is saved from far below the main buttons, so it says so right where it was pressed. */
  const logSaved = h('p', { class: 'log-saved', role: 'status' });
  async function saveLog() {
    const log = changeLog(session);
    const name = `${base()}-changes.xlsx`;
    try {
      download(name, await writeWorkbook(log.columns, log.rows.map(row => row.map(text => ({ text }))), 'Changes'), WORKBOOK_TYPE);
      logSaved.replaceChildren(glyph('check'), `Saved as ${name}. Look in your Downloads folder.`);
      if (!logSaved.isConnected) { links.after(logSaved); appear(logSaved); }
      logSaved.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      handOver(every);
    } catch (error) { app.set({ problem: error.message }); }
  }
  const get = button('Download Excel file', saveWorkbook, { kind: 'primary large', icon: 'download', key: 'download' });
  const csv = button('Download as CSV', saveCsv, { kind: 'secondary', key: 'download-csv' });
  const every = withGlyph(button('Save a list of every change', saveLog, { kind: 'text', key: 'save-log' }), 'log');
  const links = h('div', { class: 'links' }, withGlyph(button('See the whole list', () => app.go('whole'), { kind: 'text', key: 'whole' }), 'table'), every, withGlyph(button('Start over', () => app.leave(() => app.go('add')), { kind: 'text', key: 'start-over' }), 'restart'));
  const badge = h('div', { class: 'done-badge', 'aria-hidden': 'true' }, glyph('check'));
  const summary = h('section', { class: 'summary', 'aria-label': 'What we fixed' }, heading, changes);
  const root = h('div', { class: 'page done-page' }, app.stepHead(3), badge, title, h('div', { class: 'get' }, h('div', { class: 'get-buttons' }, get, csv), status), summary, links);

  function drawTitle(clean, left) {
    const number = tally(clean);
    followNumber(title.querySelector('.words'), () => {
      const words = h('span', { class: 'words' }, clean === 1 ? 'clean row' : 'clean rows');
      // Rows that still hold a value kept as typed are counted on their own, never as clean, in the words the summary uses.
      title.replaceChildren('Your list is ready: ', number, ' ', words, left ? h('span', { class: 'left-rows' }, ` and ${left.toLocaleString()} left as you chose`) : '');
      return words;
    });
    if (view.shown.clean === undefined) roll(number, 0, { turns: 1, duration: 480, delay: 60 }); else roll(number, view.shown.clean);
  }
  function drawChanges() {
    const made = [describeRows(session), ...describeFixes(session).filter(fix => fix.on).map(fix => fix.text), ...describeLater(session), ...describeDecisions(session, app.open(true).length)].filter(Boolean);
    // A list that needed nothing has no heading over an empty list.
    heading.hidden = changes.hidden = summary.hidden = !made.length;
    if (made.join('\n') === [...changes.children].map(line => line.textContent).join('\n')) return;
    changes.replaceChildren(...made.map(text => h('li', {}, glyph('check'), h('span', {}, text))));
    // Each check lands one after another, after the badge.
    if (view.shown.clean === undefined) [...changes.children].forEach((line, turn) => play(line.firstChild, { transform: ['scale(0)', 'scale(1.15)', 'none'] }, { duration: 360, delay: 380 + Math.min(turn, 6) * 60 }));
  }
  function change() {
    const { clean, left } = rowCounts(session.result);
    if (view.problem) { trouble.textContent = view.problem; if (!trouble.isConnected) { status.after(trouble); appear(trouble); } } else trouble.remove();
    root.classList.toggle('saved', Boolean(view.saved));
    const words = view.saved || 'The Excel file opens in Excel, Numbers and Google Sheets. CSV is plain text, for programs that ask for it.';
    if (said.textContent !== words) said.textContent = words;
    if (view.saved && !offer.isConnected) { (logSaved.isConnected ? logSaved : links).after(offer); appear(offer, { duration: 500, delay: 500 }); }
    drawChanges();
    if (clean !== view.shown.clean || left !== view.shown.left || !title.hasChildNodes()) drawTitle(clean, left);
    view.shown.clean = clean;
    view.shown.left = left;
  }
  return { root, update: ({ arriving = false } = {}) => (arriving ? change() : glide([status, summary, links], change)) };
}
