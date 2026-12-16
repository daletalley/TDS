/** Turns a file or pasted text into a table: CSV, TSV, semicolons, pipes, JSON and Markdown. */
import { parseRows } from './parse.js';
import { EMAIL, ask, readPhone } from './patterns.js';
import { isDateLike } from './dates.js';

/** Repeated or missing column names get a number, so every column can be told apart. */
export const uniqueNames = names => {
  const used = new Set();
  return names.map((name, index) => {
    const base = name.trim() || `Column ${index + 1}`;
    let candidate = base;
    for (let n = 2; used.has(candidate); n += 1) candidate = `${base} ${n}`;
    used.add(candidate);
    return candidate;
  });
};

function table(header, rows) {
  const width = rows.reduce((widest, row) => Math.max(widest, row.length), header.length);
  const columns = uniqueNames(Array.from({ length: width }, (_, index) => header[index] ?? ''));
  return { columns, rows: rows.map(row => columns.map((_, index) => row[index] ?? '')) };
}

const asText = value => (value === null || value === undefined ? '' : typeof value === 'object' ? JSON.stringify(value) : String(value));
const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);
/** Nested values become their own columns: { address: { city } } → "address city". */
const flatten = (record, prefix = []) => Object.entries(record).flatMap(([key, value]) =>
  (isRecord(value) && Object.keys(value).length ? flatten(value, [...prefix, key]) : [[[...prefix, key].join(' '), asText(value)]]));

function readJson(text) {
  // Long numbers, such as account numbers, are kept exactly as written instead of being rounded.
  const parsed = JSON.parse(text, (key, value, context) => (typeof value === 'number' && context?.source ? context.source : value));
  const list = Array.isArray(parsed) ? parsed : Object.values(parsed).find(Array.isArray) ?? [parsed];
  const records = list.map(entry => new Map(isRecord(entry) ? flatten(entry) : [['value', asText(entry)]]));
  const columns = [...new Set(records.flatMap(record => [...record.keys()]))];
  return table(columns, records.map(record => columns.map(name => record.get(name) ?? '')));
}

function readMarkdown(lines) {
  const cells = line => line.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map(cell => cell.trim().replaceAll('\\|', '|'));
  return table(cells(lines[0]), lines.slice(2).filter(line => line.includes('|')).map(cells));
}

const SIGNATURES = [
  [[0xd0, 0xcf, 0x11, 0xe0], 'That Excel file is an older type, or it has a password. In Excel, save it as an .xlsx file without a password and try again.'],
  [[0x25, 0x50, 0x44, 0x46], 'That’s a PDF, not a spreadsheet.'],
  ...[[0x89, 0x50, 0x4e, 0x47], [0xff, 0xd8, 0xff], [0x47, 0x49, 0x46, 0x38]].map(signature => [signature, 'That’s a picture, not a spreadsheet.'])
];
export const isZip = buffer => new DataView(buffer).byteLength > 3 && new DataView(buffer).getUint32(0) === 0x504b0304;

/** Excel still saves some text files in older encodings. Reading those as UTF-8 would turn é into a question mark. */
export function decodeFile(buffer) {
  const bytes = new Uint8Array(buffer);
  const known = SIGNATURES.find(([signature]) => signature.every((byte, index) => bytes[index] === byte));
  if (known) throw new Error(known[1]);
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes);
  if (bytes.subarray(0, 65536).some(byte => byte < 9 || (byte > 13 && byte < 32))) throw new Error('That file isn’t a list we can read. Open it in Excel, copy the rows, and paste them here.');
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { return new TextDecoder('windows-1252').decode(bytes); }
}

const DELIMITERS = [',', '\t', ';', '|'];
/** The mark that splits the most of the first lines into the same number of cells. None, for a single column. */
function findDelimiter(text) {
  const scored = DELIMITERS.map(mark => {
    const widths = parseRows(text.slice(0, 20000), mark).rows.slice(0, 20).map(row => row.cells.length);
    const common = Math.max(1, ...widths);
    return { mark, top: widths[0] ?? 1, common, share: widths.filter(width => width === common).length / Math.max(1, widths.length) };
  }).filter(found => found.common > 1).sort((a, b) => Number(b.top > 1) - Number(a.top > 1) || b.share - a.share || b.common - a.common);
  const best = scored[0];
  if (!best) return ',';
  // "Full name" above "Smith, John" is one column with a comma in it, not two.
  if (best.top === 1 && best.mark === ',' && best.common === 2 && text.split(/\r?\n/).slice(1).every(line => !line.includes(',') || line.includes(', '))) return null;
  return best.mark;
}

