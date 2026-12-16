/** The launcher: type a few letters, press Enter. Also adds a pasted address and jumps between spaces. */
import { h, icon, openDialog } from '../app-kit/ui.js';
import * as spaces from './domain.js';
import { launch, highlight } from './launch.js';
import { world } from './palette.js';
import { mark, glyph } from './tile-views.js';

const KIND_LABELS = { note: 'Note', list: 'Checklist', clock: 'Clock' };

export function createLauncher({ getData, isDark, opened, goTo, add }) {
  let dialog = null;

  function show(typed = '') {
    if (dialog || document.querySelector('dialog[open]')) return;
    let query = typed;
    let active = 0;
    let results = [];
    const box = h('input', { type: 'text', class: 'launch-input', role: 'combobox', 'aria-label': 'Search every space, or paste a web address', 'aria-controls': 'launch-results', 'aria-expanded': 'true', 'aria-autocomplete': 'list', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', enterkeyhint: 'go', placeholder: 'Search, or paste a web address', value: typed });
    const list = h('div', { id: 'launch-results', role: 'listbox', 'aria-label': 'Results' });
    const hint = h('p', { class: 'launch-hint', role: 'status' });

    const act = result => {
      if (result.type !== 'tile' || !result.tile.url) dialog.close();
      if (result.type === 'space') goTo(result.folder.id);
      else if (result.type === 'add') add(result.source);
      else if (result.type === 'web') window.open(`https://duckduckgo.com/?q=${encodeURIComponent(result.query)}`, '_blank', 'noopener');
      else if (!result.tile.url) goTo(result.folder.id, result.tile.id);
      else { window.open(result.tile.url, spaces.isEmail(result.tile.url) ? '_self' : '_blank', 'noopener'); opened(result.tile.id); dialog.close(); }
    };
    const rowFace = ({ type, tile, folder, source, count, query: words }) => {
      if (type === 'add') return [h('span', { class: 'chip' }, icon('plus')), h('span', { class: 'row-name' }, count > 1 ? `Add ${count} links` : `Add ${spaces.parseLines(source)[0].title || spaces.domainOf(spaces.parseLines(source)[0].url)}`), h('span', { class: 'row-note' }, `to ${spaces.activeFolder(getData())?.name ?? 'a new space'}`)];
      if (type === 'web') return [h('span', { class: 'chip' }, icon('search')), h('span', { class: 'row-name' }, `Search the web for “${words}”`), h('span', { class: 'row-note' }, 'DuckDuckGo')];
      const colors = world(spaces.colorOf(getData(), folder), isDark());
      const title = type === 'space' ? folder.name : spaces.titleOf(tile);
      const tint = tile ? colors.tiles[spaces.tintOf(tile, folder.links.indexOf(tile))] : { face: colors.page, ink: colors.ink };
      return [
        h('span', { class: 'chip', style: { background: tint.face, color: tint.ink, '--face': tint.face, '--main': tint.main ?? '', '--second': tint.second ?? '' } }, type === 'space' ? icon('overview') : tile.url ? mark(tile) : tile.kind === 'clock' ? glyph('clock') : icon({ note: 'edit', list: 'check' }[tile.kind])),
        h('span', { class: 'row-name' }, highlight(title, query).map(({ part, hit }) => (hit ? h('mark', {}, part) : part)), tile?.url && h('span', { class: 'row-site' }, spaces.domainOf(tile.url))),
        h('span', { class: 'row-note' }, type === 'space' ? 'Go to space' : h('span', {}, h('i', { class: 'dot', style: { background: colors.page } }), tile.url ? folder.name : `${KIND_LABELS[tile.kind]} in ${folder.name}`))
      ];
    };
    const draw = () => {
      results = launch(getData(), query);
      active = Math.min(active, Math.max(0, results.length - 1));
      list.replaceChildren(...results.map((result, index) => h('div', { class: 'launch-row', role: 'option', id: `launch-${index}`, 'aria-selected': String(index === active), onclick: () => act(result), onpointermove: () => index !== active && select(index) }, rowFace(result))));
      hint.textContent = results[0]?.type === 'add' ? '' : query.trim() ? `${results.filter(result => result.type === 'tile' || result.type === 'space').length} found` : results.some(result => result.tile.lastOpened) ? 'Links you open most' : results.length ? 'Some of your links' : 'Nothing saved yet';
      box.setAttribute('aria-activedescendant', results.length ? `launch-${active}` : '');
    };
    const select = index => {
      active = (index + results.length) % results.length;
      [...list.children].forEach((row, at) => row.setAttribute('aria-selected', String(at === active)));
      box.setAttribute('aria-activedescendant', `launch-${active}`);
      list.children[active].scrollIntoView({ block: 'nearest' });
    };
    box.addEventListener('input', () => { query = box.value; active = 0; draw(); });
    // The box holds one line, so a pasted list is read before its line breaks are lost.
    box.addEventListener('paste', event => {
      const source = event.clipboardData.getData('text/plain').trim();
      if (!source.includes('\n') || !spaces.readPaste(source)) return;
      event.preventDefault();
      box.value = source.replace(/\s+/g, ' ');
      query = source; active = 0;
      draw();
    });
    box.addEventListener('keydown', event => {
      if (event.isComposing || !results.length) return;
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); select(active + (event.key === 'ArrowDown' ? 1 : -1)); }
      if (event.key === 'Enter') { event.preventDefault(); act(results[active]); }
    });
    dialog = openDialog({ label: 'Search', className: 'launcher', build: ({ close }) => [
      h('div', { class: 'launch-head' }, icon('search'), box, h('button', { type: 'button', class: 'launch-close', onclick: close }, 'Close')), list, hint
    ] });
    dialog.element.addEventListener('close', () => { dialog = null; });
    draw();
    box.focus();
    box.setSelectionRange(box.value.length, box.value.length);
  }
  return { show };
}
