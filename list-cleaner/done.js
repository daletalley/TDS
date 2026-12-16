/** Step 3: download the clean list. */
import { h, button, download } from '../app-kit/ui.js';
import { BYTE_ORDER_MARK, FORMATS, changeLog, guardedValues, uniqueNames, writeTable } from './engine.js';
import { WORKBOOK_TYPE, typedRows, writeWorkbook } from './workbook.js';
import { appear, followNumber, glide, handOver, play, roll, stroke, tally } from './motion.js';
import { describeDecisions, describeFixes, describeGuarded } from './summary.js';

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
  async function saveLog() {
    const log = changeLog(session);
    finish(every, `${base()}-changes.xlsx`, await writeWorkbook(log.columns, log.rows.map(row => row.map(text => ({ text }))), 'Changes'), WORKBOOK_TYPE);
  }
  const get = button('Download', saveWorkbook, { kind: 'primary large', icon: 'download', key: 'download' });
  const csv = button('Download as CSV', saveCsv, { kind: 'text', key: 'download-csv' });
  const every = button('Save a list of every change', saveLog, { kind: 'text', key: 'save-log' });
  const links = h('div', { class: 'links' }, button('See the whole list', () => app.go('whole'), { kind: 'text', key: 'whole' }), every, button('Start over', () => app.leave(() => app.go('add')), { kind: 'text', key: 'start-over' }));
  const root = h('div', { class: 'page' }, app.stepHead(3), title, h('div', { class: 'get' }, get, status, csv), heading, changes, links);

  function drawTitle(clean) {
    const number = tally(clean);
    followNumber(title.querySelector('.words'), () => {
      const words = h('span', { class: 'words' }, clean === 1 ? 'clean row' : 'clean rows');
      title.replaceChildren('Your list is ready: ', number, ' ', words);
      return words;
    });
    if (view.shown.clean === undefined) roll(number, 0, { turns: 1, duration: 480, delay: 60 }); else roll(number, view.shown.clean);
  }
  function drawChanges() {
    const made = [...describeFixes(session).filter(fix => fix.on).map(fix => fix.text), ...describeDecisions(session, app.open(true).length)];
    // A list that needed nothing has no heading over an empty list.
    heading.hidden = changes.hidden = !made.length;
    if (made.join('\n') === [...changes.children].map(line => line.textContent).join('\n')) return;
    changes.replaceChildren(...made.map(text => h('li', {}, text)));
    // Each green square lands just before its check.
    if (view.shown.clean === undefined) [...changes.children].forEach((line, turn) => play(line, { transform: ['scale(0)', 'scale(1.15)', 'none'] }, { pseudoElement: '::before', duration: 320, delay: 120 + Math.min(turn, 6) * 50 }));
  }
  function change() {
    const clean = session.result.rows.length;
    if (view.problem) { trouble.textContent = view.problem; if (!trouble.isConnected) { get.after(trouble); appear(trouble); } } else trouble.remove();
    const words = view.saved || 'It’s an Excel file.';
    if (said.textContent !== words) said.textContent = words;
    if (view.saved && !offer.isConnected) { links.after(offer); appear(offer, { duration: 500, delay: 500 }); }
    drawChanges();
    if (clean !== view.shown.clean || !title.hasChildNodes()) drawTitle(clean);
    view.shown.clean = clean;
  }
  return { root, update: ({ arriving = false } = {}) => (arriving ? change() : glide([status, csv, heading, changes, links], change)) };
}
