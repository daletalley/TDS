/** Finds rows that are probably the same customer, says why, and suggests how to combine them. */
import { digits } from './patterns.js';
import { settle } from './rules.js';

/** Letters to add, drop, change or swap to turn one value into the other. Stops counting past `limit`. */
export function distance(a, b, limit = 3) {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > limit) return limit + 1;
  let older = [];
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i += 1) {
    const current = [i];
    let best = i;
    for (let j = 1; j <= b.length; j += 1) {
      const same = a[i - 1] === b[j - 1];
      let cost = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + (same ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) cost = Math.min(cost, older[j - 2] + 1);
      current[j] = cost;
      best = Math.min(best, cost);
    }
    if (best > limit) return limit + 1;
    older = previous;
    previous = current;
  }
  return previous[b.length];
}

/** Split two values into runs, marking the characters they do not share. Values with little in common are marked whole. */
export function markDifferences(a, b) {
  if (a === b || a.length * b.length > 40000) return [[{ text: a, same: a === b }], [{ text: b, same: a === b }]];
  const width = b.length + 1;
  const common = new Uint16Array((a.length + 1) * width);
  for (let i = a.length - 1; i >= 0; i -= 1) for (let j = b.length - 1; j >= 0; j -= 1) {
    common[i * width + j] = a[i] === b[j] ? common[(i + 1) * width + j + 1] + 1 : Math.max(common[(i + 1) * width + j], common[i * width + j + 1]);
  }
  if (common[0] < Math.max(a.length, b.length) / 2) return [[{ text: a, same: false }], [{ text: b, same: false }]];
  const left = [];
  const right = [];
  const push = (runs, text, same) => { if (runs.at(-1)?.same === same) runs.at(-1).text += text; else runs.push({ text, same }); };
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) { push(left, a[i], true); push(right, b[j], true); i += 1; j += 1; }
    else if (j >= b.length || (i < a.length && common[(i + 1) * width + j] >= common[i * width + j + 1])) { push(left, a[i], false); i += 1; }
    else { push(right, b[j], false); j += 1; }
  }
  return [left, right];
}

// ---------- Which columns identify a person ----------

export function identityColumns(types) {
  const all = wanted => types.flatMap((type, index) => (type === wanted ? [index] : [])).slice(0, 3);
  const people = all('name');
  return { names: people.length ? people : all('business'), city: types.indexOf('city'), email: types.indexOf('email'), phone: types.indexOf('phone') };
}

const words = value => value.toLowerCase().replace(/[^\p{L}\s]/gu, '').split(/\s+/).filter(Boolean).sort();
/** Spells a name roughly as it sounds, so Stephen and Steven, or Kathryn and Catherine, land together. */
const sound = word => word.replace(/ph/g, 'f').replace(/v/g, 'f').replace(/ck?|q/g, 'k').replace(/z/g, 's').replace(/(?<=.)[aeiouyh]/g, '').replace(/(.)\1+/g, '$1');

function describe(row, columns) {
  const at = index => (index < 0 ? '' : row.cells[index].trim());
  const tokens = words(columns.names.map(at).join(' '));
  return { index: row.index, tokens, name: tokens.join(' '), sounds: tokens.map(sound).join(' '), email: at(columns.email).toLowerCase(), phone: digits(at(columns.phone)).slice(-10), city: at(columns.city).toLowerCase() };
}

const isSwap = (a, b) => a.length === b.length && distance(a, b, 1) === 1 && [...a].sort().join() === [...b].sort().join();

function compareNames(a, b) {
  if (!a.name || !b.name) return { level: 'blank' };
  if (a.name === b.name) return { level: 'same', text: 'Same name' };
  const letters = distance(a.name, b.name, 2);
  if (isSwap(a.name, b.name)) return { level: 'near', text: 'Names have two letters swapped' };
  if (letters <= 2 && Math.min(a.name.length, b.name.length) >= 5) return { level: 'near', text: `Names differ by ${letters === 1 ? 'one letter' : 'two letters'}` };
  if (a.sounds === b.sounds) return { level: 'near', text: 'Names sound alike' };
  const shared = a.tokens.filter(token => b.tokens.includes(token));
  const restA = a.tokens.filter(token => !shared.includes(token));
  const restB = b.tokens.filter(token => !shared.includes(token));
  const shortened = restA.every((token, index) => !restB[index] || token.startsWith(restB[index]) || restB[index].startsWith(token));
  return shared.length && shortened ? { level: 'near', text: 'One name is a shorter form of the other' } : { level: 'differs' };
}

function compareValues(a, b, { label, limit, unit, shortest }) {
  if (!a || !b) return { level: 'blank' };
  if (a === b) return { level: 'same', text: `Same ${label}` };
  // jane12@ and jane21@ are usually two people, so a changed number in an email is not a near match.
  if (label === 'email' && digits(a) !== digits(b)) return { level: 'differs' };
  if (label === 'phone number' && isSwap(a, b)) return { level: 'near', text: 'Phone numbers have two digits swapped' };
  const gap = Math.min(a.length, b.length) >= shortest ? distance(a, b, limit) : limit + 1;
  return gap <= limit ? { level: 'near', text: `${label === 'email' ? 'Emails' : 'Phone numbers'} differ by ${gap === 1 ? `one ${unit}` : `${gap} ${unit}s`}` } : { level: 'differs' };
}

