/** Finds columns of money typed as text, so they can be added up in Excel and still look the same. */
import { showStored } from './formats.js';

/** 12.50, 1,234.50, $5, -$5.00, $-5.00 and ($5.00). A leading zero, as in 007.50, means it isn't an amount. */
const AMOUNT = /^(?:\((\$?)([\d,.]+)\)|(-?)(\$?)(-?)([\d,.]+))$/;
const PLAIN = /^(?:0|[1-9]\d{0,12}|[1-9]\d{0,2}(?:,\d{3}){1,4})(\.\d\d)?$/;

/** One amount as { number, code }, or null unless that shows exactly what was typed. */
function readAmount(value, grouped) {
  const match = value.match(AMOUNT);
  if (!match) return null;
  const [, inside, wrapped, before, after, late, open] = match;
  const digits = wrapped ?? open;
  const cents = digits.match(PLAIN);
  const dollar = inside || after;
  if (!cents || (!cents[1] && !dollar) || (late && (before || !dollar))) return null;
  const amount = digits.replace(/,/g, '');
  const commas = digits.includes(',') || (grouped && Number(amount) < 1000);
  const shape = `${commas ? '#,##0' : '0'}${cents[1] ? '.00' : ''}`;
  const sign = dollar ? '"$"' : '';
  const code = `${sign}${shape}${wrapped ? `;(${sign}${shape})` : late ? `;${sign}-${shape}` : ''}`;
  const number = `${wrapped || before || late ? '-' : ''}${amount}`;
  return showStored(number, code) === value ? { number, code } : null;
}

/**
 * Every value of one column as a number, or null if any filled one is not plainly an amount.
 * @returns a Map from the value as typed to { number, code }
 */
export function readAmounts(values) {
  const filled = [...new Set(values)].filter(Boolean);
  const grouped = filled.some(value => value.includes(','));
  const amounts = new Map();
  for (const value of filled) {
    const amount = readAmount(value, grouped);
    if (!amount) return null;
    amounts.set(value, amount);
  }
  return amounts;
}
