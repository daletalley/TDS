/** A short list of actions in a dialog: a sheet from the bottom on a phone, a panel on a desktop. */
import { dialogHeader, h, openDialog } from '../../app-kit/ui.js';

/** `entries` are [label, run] pairs, with an optional line saying what it does. Anything falsy is left out. */
export function openMenu(title, entries) {
  const dialog = openDialog({
    label: title, className: 'menu',
    build: ({ close }) => [dialogHeader(title, null, close),
      h('ul', {}, entries.filter(Boolean).map(([label, run, note]) => h('li', {}, h('button', { type: 'button', onclick: () => { close(); run(); } }, note ? h('span', { class: 'menu-words' }, h('span', {}, label), h('span', { class: 'menu-note' }, note)) : label))))]
  });
  dialog.element.querySelector('li button').focus({ focusVisible: false });
}
