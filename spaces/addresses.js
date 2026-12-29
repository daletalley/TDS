/** Web addresses: which are allowed, what to call them, and finding them in pasted text. */

const EMAIL = /^[^\s@/:]+@[^\s@/:]+\.[a-z]{2,}$/i;

/** Only web and email addresses. Anything else, such as javascript:, is refused. */
export function safeUrl(input) {
  const value = typeof input === 'string' ? input.trim().slice(0, 4000) : '';
  // Addresses hold no line breaks or tabs. The browser would quietly drop them and join several lines into one address.
  if (!value || /[\t\n\r]/.test(value)) return null;
  if (EMAIL.test(value)) return `mailto:${value}`;
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:(?!\d)/i.test(value) ? value : `https://${value}`);
    if (url.protocol === 'mailto:') return url.href;
    return ['http:', 'https:'].includes(url.protocol) && (url.hostname.includes('.') || url.hostname === 'localhost') ? url.href : null;
  } catch { return null; }
}
export const domainOf = url => { const parsed = new URL(url); return parsed.protocol === 'mailto:' ? parsed.pathname : parsed.hostname.replace(/^www\./, ''); };

export const isEmail = url => url.startsWith('mailto:');

/** Path parts that say nothing about the page. */
const PLAIN_PARTS = new Set(['index', 'home', 'watch', 'edit', 'view', 'item', 'items', 'status', 'posts', 'document', 'spreadsheets', 'page', 'pages', 'wiki', 'default']);
const looksCoded = part => !part.includes(' ') && part.length > 6 && /\d/.test(part) && /[a-z]/i.test(part);
/** A readable name from an address: the last part of its path that is made of words, or else the site. */
export function nameFromUrl(url) {
  if (isEmail(url)) return domainOf(url);
  const readable = part => { try { return decodeURIComponent(part); } catch { return part; } };
  const parts = new URL(url).pathname.split('/').map(part => readable(part).replace(/\.[a-z]{2,5}$/i, '').replace(/[-_+]+/g, ' ').replace(/(^| )([0-9a-f]{8,}|\d{5,})(?= |$)/gi, '').trim());
  const name = parts.filter(part => /\p{L}{3}/u.test(part) && !PLAIN_PARTS.has(part.toLowerCase()) && !looksCoded(part)).at(-1);
  return name ? `${name[0].toUpperCase()}${name.slice(1, 60)}` : domainOf(url);
}
/** Site names that can't be read off the address by capitalizing it. */
const SITE_NAMES = { homedepot: 'Home Depot', youtube: 'YouTube', linkedin: 'LinkedIn', tiktok: 'TikTok', paypal: 'PayPal', quickbooks: 'QuickBooks', ebay: 'eBay', doordash: 'DoorDash', openstreetmap: 'OpenStreetMap' };
function siteName(url) {
  if (isEmail(url)) return domainOf(url);
  const parts = domainOf(url).split('.');
  const label = parts.at(parts.length > 2 && parts.at(-1).length === 2 && parts.at(-2).length <= 3 ? -3 : -2) ?? parts[0];
  return SITE_NAMES[label] ?? `${label[0].toUpperCase()}${label.slice(1)}`;
}
/** "Marias cleaning", "Mariascleaning" and "mariascleaning.com" read as the same name. */
const sameName = name => name.toLowerCase().replace(/\.[a-z]{2,}$/, '').replace(/[^\p{L}\p{N}]/gu, '');
/**
 * A name for a new link. A guess that is already in the space gives way to the site's name, such as Yelp.
 * `readable` names a bare address after its site, so apple.com reads as Apple, while the address still shows under it.
 */
export function guessName(links, url, { readable = false } = {}) {
  const taken = new Set(links.filter(tile => tile.url).map(tile => sameName(tile.title)));
  const free = name => !taken.has(sameName(name));
  const guess = nameFromUrl(url);
  if (readable && !isEmail(url) && guess === domainOf(url) && free(siteName(url))) return siteName(url);
  if (free(guess)) return guess;
  const site = siteName(url);
  let name = site;
  for (let count = 2; !free(name); count += 1) name = `${site} ${count}`;
  return name;
}

