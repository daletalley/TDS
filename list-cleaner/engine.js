/**
 * TDS List Cleaner's cleaning engine. Pure functions: a table and a set of fixes go in,
 * a new table comes out with every change marked. The original is never modified.
 */
import { parseDelimited, toCsv } from '../app-kit/csv.js';

export const FIXES = {
  spaces: { label: 'Remove extra spaces', detail: 'Before, after, and doubled up inside' },
  names: { label: 'Fix name capitals', detail: 'Only names typed in ALL CAPS or all lowercase' },
  emails: { label: 'Lowercase emails', detail: 'Pat@Example.com → pat@example.com' },
  phones: { label: 'Format phone numbers', detail: 'US numbers → (555) 010-1234' },
  dates: { label: 'Standardize dates', detail: 'Reads month first → 2026-03-09' },
  duplicates: { label: 'Remove duplicate rows', detail: 'Keeps the first one it finds' }
};
export const allFixes = () => Object.fromEntries(Object.keys(FIXES).map(name => [name, true]));

// ---------- Reading ----------

const unique = names => names.reduce((used, name, index) => {
  const base = name.trim() || `Column ${index + 1}`;
  let candidate = base;
  for (let n = 2; used.includes(candidate); n += 1) candidate = `${base} ${n}`;
  return [...used, candidate];
}, []);

function table(header, rows) {
  const width = Math.max(header.length, ...rows.map(row => row.length));
  const columns = unique(Array.from({ length: width }, (_, index) => header[index] ?? ''));
  return { columns, rows: rows.map(row => columns.map((_, index) => row[index] ?? '')) };
}

const asText = value => (value === null || value === undefined ? '' : typeof value === 'object' ? JSON.stringify(value) : String(value));
const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);
/** Nested values become their own columns: { address: { city } } → "address city". */
const flatten = (record, prefix = []) => Object.entries(record).flatMap(([key, value]) =>
  (isRecord(value) && Object.keys(value).length ? flatten(value, [...prefix, key]) : [[[...prefix, key].join(' '), asText(value)]]));

function readJson(text) {
  const parsed = JSON.parse(text);
  const list = Array.isArray(parsed) ? parsed : Object.values(parsed).find(Array.isArray) ?? [parsed];
  const records = list.map(entry => new Map(isRecord(entry) ? flatten(entry) : [['value', asText(entry)]]));
  const columns = [...new Set(records.flatMap(record => [...record.keys()]))];
  return table(columns, records.map(record => columns.map(name => record.get(name) ?? '')));
}

function readMarkdown(lines) {
  const cells = line => line.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map(cell => cell.trim().replaceAll('\\|', '|'));
  return table(cells(lines[0]), lines.slice(2).filter(line => line.includes('|')).map(cells));
}

export function readTable(text) {
  const source = text.replace(/^﻿/, '').trim();
  if (!source) throw new Error('There’s nothing in that file.');
  if (/^[[{]/.test(source)) {
    try { return readJson(source); } catch { throw new Error('That looks like JSON, but it has a mistake in it.'); }
  }
  const lines = source.split(/\r?\n/);
  if (lines[0].includes('|') && /^[\s|:-]+$/.test(lines[1] ?? '') && lines[1].includes('-')) return readMarkdown(lines);
  const count = mark => lines[0].split(mark).length;
  const delimiter = [',', '\t', ';'].sort((a, b) => count(b) - count(a))[0];
  const [header, ...rows] = parseDelimited(source, delimiter);
  if (!rows.length) throw new Error('TDS List Cleaner needs a header row and at least one row of data.');
  return table(header, rows);
}

// ---------- Understanding columns ----------

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const digits = value => value.replace(/\D/g, '');
const isPhone = value => /^[\d\s().+-]+$/.test(value.trim()) && /^1?\d{10}$/.test(digits(value));
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

function readDate(value) {
  const text = value.trim();
  let match = text.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  let parts = match && [match[1], match[2], match[3]];
  if (!parts && (match = text.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})$/))) parts = [match[3], match[1], match[2]];
  if (!parts && (match = text.match(/^([a-z]{3,9})\.? (\d{1,2})(?:st|nd|rd|th)?,? (\d{4})$/i))) parts = [match[3], MONTHS.indexOf(match[1].slice(0, 3).toLowerCase()) + 1, match[2]];
  if (!parts) return null;
  const [year, month, day] = [Number(parts[0]) + (String(parts[0]).length === 2 ? 2000 : 0), Number(parts[1]), Number(parts[2])];
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCMonth() === month - 1 && date.getUTCDate() === day ? date.toISOString().slice(0, 10) : null;
}

