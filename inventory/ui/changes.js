/** The one way to change the saved workspace, and to undo it. */
import { ValidationError, findItem, recordMovement } from '../domain.js';
import { countOf, whole } from './format.js';
import { notify, store } from './session.js';

const KEPT = 30;
const TAP_WINDOW = 5000;

// Each step remembers the workspace before and after it. It can be undone only while its “after” is what is saved.
let steps = [];
const lastStep = () => (steps.at(-1)?.after === store.data ? steps.at(-1) : null);
export const lastChange = () => lastStep()?.label;

let queue = Promise.resolve();
function inTurn(task) {
  const result = queue.then(task);
  queue = result.catch(() => {});
  return result;
}

const explain = error => (error instanceof ValidationError ? error.message : 'Couldn’t save on this device. Nothing was changed.');
const remember = step => { steps = [...steps, step].slice(-KEPT); };
const left = item => `${item.name}: ${countOf(item.quantity, item.unit)} left.`;

/**
 * Save a change and offer to undo it. Field errors are thrown back to the form that asked.
 * `label` names the change under “More”, and `itemId` lets undo say how many there are again.
 */
export const change = (update, message, { onSaved, itemId, label = message.replace(/\.$/, '') } = {}) => inTurn(async () => {
  let before;
  try { await store.commit(current => { before = current; return update(current); }); }
  catch (error) {
    if (error instanceof ValidationError && !error.fields.order) throw error;
    notify(explain(error));
    return false;
  }
  remember({ before, after: store.data, itemId, label });
  onSaved?.();
  notify(message, { label: 'Undo', run: undo });
  return true;
});

const WORDS = { used: ['Used', 'used'], received: ['Added', 'added'], damaged: ['Took off', 'took off'] };

/** Use, add, or write off some of a part, and say what is left. */
export function moveStock(item, reason, amount, options) {
  const delta = reason === 'received' ? amount : -amount;
  const [done, undoing] = WORDS[reason];
  return change(workspace => recordMovement(workspace, { itemId: item.id, delta, reason }), `${done} ${whole(amount)}. ${left({ ...item, quantity: item.quantity + delta })}`, { ...options, itemId: item.id, label: `${undoing} ${whole(amount)} ${item.name}` });
}

/** One tap on minus or plus. Taps on the same part in quick succession count as a single change. */
export const tapStock = (itemId, delta) => inTurn(async () => {
  let step;
  let joined;
  try {
    await store.commit(current => {
      const last = lastStep();
      joined = last?.tapped === itemId && Date.now() - last.at < TAP_WINDOW && last.after === current ? last : null;
      const before = joined?.before ?? current;
      const total = (joined?.total ?? 0) + delta;
      step = { before, itemId, tapped: itemId, total, at: Date.now(), label: `${total < 0 ? 'used' : 'added'} ${Math.abs(total)} ${findItem(current, itemId).name}` };
      return total ? recordMovement(before, { itemId, delta: total, reason: total < 0 ? 'used' : 'received' }) : before;
    });
  } catch (error) { return notify(explain(error)); }
  if (joined) steps = steps.slice(0, -1);
  if (step.total) remember({ ...step, after: store.data });
  const now = findItem(store.data, itemId);
  const diff = step.total ? ` (${step.total < 0 ? '−' : '+'}${Math.abs(step.total)})` : '';
  notify(`${now.name}: ${countOf(now.quantity, now.unit)} left${diff}.`, step.total ? { label: 'Undo', run: undo } : undefined);
});

/** Puts things back and says what is true now. */
export const undo = () => inTurn(async () => {
  const step = lastStep();
  if (!step) return;
  try { await store.commit(() => step.before); }
  catch (error) { return notify(explain(error)); }
  steps = steps.slice(0, -1);
  const item = step.itemId && findItem(store.data, step.itemId);
  notify(item ? `Undone. ${left(item)}` : `Undone: ${step.label}.`);
});
