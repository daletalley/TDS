import { h, button, render, openDialog, dialogHeader, toast, copyText, icon, plural } from '../app-kit/ui.js';
import { createStore } from '../app-kit/store.js';
import { backupDialog } from '../app-kit/backup.js';
import * as spaces from './domain.js';

const main = document.querySelector('#main');
const sidebar = document.querySelector('#sidebar');
const store = createStore({ storage: window.TDSStorage, key: 'spaces_v1', initial: spaces.starter, restore: async saved => spaces.normalize(saved) });
let query = '';

async function change(update, message) {
  try {
    await store.commit(update);
    if (message) toast(message, { label: 'Undo', run: () => store.undo().catch(error => toast(error.message)) });
    return true;
  } catch (error) { toast(error.message); return false; }
}

/** Each space keeps one color, by its place in the list. */
const SPACE_HUES = [258, 12, 158, 212, 330, 88];
const spaceHue = folder => SPACE_HUES[Math.max(0, store.data.folders.indexOf(folder)) % SPACE_HUES.length];
const TILE_HUES = [14, 205, 42, 330, 158, 262];

function linkCard(link, folder, showSpace) {
  const domain = spaces.domainOf(link.url);
  return h('li', { class: 'card link-card', style: { '--hue': TILE_HUES[folder.links.findIndex(entry => entry.id === link.id) % TILE_HUES.length] } },
    h('span', { class: 'tile', 'aria-hidden': 'true' }, (link.title || domain)[0].toUpperCase()),
    h('div', {},
      h('a', { class: 'truncate', href: link.url, target: '_blank', rel: 'noopener noreferrer', key: `open-${link.id}`, onclick: () => change(data => spaces.markOpened(data, [link.id])) }, link.title),
      h('div', { class: 'small muted truncate' }, showSpace ? `${folder.name} · ${domain}` : link.notes || domain)),
    h('div', { class: 'card-tools' },
      button('', () => change(data => spaces.togglePin(data, link.id)), { kind: 'quiet square', icon: 'pin', key: `pin-${link.id}`, 'aria-pressed': String(link.pinned), 'aria-label': `Pin ${link.title}` }),
      button('', () => linkDialog({ link, folderId: folder.id }), { kind: 'quiet square', icon: 'edit', key: `edit-${link.id}`, 'aria-label': `Edit ${link.title}` })));
}

function openAll(links) {
  // Browsers allow one new tab per click unless the person has allowed pop-ups here.
  const opened = links.filter(link => {
    const tab = window.open(link.url, '_blank');
    if (tab) tab.opener = null;
    return tab;
  });
  if (opened.length < links.length) toast(`Your browser opened ${opened.length} of ${links.length}. Allow pop-ups for this page to open them all.`);
  if (opened.length) change(data => spaces.markOpened(data, opened.map(link => link.id)));
}

