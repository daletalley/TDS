/** Reads dates without guessing. A date that could mean two things is left as typed and becomes a question. */
import { ask } from './patterns.js';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const MANY = 'dates aren’t clear';
const isReal = (year, month, day) => month >= 1 && month <= 12 && day >= 1 && day <= new Date(Date.UTC(year, month, 0)).getUTCDate();
const iso = (year, month, day) => `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

/** Takes a date apart. Slashed dates come back as `first` and `second`, because their order is not known yet. */
export function splitDate(value) {
  const text = value.trim();
  if (text.length < 6 || text.length > 24 || !/\d/.test(text)) return null;
  let match = text.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (match) return { year: match[1], month: Number(match[2]), day: Number(match[3]) };
  match = text.match(/^(\d{1,2})([-/.])(\d{1,2})\2(\d{4}|\d{2})$/);
  if (match) return { year: match[4], first: Number(match[1]), second: Number(match[3]), mark: match[2], padded: [match[1], match[3]].some(part => part[0] === '0'), bare: [match[1], match[3]].some(part => part.length === 1) };
  match = text.match(/^([a-z]{3,9})\.? (\d{1,2})(?:st|nd|rd|th)?,? (\d{4})$/i);
  const written = match ? [match[1], match[2], match[3]] : (match = text.match(/^(\d{1,2})(?:st|nd|rd|th)? ([a-z]{3,9})\.?,? (\d{4})$/i)) && [match[2], match[1], match[3]];
  if (!written) return null;
  const month = MONTHS.findIndex(name => name.toLowerCase().startsWith(written[0].toLowerCase()) || (written[0].toLowerCase() === 'sept' && name === 'September')) + 1;
  return month ? { year: written[2], month, day: Number(written[1]), written: written[0].length > 3 && written[0].toLowerCase() !== 'sept' ? 'long' : 'short', dayLeads: /^\d/.test(text) } : null;
}
export const isDateLike = value => {
  const parts = splitDate(value);
  return Boolean(parts) && (parts.first === undefined ? isReal(Number(parts.year), parts.month, parts.day) : (parts.first <= 12 || parts.second <= 12) && Math.max(parts.first, parts.second) <= 31);
};

/** Which way round a column writes its slashed dates, going only by dates that can be read one way. */
export function findOrder(values) {
  let month = 0;
  let day = 0;
  let either = 0;
  for (const value of values) {
    const parts = splitDate(value);
    if (parts?.first === undefined) continue;
    const { first, second } = parts;
    if (first <= 12 && second <= 12) either += Number(first !== second);
    else if (first <= 12 && second <= 31) month += 1;
    else if (second <= 12 && first <= 31) day += 1;
  }
  // With nothing that reads two ways, there is nothing to ask: each date says which way round it is.
  if (month && day) return either ? { order: null, why: 'mixed' } : { order: month >= day ? 'month' : 'day', why: 'clear' };
  if (month || day) return { order: month ? 'month' : 'day', why: 'evidence' };
  return { order: null, why: 'unknown', either };
}

// ---------- Writing dates the way the list already does ----------

/** How one date is written: "3/9/2026" gives { kind: 'slash', mark: '/', padded: false, short: false }. */
function styleOf(value) {
  const parts = splitDate(value);
  if (!parts) return null;
  if (parts.first !== undefined) return { kind: 'slash', mark: parts.mark, padded: parts.padded, short: parts.year.length === 2 };
  return parts.written ? { kind: 'written', month: parts.written, dayLeads: parts.dayLeads } : { kind: 'iso' };
}
/** The one style a column is written in: whatever most of its dates use. Null when that is something we can't write. */
export function findStyle(values) {
  const styles = values.map(styleOf);
  const most = items => { const tally = new Map(); for (const item of items) tally.set(item, (tally.get(item) ?? 0) + 1); return [...tally].sort((a, b) => b[1] - a[1])[0]?.[0]; };
  const kind = most(styles.map(style => style?.kind ?? null));
  const same = styles.filter(style => style?.kind === kind);
  if (kind === 'slash') return { kind, mark: most(same.map(style => style.mark)), padded: same.some(style => style.padded) && !values.some(value => splitDate(value)?.bare), short: same.every(style => style.short) };
  if (kind === 'written') return { kind, month: most(same.map(style => style.month)), dayLeads: most(same.map(style => style.dayLeads)) };
  return kind ? { kind } : null;
}
function writeDate(date, style, order) {
  const { year, month, day } = splitDate(date);
  if (style.kind === 'iso') return date;
  if (style.kind === 'written') {
    const name = style.month === 'long' ? MONTHS[month - 1] : MONTHS[month - 1].slice(0, 3);
    return style.dayLeads ? `${day} ${name} ${year}` : `${name} ${day}, ${year}`;
  }
  const parts = (order === 'day' ? [day, month] : [month, day]).map(part => String(part).padStart(style.padded ? 2 : 1, '0'));
  return [...parts, style.short ? year.slice(2) : year].join(style.mark);
}
/** The Excel format that shows a date the way this one is written. The order comes from the rule that read it. */
export function styleCode(value, order) {
  const style = styleOf(value);
  if (style.kind === 'iso') return 'yyyy\\-mm\\-dd';
  if (style.kind === 'written') { const month = style.month === 'long' ? 'mmmm' : 'mmm'; return style.dayLeads ? `d\\ ${month}\\ yyyy` : `${month}\\ d\\,\\ yyyy`; }
  const parts = style.padded ? ['mm', 'dd'] : ['m', 'd'];
  const mark = style.mark === '/' ? '/' : `\\${style.mark}`;
  return [...(order === 'day' ? parts.reverse() : parts), style.short ? 'yy' : 'yyyy'].join(mark);
}

/** A two-digit year, or null when both centuries are possible. */
function fullYear(short, { birth, today }) {
  const now = Number(today.slice(0, 4));
  const recent = 2000 + short;
  if (birth) return recent > now ? recent - 100 : now - (recent - 100) <= 110 ? null : recent;
  return recent <= now + 1 ? recent : null;
}

/**
 * @param rule  { order: 'month' | 'day' | null, why, style, birth, today }
 * @returns { date } as YYYY-MM-DD, or { question } when it is not certain
 */
export function readDate(value, rule) {
  const parts = splitDate(value);
  if (!parts) return { question: ask(MANY, 'What date is this?') };
  const short = parts.year.length === 2;
  const year = short ? fullYear(Number(parts.year), rule) : Number(parts.year);
  let { month, day } = parts;
  if (parts.first !== undefined) {
    const { first, second } = parts;
    const trial = year ?? 2000;
    if (!isReal(trial, first, second) && !isReal(trial, second, first)) return { question: noSuchDate(first <= 12 ? first : second, first <= 12 ? second : first) };
    if (first !== second && !rule.order) {
      const readings = first <= 12 && second <= 12 ? { month: `${MONTHS[first - 1]} ${second}`, day: `${MONTHS[second - 1]} ${first}` } : null;
      return { question: { ...ask(MANY, readings ? `Is ${value.trim()} ${readings.month} or ${readings.day}?` : 'Is the month first or the day first?'), order: true, readings } };
    }
    // The rule settles dates that read two ways. 25/12 is December 25 whatever the rule says.
    const dayFirst = rule.order === 'day' ? second <= 12 : first > 12;
    [month, day] = dayFirst ? [second, first] : [first, second];
  }
  if (!isReal(year ?? 2000, month, day)) return { question: noSuchDate(month, day) };
  if (year === null) return { question: { century: true, ...ask(MANY, `Is the year 19${parts.year} or 20${parts.year}?`, ...[1900, 2000].map(century => iso(century + Number(parts.year), month, day)).filter(date => !rule.birth || date <= rule.today)) } };
  const date = iso(year, month, day);
  if (rule.birth && date > rule.today) return { question: ask(MANY, 'This birthday is in the future. What is the date?') };
  return { date };
}
const noSuchDate = (month, day) => ask(MANY, month > 12 ? `There is no month ${month}. What is the date?` : `${MONTHS[month - 1]} has no day ${day}. What is the date?`);

/**
 * A date in its column's own style: { value, date }, or { value, question } with the value untouched.
 * While the order of a column is unknown nothing is rewritten into it, so the column never ends up more mixed than it was.
 */
export function settleDate(value, rule) {
  const { date, question } = readDate(value, rule);
  // A column of two-digit years stays that way, so it doesn't matter which century one of them means.
  if (question) return question.century && rule.style?.short ? { value } : { value, question };
  return { value: restyle(value, date, rule), date };
}
export function restyle(value, date, { style, order }) {
  return !style || (style.kind === 'slash' && !order) ? value : writeDate(date, style, order);
}

/** 2026-03-09 as "March 9, 2026". */
export const longDate = date => { const { year, month, day } = splitDate(date); return `${MONTHS[month - 1]} ${day}, ${year}`; };
