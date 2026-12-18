/** What an email address and a US phone number look like. Only a certain match counts as one. */
export const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const digits = value => value.replace(/\D/g, '');
export const spaced = value => value.trim().replace(/[^\S\r\n]{2,}|[^\S\r\n ]/g, ' ');

// Area code and exchange never start with 0 or 1, and the number is grouped 3-3-4 or not at all.
const US_PHONE = /^(?:\+?1[\s.-]*)?(?:\(([2-9]\d\d)\)|([2-9]\d\d))[\s./-]*([2-9]\d\d)[\s./-]*(\d{4})(?:\s*(?:,|;)?\s*(?:x|ext\.?|extension|#)\s*(\d{1,6}))?$/i;
const DECIMAL = /^\d+\.\d+$/;

/** (816) 555-0100, with any extension, or null for anything that is not certainly a US number. */
export function readPhone(value) {
  const text = value.trim();
  const match = !DECIMAL.test(text) && text.match(US_PHONE);
  return match ? `(${match[1] ?? match[2]}) ${match[3]}-${match[4]}${match[5] ? ` ext. ${match[5]}` : ''}` : null;
}

/**
 * One plain question about a value that could not be settled.
 * @param many     the same thing said of a group, after a number: "169 phone numbers have no area code"
 * @param choices  answers it might have
 */
export const ask = (many, text, ...choices) => ({ many, text, choices });

// Slips of the finger in the few domains most lists are full of. Only certain ones: .cm and .co are real countries.
const DOMAIN_SLIPS = { gmial: 'gmail', gmai: 'gmail', gamil: 'gmail', gmal: 'gmail', gnail: 'gmail', yahooo: 'yahoo', yaho: 'yahoo', yhoo: 'yahoo', hotmial: 'hotmail', hotmal: 'hotmail', homail: 'hotmail', outlok: 'outlook', iclod: 'icloud', icoud: 'icloud' };
const ENDING_SLIPS = { con: 'com', cmo: 'com', ocm: 'com', vom: 'com', xom: 'com', comm: 'com', nte: 'net', ogr: 'org' };
/** The address it was surely meant to be, or null when nothing looks mistyped. */
export function emailSlip(value) {
  const match = value.trim().toLowerCase().match(/^([^\s@]+)@([^\s@.]+)((?:\.[^\s@.]+)*)\.([^\s@.]+)$/);
  if (!match) return null;
  const [, user, name, middle, ending] = match;
  const fixed = `${user}@${DOMAIN_SLIPS[name] ?? name}${middle}.${ENDING_SLIPS[ending] ?? ending}`;
  return fixed === value.trim().toLowerCase() ? null : fixed;
}

export function askEmail(value) {
  const slip = emailSlip(value);
  if (slip) return ask('emails look mistyped', 'This email looks mistyped.', slip);
  const tidied = value.trim().replace(/@{2,}/, '@').replace(/\s/g, '');
  return ask('emails look wrong', 'This email looks wrong.', ...(tidied !== value && EMAIL.test(tidied) ? [tidied] : []));
}
/** A complete number from another country: +44 20 7946 0958, or the way it is dialed at home, 0412 345 678. */
export function isForeignPhone(value) {
  const text = value.trim();
  const { length } = digits(text);
  if (!/^[+(]?\d[\d\s().\/-]*$/.test(text)) return false;
  return /^\+(?!1)/.test(text) ? length >= 8 && length <= 15 : /^\(?0/.test(text) && length >= 9 && length <= 15;
}
export const askPhone = value => (digits(value).length === 7 ? ask('phone numbers have no area code', 'This phone number has no area code.') : ask('phone numbers look wrong', 'This phone number looks wrong.'));