/* Reading pasted text */

/** The cells of a spreadsheet row, copied as tabs or saved as CSV, with "quoted, cells" kept whole. */
function cellsOf(line) {
  if (!/[,\t]/.test(line)) return [];
  const cells = [];
  let cell = '', quoted = false;
  for (let at = 0; at < line.length; at += 1) {
    const char = line[at];
    if (quoted) {
      if (char === '"' && line[at + 1] === '"') { cell += '"'; at += 1; } else if (char === '"') quoted = false; else cell += char;
    } else if (char === '"' && !cell.trim()) { quoted = true; cell = ''; } else if (char === ',' || char === '\t') { cells.push(cell.trim()); cell = ''; } else cell += char;
  }
  return [...cells, cell.trim()];
}
const isAddressCell = cell => !/\s/.test(cell) && isAddressList(cell);
/** A row with one address in it: the first other cell that has words is its name. */
function fromCells(line) {
  const cells = cellsOf(line);
  const at = cells.findIndex(isAddressCell);
  if (cells.length < 2 || at < 0) return null;
  return { title: cells.find((cell, index) => index !== at && /[\p{L}\p{N}]/u.test(cell) && !isAddressCell(cell)) ?? '', url: safeUrl(cells[at]), line };
}
/** A spreadsheet's first row names its columns, like "Name,URL". */
const isHeading = line => { const cells = cellsOf(line); return cells.length > 1 && !cells.some(isAddressCell) && cells.every(cell => cell.length <= 30); };

/** One link per line: a bare address, "Name | address", "Name address", a spreadsheet row, or a Markdown link. */
export function parseLines(source) {
  return source.split(/\r?\n/).map(line => line.trim()).filter(Boolean).map(line => {
    const markdown = line.match(/^(?:[-*]\s+)?\[([^\]]+)\]\((.+)\)$/);
    if (markdown) return { title: markdown[1], url: safeUrl(markdown[2]), line };
    const row = fromCells(line);
    if (row) return row;
    const [, title, rest] = line.match(/^(.+?)\s*\|\s*(\S+)$/) ?? [];
    if (rest && safeUrl(rest)) return { title, url: safeUrl(rest), line };
    // A bare address only starts where a word does, so a long run of letters is read once, not once per letter.
    const address = line.match(/(?:https?:\/\/|www\.|mailto:)\S+|(?<![a-z0-9.-])[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}(?:[/?#:]\S*)?/i)?.[0];
    return { title: address ? line.replace(address, '').replace(/^[\s|:–-]+|[\s|:–-]+$/g, '') : line, url: address ? safeUrl(address) : null, line };
  });
}
/** True when pasted text is addresses and nothing else, so it can be added without asking. */
export const isAddressList = source => { const lines = source.trim().split(/\s+/); return lines[0] !== '' && lines.every(line => /^(https?:\/\/|www\.|mailto:)|^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}([/?#:]|$)|^[^\s@/:]+@[^\s@/:]+\.[a-z]{2,}$/i.test(line) && safeUrl(line)); };
/** Links found in pasted text, one per line, or null when the text is something else and belongs in a note. */
export function readPaste(source) {
  if (isAddressList(source)) return source.trim().split(/\s+/).join('\n');
  const lines = source.trim().split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  const table = lines.length > 1 && isHeading(lines[0]) && lines.slice(1).every(fromCells);
  if (table) lines.shift();
  const named = line => /^.+?\s*\|\s*\S+$|^(?:[-*]\s+)?\[[^\]]+\]\(.+\)$/.test(line);
  const ends = line => isAddressList(line.split(/\s+/).at(-1));
  return lines.length && parseLines(lines.join('\n')).every(entry => entry.url) && lines.every(line => named(line) || (table || (lines.length > 1 && (ends(line) || fromCells(line))))) ? lines.join('\n') : null;
}
