/** The saved workspace, what the screens are showing, and messages. */
import { createStore } from '../../app-kit/store.js';
import { h, toast } from '../../app-kit/ui.js';
import { buildTimeline, fromLegacyItems, restoreWorkspace } from '../domain.js';
import { demoWorkspace } from '../demo.js';

/** Bring across anything saved in the original Inventory tool. */
async function fromFirstVersion() {
  const items = await window.TDSStorage.get('tds:inventory:v1');
  return Array.isArray(items) && items.length ? fromLegacyItems(items) : null;
}

export const store = createStore({
  storage: window.TDSStorage, key: 'tds:inventory:v2', initial: demoWorkspace,
  restore: async saved => restoreWorkspace(saved) ?? fromFirstVersion()
});

/** Amounts changed on the order list. Kept for this visit, so a reload does not lose them. */
const AMOUNTS = 'tds:inventory:order-amounts';
function savedAmounts() {
  try { return new Map(JSON.parse(sessionStorage.getItem(AMOUNTS))); } catch { return new Map(); }
}
function keepAmounts() {
  try { sessionStorage.setItem(AMOUNTS, JSON.stringify([...view.amounts])); } catch { /* They still last until the page closes. */ }
}

export const view = {
  query: '', amount: '1', arriving: null, amounts: savedAmounts(),
  setAmount(itemId, text) { view.amounts.set(itemId, text); keepAmounts(); },
  forgetAmounts(itemIds) { itemIds.forEach(itemId => view.amounts.delete(itemId)); keepAmounts(); }
};

let repaint = () => {};
export const onRefresh = callback => { repaint = callback; };
export const refresh = () => repaint();

let timeline = { workspace: null };
/** Rebuilt when the data changes, or when the page has been open for an hour. */
export function currentTimeline() {
  if (timeline.workspace !== store.data || Date.now() - timeline.now > 3600000) timeline = { ...buildTimeline(store.data), workspace: store.data };
  return timeline;
}

const NEAR_BOTTOM = 180;
let shownAt = 0;
/** A message outside an open dialog cannot be clicked, so show it inside. */
export function notify(message, action) {
  const host = [...document.querySelectorAll('dialog[open]')].at(-1) ?? document.body;
  const region = document.querySelector('.toast');
  if (region?.parentElement !== host) {
    region?.remove();
    const moved = h('div', { class: 'toast', role: 'status' });
    moved.popover = 'manual';
    host.append(moved);
  }
  toast(message, action);
  // Never on top of what was just pressed: someone taking three off the shelf presses the same button again.
  // The sticky button at the bottom is the exception: the message already rises above it there.
  const active = document.activeElement;
  const pressed = active?.closest('.main-action') ? null : active?.getBoundingClientRect();
  document.querySelector('.toast').classList.toggle('high', pressed?.height < 200 && pressed.bottom > window.innerHeight - NEAR_BOTTOM);
  shownAt = Date.now();
}

/** On a new screen, an older message is out of place. One from the press that led here stays. */
export function clearOldMessage() {
  const region = document.querySelector('.toast:popover-open');
  if (region && Date.now() - shownAt > 300) region.hidePopover();
}
