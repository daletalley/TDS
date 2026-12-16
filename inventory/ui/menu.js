/** A short list of actions in a dialog: a sheet from the bottom on a phone, a panel on a desktop. */
import { dialogHeader, h, openDialog } from '../../app-kit/ui.js';

/** `entries` are [label, run] pairs. Anything falsy is left out. */
export function openMenu(title, entries) {
  const dialog = openDialog({
    label: title, className: 'menu',
    build: ({ close }) => [dialogHeader(title, null, close),
      h('ul', {}, entries.filter(Boolean).map(([label, run]) => h('li', {}, h('button', { type: 'button', onclick: () => { close(); run(); } }, label))))]
  });
  dialog.element.querySelector('li button').focus({ focusVisible: false });
}
