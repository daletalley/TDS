import { DAY } from '../rules/values.js';

export const money = (value, digits = 2) => value.toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: digits, maximumFractionDigits: digits });
/** A count as people write it: 12,500, not 12500. */
export const whole = value => (typeof value === 'number' ? value.toLocaleString('en-US') : value);
export const signed = value => (value > 0 ? `+${whole(value)}` : value < 0 ? `−${whole(Math.abs(value))}` : '0');
export const shortDate = date => new Date(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
export const longDate = date => new Date(date).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
export const clock = date => new Date(date).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
export const dateOn = day => shortDate(Date.now() + day * DAY);

const startOfDay = date => new Date(date).setHours(0, 0, 0, 0);
export function dayName(date) {
  const days = Math.round((startOfDay(Date.now()) - startOfDay(date)) / DAY);
  if (days === 0) return 'Today';
  if (days === 1) return 'Yesterday';
  return new Date(date).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
}

const UNCHANGED = new Set(['gal', 'qt', 'pt', 'oz', 'lb', 'kg', 'g', 'l', 'ml', 'ft', 'in', 'm', 'cm', 'mm', 'pcs']);
/** “each” is how parts are counted, not a word for them, so it is left out. */
export function unitFor(quantity, unit) {
  if (unit === 'each') return '';
  if (quantity === 1 || UNCHANGED.has(unit.toLowerCase()) || /s$/i.test(unit)) return unit;
  if (/(x|ch|sh)$/i.test(unit)) return `${unit}es`;
  return /[^aeiou]y$/i.test(unit) ? `${unit.slice(0, -1)}ies` : `${unit}s`;
}
export const countOf = (quantity, unit) => `${whole(quantity)} ${unitFor(quantity, unit)}`.trim();
