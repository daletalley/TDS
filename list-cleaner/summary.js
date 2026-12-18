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

/** One entry for each kind of fix that had anything to do: { name, on, text, before, after }. */
export function describeFixes({ list, result }) {
  const { first } = list;
  return STAGES.filter(name => first.counts[name] > 0).map(name => {
    const on = list.fixes[name];
    const example = first.samples[name];
    const [before, after] = name === 'duplicates'
      ? [`Row ${rowNumber(list.source, example[0])}: ${first.all[example[0]].cells.find(cell => cell.trim()) ?? ''}`, `Same as row ${rowNumber(list.source, example[1])}, removed`]
      : example;
    return { name, on, text: SENTENCES[name](on ? result.counts[name] : first.counts[name], result.types), before, after };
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
  return went <= out ? '' : `${count(went, 'row')} went in and ${out.toLocaleString()} came out. ${went - out === 1 ? 'The one taken out is' : `The ${went - out} taken out are`} in “See the whole list”`;
}
export const countFixes = result => Object.values(result.counts).reduce((sum, number) => sum + number, 0);

/** What the person decided, and what was left alone. */
export function describeDecisions({ list, result }, open) {
  const combined = result.removed.filter(row => row.reason === 'merged').length;
  const edited = [...list.edits.keys()].filter(key => !list.combined.has(key) && !result.all[key.split(':')[0]].reason).length;
  return [
    combined > 0 && `You combined ${count(combined, 'row')} with another one`,
    edited > 0 && `You changed ${count(edited, 'cell')} yourself`,
    open > 0 && `${count(open, 'thing')} we weren’t sure about ${open === 1 ? 'was' : 'were'} left as typed`
  ].filter(Boolean);
}

/** Said after a CSV is saved, because a CSV can't mark a cell as plain text. Nothing to say for most lists. */
export function describeGuarded(values) {
  if (!values.length) return '';
  const signs = [...new Set(values.map(value => value.trim()[0]))].join(' or ');
  return `${count(values.length, 'cell')} started with ${signs}, so we added a ' to stop Excel treating ${values.length === 1 ? 'it' : 'them'} as math.`;
}
