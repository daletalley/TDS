/** The forms: add and edit tiles and spaces, bring back deleted things, and the list of keys. */
import { h, button, openDialog, dialogHeader, plural } from '../app-kit/ui.js';
import * as spaces from './domain.js';
import { world, worldLabel, WORLD_KEYS } from './palette.js';
import { MARK_NAMES, markLabel, drawingShapes, drawingFor } from './marks.js';
import { drawing } from './tile-views.js';
import { CITIES } from './cities.js';

const field = (label, control) => h('label', { class: 'field' }, h('span', {}, label), control);
const input = (name, props = {}) => h('input', { name, type: 'text', autocomplete: 'off', ...props });

/** A dialog around one form. `submit` throws a readable message when something is missing. `typing` opens a phone's keyboard too. */
function formDialog({ title, fields, submitLabel, submit, typing = false }) {
  // One save at a time: a double tap on Create space makes one space, not two.
  let busy = false;
  const dialog = openDialog({ label: title, build: ({ close }) => [h('form', { novalidate: true, onsubmit: async event => {
    event.preventDefault();
    if (busy) return;
    busy = true;
    const form = event.currentTarget;
    const note = dialog.element.querySelector('.form-problem');
    form.setAttribute('aria-busy', 'true');
    try { await submit(Object.fromEntries(new FormData(form)), close); }
    catch (error) { note.textContent = error.message; note.hidden = false; }
    finally { busy = false; form.removeAttribute('aria-busy'); }
  } },
  dialogHeader(title, null, close),
  h('div', { class: 'dialog-body' }, fields(), h('p', { class: 'form-problem notice', role: 'alert', hidden: true })),
  h('footer', { class: 'dialog-foot' }, button('Cancel', close), h('button', { class: 'button primary', type: 'submit' }, submitLabel)))] });
  const first = dialog.element.querySelector('.dialog-body input[type=text], .dialog-body textarea, .dialog-body select');
  if (typing || matchMedia('(pointer: fine)').matches) first?.focus();
  return dialog;
}

