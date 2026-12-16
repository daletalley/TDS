/** Small parts that several screens share. */
import { h, icon } from '../../app-kit/ui.js';
import { REASONS, fullness, itemStatus, STATUS } from '../domain.js';
import { signed } from './format.js';
import { fills, moves } from './motion.js';

export const levelBar = item => fullness(item) !== null && h('span', { class: `level ${itemStatus(item)}`, 'aria-hidden': 'true' }, h('span', { style: { '--fill': fullness(item) }, ...fills(`bar-${item.id}`) }));

/** An empty bin in its rack, drawn above whatever an empty screen says. */
export const emptyBin = () => h('span', { class: 'empty-bin', 'aria-hidden': 'true' }, h('span', { class: 'well' }));

/** “Low” or “Out”, and nothing when there is plenty. */
export const statusWord = item => itemStatus(item) !== 'ok' && h('strong', { class: `word ${itemStatus(item)}`, ...moves(`word-${item.id}-${itemStatus(item)}`, 'pop') }, STATUS[itemStatus(item)]);

/** What a history entry did: the change, and why. A recount says what was corrected instead. */
export const changeCells = ({ delta, balance, reason, note }, name) => [
  h('span', { class: 'delta' }, reason === 'counted' ? '' : signed(delta)),
  h('span', {}, name && h('strong', { class: 'part-name' }, name),
    h('span', { class: name ? 'quiet' : '' }, reason === 'counted' ? `Count fixed, was ${balance - delta}` : [REASONS[reason], !/^PO-\d+$/.test(note) && note].filter(Boolean).join(', ')))
];

/** A key that can run out. It only says it is off, because a disabled one would drop the keyboard’s place on the page. */
export const usable = (on, run) => (on ? { onclick: run } : { 'aria-disabled': 'true' });

/** A number with a big minus and plus either side. `onset` gets the text, so half-typed numbers are not corrected. */
export function stepper({ value, label, key, onset, least = 0, ...props }) {
  const step = delta => () => onset(String(Math.max(least, (Number.parseInt(value, 10) || 0) + delta)));
  return h('div', { class: 'stepper', keep: key },
    h('button', { type: 'button', key: `${key}-less`, keep: `${key}-less`, 'aria-label': `${label}: one less`, ...usable(Number(value) > least, step(-1)) }, '−'),
    h('input', { type: 'text', inputmode: 'numeric', autocomplete: 'off', key, keep: key, 'aria-label': label, value, 'aria-invalid': readWhole(value) === null ? 'true' : null, oninput: event => onset(event.target.value), ...props }),
    h('button', { type: 'button', key: `${key}-more`, keep: `${key}-more`, 'aria-label': `${label}: one more`, onclick: step(1) }, '+'));
}

/** The whole number someone typed, or null. */
export const readWhole = text => (/^\d{1,7}$/.test(String(text).trim()) ? Number(text) : null);

export const backLink = (href, label) => h('a', { class: 'back', href, key: 'back' }, h('span', { 'aria-hidden': 'true' }, icon('undo')), label);