function update() {
  const { data } = store;
  const folder = spaces.activeFolder(data);
  document.documentElement.style.setProperty('--space', folder ? spaceHue(folder) : SPACE_HUES[0]);
  render(sidebar,
    h('nav', { class: 'space-list', 'aria-label': 'Spaces' }, data.folders.map(entry => h('button', { type: 'button', class: 'space', style: { '--tab': spaceHue(entry) }, key: `space-${entry.id}`, 'aria-current': entry.id === folder.id && !query && 'page', onclick: () => { query = ''; change(current => spaces.selectFolder(current, entry.id)); } }, entry.emoji && h('span', { 'aria-hidden': 'true' }, entry.emoji), h('span', { class: 'truncate' }, entry.name), h('span', { class: 'count number' }, entry.links.length)))),
    button('New space', () => folderDialog(), { kind: 'quiet', icon: 'plus', key: 'new-space' }));

  if (!folder) {
    render(main, h('div', { class: 'card empty' }, h('h1', {}, 'Make your first space'), h('p', {}, 'A space holds links that belong together, like work or home.'), button('New space', () => folderDialog(), { kind: 'primary', icon: 'plus', key: 'first-space' })));
    return;
  }
  const found = query.trim() ? spaces.search(data, query) : spaces.sortedLinks(data, folder).map(link => ({ link, folder }));
  render(main,
    h('div', { class: 'page-head' },
      h('div', {}, h('h1', {}, query.trim() ? 'Search' : folder.name), h('p', { role: 'status' }, query.trim() ? `${plural(found.length, 'match', 'matches')} across your spaces` : plural(folder.links.length, 'link'))),
      h('div', { class: 'actions' },
        button('Edit space', () => folderDialog(folder), { key: 'edit-space' }),
        button('Open all', () => openAll(found.map(entry => entry.link)), { icon: 'external', key: 'open-all', disabled: !found.length }),
        button('Add link', () => linkDialog({ folderId: folder.id }), { kind: 'primary', icon: 'plus', key: 'add-link' }))),
    h('div', { class: 'toolbar' },
      h('label', { class: 'search' }, icon('search'), h('span', { class: 'sr-only' }, 'Search every space'), h('input', { type: 'search', key: 'search', placeholder: 'Search every space', value: query, oninput: event => { query = event.target.value; update(); } })),
      h('select', { key: 'sort', 'aria-label': 'Sort links', onchange: event => change(current => spaces.setSort(current, event.target.value)) }, [['manual', 'Order added'], ['alpha', 'A to Z'], ['recent', 'Last opened']].map(([value, label]) => h('option', { value, selected: spaces.sortMode(data) === value }, label))),
      button('Add several', () => severalDialog(folder), { key: 'add-several' })),
    found.length ? h('ul', { class: 'links' }, found.map(entry => linkCard(entry.link, entry.folder, Boolean(query.trim()))))
      : h('div', { class: 'card empty' }, h('h2', {}, query.trim() ? 'No matching links' : 'Nothing here yet'), query.trim() ? button('Clear search', () => { query = ''; update(); }, { key: 'clear-search' }) : button('Save links while you browse', () => captureDialog(folder), { key: 'capture' })));
}

/** A dialog around one form. `submit` throws a readable message when something is missing. */
function formDialog({ title, detail, fields, submitLabel, submit, extra }) {
  let problem = '';
  const dialog = openDialog({ label: title, build: ({ close }) => [h('form', { novalidate: true, onsubmit: async event => {
    event.preventDefault();
    try { await submit(Object.fromEntries(new FormData(event.currentTarget)), close); }
    catch (error) { problem = error.message; const note = dialog.element.querySelector('.form-problem'); note.textContent = problem; note.hidden = false; }
  } },
  dialogHeader(title, detail, close),
  h('div', { class: 'dialog-body' }, fields, h('p', { class: 'form-problem notice', role: 'alert', hidden: true })),
  h('footer', { class: 'dialog-foot' }, extra?.(close), button('Cancel', close), h('button', { class: 'button primary', type: 'submit' }, submitLabel)))] });
}
/** Check a change against the current data before saving, so mistakes show in the form. */
const commitForm = async (update, message, close) => { update(store.data); if (await change(update, message)) close(); };
const spaceSelect = selected => h('label', { class: 'field' }, h('span', {}, 'Space'), h('select', { name: 'folderId' }, store.data.folders.map(folder => h('option', { value: folder.id, selected: folder.id === selected }, folder.name))));

function linkDialog({ link, folderId, title = '', url = '' }) {
  formDialog({
    title: link ? 'Edit link' : 'Add link', submitLabel: link ? 'Save changes' : 'Add link',
    fields: [
      h('label', { class: 'field' }, h('span', {}, 'Web address'), h('input', { name: 'url', type: 'text', inputmode: 'url', autocomplete: 'off', value: link?.url ?? url, placeholder: 'example.com' })),
      h('label', { class: 'field' }, h('span', {}, 'Name (optional)'), h('input', { name: 'title', type: 'text', maxlength: 120, value: link?.title ?? title })),
      h('label', { class: 'field' }, h('span', {}, 'Note (optional)'), h('input', { name: 'notes', type: 'text', maxlength: 320, value: link?.notes ?? '' })),
      spaceSelect(folderId)
    ],
    submit: (input, close) => commitForm(data => spaces.saveLink(data, input, link?.id), link ? 'Link saved.' : 'Link added.', close),
    extra: close => link && button('Delete', () => { close(); change(data => spaces.removeLink(data, folderId, link.id), `${link.title} deleted.`); }, { kind: 'quiet danger push' })
  });
}

