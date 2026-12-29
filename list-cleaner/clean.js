/** The cleaning itself: a table and a set of fixes go in, a new table comes out with every change marked. */
import { spaced } from './patterns.js';
import { restyle } from './dates.js';
import { FIX_FOR, columnRules, settle } from './rules.js';

/** The fixes, in the order they run. */
export const FIXES = { spaces: 'Extra spaces', names: 'Capitals', emails: 'Emails', phones: 'Phones', dates: 'Dates', states: 'States', duplicates: 'Exact repeats' };
export const STAGES = Object.keys(FIXES);
export const allFixes = () => Object.fromEntries(STAGES.map(name => [name, true]));
/** The row as it is numbered in the file, where the header is usually row 1 and blank rows count. */
export const rowNumber = (source, index) => source.numbers?.[index] ?? index + 2;

const NONE = [];
/**
 * Run the chosen fixes on one value: { value, question, steps }, with a step [name, before, after] for each change.
 * @param stored  from an Excel file, the number behind the cell. A real date only ever changes how it is written.
 */
export function fixCell(value, rule, fixes, stored) {
  let current = value;
  let steps = NONE;
  const apply = (name, next) => {
    if (next === current) return;
    steps = [...steps, [name, current, next]];
    current = next;
  };
  if (stored?.date || (stored && rule.type === 'date')) {
    if (stored.date && rule.type === 'date' && fixes.dates) apply('dates', restyle(value, stored.date, rule));
    return { value: current, steps };
  }
  if (fixes.spaces) apply('spaces', spaced(current));
  const name = FIX_FOR[rule.type];
  const settled = settle(current, rule);
  if (name && fixes[name]) apply(name, settled.value);
  return { value: current, question: settled.question, steps };
}

const editedRows = edits => new Set([...edits.keys()].map(key => Number(key.slice(0, key.indexOf(':')))));
// Capitals someone typed on purpose are not questioned again.
const SETTLED_BY_HAND = new Set(['name', 'business', 'city']);

/**
 * @param edits  values typed by hand, keyed "row:column". They win over every fix.
 * @param choices.merged    rows combined into another by hand: row index → the row that was kept
 * @param choices.kept      repeats someone asked to keep
 * @param choices.accepted  cells someone has looked at and said are right, keyed "row:column"
 * @param choices.rules     how to read each column, when someone has corrected the guess
 * @returns kept `rows`, `removed` rows, `all` of them by source index, counts for each fix, and one example of each
 */
export function cleanTable(source, fixes, edits = new Map(), { merged = new Map(), kept = new Set(), accepted = new Set(), rules = columnRules(source) } = {}) {
  const counts = Object.fromEntries(STAGES.map(name => [name, 0]));
  const samples = {};
  const seen = new Map();
  const handled = editedRows(edits);
  const rows = [];
  const removed = [];
  const question = (fixed, index, column) => {
    if (!fixed.question && !source.doubts?.size && !handled.has(index)) return null;
    const key = `${index}:${column}`;
    const typed = edits.get(key);
    if (typed !== undefined && SETTLED_BY_HAND.has(rules[column].type)) return null;
    return typed === undefined ? fixed.question ?? source.doubts?.get(key) : settle(typed, rules[column]).question;
  };
  const all = source.rows.map((original, index) => {
    const results = original.map((value, column) => fixCell(value, rules[column], fixes, source.stored?.size ? source.stored.get(`${index}:${column}`) : undefined));
    for (const { steps } of results) for (const [name, before, after] of steps) samples[name] ??= [before, after];
    const automatic = results.map(result => result.value);
    const cells = handled.has(index) ? automatic.map((value, column) => edits.get(`${index}:${column}`) ?? value) : automatic;
    const row = { index, cells, automatic, steps: results.map(result => result.steps), changed: cells.map((cell, column) => cell !== original[column]) };
    // A doubt someone chose to keep is no longer asked about, but the value is still not a clean one, so it is remembered as `left`.
    const found = results.map((result, column) => question(result, index, column) ?? null);
    row.problems = found.map((problem, column) => (problem && !accepted.has(`${index}:${column}`) ? problem : null));
    row.left = found.map((problem, column) => Boolean(problem && !problem.quiet && accepted.has(`${index}:${column}`)));
    const signature = JSON.stringify(cells);
    const match = seen.get(signature);
    const into = merged.get(index);
    if (into !== undefined) Object.assign(row, { into, reason: 'merged' });
    else if (fixes.duplicates && match !== undefined && !kept.has(index)) {
      Object.assign(row, { into: match, reason: 'repeat' });
      counts.duplicates += 1;
      samples.duplicates ??= [index, match];
    }
    if (match === undefined) seen.set(signature, into ?? index);
    if (row.reason) removed.push(row);
    else {
      for (const { steps } of results) for (const [name] of steps) counts[name] += 1;
      rows.push(row);
    }
    return row;
  });
  return {
    rules, types: rules.map(rule => rule.type), rows, removed, all, samples, counts,
    changes: STAGES.reduce((sum, name) => sum + counts[name], 0) + rows.reduce((sum, row) => sum + (handled.has(row.index) ? row.cells.filter((_, column) => edits.has(`${row.index}:${column}`)).length : 0), 0) + merged.size,
    problems: rows.reduce((sum, row) => sum + row.problems.filter(Boolean).length, 0)
  };
}