/** Decide from the data first; the header only settles names, which no pattern can. */
export function columnType(name, values) {
  const filled = values.map(value => value.trim()).filter(Boolean);
  const mostly = test => filled.length > 0 && filled.filter(test).length / filled.length >= .6;
  if (mostly(value => value.includes('@'))) return 'email';
  if (mostly(isPhone) && !/\b(id|sku|order|account)\b/i.test(name)) return 'phone';
  if (mostly(readDate)) return 'date';
  if (/\b(first|last|full|contact|customer)?[ _]?name\b|^(customer|contact|city)$/i.test(name)) return 'name';
  return 'text';
}

// ---------- Cleaning ----------

const capitalize = value => value.toLowerCase().replace(/(^|[\s'’-])(\p{L})/gu, (_, before, letter) => before + letter.toUpperCase()).replace(/(['’])S\b/g, '$1s');
const CLEANERS = {
  name: ['names', value => (value.length > 1 && (value === value.toUpperCase() || value === value.toLowerCase()) ? capitalize(value) : value)],
  email: ['emails', value => value.toLowerCase()],
  phone: ['phones', value => { if (!isPhone(value)) return value; const n = digits(value).slice(-10); return `(${n.slice(0, 3)}) ${n.slice(3, 6)}-${n.slice(6)}`; }],
  date: ['dates', value => readDate(value) ?? value]
};
const PROBLEMS = {
  email: value => value && !EMAIL.test(value.trim()) && 'Not a complete email address',
  phone: value => value && !isPhone(value) && 'Not a 10-digit phone number',
  date: value => value && !readDate(value) && 'Not a date TDS List Cleaner can read'
};

/**
 * @param edits  values typed by hand, keyed "row:column". They win over every fix.
 * @returns rows (each with its source index, cells, per-cell change flags and problems), counts per fix, removed row count
 */
export function cleanTable(source, fixes, edits = new Map()) {
  const types = source.columns.map((name, index) => columnType(name, source.rows.map(row => row[index])));
  const counts = Object.fromEntries(Object.keys(FIXES).map(name => [name, 0]));
  const seen = new Set();
  const rows = [];
  source.rows.forEach((original, index) => {
    const tally = [];
    const cells = original.map((value, column) => {
      const edit = edits.get(`${index}:${column}`);
      if (edit !== undefined) return edit;
      const apply = (name, next) => { if (next !== value) { tally.push(name); value = next; } };
      if (fixes.spaces) apply('spaces', value.trim().replace(/[^\S\n]+/g, ' '));
      const [name, clean] = CLEANERS[types[column]] ?? [];
      if (name && fixes[name]) apply(name, clean(value));
      return value;
    });
    const signature = JSON.stringify(cells);
    if (fixes.duplicates && seen.has(signature)) { counts.duplicates += 1; return; }
    seen.add(signature);
    tally.forEach(name => { counts[name] += 1; });
    rows.push({ index, cells, changed: cells.map((cell, column) => cell !== original[column]), problems: cells.map((cell, column) => PROBLEMS[types[column]]?.(cell) || '') });
  });
  return {
    types, rows, counts,
    changes: Object.values(counts).reduce((sum, count) => sum + count, 0) + edits.size,
    problems: rows.reduce((sum, row) => sum + row.problems.filter(Boolean).length, 0)
  };
}

// ---------- Writing ----------

export const FORMATS = {
  csv: { label: 'CSV', detail: 'Excel, Google Sheets', type: 'text/csv' },
  json: { label: 'JSON', detail: 'Apps and developers', type: 'application/json' },
  tsv: { label: 'TSV', detail: 'Pasting into a spreadsheet', type: 'text/tab-separated-values' },
  md: { label: 'Markdown', detail: 'Docs and notes', type: 'text/markdown' }
};

/** @param columns the chosen columns in order: [{ index, name }] */
export function writeTable(rows, columns, format) {
  const header = unique(columns.map(column => column.name));
  const body = rows.map(row => columns.map(column => row.cells[column.index]));
  if (format === 'json') return JSON.stringify(body.map(row => Object.fromEntries(row.map((cell, index) => [header[index], cell]))), null, 2);
  if (format === 'md') {
    const line = cells => `| ${cells.map(cell => cell.replace(/\|/g, '\\|').replace(/\r?\n/g, '<br>')).join(' | ')} |`;
    return [line(header), line(header.map(() => '---')), ...body.map(line)].join('\n');
  }
  return toCsv([header, ...body], format === 'tsv' ? '\t' : ',');
}
