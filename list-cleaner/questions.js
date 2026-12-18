/** Everything that could not be settled, as a short list of plain questions in the order worth asking them. */
import { pairKey, samePhone, sameWords, suggestValue } from './lookalikes.js';
import { withMerge } from './session.js';

/** More than this many of one kind are asked about as a group first. */
const GROUP_FROM = 10;
/** An answer about one of these is true everywhere the same text turns up. A shared phone number may not be. */
const SAME_EVERYWHERE = new Set(['state']);

/** One entry for each thing left open: which way round a column's dates go, two rows that look alike, or one cell. */
export function findOpen({ list, result, pairs }) {
  const orders = new Map();
  const cells = new Map();
  for (const row of result.rows) row.problems.forEach((problem, column) => {
    if (!problem || problem.quiet) return;
    const place = { row: row.index, column };
    if (problem.order) {
      const found = orders.get(column) ?? { id: `order:${column}`, kind: 'order', group: `order:${column}`, column, problem, cells: [] };
      if (!found.problem.readings) found.problem = problem;
      found.cells.push(place);
      orders.set(column, found);
      return;
    }
    const value = row.cells[column];
    const id = SAME_EVERYWHERE.has(result.types[column]) ? `same:${column}:${value}` : `cell:${row.index}:${column}`;
    const found = cells.get(id);
    if (found) found.cells.push(place);
    else cells.set(id, { id, kind: 'cell', group: `${column}:${problem.many}`, column, value, problem, cells: [place] });
  });
  const alike = pairs.map(pair => ({ id: `pair:${pairKey(pair.a, pair.b)}`, kind: 'pair', group: 'pairs', ...pair }));
  return [...orders.values(), ...alike, ...cells.values()].filter(({ id }) => !list.skipped.has(id));
}

/** What to ask next. A long run of one kind becomes a single card, until someone chooses to go through it. */
export function findQuestions(open, opened) {
  return grouped(open).flatMap(([group, items]) => (items.length > GROUP_FROM && !opened.has(group) ? [{ id: `group:${group}`, kind: 'group', group, items }] : items));
}

function grouped(open) {
  const groups = new Map();
  for (const item of open) { if (groups.has(item.group)) groups.get(item.group).push(item); else groups.set(item.group, [item]); }
  return [...groups];
}
/** How many questions that comes to. Going through a group one by one still counts as the one question it was. */
export const countQuestions = (open, opened) => grouped(open).reduce((sum, [group, items]) => sum + (items.length > GROUP_FROM || opened.has(group) ? 1 : items.length), 0);

const placeKey = ({ row, column }) => `${row}:${column}`;
/** The change that leaves these exactly as they were typed, for good. */
export function leaveAsTyped(list, items) {
  const accepted = new Set(list.accepted);
  const apart = new Set(list.apart);
  for (const item of items) {
    if (item.kind === 'pair') apart.add(pairKey(item.a, item.b));
    else item.cells.forEach(place => accepted.add(placeKey(place)));
  }
  return { accepted, apart };
}

/** Every column of two rows: both values, whether they say the same thing, and which one to keep. A null pick needs a person. */
export const compareRows = ({ list, result }, { a, b }) => list.source.columns.map((name, column) => {
  const values = { a: result.all[a].cells[column], b: result.all[b].cells[column] };
  return { name, column, ...values, same: sameWords(values.a, values.b) || samePhone(values.a, values.b, result.rules[column]), ...suggestValue(values.a, values.b, result.rules[column]) };
});
export const combine = ({ list, result }, { a, b }, values) => withMerge(list, result, b, a, values.map((value, column) => ({ row: a, column, value })));
