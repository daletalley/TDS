/** The launcher: type a few letters, press Enter. Also adds a pasted address and jumps between spaces. */
import { h, icon, openDialog } from '../app-kit/ui.js';
import * as spaces from './domain.js';
import { launch, highlight } from './launch.js';
import { world } from './palette.js';
import { mark, glyph } from './tile-views.js';
import { createSpring, play, fadeAway, BOUNCE } from './springs.js';

const KIND_LABELS = { note: 'Note', list: 'Checklist', clock: 'Clock' };

export function createLauncher({ getData, isDark, opened, goTo, add }) {
  let dialog = null;

  function show(typed = '') {
    if (dialog || document.querySelector('dialog[open]')) return;
    let query = typed;
    let active = 0;
    let results = [];
    const box = h('input', { type: 'text', class: 'launch-input', role: 'combobox', 'aria-label': 'Search every space, or paste a link', 'aria-controls': 'launch-results', 'aria-expanded': 'true', 'aria-autocomplete': 'list', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', enterkeyhint: 'go', placeholder: 'Search or paste a link', value: typed });
    const list = h('div', { id: 'launch-results', role: 'listbox', 'aria-label': 'Results' });
    // The chosen row is marked by one shape that glides from row to row.
    const pill = h('div', { class: 'launch-pill', role: 'presentation' });
    const glide = createSpring({ y: 0, h: 0 }, ({ y, h: high }) => { pill.style.transform = `translateY(${y.toFixed(1)}px)`; pill.style.height = `${high.toFixed(1)}px`; }, { speed: 44, give: .12, near: .1 });
    let rows = new Map(); // What a row shows → its element.
    const hint = h('p', { class: 'launch-hint', role: 'status' });
    // Names what the list is before any words are typed. Once there are words, the rows speak for themselves.
    const heading = h('p', { class: 'launch-heading', id: 'launch-heading' });

    const act = result => {
      if (result.type !== 'tile' || !result.tile.url) dialog.close();
      if (result.type === 'space') goTo(result.folder.id);
      else if (result.type === 'add') add(result.source);
      else if (result.type === 'open') window.open(result.url, '_blank', 'noopener');
      else if (result.type === 'web') window.open(`https://duckduckgo.com/?q=${encodeURIComponent(result.query)}`, '_blank', 'noopener');
      else if (!result.tile.url) goTo(result.folder.id, result.tile.id);
      else { window.open(result.tile.url, spaces.isEmail(result.tile.url) ? '_self' : '_blank', 'noopener'); opened(result.tile.id); dialog.close(); }
    };
    const rowFace = ({ type, tile, folder, source, count, query: words }) => {
      if (type === 'add') return [h('span', { class: 'chip' }, icon('plus')), h('span', { class: 'row-name' }, count > 1 ? `Add ${count} links` : `Add ${spaces.parseLines(source)[0].title || spaces.domainOf(spaces.parseLines(source)[0].url)}`), h('span', { class: 'row-note' }, `to ${spaces.activeFolder(getData())?.name ?? 'a new space'}`)];
      if (type === 'open') return [h('span', { class: 'chip' }, icon('external')), h('span', { class: 'row-name' }, `Open ${spaces.domainOf(source)}`), h('span', { class: 'row-note' }, 'in a new tab')];
      if (type === 'web') return [h('span', { class: 'chip' }, icon('search')), h('span', { class: 'row-name' }, `Search the web for “${words}”`), h('span', { class: 'row-note web-note' }, 'DuckDuckGo')];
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
      // A pasted web address can also just be visited, without saving it.
      const pasted = results[0]?.type === 'add' && results[0].count === 1 && spaces.safeUrl(results[0].source);
      if (pasted && !spaces.isEmail(pasted)) results.splice(1, 0, { type: 'open', url: pasted, source: pasted });
      active = Math.min(active, Math.max(0, results.length - 1));
      showRows();
      const found = results.some(result => result.type === 'tile' || result.type === 'space');
      const typed = Boolean(query.trim());
      heading.textContent = typed ? '' : results.some(result => result.tile.lastOpened) ? 'Links you open most' : results.length ? 'Some of your links' : '';
      heading.hidden = !heading.textContent;
      if (heading.hidden) list.removeAttribute('aria-labelledby'); else list.setAttribute('aria-labelledby', 'launch-heading');
      hint.textContent = results[0]?.type === 'add' ? '' : typed ? (found ? '' : 'Nothing in your spaces matches. Try fewer letters.') : results.length ? '' : 'Nothing saved yet. Paste a link here to add it.';
      box.setAttribute('aria-activedescendant', results.length ? `launch-${active}` : '');
    };
    const keyOf = ({ type, tile, folder, url }) => `${type} ${tile?.id ?? folder?.id ?? url ?? ''}`;
    /** Results that still match stay and slide to their new place. The rest fade out under them. */
    function showRows() {
      const known = rows, opening = !known.size, high = list.offsetHeight;
      const before = new Map([...known.values()].map(row => [row, row.offsetTop]));
      rows = new Map(results.map((result, index) => {
        const key = keyOf(result);
        const row = known.get(key) ?? h('div', { class: 'launch-row', role: 'option' });
        known.delete(key);
        row.id = `launch-${index}`;
        row.setAttribute('aria-selected', String(index === active));
        row.onclick = () => act(result);
        row.onpointermove = () => index !== active && select(index);
        row.replaceChildren(...rowFace(result));
        return [key, row];
      }));
      list.replaceChildren(pill, ...rows.values());
      [...known.values()].forEach(row => {
        row.removeAttribute('id'); row.removeAttribute('role');
        Object.assign(row.style, { position: 'absolute', top: `${before.get(row)}px`, left: '10px', right: '10px' });
        list.append(row);
        fadeAway(row, { opacity: [.6, 0], transform: ['none', 'scale(.97)'] }, { duration: 110 });
      });
      [...rows.values()].forEach((row, index) => {
        const from = before.get(row);
        if (from === undefined) play(row, { opacity: [0, 1], transform: [`translateY(${opening ? 18 : 10}px)`, 'none'] }, { duration: 340, delay: (opening ? 70 : 30) + index * 24 });
        else if (from !== row.offsetTop) play(row, { transform: [`translateY(${from - row.offsetTop}px)`, 'none'] }, { duration: 380, easing: BOUNCE });
      });
      if (!opening && high !== list.offsetHeight) play(list, { height: [`${high}px`, `${list.offsetHeight}px`] }, { duration: 260 });
      movePill(opening);
    }
    function movePill(instant) {
      const row = [...rows.values()][active];
      pill.hidden = !row;
      if (row) glide[instant ? 'jump' : 'to']({ y: row.offsetTop, h: row.offsetHeight });
    }
    const select = index => {
      active = (index + results.length) % results.length;
      [...rows.values()].forEach((row, at) => row.setAttribute('aria-selected', String(at === active)));
      box.setAttribute('aria-activedescendant', `launch-${active}`);
      movePill();
      [...rows.values()][active].scrollIntoView({ block: 'nearest' });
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
      h('div', { class: 'launch-head' }, icon('search'), box, h('button', { type: 'button', class: 'launch-close', onclick: close }, 'Close')), heading, list, hint
    ] });
    dialog.element.addEventListener('close', () => { dialog = null; });
    draw();
    box.focus();
    box.setSelectionRange(box.value.length, box.value.length);
  }
  return { show };
}
