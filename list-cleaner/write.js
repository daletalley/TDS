/** Writes the cleaned table and the list of changes. Values a spreadsheet would run as a formula are made safe. */
import { uniqueNames } from './read.js';
import { FIXES, rowNumber } from './clean.js';

export const FORMATS = { csv: { label: 'CSV', type: 'text/csv' } };

const INVISIBLE = /^[\s\u00a0\u00ad\u180e\u200b-\u200f\u2028-\u202f\u2060-\u2064\ufeff]+/;
const FULL_WIDTH = { '＝': '=', '＠': '@', '＋': '+', '－': '-' };
const PLAIN_NUMBER = /^[+-]?[\d.,]+%?$/;
const DIALED_NUMBER = /^[+-]\d[\d\s().-]*$/;
const SUM = /^[+-][\d.()]+(?:[+-][\d.()]+)+$/;
const WORDS = /^[\p{L}\p{M}][\p{L}\p{M}\s.,?’'-]*$/u;

/**
 * Could a spreadsheet run this as a formula? Only a plain number, a dialed number, "- call first" or
 * "@zoe on insta" are let through: a sign, then words, with nothing a formula would need. When unsure, yes.
 */
export function couldRun(value) {
  if (/^[\t\r]/.test(value)) return true;
  const seen = value.replace(INVISIBLE, '');
  const sign = FULL_WIDTH[seen[0]] ?? seen[0];
  if (!['=', '@', '+', '-'].includes(sign)) return false;
  if (sign === '=') return true;
  const text = (sign + seen.slice(1)).trimEnd();
  if (sign !== '@' && (PLAIN_NUMBER.test(text) || DIALED_NUMBER.test(text))) return SUM.test(text);
  const rest = text.slice(1);
  const words = rest.trim();
  // Something was hiding the sign, so it gets no benefit of the doubt.
  if (value[0] !== sign || !WORDS.test(words) || /^(true|false)\b/i.test(words)) return true;
  return sign === '@' ? /^\s/.test(rest) : !(/^\s/.test(rest) && /\s/.test(words));
}
export const safeCell = value => (couldRun(value) ? `'${value}` : value);

/** Excel needs this mark at the start of a CSV to read accents properly. */
export const BYTE_ORDER_MARK = '\uFEFF';

/** @param columns in order: [{ index, name }] */
export function writeTable(rows, columns) {
  return [uniqueNames(columns.map(column => column.name)), ...rows.map(row => columns.map(column => row.cells[column.index]))].map(row => row.map(value => {
    const text = safeCell(String(value));
    return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  }).join(',')).join('\r\n');
}

/** Every value that gets a leading ' in the CSV. */
export const guardedValues = rows => rows.flatMap(row => row.cells.filter(couldRun));

/** One line for each change, numbered as in the original file, then why each missing row is gone. */
export function changeLog({ list, result }) {
  const { source } = list;
  const lines = [];
  for (const row of result.all) {
    const number = String(rowNumber(source, row.index));
    const original = source.rows[row.index];
    if (row.reason) {
      const into = rowNumber(source, row.into);
      lines.push([number, '', row.reason === 'merged' ? `Combined into row ${into}` : `Exact copy of row ${into}, so it was removed`, original.filter(Boolean).join(', '), '']);
      continue;
    }
    original.forEach((before, column) => {
      const add = (what, from, to) => lines.push([number, source.columns[column], what, from, to]);
      const other = list.combined.get(`${row.index}:${column}`);
      if (row.cells[column] !== row.automatic[column]) add(other === undefined ? 'Changed by you' : `Combined with row ${rowNumber(source, other)}`, before, row.cells[column]);
      else row.steps[column].forEach(([name, from, to]) => add(FIXES[name], from, to));
    });
  }
  return { columns: ['Row', 'Column', 'What changed', 'Before', 'After'], rows: lines };
}
