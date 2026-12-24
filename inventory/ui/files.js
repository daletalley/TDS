/** Lists and backups going in and out. */
import { button, dialogHeader, download, h, openDialog, plural } from '../../app-kit/ui.js';
import * as stock from '../domain.js';
import { change } from './changes.js';
import { store } from './session.js';
import { confirmChange, focusFirstField } from './forms.js';
import { demoWorkspace, hasOwnParts, hasSample, withoutSample } from '../demo.js';

const today = () => new Date().toLocaleDateString('en-CA');

// The mark at the start tells Excel the file is UTF-8, so names like “Café” or “🔧 Wrench” open as typed.
export const exportParts = () => download(`parts-${today()}.csv`, `\uFEFF${stock.exportItems(store.data.items, store.data)}`, 'text/csv', 'List saved.');
export const saveBackup = () => download(`inventory-backup-${today()}.json`, JSON.stringify(store.data), 'application/json', 'Backup saved.');

/** A dialog that reads one file. `read` returns what was found: a summary to show, and the change to make. */
function fileDialog({ title, help, accept, submit, read }) {
  let found = null;
  let problem = '';
  let loading = false;
  // A double tap on Load loads once.
  const load = () => {
    if (loading) return;
    loading = true;
    change(found.update, found.message, { onSaved: dialog.close }).catch(() => false).finally(() => { loading = false; });
  };
  const dialog = openDialog({
    label: title,
    build: ({ close, refresh }) => [
      dialogHeader(title, null, close),
      h('div', { class: 'dialog-body' },
        h('label', { class: 'field' }, h('span', {}, 'File'), h('input', { type: 'file', accept, key: 'file', keep: 'file', onchange: async event => {
          const [file] = event.target.files;
          if (!file) return;
          found = null;
          problem = '';
          try { found = read(await file.text()); } catch (error) { problem = error.message; }
          refresh();
        } })),
        h('p', { class: 'quiet' }, help),
        problem && h('p', { class: 'notice', role: 'alert' }, problem),
        found && h('div', { role: 'status' }, h('strong', {}, found.summary), found.notes?.length > 0 && h('ul', { class: 'quiet' }, found.notes.map(text => h('li', {}, text))))),
      h('footer', { class: 'dialog-foot' }, button('Cancel', close), button(submit, load, { kind: 'primary', disabled: !found?.update, key: 'confirm-file' }))
    ]
  });
  focusFirstField(dialog);
}

export const importDialog = () => fileDialog({
  title: 'Load a list', accept: '.csv,.tsv,.txt,text/csv,text/plain,text/tab-separated-values', submit: 'Load',
  help: 'A CSV file from a spreadsheet, with a “name” column. It can also have sku (part number), quantity, minimum (order more when down to this), supplier, location, unit, and cost. Parts you already have are matched by part number, or by name, and updated.',
  read: text => {
    const found = stock.importItems(store.data, text);
    const { added, updated, unchanged, skipped } = found;
    const counts = [added && `${plural(added, 'new part')}`, updated && `${updated} updated`, unchanged && `${unchanged} already up to date`].filter(Boolean);
    return {
      summary: added + updated ? `${counts.join(', ')}.` : unchanged ? `Nothing to change. ${plural(unchanged, 'part')} already up to date.` : skipped.length ? 'Nothing here can be loaded.' : 'This file has no parts in it.',
      message: `List loaded. ${counts.slice(0, 2).join(', ')}.`,
      notes: skipped.length ? [`${plural(skipped.length, 'row')} will be skipped:`, ...skipped.slice(0, 5), skipped.length > 5 && `and ${plural(skipped.length - 5, 'more row')}.`].filter(Boolean) : [],
      // Loading uses the list already worked out, unless something changed since the file was read.
      update: added + updated > 0 && (workspace => (workspace === found.base ? found.workspace : stock.importItems(workspace, text).workspace))
    };
  }
});

export const restoreDialog = () => fileDialog({
  title: 'Load a backup', accept: '.json,application/json', submit: 'Load',
  help: 'This replaces everything here with what is in the backup. You can undo it.',
  read: text => {
    let saved;
    try { saved = JSON.parse(text); } catch { saved = null; }
    // Every part in a real backup has a name; anything else would replace the shop with junk.
    const parts = Array.isArray(saved?.items) && saved.items.every(item => item && typeof item === 'object' && typeof item.name === 'string' && item.name.trim());
    if (!parts) throw new Error('This is not an Inventory backup. Choose the one you saved here. Its name starts with “inventory-backup”.');
    const workspace = stock.restoreWorkspace(saved);
    return { summary: plural(workspace.items.length, 'part'), message: 'Backup loaded.', update: () => workspace };
  }
});

const UNDO_NOTE = 'You can undo it until you close this page.';

// With none of their own, the empty list offers the samples back, so it is never a one-way door.
export const startOwn = () => confirmChange({
  title: 'Start with your own parts?', danger: true, submit: 'Take the samples away',
  detail: `This takes the sample parts away. Anything you added stays. ${hasOwnParts(store.data) ? UNDO_NOTE : 'You can bring them back any time.'}`,
  run: () => change(withoutSample, 'Sample parts taken away.')
});
/** Straight back to the sample shop from an empty list. Nothing is lost, and Undo is offered. */
export const showSamples = () => change(demoWorkspace, 'Sample parts are back.');
export const clearAll = () => confirmChange({
  title: 'Clear everything?', danger: true, submit: 'Clear everything', detail: `This removes every part, order, and shelf you have here. ${UNDO_NOTE}`,
  run: () => change(stock.emptyWorkspace, 'Everything cleared.')
});
export const resetSample = () => {
  const again = hasSample(store.data);
  confirmChange({
    title: again ? 'Start the sample over?' : 'Put the sample parts back?', submit: again ? 'Start over' : 'Put them back',
    detail: `${again ? 'Every count and order' : 'The list'} goes back to the sample shop as it was at the start. ${UNDO_NOTE}`,
    run: () => change(demoWorkspace, again ? 'Sample started over.' : 'Sample parts are back.')
  });
};
