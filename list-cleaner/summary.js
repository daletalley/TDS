/** What was done to the list, in plain sentences. */
import { STAGES, rowNumber } from './engine.js';

const count = (number, one, many = `${one}s`) => `${number.toLocaleString()} ${number === 1 ? one : many}`;

const SENTENCES = {
  spaces: number => `${count(number, 'cell')} had extra spaces`,
  names: (number, types) => {
    const [one, many] = !types.includes('city') ? ['name', 'names'] : types.some(type => type === 'name' || type === 'business') ? ['name or city', 'names and cities'] : ['city', 'cities'];
    return `${count(number, one, many)} had the wrong capitals`;
  },
  emails: number => `${count(number, 'email')} had capital letters`,
  phones: number => `${count(number, 'phone number wasn’t', 'phone numbers weren’t')} written the usual way`,
  dates: number => `${count(number, 'date wasn’t', 'dates weren’t')} written the same way`,
  states: number => `${count(number, 'state wasn’t', 'states weren’t')} written as two capital letters`,
  duplicates: number => `${count(number, 'row was an exact copy', 'rows were exact copies')}`
};

/**
 * How many of each fix were made in rows that were later combined into another one. Those rows leave the list,
 * but their fixes were still made, so the counts here and on the last step stay the same after a combine.
 */
function inCombined(result) {
  const counts = Object.fromEntries(STAGES.map(name => [name, 0]));
  for (const row of result.removed) if (row.reason === 'merged') for (const steps of row.steps) for (const [name] of steps) counts[name] += 1;
  return counts;
}
/** Every fix made, including those in rows that were combined into another. */
export function fixCounts(result) {
  const combined = inCombined(result);
  return Object.fromEntries(STAGES.map(name => [name, result.counts[name] + combined[name]]));
}

const NONE_LEFT = { spaces: 'extra spaces', names: 'wrong capitals', emails: 'capital letters in emails', phones: 'phone numbers', dates: 'dates', states: 'states', duplicates: 'exact copies' };

/** One entry for each kind of fix that had anything to do: { name, on, text, before, after }. */
export function describeFixes({ list, result }) {
  const { first } = list;
  const combined = inCombined(result);
  return STAGES.filter(name => first.counts[name] > 0).map(name => {
    const on = list.fixes[name];
    const example = first.samples[name];
    const [before, after] = name === 'duplicates'
      ? [`Row ${rowNumber(list.source, example[0])}: ${first.all[example[0]].cells.find(cell => cell.trim()) ?? ''}`, `Same as row ${rowNumber(list.source, example[1])}, removed`]
      : example;
    const gone = on ? combined[name] : 0;
    // Another fix switched off can leave this one nothing to do, like no exact copies once phone numbers differ.
    if (on && !(result.counts[name] + gone)) return { name, on, text: `No ${NONE_LEFT[name]} left to fix`, before, after };
    const text = SENTENCES[name](on ? result.counts[name] + gone : first.counts[name], result.types) + (gone ? ` (${gone === 1 ? '1 was' : `${gone} were`} in a row you combined)` : '');
    return { name, on, text, before, after };
  });
}
/** Fixes that only became possible after an answer (a date order, a copy found once a cell was fixed), so the fixes step never showed them. */
export function describeLater({ list, result }) {
  return STAGES.filter(name => list.fixes[name] && !(list.first.counts[name] > 0) && result.counts[name] > 0).map(name => SENTENCES[name](result.counts[name], result.types));
}

/** How many rows went in and came out, when that changed. */
export function describeRows({ list, result }) {
  const out = result.rows.length;
  const went = list.source.rows.length;
  if (went <= out) return '';
  // Say what the rows taken out were, so the number matches the exact copies and combined rows listed below it.
  const copies = result.removed.filter(row => row.reason === 'repeat').length;
  const combined = result.removed.length - copies;
  const parts = [copies > 0 && count(copies, 'exact copy', 'exact copies'), combined > 0 && `${combined.toLocaleString()} you combined`].filter(Boolean);
  const taken = went - out;
  return `${count(went, 'row')} went in and ${out.toLocaleString()} came out. ${taken === 1 ? 'The one taken out' : `The ${taken.toLocaleString()} taken out`} (${parts.join(' and ')}) ${taken === 1 ? 'is' : 'are'} in “See the whole list”`;
}
export const countFixes = result => Object.values(fixCounts(result)).reduce((sum, number) => sum + number, 0);

/**
 * The rows in the download, told apart truthfully: `clean` rows have nothing in doubt, and `left` rows hold a value
 * we weren't sure of that was kept as typed, by an answer or by skipping the questions. Those are never called clean.
 */
export function rowCounts(result) {
  const left = result.rows.filter(row => row.left?.some(Boolean) || row.problems.some(problem => problem && !problem.quiet)).length;
  return { clean: result.rows.length - left, left };
}

/** What the person decided, and what was left alone. */
export function describeDecisions({ list, result }, open) {
  const combined = result.removed.filter(row => row.reason === 'merged').length;
  const edited = [...list.edits.keys()].filter(key => !list.combined.has(key) && !result.all[key.split(':')[0]].reason).length;
  const chosen = result.rows.reduce((sum, row) => sum + (row.left?.filter(Boolean).length ?? 0), 0);
  return [
    combined > 0 && `You combined ${count(combined, 'row')} with another one`,
    edited > 0 && `You changed ${count(edited, 'cell')} yourself`,
    chosen > 0 && `${count(chosen, 'value')} we weren’t sure of ${chosen === 1 ? 'was' : 'were'} left as you chose`,
    open > 0 && `${count(open, 'thing')} we weren’t sure about ${open === 1 ? 'was' : 'were'} left as typed`
  ].filter(Boolean);
}

/** Said after a CSV is saved, because a CSV can't mark a cell as plain text. Nothing to say for most lists. */
export function describeGuarded(values) {
  if (!values.length) return '';
  const signs = [...new Set(values.map(value => value.trim()[0]))].join(' or ');
  return `${count(values.length, 'cell')} started with ${signs}, so we added a ' to stop Excel treating ${values.length === 1 ? 'it' : 'them'} as math.`;
}