const kindOf = cell => (EMAIL.test(cell.trim()) ? 'Email' : readPhone(cell) ? 'Phone' : isDateLike(cell) ? 'Date' : '');
const filled = row => row.cells.filter(cell => cell.trim()).length;

/** A title sits alone on its line, above a header that fills at least two columns. */
function countTitles(rows) {
  let titles = 0;
  while (titles < 5 && rows.length > titles + 2 && filled(rows[titles]) === 1 && rows.slice(titles + 1).some(row => filled(row) > 1)) titles += 1;
  return rows[titles] && filled(rows[titles]) > 1 ? titles : 0;
}
/** A first row with a real email, phone or date, above more of the same, is data. Rows copied from a sheet often have no header. */
const looksLikeData = (first, second) => first.cells.some((cell, index) => kindOf(cell) && kindOf(cell) === kindOf(second?.cells[index] ?? ''));

const shorten = text => (text.length > 40 ? `${text.slice(0, 40)}…` : text);
const titleOf = rows => shorten(rows.map(row => row.cells.filter(Boolean).join(' ')).join(' / '));

/**
 * @param input  text, or rows already taken out of an Excel file: { rows: [{ number, cells, stored }], sheet }
 * @param choices.header  true or false to say whether the first row holds the column names; left out, it is worked out
 * @param choices.titles  how many lines above that row to skip; left out, it is worked out
 * @returns { columns, rows, numbers, doubts, stored, header, titles, title, sheet, choosable }
 */
export function readList(input, choices = {}) {
  if (typeof input !== 'string') return { ...arrange(input.rows, [], choices), sheet: input.sheet };
  let source = input.replace(/^\uFEFF/, '');
  const trimmed = source.trim();
  if (!trimmed) throw new Error('There’s nothing in that list.');
  const plain = (found, first) => ({ ...found, numbers: found.rows.map((_, index) => index + first), doubts: new Map(), stored: new Map(), header: true, titles: 0, choosable: false });
  if (/^[[{]/.test(trimmed)) {
    try { return plain(readJson(trimmed), 1); } catch { throw new Error('That looks like JSON, but it has a mistake in it.'); }
  }
  const lines = trimmed.split(/\r?\n/);
  if (lines[0].includes('|') && /^[\s|:-]+$/.test(lines[1] ?? '') && lines[1].includes('-')) return plain(readMarkdown(lines), 3);

  const named = source.match(/^sep=(.)\r?\n/i);
  if (named) source = source.slice(named[0].length);
  const delimiter = named?.[1] ?? findDelimiter(source);
  const { rows, badQuotes } = parseRows(source, delimiter);
  return arrange(named ? rows.map(row => ({ ...row, number: row.number + 1 })) : rows, badQuotes, choices);
}

/** Works out which row holds the column names, and what sits above it. */
function arrange(found, badQuotes, choices) {
  if (!found.length) throw new Error('There’s nothing in that list.');
  const titles = choices.titles ?? countTitles(found);
  const header = choices.header ?? !looksLikeData(found[titles], found[titles + 1]);
  const body = found.slice(titles + Number(header));
  if (!body.length) throw new Error('That list needs headings and at least one row under them.');

  const names = header ? found[titles].cells : body[0].cells.map((cell, index) => { const kind = kindOf(cell); return kind && kind === kindOf(body[1]?.cells[index] ?? cell) && /\D/.test(cell) ? kind : ''; });
  const skipped = titles + Number(header);
  const doubts = new Map(badQuotes.filter(({ row }) => row >= skipped).map(({ row, column }) => [`${row - skipped}:${column}`, ask('cells have a stray quote mark', 'This has a quote mark that never closes. Is it complete?')]));
  const stored = new Map(body.flatMap((row, index) => [...row.stored ?? []].map(([column, number]) => [`${index}:${column}`, number])));
  return { ...table(names, body.map(row => row.cells)), numbers: body.map(row => row.number), doubts, stored, header, titles, title: titleOf(found.slice(0, titles)), choosable: true };
}

/** Just the table. */
export function readTable(text, choices) {
  const { columns, rows } = readList(text, choices);
  return { columns, rows };
}
