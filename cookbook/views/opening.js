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

/** A recipe that isn't here: deleted, or a link from somewhere else. A deleted one can be put back from here. */
export function missingView(gone, putBack) {
  return h('section', { class: 'opening' },
    h('h1', {}, gone ? `“${gone.title}” was deleted` : 'This recipe isn’t in your cookbook'),
    h('p', {}, gone ? 'Put it back to open it again. Everything in it is just as it was.' : 'It may have been deleted, or saved on another device. Recipes are kept on the device they were added on.'),
    h('div', { class: 'actions' }, gone && button('Put it back', () => putBack(gone), { kind: 'primary', key: 'missing-back' }), h('a', { class: `button ${gone ? '' : 'primary'}`.trim(), href: '#', key: 'missing-home' }, 'All recipes')));
}
