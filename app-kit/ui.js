/** Small DOM toolkit shared by the studio apps. Text is always set as text, never as HTML. */
const ICONS = {
  overview: '<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>',
  items: '<path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Z"/><path d="m4.5 7.8 7.5 4.2 7.5-4.2M12 12v8.6"/>',
  orders: '<path d="M6 3h9l4 4v14H6z"/><path d="M14.5 3v4.5H19M9.5 12h6M9.5 16h6"/>',
  activity: '<path d="M3 12h4l3-8 4 16 3-8h4"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  upload: '<path d="M12 16V4m0 0L7.5 8.5M12 4l4.500 4.500M4 16v4h16v-4"/>',
  download: '<path d="M12 4v12m0 0 4.500-4.500M12 16l-4.500-4.500M4 18v2h16v-2"/>',
  undo: '<path d="M9 7 4 12l5 5M4 12h10a6 6 0 0 1 6 6"/>',
  check: '<path d="m5 12.500 4.500 4.500L19 7.500"/>',
  alert: '<path d="M12 4 2.500 20h19L12 4Z"/><path d="M12 10v4.500M12 17.200v.1"/>',
  up: '<path d="m6 14 6-6 6 6"/>',
  down: '<path d="m6 10 6 6 6-6"/>',
  pin: '<path d="M9 4h6l-1 6 3 3v2H7v-2l3-3-1-6ZM12 15v5"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.700 0l3-3a4 4 0 0 0-5.700-5.700l-1 1M14 10a4 4 0 0 0-5.700 0l-3 3a4 4 0 0 0 5.700 5.700l1-1"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16v4Z"/>',
  external: '<path d="M14 5h5v5M19 5l-8 8M17 14v5H5V7h5"/>',
  print: '<path d="M7 9V4h10v5M7 17H4v-7h16v7h-3M7 14h10v6H7z"/>',
  columns: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16M15 4v16"/>'
};

export function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', 'icon');
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = ICONS[name];
  return svg;
}

export function h(tag, props = {}, ...children) {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (name.startsWith('on')) element.addEventListener(name.slice(2).toLowerCase(), value);
    else if (name === 'key') element.dataset.key = value;
    else if (name === 'style') for (const [key, part] of Object.entries(value)) element.style.setProperty(key, part);
    else if (['value', 'checked', 'indeterminate'].includes(name)) element[name] = value;
    else element.setAttribute(name, value === true ? '' : value);
  }
  element.append(...children.flat(Infinity).filter(child => child !== null && child !== undefined && child !== false));
  return element;
}

export const button = (label, onclick, { kind = '', icon: name, ...props } = {}) =>
  h('button', { type: 'button', class: `button ${kind}`.trim(), onclick, ...props }, name && icon(name), label && h('span', {}, label));

const findKey = (root, key) => key && [...root.querySelectorAll('[data-key]')].find(node => node.dataset.key === key);

/** Replace a region while keeping keyboard focus, the text cursor and table scroll where they were. */
export function render(root, ...nodes) {
  const active = root.contains(document.activeElement) ? document.activeElement : null;
  const key = active?.dataset.key;
  const cursor = active?.matches('input[type=search],input[type=text]') ? [active.selectionStart, active.selectionEnd] : null;
  const scroll = root.querySelector('.table-wrap')?.scrollLeft;
  root.replaceChildren(...nodes.flat().filter(Boolean));
  if (scroll) root.querySelector('.table-wrap')?.scrollTo({ left: scroll });
  const next = findKey(root, key);
  next?.focus({ preventScroll: true });
  if (next && cursor) next.setSelectionRange(...cursor);
}

/** Native dialog: the browser handles the focus trap and Escape. `build` runs again on refresh(). */
export function openDialog({ label, className = '', build }) {
  const openerKey = document.activeElement?.dataset?.key;
  const dialog = h('dialog', { class: `dialog ${className}`.trim(), 'aria-label': label });
  const close = () => dialog.close();
  const refresh = () => render(dialog, build({ close, refresh }));
  dialog.addEventListener('click', event => { if (event.target === dialog) close(); });
  dialog.addEventListener('close', () => {
    dialog.remove();
    if (!document.activeElement || document.activeElement === document.body) findKey(document, openerKey)?.focus({ preventScroll: true });
  });
  refresh();
  document.body.append(dialog);
  dialog.showModal();
  return { close, refresh, element: dialog };
}

export const dialogHeader = (title, detail, close) => h('header', { class: 'dialog-head' },
  h('div', {}, h('h2', {}, title), detail && h('p', { class: 'muted' }, detail)),
  button('', close, { kind: 'quiet square', icon: 'close', 'aria-label': 'Close', key: 'dialog-close' }));

let toastTimer;
export function toast(message, action) {
  let region = document.querySelector('.toast');
  if (!region) { region = h('div', { class: 'toast', role: 'status' }); region.popover = 'manual'; document.body.append(region); }
  const hide = () => region.matches(':popover-open') && region.hidePopover();
  hide();
  region.replaceChildren(h('span', {}, message), ...(action ? [h('button', { type: 'button', onclick: () => { hide(); action.run(); } }, action.label)] : []));
  region.showPopover();
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hide, action ? 7000 : 3500);
}

export function download(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type: `${type};charset=utf-8` }));
  h('a', { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const plural = (count, one, many = `${one}s`) => `${count.toLocaleString()} ${count === 1 ? one : many}`;

export async function copyText(text, message) {
  try { await navigator.clipboard.writeText(text); toast(message); }
  catch { toast('Copying is blocked in this browser.'); }
}