export function createDialogs({ getData, change, isDark, revealTile, addTile, addAddresses }) {
  /** Check a change against the current data before saving, so mistakes show in the form. */
  const commitForm = async (update, message, close) => { update(getData()); if (await change(update, message)) close(); };
  const radios = (name, options, selected) => h('div', { class: 'radios', role: 'radiogroup' }, options.map(({ value, label, face }) => h('label', { class: 'radio', title: label }, h('input', { type: 'radio', name, value, checked: value === selected, 'aria-label': label }), face)));
  const citySelect = zone => field('City', h('select', { name: 'zone' }, Object.entries(CITIES).map(([region, zones]) => h('optgroup', { label: region }, zones.map(value => h('option', { value, selected: value === zone }, spaces.cityOf(value)))))));

  /** Tile colors come from the space, so the choices show what it offers. */
  const colorField = (tile, folder) => h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Color'), radios('tint', world(spaces.colorOf(getData(), folder), isDark()).tiles.map(({ face }, tint) => ({ value: String(tint), label: `Color ${tint + 1}`, face: h('span', { class: 'swatch', style: { background: face } }) })), String(spaces.tintOf(tile, folder.links.findIndex(entry => entry.id === tile.id)))));
  const placeField = (list, entry) => { const place = list.findIndex(item => item.id === entry?.id); return place >= 0 && list.length > 1 && field('Position', h('select', { name: 'place' }, list.map((item, index) => h('option', { value: String(index), selected: index === place }, `${index + 1} of ${list.length}`)))); };
  /** What every kind of tile can change. */
  const looks = (tile, folder) => [colorField(tile, folder), placeField(folder.links, tile)];
  /** Save an edited tile, moving it only if its position was changed. */
  const saveTile = (tile, folder, { place, tint, ...patch }, message, close, edit = data => data) => commitForm(data => {
    const next = spaces.patchTile(edit(data), tile.id, { ...patch, tint: Number(tint) });
    return place === undefined || folder.links[place]?.id === tile.id ? next : spaces.placeTile(next, tile.id, folder.id, Number(place));
  }, message, close);

  const dialogs = {
    link(folder) {
      const dialog = formDialog({
        title: 'Add a link', typing: true, submitLabel: 'Add link',
        fields: () => [field('Web address', input('url', { inputmode: 'url', placeholder: 'example.com' })), field('Name (optional)', input('title', { maxlength: 120 }))],
        submit: async (form, close) => {
          if (!spaces.safeUrl(form.url)) throw new Error('Enter a full web address, like example.com.');
          const repeat = folder?.links.find(tile => tile.url === spaces.safeUrl(form.url));
          if (repeat) throw new Error(`That address is already saved in ${folder.name} as ${repeat.title}.`);
          if (await addTile({ url: form.url, title: form.title })) close();
        }
      });
      // A pasted list fits here too, which is the only place to paste on a phone.
      dialog.element.querySelector('[name=url]').addEventListener('paste', event => {
        const source = event.clipboardData.getData('text/plain').trim();
        if (spaces.safeUrl(source) || !spaces.readPaste(source)) return;
        event.preventDefault();
        dialog.close();
        addAddresses(spaces.readPaste(source));
      });
    },
    clock(folder, tile) {
      formDialog({
        title: tile ? 'Edit clock' : 'Add a clock', submitLabel: tile ? 'Save changes' : 'Add clock',
        fields: () => [citySelect(tile?.zone ?? 'Europe/London'), field('Name (optional)', input('title', { maxlength: 60, placeholder: `${spaces.cityOf(tile?.zone ?? 'Europe/London')} office`, value: tile?.title ?? '' })), tile && looks(tile, folder)],
        submit: async (form, close) => {
          if (tile) await saveTile(tile, folder, form, 'Clock saved.', close);
          else if (await addTile({ kind: 'clock', ...form })) close();
        }
      });
    },
    note(folder, tile) {
      formDialog({
        title: 'Edit note', submitLabel: 'Save changes',
        fields: () => [field('Note', h('textarea', { name: 'text', rows: 7, maxlength: spaces.NOTE_LIMIT, value: tile.text })), looks(tile, folder)],
        submit: (form, close) => saveTile(tile, folder, { ...form, text: form.text.replaceAll('\r\n', '\n') }, 'Note saved.', close)
      });
    },
    list(folder, tile) {
      formDialog({
        title: 'Edit checklist', submitLabel: 'Save changes',
        fields: () => [field('Name', input('title', { maxlength: 60, value: tile.title })), field('Items, one per line', h('textarea', { name: 'items', rows: 7, value: tile.items.map(item => item.text).join('\n') })), looks(tile, folder)],
        submit: (form, close) => {
          // Each line takes over the item it matches, so ticks stay where they were.
          const left = [...tile.items];
          const items = form.items.split('\n').map(line => { const at = left.findIndex(item => item.text === line.trim()); return at < 0 ? { text: line } : left.splice(at, 1)[0]; });
          return saveTile(tile, folder, { ...form, items }, 'Checklist saved.', close);
        }
      });
    },
    editLink(folder, tile) {
      const automatic = drawingFor({ ...tile, mark: undefined });
      formDialog({
        title: 'Edit link', submitLabel: 'Save changes',
        fields: () => [
          field('Web address', h('textarea', { name: 'url', class: 'address', rows: 1, inputmode: 'url', autocomplete: 'off', value: tile.url.replace(/^mailto:/, ''), onkeydown: event => { if (event.key === 'Enter' && !event.isComposing) { event.preventDefault(); event.target.form.requestSubmit(); } } })),
          field('Name', input('title', { maxlength: 120, value: tile.title })),
          field('Description (optional)', input('notes', { maxlength: 320, value: tile.notes })),
          looks(tile, folder),
          h('details', {}, h('summary', {}, 'Change picture'), radios('mark', [{ value: '', label: automatic ? `Automatic (${markLabel(automatic)})` : 'Automatic (pattern)', face: h('span', { class: 'auto' }, 'Automatic') }, ...MARK_NAMES.map(name => ({ value: name, label: markLabel(name), face: drawing(drawingShapes(name)) }))], tile.mark ?? ''))
        ],
        submit: ({ place, tint, ...form }, close) => saveTile(tile, folder, { place, tint }, `${form.title.trim() || tile.title} saved.`, close, data => spaces.saveLink(data, { ...form, folderId: folder.id }, tile.id))
      });
    },
    edit: (tile, folder) => ({ link: dialogs.editLink, note: dialogs.note, list: dialogs.list, clock: dialogs.clock })[spaces.kindOf(tile)](folder, tile),
    folder(folder) {
      const data = getData();
      const selected = folder ? spaces.colorOf(data, folder) : spaces.nextColor(data);
      formDialog({
        // Named after the menu row that opens it, so the words carry through.
        title: folder ? 'Rename or change color' : 'New space', typing: !folder, submitLabel: folder ? 'Save changes' : 'Create space',
        fields: () => [
          field('Name', input('name', { maxlength: 60, value: folder?.name ?? '', placeholder: 'e.g. Taxes' })),
          h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Color'), h('div', { class: 'worlds' }, radios('color', WORLD_KEYS.map(key => { const colors = world(key, isDark()); return { value: key, label: worldLabel(key), face: h('span', { class: 'world-chip', style: { background: colors.page } }, colors.tiles.slice(0, 4).map(tile => h('i', { style: { background: tile.face } }))) }; }), selected))),
          placeField(data.folders, folder)
        ],
        submit: (form, close) => commitForm(current => { const saved = spaces.saveFolder(current, form, folder?.id); return folder && form.place ? spaces.placeFolder(saved, folder.id, Number(form.place)) : saved; }, folder ? `${form.name.trim()} saved.` : `${form.name.trim()} created.`, close)
      });
    },
    deleted() {
      const when = at => new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(at).replace(/\s(?=[AP]M)/i, '\u00a0'); // A time never breaks from its AM or PM.
      openDialog({ label: 'Recently deleted', build: ({ close, refresh }) => {
        const entries = getData().deleted ?? [];
        // The samples go together, so a pile of them never hides something of your own.
        const isSample = entry => Boolean(entry.tile?.sample);
        const samples = entries.filter(isSample).length > 3 ? entries.filter(isSample) : [];
        const own = samples.length ? entries.filter(entry => !isSample(entry)) : entries;
        const row = entry => {
          const entryId = spaces.deletedId(entry);
          const name = entry.folder?.name ?? spaces.titleOf(entry.tile);
          return h('li', {}, h('div', {}, h('strong', { class: 'truncate' }, name), h('span', { class: 'muted' }, `${entry.folder ? (entry.folder.links.length ? `Space with ${plural(entry.folder.links.length, 'tile')}` : 'Empty space') : `From ${entry.folderName || 'a space'}`}, ${when(entry.at)}`)),
            button('Put back', async () => {
              if (!await change(data => spaces.restoreDeleted(data, entryId), `${name} is back.`)) return;
              close();
              if (entry.tile) revealTile(entryId);
            }, { key: `restore-${entryId}`, 'aria-label': `Put back ${name}` }));
        };
        return [dialogHeader('Recently deleted', entries.length ? null : 'Deleted tiles and spaces wait here in case you want them back.', close),
          own.length > 0 && h('ul', { class: 'deleted' }, own.map(row)),
          samples.length > 0 && h('details', { class: 'deleted-samples' }, h('summary', { key: 'deleted-samples' }, `Sample tiles (${samples.length})`),
            button('Put them all back', async () => { if (await change(data => samples.reduce((next, entry) => spaces.restoreDeleted(next, spaces.deletedId(entry)), data), 'Sample tiles are back.')) close(); }, { key: 'restore-samples' }),
            h('ul', { class: 'deleted' }, samples.map(row))),
          // The X closes it. Clearing can't be undone from here, so it looks like what it is.
          entries.length > 0 && h('footer', { class: 'dialog-foot' }, button('Clear this list', async () => { if (await change(spaces.forgetDeleted, 'List cleared.')) refresh(); }, { kind: 'quiet danger', key: 'clear-deleted' }))];
      } });
    },
    /** A button for the browser's own bookmarks bar. The page goes in the part of the address that is never sent to a server. */
    savePages() {
      const home = new URL('./', location.href).href;
      const code = `javascript:void open(${JSON.stringify(home)}+'#'+new URLSearchParams({addUrl:location.href,addTitle:document.title}))`;
      openDialog({ label: 'Save pages as you browse', build: ({ close }) => [dialogHeader('Save pages as you browse', null, close), h('div', { class: 'dialog-body save-pages' },
        h('p', {}, 'Drag this button to your bookmarks bar. Then click it on any page to save that page here.'),
        h('a', { class: 'button primary', href: code, key: 'bookmark', draggable: 'true', onclick: event => event.preventDefault() }, 'Save to Spaces'),
        h('p', { class: 'muted' }, `No bookmarks bar? Press ${/Mac/.test(navigator.platform) ? '⇧⌘B' : 'Ctrl Shift B'} to show it.`)), h('footer', { class: 'dialog-foot' }, button('Close', close, { key: 'save-pages-close' }))] });
    },
    shortcuts() {
      const command = /Mac|iP/.test(navigator.platform) ? '⌘' : 'Ctrl ';
      const keys = [['Any letter', 'Search'], [`${command}K`, 'Search'], ['← →', 'Go to the space beside this one'], ['Shift ← →', 'Move the selected tile along the board'], ['Shift ↑ ↓', 'Resize the selected tile'], [`${command}V`, 'Add what you copied'], [`${command}Z`, 'Undo'], [command === '⌘' ? '⇧⌘Z' : 'Ctrl Y', 'Redo'], ['Esc', 'Put a carried tile back']];
      openDialog({ label: 'Keyboard shortcuts', build: ({ close }) => [dialogHeader('Keyboard shortcuts', null, close), h('div', { class: 'dialog-body' },
        h('dl', { class: 'keys' }, keys.map(([key, use]) => h('div', {}, h('dt', {}, h('kbd', {}, key)), h('dd', {}, use)))),
        h('label', { class: 'switch' }, h('input', { type: 'checkbox', key: 'type-to-search', checked: getData().settings.keys !== false, onchange: event => change(data => spaces.saveSetting(data, 'keys', event.target.checked), null, { quiet: true }) }), h('span', {}, 'Typing a letter anywhere starts a search')))] });
    }
  };
  return dialogs;
}
