/** Finds and ranks what the launcher shows. Pure: data and typed words in, ordered results out. */
import { kindOf, titleOf, domainOf, safeUrl, isAddressList, readPaste, parseLines } from './domain.js';

const DAY = 86400000;
/** Often and recently opened links come first when the words match equally well. */
export const habit = (tile, now) => (tile.lastOpened ? Math.log2(1 + (tile.opens ?? 1)) * 6 * .5 ** ((now - tile.lastOpened) / (14 * DAY)) : 0) + (tile.pinned ? 2 : 0);

const initials = text => text.split(/[^a-z0-9]+/i).filter(Boolean).map(word => word[0]).join('').toLowerCase();

/** How well one word matches some text: 0 for not at all. */
function wordScore(text, word) {
  // One letter matches only the start of a word, or nearly everything would match.
  if (word.length === 1) return initials(text).startsWith(word) ? 60 : initials(text).includes(word) ? 45 : 0;
  const at = text.toLowerCase().indexOf(word);
  if (at === 0) return 60;
  if (at > 0) return /[^a-z0-9]/i.test(text[at - 1]) ? 45 : 25;
  return 0;
}
const bodyOf = tile => ({ link: () => tile.notes, note: () => tile.text, list: () => tile.items.map(item => item.text).join(' '), clock: () => tile.zone })[kindOf(tile)]();

function scoreTile(tile, words) {
  const title = titleOf(tile);
  // Endings such as .com match too much to be useful.
  const site = tile.url ? domainOf(tile.url).replace(/\.[a-z]+$/i, '') : '';
  let total = 0;
  for (const word of words) {
    const best = Math.max(wordScore(title, word), (wordScore(site, word) || (tile.url && word.includes('.') ? wordScore(domainOf(tile.url), word) : 0)) * .7, wordScore(bodyOf(tile), word) * .4, word.length > 1 && initials(title).startsWith(word) ? 35 : 0);
    if (!best) return 0;
    total += best;
  }
  return total / words.length + (title.toLowerCase() === words.join(' ') ? 30 : 0);
}

const LIMIT = 8;
export function launch(data, query, now = Date.now()) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const tiles = data.folders.flatMap(folder => folder.links.map(tile => ({ type: 'tile', tile, folder })));
  if (!words.length) {
    const links = tiles.filter(entry => entry.tile.url);
    const opened = links.filter(entry => entry.tile.lastOpened);
    return (opened.length ? opened : links).sort((a, b) => habit(b.tile, now) - habit(a.tile, now)).slice(0, 6);
  }

  const pasted = readPaste(query);
  const count = pasted ? parseLines(pasted).length : 0;
  if (count > 1 || (count && !isAddressList(query))) return [{ type: 'add', source: pasted, count }, { type: 'web', query: query.trim() }];

  const ranked = [
    ...tiles.map(entry => ({ ...entry, score: scoreTile(entry.tile, words) })),
    ...data.folders.map(folder => ({ type: 'space', folder, score: Math.max(0, wordScore(folder.name, words.join(' ')) - 4) }))
  ].filter(entry => entry.score > 0)
    .map(entry => ({ ...entry, score: entry.score + (entry.tile ? habit(entry.tile, now) : 0) }))
    .sort((a, b) => b.score - a.score).slice(0, LIMIT);

  const address = isAddressList(query) && words.length === 1 ? safeUrl(query) : null;
  const saved = address && tiles.find(entry => entry.tile.url === address);
  if (saved) return [saved, ...ranked.filter(entry => entry.tile !== saved.tile)];
  return [...(address ? [{ type: 'add', source: address, count: 1 }] : []), ...ranked, ...(address ? [] : [{ type: 'web', query: query.trim() }])];
}

/** Splits a title around the typed words, so matches can be shown. */
export function highlight(title, query) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean).map(word => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  return words.length ? title.split(new RegExp(`(${words.map(word => (word.length === 1 ? `(?<![a-z0-9])${word}` : word)).join('|')})`, 'i')).map((part, index) => ({ part, hit: index % 2 === 1 })).filter(entry => entry.part) : [{ part: title, hit: false }];
}
