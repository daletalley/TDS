/** Works out what each column holds, and how to read it. Anything in doubt is plain text, which is never changed. */
import { EMAIL, ask, askEmail, emailSlip, askPhone, digits, isForeignPhone, readPhone } from './patterns.js';
import { findOrder, findStyle, isDateLike, settleDate } from './dates.js';
import { readState } from './states.js';
import { isDateCode, isMask } from './formats.js';
import { findParticles, fixCapitals } from './names.js';

const PHONE_HEADER = /\b(phones?|telephone|tel|mobile|cell|cellphone|fax|sms|whatsapp|landline)\b|\bcontact (number|no)\b/;
const ID_HEADER = /\b(id|ids|sku|order|account|acct|invoice|reference|ref|code|barcode|upc|serial|policy|licen[sc]e|ssn|ein|vin|zip|zipcode|postal)\b|\b(member|customer|client|patient|employee|student|card|case|tracking|part) (number|no|num)\b/;
const AMOUNT_HEADER = /\b(qty|quantity|amount|price|total|balance)\b/;
const isCode = header => ID_HEADER.test(header) || AMOUNT_HEADER.test(header);
const PERSON_HEADER = /^(?:(?:customer|client|contact|guest|member|patient|student|employee|owner|attendee|tenant|billing|shipping|recipient) )?(?:(?:first|last|middle|full|given|family|maiden) )?(?:names?|surname)$|^(?:customer|client|contact|guest|patient|tenant|member|attendee|contact person)s?$|^(?:first|last|given|middle|surname|fname|lname)$/;
const BUSINESS_HEADER = /^(?:company|business|organi[sz]ation|account|vendor|supplier|employer|firm)(?: name)?$/;
const CITY_HEADER = /\b(city|town)$/;
const STATE_HEADER = /\b(state|state code|province)$/;
const BIRTH_HEADER = /\b(birth|birthday|birthdate|dob|born|bday)\b/;
/** customer_id, CustomerID and "Customer ID" all read as "customer id". */
const plainHeader = name => name.replace(/(\p{Ll})(\p{Lu})/gu, '$1 $2').replace(/[^\p{L}\d]+/gu, ' ').trim().toLowerCase();

const looksDialed = value => /^[+\d(][\d\s().+/-]*(?:[\s,;]*(?:x|ext\.?|extension|#)\s*\d+)?$/i.test(value) && digits(value).length >= 7 && digits(value).length <= 16;

/** Enough values to tell what a long column holds. */
const SAMPLE = 1000;

export function columnType(name, values) {
  const header = plainHeader(name);
  const filled = values.filter(value => value.trim()).slice(0, SAMPLE).map(value => value.trim());
  const share = test => (filled.length ? filled.filter(test).length / filled.length : 0);
  if (share(value => /[^\s@]@+[^\s@]/.test(value)) >= .6) return 'email';
  if (PHONE_HEADER.test(header)) { if (share(looksDialed) >= .3) return 'phone'; }
  else if (!isCode(header) && share(value => readPhone(value) && /\D/.test(value)) >= .6) return 'phone';
  if (!isCode(header) && share(isDateLike) >= .6) return 'date';
  if (STATE_HEADER.test(header) && share(readState) >= .5) return 'state';
  if (PERSON_HEADER.test(header)) return 'name';
  if (BUSINESS_HEADER.test(header)) return 'business';
  if (CITY_HEADER.test(header)) return 'city';
  return 'text';
}

const todayText = () => { const now = new Date(); return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`; };

/**
 * Everything needed to read one column: { type }, and more for dates and names.
 * @param dates  values that are real dates in an Excel file, as { text, date }. They can't be misread, so they prove nothing about the rest.
 */
export function ruleFor(name, values, { type = columnType(name, values), today = todayText(), dates = [] } = {}) {
  if (type === 'name') return { type, lower: findParticles(values) };
  if (type !== 'date') return { type };
  const style = findStyle([...values, ...dates.map(({ text }) => text)].filter(value => value.trim()));
  const found = findOrder(values);
  // With no typed dates to read, any order will do, so go by how Excel showed the real ones.
  const shown = found.why === 'unknown' && !found.either ? dates.map(({ text, date }) => orderShown(text, date)).find(Boolean) : null;
  return { type, ...found, ...(shown && { order: shown }), style, birth: BIRTH_HEADER.test(plainHeader(name)), today };
}
function orderShown(text, date) {
  const [first, second] = text.split(/[-/.]/).map(Number);
  const [, month, day] = date.split('-').map(Number);
  return month === day ? null : first === month && second === day ? 'month' : first === day && second === month ? 'day' : null;
}
export const columnRules = (source, today) => source.columns.map((name, column) => {
  const values = [];
  const dates = [];
  source.rows.forEach((row, index) => { const date = source.stored?.size && source.stored.get(`${index}:${column}`)?.date; if (date) dates.push({ text: row[column], date }); else values.push(row[column]); });
  const type = dates.length && dates.length >= values.filter(value => value.trim()).length * .6 ? 'date' : undefined;
  return ruleFor(name, values, { type, today, dates });
});

/** Should a number from an Excel file stay a number? Money, percentages and amounts do. IDs, ZIP codes and phones become text. */
export function keepsNumber(name, rule, { code }, value) {
  if (isDateCode(code)) return true;
  if (rule.type !== 'text' || isMask(code) || /@/.test(code)) return false;
  if (!/^(general|0)$/i.test(code)) return true;
  return AMOUNT_HEADER.test(plainHeader(name)) || mayHoldAmounts(name) && digits(value).length < 10;
}
/** Not a column of IDs, ZIP codes, phones or accounts. "Account balance" is still an amount. */
export function mayHoldAmounts(name) {
  const header = plainHeader(name);
  return AMOUNT_HEADER.test(header) || !ID_HEADER.test(header) && !PHONE_HEADER.test(header);
}

/**
 * What a rule makes of one value: { value } when it is certain, { value, question } when it is not.
 * With a question, the value is always exactly what went in.
 */
export function settle(value, rule) {
  if (!value.trim() || rule.type === 'text') return { value };
  const unsettled = question => ({ value, question });
  if (rule.type === 'email') return EMAIL.test(value.trim()) && !emailSlip(value) ? { value: value.toLowerCase() } : unsettled(askEmail(value));
  if (rule.type === 'phone') { const phone = readPhone(value); return phone ? { value: phone } : isForeignPhone(value) ? { value } : unsettled(askPhone(value)); }
  if (rule.type === 'date') return settleDate(value, rule);
  if (rule.type === 'state') { const state = readState(value); return state ? { value: state } : unsettled(ask('states weren’t recognized', 'Which state is this?')); }
  return fixCapitals(value, rule.type, rule.lower);
}
/** The fix each kind of column belongs to. */
export const FIX_FOR = { name: 'names', business: 'names', city: 'names', email: 'emails', phone: 'phones', date: 'dates', state: 'states' };
