/** Every way a tile arrives: the Add menu, pasting, dropping, and the bookmark that sends a page here. */
import { plural } from '../app-kit/ui.js';
import * as spaces from './domain.js';
import { cutMessage } from './tile-views.js';

export function createAdding({ getData, change, say, currentId, revealTile, board }) {
  /** Run a change on the right space, making one first if there are none. */
  const into = (folderId, add) => data => { const ready = spaces.ensureSpace(data); return add(ready, folderId ?? ready.activeFolderId); };
  const spaceNamed = folderId => getData().folders.find(folder => folder.id === folderId)?.name ?? 'My space';

  async function addTile(tile) {
    const tileId = crypto.randomUUID();
    const add = (data, folderId) => (tile.url ? spaces.saveLink(data, { ...tile, folderId, id: tileId, readable: true }) : spaces.addTile(data, folderId, { ...tile, id: tileId }));
    if (!await change(into(currentId(), add), tile.url && `Link added to ${spaceNamed(currentId())}.`, tile.url ? {} : { label: `${{ note: 'Note', list: 'Checklist', clock: 'Clock' }[tile.kind]} added` })) return false;
    // A new checklist asks for its name first. Enter then moves on to its first item.
    if (tile.kind === 'list') { revealTile(tileId); board.nameList(tileId); } else revealTile(tileId, { write: !tile.url });
    return true;
  }

  /** Add addresses, one per line. `name` opens the new tile's name for typing when there is just one. */
  async function addAddresses(source, { folderId = currentId(), name = false } = {}) {
    const known = new Set(getData().folders.flatMap(folder => folder.links.map(tile => tile.id)));
    const { added, skipped } = into(folderId, (data, target) => spaces.addLines(data, target, source, { readable: true }))(getData());
    const place = spaceNamed(folderId);
    if (!added) { say(`Already saved in ${place}.`); return; }
    const repeats = skipped.length ? ` ${skipped.length} skipped, already there or not an address.` : '';
    if (!await change(into(folderId, (data, target) => spaces.addLines(data, target, source, { readable: true }).data), `${plural(added, 'link')} added to ${place}.${repeats}`)) return;
    const arrived = getData().folders.flatMap(folder => folder.links).filter(tile => !known.has(tile.id));
    if (!arrived.length) return;
    board.welcome(arrived[0].id);
    const [line] = spaces.parseLines(source);
    if (name && arrived.length === 1 && !line.title && (folderId ?? currentId()) === currentId()) board.rename(arrived[0].id);
  }

  async function addNote(text, folderId = currentId()) {
    const tileId = crypto.randomUUID();
    const cut = text.length > spaces.NOTE_LIMIT ? cutMessage(text.length, spaces.NOTE_LIMIT) : `Added to ${spaceNamed(folderId)} as a note.`;
    if (await change(into(folderId, (data, target) => spaces.addTile(data, target, { kind: 'note', text, id: tileId })), cut)) board.welcome(tileId);
  }

  /** Handle a page sent here by the bookmark, then remove it from the address so a reload doesn't repeat it. */
  async function receiveCapture() {
    const params = new URLSearchParams(location.hash.includes('addUrl=') ? location.hash.slice(1) : location.search);
    if (!params.has('addUrl')) return;
    history.replaceState(null, '', location.pathname);
    const wanted = getData().folders.find(folder => folder.id === params.get('space'))?.id ?? currentId();
    const tileId = crypto.randomUUID();
    const save = into(wanted, (data, folderId) => spaces.selectFolder(spaces.saveLink(data, { url: params.get('addUrl'), title: params.get('addTitle') ?? '', folderId, id: tileId, readable: true }), folderId));
    try { save(getData()); } catch (error) { say(error.message); return; }
    if (await change(save, `Saved to ${spaceNamed(wanted)}.`)) board.welcome(tileId);
  }
  return { addTile, addAddresses, addNote, receiveCapture };
}