function judge(a, b) {
  const name = compareNames(a, b);
  const email = compareValues(a.email, b.email, { label: 'email', limit: 2, unit: 'character', shortest: 8 });
  const phone = compareValues(a.phone, b.phone, { label: 'phone number', limit: 1, unit: 'digit', shortest: 7 });
  const contacts = [email, phone];
  const same = contacts.filter(found => found.level === 'same').length;
  const near = contacts.some(found => found.level === 'differs') ? 0 : contacts.filter(found => found.level === 'near').length;
  const alike = name.level === 'same' || name.level === 'near';
  const sameCity = a.city && a.city === b.city;
  const missing = name.level === 'same' && sameCity && !same && contacts.every(found => found.level === 'blank' || found.level === 'near');
  if (!(same === 2 || (same === 1 && name.level !== 'differs') || (near && alike) || missing)) return null;
  const reasons = [email, phone, name].filter(found => found.text).sort((x, y) => Number(y.level === 'same') - Number(x.level === 'same')).map(found => found.text);
  if (missing && !near) reasons.push('Same city', 'One row is missing contact details');
  return { a: a.index, b: b.index, reasons, score: same * 4 + near * 2 + (name.level === 'same' ? 2 : alike ? 1 : 0) };
}

/** A value shared by more rows than this is an office line or a placeholder, not a repeated customer. */
const GROUP_LIMIT = 12;
export const pairKey = (a, b) => `${Math.min(a, b)}:${Math.max(a, b)}`;

/** Only rows that share a name, sound, email or phone are compared, so a long list stays quick. */
export function findLookalikes(rows, types, apart = new Set()) {
  const columns = identityColumns(types);
  if (columns.email < 0 && columns.phone < 0) return [];
  const groups = new Map();
  for (const row of rows) {
    const person = describe(row, columns);
    for (const key of [person.email && `e${person.email}`, person.phone && `p${person.phone}`, person.sounds && `s${person.sounds}`]) {
      if (!key) continue;
      const group = groups.get(key);
      if (group) group.push(person); else groups.set(key, [person]);
    }
  }
  const pairs = new Map();
  for (const group of groups.values()) {
    if (group.length < 2 || group.length > GROUP_LIMIT) continue;
    for (let i = 0; i < group.length; i += 1) for (let j = i + 1; j < group.length; j += 1) {
      const key = pairKey(group[i].index, group[j].index);
      if (pairs.has(key) || apart.has(key)) continue;
      pairs.set(key, judge(group[i], group[j]));
    }
  }
  return [...pairs.values()].filter(Boolean).sort((x, y) => y.score - x.score || x.a - y.a || x.b - y.b);
}

// ---------- Combining two rows ----------

export const sameWords = (a, b) => a.trim().replace(/\s+/g, ' ').toLowerCase() === b.trim().replace(/\s+/g, ' ').toLowerCase();
/**
 * Suggest which row's value to keep in one column. `pick` is 'a', 'b', 'both',
 * or null when nothing shows which one is right and a person has to choose.
 */
/** Two ways of writing one phone number. */
const dialed = value => digits(value).replace(/^1(?=\d{10}$)/, '');
export const samePhone = (a, b, rule) => rule?.type === 'phone' && dialed(a).length >= 7 && dialed(a) === dialed(b);

export function suggestValue(a, b, rule) {
  if (a === b) return { pick: 'a' };
  if (!a.trim() || !b.trim()) return { pick: a.trim() ? 'a' : 'b' };
  // SMITH and Smith are the same answer. Keep the one with real capitals.
  if (sameWords(a, b)) return { pick: a === a.toUpperCase() || a === a.toLowerCase() ? 'b' : 'a' };
  // 5551234567 and (555) 123-4567 are one number. Keep the one written out.
  if (samePhone(a, b, rule)) return { pick: /\D/.test(b.trim()) && !/\D/.test(a.trim()) ? 'b' : 'a' };
  const broken = [a, b].map(value => Boolean(settle(value, rule).question));
  if (broken[0] !== broken[1]) return { pick: broken[0] ? 'b' : 'a' };
  if (rule.type === 'date' && !rule.birth && settle(a, rule).date && settle(b, rule).date) return { pick: settle(a, rule).date >= settle(b, rule).date ? 'a' : 'b' };
  if (rule.type === 'text' && a.includes(' ') && b.includes(' ') && a.toLowerCase() !== b.toLowerCase()) return { pick: 'both' };
  if (rule.type === 'name') {
    const [long, short] = a.length > b.length ? [a, b] : [b, a];
    const rest = words(long);
    if (words(short).every(word => rest.some(other => other.startsWith(word)))) return { pick: long === a ? 'a' : 'b' };
  }
  return { pick: null };
}
export const pickedValue = (a, b, pick) => (pick === 'both' ? `${a}; ${b}` : pick === 'b' ? b : a);
