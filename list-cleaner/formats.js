/** Shows a stored number the way Excel shows it, following the cell's format code. */
const BUILT_IN = {
  1: '0', 2: '0.00', 3: '#,##0', 4: '#,##0.00', 5: '"$"#,##0;("$"#,##0)', 6: '"$"#,##0;("$"#,##0)', 7: '"$"#,##0.00;("$"#,##0.00)', 8: '"$"#,##0.00;("$"#,##0.00)', 9: '0%', 10: '0.00%',
  14: 'm/d/yyyy', 15: 'd-mmm-yy', 16: 'd-mmm', 17: 'mmm-yy', 18: 'h:mm AM/PM', 19: 'h:mm:ss AM/PM', 20: 'h:mm', 21: 'h:mm:ss', 22: 'm/d/yyyy h:mm',
  37: '#,##0;(#,##0)', 38: '#,##0;(#,##0)', 39: '#,##0.00;(#,##0.00)', 40: '#,##0.00;(#,##0.00)', 41: '#,##0;(#,##0);"-"', 42: '"$"#,##0;("$"#,##0);"$""-"', 43: '#,##0.00;(#,##0.00);"-"', 44: '"$"#,##0.00;("$"#,##0.00);"$""-"', 49: '@'
};
export const formatCode = (id, custom) => custom ?? BUILT_IN[id] ?? 'General';

/** The code as a list of pieces: quoted or escaped text, and everything else. Colors, spacing and fill are dropped. */
const pieces = code => [...code.matchAll(/"([^"]*)"|\\(.)|\[\$([^\-\]]*)[^\]]*\]|\[[^\]]*\]|[_*].|([^"\\[_*]+)/g)].map(([, quoted, escaped, currency, plain]) => (plain === undefined ? { text: quoted ?? escaped ?? currency ?? '' } : { code: plain }));
const codeOnly = code => pieces(code).map(piece => piece.code ?? '').join('');
export const isDateCode = code => !/general/i.test(code) && /[ymdhs]/i.test(codeOnly(code));

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const two = number => String(number).padStart(2, '0');

/** Excel counts days from 1900 and believes 1900 was a leap year, so its first dates are one day off. */
export const serialToDate = serial => new Date(Math.round(((serial < 60 ? serial + 1 : serial) - 25569) * 86400) * 1000);
export const dateToSerial = iso => Date.parse(`${iso}T00:00:00Z`) / 86400000 + 25569;

function showDate(serial, code) {
  const date = serialToDate(serial);
  const [year, month, day, hour, minute, second] = [date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), date.getUTCHours(), date.getUTCMinutes(), date.getUTCSeconds()];
  const twelve = /[ap]m?\/pm?/i.test(codeOnly(code));
  let afterHour = false;
  return pieces(code.split(';')[0]).map(piece => (piece.text !== undefined ? piece.text : piece.code.replace(/y+|m+|d+|h+|s+(?:\.0+)?|am\/pm|a\/p/gi, token => {
    const size = token.length;
    const letter = token[0].toLowerCase();
    // After the hours, m means minutes.
    const minutes = letter === 'm' && size < 3 && afterHour;
    if (letter !== 'm' || minutes) afterHour = letter === 'h';
    if (letter === 'a') return hour < 12 ? 'AM' : 'PM';
    if (letter === 'y') return size < 3 ? two(year % 100) : String(year);
    if (minutes) return size === 2 ? two(minute) : String(minute);
    if (letter === 'm') return size > 3 ? MONTHS[month] : size === 3 ? MONTHS[month].slice(0, 3) : size === 2 ? two(month + 1) : String(month + 1);
    if (letter === 'd') return size > 3 ? DAYS[date.getUTCDay()] : size === 3 ? DAYS[date.getUTCDay()].slice(0, 3) : size === 2 ? two(day) : String(day);
    const number = letter === 'h' ? (twelve ? hour % 12 || 12 : hour) : second;
    return size >= 2 ? two(number) : String(number);
  }))).join('').trim();
}

function plainNumber(raw) {
  const value = Number(raw);
  return /e/i.test(String(value)) ? value.toLocaleString('en-US', { useGrouping: false, maximumFractionDigits: 20 }) : String(value);
}

/** 000-00-0000 and (###) ###-#### are filled from the right, so an ID keeps its leading zeros. */
export const isMask = code => (codeOnly(code.split(';')[0]).match(/[#0]+/g) ?? []).length > 1 && !/[.,?%/eE]/.test(codeOnly(code.split(';')[0])) || /^0{2,}$/.test(code);
function fillMask(raw, section) {
  let digits = raw;
  const slots = pieces(section).flatMap(piece => [...(piece.text ?? piece.code)].map(char => (piece.code && /[#0]/.test(char) ? { slot: char } : { char })));
  const first = slots.findIndex(({ slot }) => slot);
  return slots.reduceRight((shown, { slot, char }, index) => {
    if (!slot) return char + shown;
    const digit = index === first ? digits : digits.slice(-1);
    digits = digits.slice(0, -1);
    return (digit || (slot === '0' ? '0' : '')) + shown;
  }, '').trim();
}

function showNumber(raw, code) {
  const value = Number(raw);
  const sections = code.split(/;(?=(?:[^"]*"[^"]*")*[^"]*$)/);
  // Excel's own phone format: one shape up to a limit, another above it.
  const limit = code.match(/^\[<=(\d+)\]/);
  const masked = limit && value > Number(limit[1]) ? sections[1] : sections[0];
  if (/^\d+$/.test(raw) && masked && isMask(masked)) return fillMask(raw, masked);
  const section = value < 0 && sections[1] ? sections[1] : value === 0 && sections[2] ? sections[2] : sections[0];
  const parts = pieces(section);
  const shape = codeOnly(section);
  const digits = shape.match(/[#0?][#0?,]*(?:\.[#0?]*)?/);
  if (!digits) return parts.map(piece => piece.text ?? piece.code).join('').trim();
  // Fractions, scientific notation and thousands shown as 12K are rare, and the plain number is never wrong.
  if (/[eE/]/.test(shape) || /,$/.test(digits[0]) || shape.replace(digits[0], '').match(/[#0?]/)) return plainNumber(raw);
  const [whole, decimals = ''] = digits[0].split('.');
  const shown = Math.abs(shape.includes('%') ? value * 100 : value).toLocaleString('en-US', { useGrouping: whole.includes(','), minimumIntegerDigits: Math.max(1, (whole.match(/0/g) ?? []).length), minimumFractionDigits: (decimals.match(/0/g) ?? []).length, maximumFractionDigits: decimals.length });
  const text = parts.map(piece => piece.text ?? piece.code.replace(digits[0], shown)).join('').trim();
  return value < 0 && !sections[1] ? `-${text}` : text;
}

/** @param raw the number as the file stores it */
export function showStored(raw, code) {
  if (!Number.isFinite(Number(raw))) return raw;
  if (isDateCode(code)) return /\[[hms]+\]/i.test(code) || Number(raw) < 0 ? plainNumber(raw) : showDate(Number(raw), code);
  return /general|@/i.test(code) ? plainNumber(raw) : showNumber(raw, code);
}
