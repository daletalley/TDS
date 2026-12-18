/** Takes the rows out of an Excel workbook. Each cell reads the way Excel shows it, and its stored number is kept beside it. */
import { UNREADABLE, listFiles, unzip } from './zip.js';
import { formatCode, isDateCode, serialToDate, showStored } from './formats.js';

const all = (node, name) => [...node.getElementsByTagNameNS('*', name)];
const attribute = (node, name) => [...node.attributes].find(found => found.localName === name)?.value;
/** Excel writes a character XML can't hold as _x000D_. */
const unescape = text => text.replace(/_x([0-9a-f]{4})_/gi, (_, code) => String.fromCharCode(parseInt(code, 16)));
/** The text of a cell, without the pronunciation notes some Japanese files carry. */
const textOf = node => unescape(all(node, 't').filter(found => found.parentNode.localName !== 'rPh').map(found => found.textContent).join(''));
/** Column XFD, the last one Excel has. */
const LAST_COLUMN = 16383;
const columnOf = reference => [...reference.replace(/\d+/g, '')].reduce((sum, char) => sum * 26 + char.charCodeAt(0) - 64, 0) - 1;

/** The number format of each cell style. */
function readStyles(sheet) {
  const formats = sheet && all(sheet, 'cellXfs')[0];
  if (!formats) return [];
  const custom = new Map(all(sheet, 'numFmt').map(node => [attribute(node, 'numFmtId'), attribute(node, 'formatCode')]));
  return all(formats, 'xf').map(node => formatCode(attribute(node, 'numFmtId'), custom.get(attribute(node, 'numFmtId'))));
}

/**
 * @returns { rows: [{ number, cells, stored }], sheet: { name, others } } from the first sheet that is not hidden.
 * `stored` holds each number by column: { raw, code }, and `date` as YYYY-MM-DD when it is a date without a time.
 */
export async function readWorkbook(buffer) {
  const files = listFiles(buffer);
  if (!files.has('xl/workbook.xml')) throw new Error('That isn’t an Excel file we can read. Open it in its own app, copy the rows, and paste them here.');
  const open = async name => (files.has(name) ? new DOMParser().parseFromString(await unzip(buffer, files.get(name)), 'application/xml') : null);
  const [workbook, links, shared, styleSheet] = await Promise.all(['xl/workbook.xml', 'xl/_rels/workbook.xml.rels', 'xl/sharedStrings.xml', 'xl/styles.xml'].map(open));
  const sheets = all(workbook, 'sheet').filter(node => !/hidden/i.test(attribute(node, 'state') ?? ''));
  const link = links && sheets.length && all(links, 'Relationship').find(node => attribute(node, 'Id') === sheets[0].getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id'));
  const target = link && attribute(link, 'Target');
  const sheet = target && await open(target.startsWith('/') ? target.slice(1) : `xl/${target}`);
  if (!sheet) throw new Error(UNREADABLE);

  const strings = shared ? all(shared, 'si').map(textOf) : [];
  const styles = readStyles(styleSheet);
  const startsIn1904 = ['1', 'true'].includes(all(workbook, 'workbookPr')[0]?.getAttribute('date1904'));
  function read(cell) {
    const type = cell.getAttribute('t');
    if (type === 'inlineStr') return { text: textOf(cell) };
    const raw = [...cell.children].find(node => node.localName === 'v')?.textContent ?? '';
    if (type === 's') return { text: strings[Number(raw)] ?? '' };
    if (type === 'b') return { text: raw === '1' ? 'TRUE' : 'FALSE' };
    if (raw === '' || (type && type !== 'n')) return { text: unescape(raw) };
    const code = styles[Number(cell.getAttribute('s'))] ?? 'General';
    const isDate = isDateCode(code);
    const number = isDate && startsIn1904 ? String(Number(raw) + 1462) : raw;
    const whole = isDate && Number(number) >= 1 && Number.isInteger(Number(number));
    return { text: showStored(number, code), stored: { raw: number, code, ...(whole && { date: serialToDate(Number(number)).toISOString().slice(0, 10) }) } };
  }
  const rows = [];
  let number = 0;
  for (const row of all(sheet, 'row')) {
    number = Number(row.getAttribute('r')) || number + 1;
    const cells = [];
    const stored = new Map();
    for (const cell of row.children) {
      const reference = cell.getAttribute('r');
      const column = reference ? columnOf(reference) : cells.length;
      // Excel stops at column XFD. A reference past it is a broken file, and padding out to it would freeze the page.
      if (!(column >= 0 && column <= LAST_COLUMN)) throw new Error(UNREADABLE);
      while (cells.length < column) cells.push('');
      const found = read(cell);
      cells[column] = found.text;
      if (found.stored) stored.set(column, found.stored);
    }
    if (cells.some(value => value.trim())) rows.push({ number, cells, stored });
  }
  return { rows, sheet: { name: attribute(sheets[0], 'name'), others: sheets.length - 1 } };
}
