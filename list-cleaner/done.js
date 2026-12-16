/** Step 3: download the clean list. */
import { h, button, download, plural } from '../app-kit/ui.js';
import { BYTE_ORDER_MARK, FORMATS, changeLog, guardedValues, uniqueNames, writeTable } from './engine.js';
import { WORKBOOK_TYPE, typedRows, writeWorkbook } from './workbook.js';
import { describeDecisions, describeFixes, describeGuarded } from './summary.js';

export function doneScreen(app) {
  const { session, view } = app;
  const { list, result } = session;
  const { columns } = list.source;
  const base = list.name.replace(/\.[^.]+$/, '').replace(/[^\p{L}\p{N}_-]+/gu, '-').toLowerCase();
  const finish = (name, data, type, extra = '') => {
    download(name, data, type);
    app.set({ saved: `Saved as ${name}. Look in your Downloads folder. ${extra}`.trim(), problem: '' });
  };
  async function saveWorkbook() {
    try {
      finish(`${base}-clean.xlsx`, await writeWorkbook(uniqueNames(columns), typedRows(session)), WORKBOOK_TYPE);
      session.markSaved(list);
    } catch (error) { app.set({ problem: error.message }); }
  }
  function saveCsv() {
    finish(`${base}-clean.csv`, BYTE_ORDER_MARK + writeTable(result.rows, columns.map((name, index) => ({ name, index }))), FORMATS.csv.type, describeGuarded(guardedValues(result.rows)));
    session.markSaved(list);
  }
  async function saveLog() {
    const log = changeLog(session);
    finish(`${base}-changes.xlsx`, await writeWorkbook(log.columns, log.rows.map(row => row.map(text => ({ text }))), 'Changes'), WORKBOOK_TYPE);
  }
  const changes = [...describeFixes(session).filter(fix => fix.on).map(fix => fix.text), ...describeDecisions(session, app.open(true).length)];
  return h('div', { class: 'page' },
    app.stepHead(3),
    h('h1', { tabindex: -1 }, `Your list is ready: ${plural(result.rows.length, 'clean row')}`),
    h('div', { class: 'get' },
      button('Download', saveWorkbook, { kind: 'primary large', icon: 'download', key: 'download' }),
      view.problem && h('p', { class: 'trouble', role: 'alert' }, view.problem),
      h('p', { role: 'status' }, view.saved || 'It’s an Excel file.'),
      button('Download as CSV', saveCsv, { kind: 'text', key: 'download-csv' })),
    changes.length > 0 && [h('h2', {}, 'What we fixed'), h('ul', { class: 'changes' }, changes.map(text => h('li', {}, text)))],
    h('div', { class: 'links' },
      button('See the whole list', () => app.go('whole'), { kind: 'text', key: 'whole' }),
      button('Save a list of every change', saveLog, { kind: 'text', key: 'save-log' }),
      button('Start over', () => app.leave(() => app.go('add')), { kind: 'text', key: 'start-over' })),
    view.saved && h('p', { class: 'custom' }, 'Have a bigger mess than this? ', h('a', { href: '../?interest=software#contact' }, 'I build custom tools.')));
}
