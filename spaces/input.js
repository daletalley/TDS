/** Page-wide keys, and things pasted or dragged in from outside. */
import * as spaces from './domain.js';

const isTyping = target => target.closest?.('input:not([type=checkbox], [type=radio]), textarea, select, [contenteditable]');
const isBusy = () => document.querySelector('dialog[open], .menu:popover-open') || document.documentElement.classList.contains('carrying');
const command = event => event.metaKey || event.ctrlKey;

export function listenForKeys({ getData, change, undo, redo, launcher, reveal, world, goTo }) {
  const focusedTile = () => document.activeElement?.closest?.('.tile')?.dataset.tile;

  async function adjustTile(tileId, update, done) {
    if (await change(update, null, { label: `${spaces.titleOf(spaces.findTile(getData(), tileId).tile)} ${done}` })) reveal(tileId);
  }
  const ARROWS = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -1, ArrowDown: 1 };

  document.addEventListener('keydown', event => {
    if (!getData() || event.isComposing || event.defaultPrevented) return;
    const key = event.key.toLowerCase();
    if (command(event) && !event.altKey && key === 'k') { event.preventDefault(); if (!document.documentElement.classList.contains('carrying')) launcher.show(); return; }
    if (isTyping(event.target) || isBusy()) return;
    if (command(event) && !event.altKey && (key === 'z' || key === 'y')) { event.preventDefault(); if (key === 'y' || event.shiftKey) redo(); else undo(); return; }
    if (command(event) || event.altKey) return;

    const tileId = focusedTile();
    const step = ARROWS[event.key];
    const sideways = event.key === 'ArrowLeft' || event.key === 'ArrowRight';
    if (step && event.shiftKey && tileId) {
      event.preventDefault();
      adjustTile(tileId, sideways ? data => spaces.stepTile(data, tileId, step) : data => spaces.stepSize(data, tileId, -step), sideways ? 'moved' : 'resized');
      return;
    }
    if (step && sideways && !event.shiftKey) {
      event.preventDefault();
      goTo(world.target + step);
      // Focus was on a tile in the space just left: give it to the new space's tab so the place isn't lost.
      requestAnimationFrame(() => { const here = document.activeElement; if (here === document.body || here?.closest('[inert]')) document.querySelector('.tab[aria-current]')?.focus({ preventScroll: true }); });
      return;
    }
    if (getData().settings.keys === false) return;
    if (!event.repeat && event.key.length === 1 && /[\p{L}\p{N}]/u.test(event.key)) { event.preventDefault(); launcher.show(event.key); }
  });
}

/** Text dragged from a page often carries the link's name alongside its address. */
function readDrag(transfer) {
  const address = transfer.getData('text/uri-list').split('\n').find(line => line && !line.startsWith('#')) || transfer.getData('text/plain').trim();
  const html = transfer.getData('text/html');
  const name = html ? new DOMParser().parseFromString(html, 'text/html').querySelector('a')?.textContent.trim().replace(/\s+/g, ' ') : '';
  return { address, name: name && !spaces.safeUrl(name) ? name.slice(0, 120).replace(/[[\]]/g, '') : '' };
}

export function listenForArrivals({ stage, addAddresses, addNote }) {
  document.addEventListener('paste', event => {
    if (isTyping(event.target) || isBusy()) return;
    const source = event.clipboardData.getData('text/plain').trim();
    if (!source) return;
    event.preventDefault();
    const links = spaces.readPaste(source);
    if (links) addAddresses(links, { name: true });
    else addNote(source);
  });

  let over = null;
  const mark = target => {
    const tab = target?.closest?.('[data-drop-space]') ?? null;
    if (over !== tab) { over?.classList.remove('over'); tab?.classList.add('over'); over = tab; }
    stage.classList.toggle('receiving', Boolean(target) && !tab);
  };
  const carriesLink = event => !document.querySelector('dialog[open]') && [...event.dataTransfer.types].some(type => type === 'text/uri-list' || type === 'text/plain');
  document.addEventListener('dragover', event => {
    if (!carriesLink(event) || isTyping(event.target)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
    mark(event.target);
  });
  document.addEventListener('dragleave', event => { if (!event.relatedTarget) mark(null); });
  document.addEventListener('drop', event => {
    if (!carriesLink(event) || isTyping(event.target)) return;
    event.preventDefault();
    const folderId = over?.dataset.dropSpace;
    mark(null);
    const { address, name } = readDrag(event.dataTransfer);
    if (spaces.safeUrl(address)) addAddresses(name ? `[${name}](${address})` : address, { folderId, name: !name });
    else if (address) addNote(address, folderId);
  });
}
