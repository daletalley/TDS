import { h, button } from '../../app-kit/ui.js';

const asked = new Set();
/** A library recipe on its way. Without internet, one never opened before can't come, and the page says so. */
export function openingView(id, failed, fetch) {
  if (!asked.has(id) && !failed) { asked.add(id); fetch().finally(() => asked.delete(id)); }
  return h('section', { class: 'opening', 'aria-live': 'polite' },
    failed ? [h('h1', {}, navigator.onLine ? 'This recipe didn’t open' : 'This recipe isn’t on this device yet'),
      h('p', {}, navigator.onLine ? 'The recipe library didn’t answer. Try again in a moment.' : 'Recipes from the library are kept for offline use after they have been opened once, or after a visit while the device was idle. Connect to the internet to open this one.'),
      h('div', { class: 'actions' }, button('Try again', fetch, { kind: 'primary', key: 'open-again' }), h('a', { class: 'button', href: '#', key: 'opening-back' }, 'Back to recipes'))]
      : h('p', { class: 'library-note', role: 'status' }, 'Opening the recipe…'));
}
