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
// Endings that are safe to put a missing dot in front of, after a known website name: "gmailcom" is surely gmail.com.
const KNOWN_ENDINGS = ['com', 'net', 'org', 'edu', 'gov'];
const KNOWN_NAMES = new Set(['gmail', 'yahoo', 'hotmail', 'outlook', 'icloud', 'aol', 'live', 'msn', 'comcast', 'att', 'verizon', 'me', 'mac', 'protonmail', 'example', ...Object.keys(DOMAIN_SLIPS)]);

/**
 * The common slips in an email, each said in plain words, and the address it was surely meant to be.
 * `fixed` is null when nothing looks mistyped, or when the right address can't be told for certain.
 * Handles a comma for a dot, spaces inside, a doubled @, dots at the end or doubled, a missing dot
 * before the ending ("gmailcom"), and finger slips in the ending (".con") and in the big website names.
 */
export function emailTypos(value) {
  const original = value.trim();
  const why = [];
  let text = original;
  let sure = true;
  if (/\s/.test(text)) { text = text.replace(/\s+/g, ''); why.push('It has a space in it. Emails have none.'); }
  if (/@{2,}/.test(text)) { text = text.replace(/@{2,}/g, '@'); why.push('It has two @ signs in a row. An email has one.'); }
  const at = (text.match(/@/g) || []).length;
  if (!at) return { fixed: null, why: [...why, 'It’s missing the @ between the name and the website.'] };
  if (at > 1) return { fixed: null, why: [...why, 'It has more than one @. An email has one.'] };
  const [user, rest] = text.toLowerCase().split('@');
  let domain = rest;
  if (/[,;]/.test(domain)) { domain = domain.replace(/[,;]/g, '.'); why.push(`It has a ${/,/.test(rest) ? 'comma' : 'semicolon'} where a dot should be.`); }
  if (/\.{2,}/.test(domain)) { domain = domain.replace(/\.{2,}/g, '.'); why.push('It has two dots in a row.'); }
  if (/\.$/.test(domain)) { domain = domain.replace(/\.+$/, ''); why.push('It ends with a dot. Emails end with letters, like .com.'); }
  if (/^\./.test(domain)) { domain = domain.replace(/^\.+/, ''); why.push('It has a dot right after the @.'); }
  if (domain && !domain.includes('.')) {
    const ending = KNOWN_ENDINGS.find(end => domain.endsWith(end) && KNOWN_NAMES.has(domain.slice(0, -end.length)));
    if (ending) { why.push(`It’s missing the dot before “${ending}”.`); domain = `${domain.slice(0, -ending.length)}.${ending}`; } else sure = false;
  }
  const parts = domain.split('.');
  if (parts.length > 1) {
    const last = parts.at(-1);
    if (ENDING_SLIPS[last]) { why.push(`“.${last}” looks like a typo for “.${ENDING_SLIPS[last]}”.`); parts[parts.length - 1] = ENDING_SLIPS[last]; }
    if (DOMAIN_SLIPS[parts[0]]) { why.push(`“${parts[0]}” looks like a typo for “${DOMAIN_SLIPS[parts[0]]}”.`); parts[0] = DOMAIN_SLIPS[parts[0]]; }
  }
  const fixed = `${user}@${parts.join('.')}`;
  return { fixed: sure && why.length && EMAIL.test(fixed) && fixed !== original.toLowerCase() ? fixed : null, why };
}
/** The address it was surely meant to be, or null when nothing looks mistyped. */
export const emailSlip = value => emailTypos(value).fixed;

export function askEmail(value) {
  const { fixed } = emailTypos(value);
  return fixed ? ask('emails look mistyped', 'This email looks mistyped.', fixed) : ask('emails look wrong', 'This email looks wrong.');
}
/** A complete number from another country: +44 20 7946 0958, or the way it is dialed at home, 0412 345 678. */
export function isForeignPhone(value) {
  const text = value.trim();
  const { length } = digits(text);
  if (!/^[+(]?\d[\d\s().\/-]*$/.test(text)) return false;
  return /^\+(?!1)/.test(text) ? length >= 8 && length <= 15 : /^\(?0/.test(text) && length >= 9 && length <= 15;
}
export const askPhone = value => (digits(value).length === 7 ? ask('phone numbers have no area code', 'This phone number has no area code.') : ask('phone numbers look wrong', 'This phone number looks wrong.'));