function folderDialog(folder) {
  const index = store.data.folders.findIndex(entry => entry.id === folder?.id);
  const move = (step, close) => { close(); change(data => spaces.moveFolder(data, folder.id, step)); };
  formDialog({
    title: folder ? 'Edit space' : 'New space', submitLabel: folder ? 'Save' : 'Create space',
    fields: [
      h('label', { class: 'field' }, h('span', {}, 'Name'), h('input', { name: 'name', type: 'text', maxlength: 60, value: folder?.name ?? '' })),
      folder && h('div', { class: 'actions' }, button('Move up', () => move(-1, () => document.querySelector('dialog').close()), { disabled: index === 0 }), button('Move down', () => move(1, () => document.querySelector('dialog').close()), { disabled: index === store.data.folders.length - 1 }), button('Save links while you browse', () => { document.querySelector('dialog').close(); captureDialog(folder); }))
    ],
    submit: (input, close) => { query = ''; return commitForm(data => spaces.saveFolder(data, input.name, folder?.id), folder ? 'Space saved.' : 'Space created.', close); },
    extra: close => folder && button('Delete', () => { close(); change(data => spaces.removeFolder(data, folder.id), `${folder.name} and its links deleted.`); }, { kind: 'quiet danger push' })
  });
}

function severalDialog(folder) {
  formDialog({
    title: 'Add several links', detail: 'One per line. Put a name in front if you like.', submitLabel: 'Add links',
    fields: [h('label', { class: 'field' }, h('span', {}, 'Links'), h('textarea', { name: 'lines', rows: 8, placeholder: 'Weather weather.gov\nexample.com' })), spaceSelect(folder.id)],
    submit: async (input, close) => {
      const { added, skipped } = spaces.addLines(store.data, input.folderId, input.lines);
      if (!added) throw new Error('No new links found in that list.');
      if (await change(data => spaces.addLines(data, input.folderId, input.lines).data, `${plural(added, 'link')} added${skipped.length ? `, ${skipped.length} skipped` : ''}.`)) close();
    }
  });
}

function captureDialog(folder) {
  const page = `${location.origin}${location.pathname}`;
  const code = `javascript:(()=>{location.href=${JSON.stringify(page)}+'?capture=1&space=${encodeURIComponent(folder.id)}&addUrl='+encodeURIComponent(location.href)+'&addTitle='+encodeURIComponent(document.title)})()`;
  openDialog({ label: 'Save links while you browse', build: ({ close }) => [
    dialogHeader('Save links while you browse', `One click sends the page you’re on to ${folder.name}.`, close),
    h('div', { class: 'dialog-body' }, h('ol', { class: 'steps' }, h('li', {}, 'Copy the code below.'), h('li', {}, 'Make a new bookmark in your browser’s bookmarks bar.'), h('li', {}, 'Paste the code where the address goes, and save it.')), h('div', { class: 'code' }, code)),
    h('footer', { class: 'dialog-foot' }, button('Close', close), button('Copy code', () => copyText(code, 'Copied.'), { kind: 'primary' }))
  ] });
}

/** Handle a page sent here by the bookmark, then remove it from the address so a reload doesn't repeat it. */
async function receiveCapture() {
  const params = new URLSearchParams(location.search);
  if (!params.has('addUrl')) return;
  history.replaceState(null, '', location.pathname);
  const { data } = store;
  const folder = data.folders.find(entry => entry.id === params.get('space')) ?? spaces.activeFolder(data);
  const input = { url: params.get('addUrl'), title: params.get('addTitle') ?? '', folderId: folder?.id };
  try { spaces.saveLink(data, input); } catch (error) { toast(error.message); return; }
  await change(current => spaces.selectFolder(spaces.saveLink(current, input), folder.id), `Saved to ${folder.name}.`);
}

document.querySelector('#backup').addEventListener('click', () => backupDialog({
  name: 'TDS Spaces', data: store.data,
  read: file => {
    const restored = spaces.normalize(file);
    return { summary: `This backup has ${plural(restored.folders.length, 'space')} and ${plural(restored.folders.reduce((sum, folder) => sum + folder.links.length, 0), 'link')}. It replaces what’s here now.`, apply: () => change(() => restored, 'Backup restored.') };
  }
}));
document.querySelector('.skip').addEventListener('click', event => { event.preventDefault(); main.focus(); });
document.addEventListener('keydown', event => {
  if (event.key !== '/' || event.metaKey || event.ctrlKey || event.target.closest('input, select, textarea, dialog')) return;
  event.preventDefault();
  main.querySelector('[data-key=search]')?.focus();
});
store.subscribe(update);
store.load().then(receiveCapture);
