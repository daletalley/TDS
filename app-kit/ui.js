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

/** What an element with `keep` was built with: its handlers, looked up when called, and the state it set. */
const built = new WeakMap();
function listen(element, type, handler) {
  const { handlers } = built.get(element);
  if (!(type in handlers)) element.addEventListener(type, event => handlers[type]?.call(element, event));
  handlers[type] = handler;
}

/** `keep: 'name'` lets an element last from one render() to the next. See render(). */
export function h(tag, props = {}, ...children) {
  const element = document.createElement(tag);
  if (props.keep) built.set(element, { handlers: {}, state: Object.fromEntries(['value', 'checked', 'indeterminate'].filter(name => name in props).map(name => [name, name === 'value' ? props.value ?? '' : Boolean(props[name])])) });
  for (const [name, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (name.startsWith('on') && props.keep) listen(element, name.slice(2).toLowerCase(), value);
    else if (name.startsWith('on')) element.addEventListener(name.slice(2).toLowerCase(), value);
    else if (name === 'key' || name === 'keep') element.dataset[name] = value;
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

/** Gives a lasting element everything its new copy was built with, except its children. */
function update(element, copy) {
  for (const { name } of [...element.attributes]) if (!copy.hasAttribute(name)) element.removeAttribute(name);
  for (const { name, value } of copy.attributes) if (element.getAttribute(name) !== value) element.setAttribute(name, value);
  const { handlers, state } = built.get(copy) ?? { handlers: {}, state: {} };
  if (!built.has(element)) built.set(element, { handlers: {}, state: {} });
  for (const type of Object.keys(built.get(element).handlers)) if (!(type in handlers)) listen(element, type, null);
  for (const [type, handler] of Object.entries(handlers)) listen(element, type, handler);
  for (const [name, value] of Object.entries(state)) if (element[name] !== value) element[name] = value;
}

/** Puts `nodes` in a parent, using the lasting element in `old` wherever a node is only its new copy. */
function fill(parent, nodes, old, done) {
  const last = node => {
    const name = node.dataset?.keep && `${node.localName} ${node.dataset.keep}`;
    const element = old.get(name);
    old.delete(name);
    if (element) done.add(element);
    return element && element !== node ? element : null;
  };
  const list = nodes.map(node => ({ node, element: last(node) }));
  const wanted = new Set(list.map(({ node, element }) => element ?? node));
  const stale = [...parent.childNodes].filter(node => !wanted.has(node));
  const clear = () => stale.forEach(node => { if (!done.has(node)) node.remove(); });
  if (!old.size && !done.size) clear();
  let at = parent.firstChild;
  for (const node of wanted) {
    while (at && !wanted.has(at)) at = at.nextSibling;
    if (node === at) at = at.nextSibling; else move(node, parent, at);
  }
  for (const { node, element } of list) {
    if (element) replace(node, element, old, done);
    else if (old.size && node.querySelectorAll) for (const copy of node.querySelectorAll('[data-keep]')) {
      const lasting = node.contains(copy) && last(copy);
      if (!lasting) continue;
      move(lasting, copy.parentNode, copy);
      copy.remove();
      replace(copy, lasting, old, done);
    }
  }
  clear();
}
function replace(copy, element, old, done) {
  const picked = element.localName === 'select' && ('value' in (built.get(copy)?.state ?? {}) || copy.querySelector('[selected]') ? copy.value : element.value);
  update(element, copy);
  fill(element, [...copy.childNodes], old, done);
  if (picked !== false) element.value = picked;
}
/** Where the browser can, a move keeps focus and scrolling. `arrived` notes what was put in, where animations can start. */
let arrived = null;
function move(node, parent, before) {
  arrived?.add(node);
  if (parent.moveBefore && node.parentNode && node.getRootNode() === parent.getRootNode()) parent.moveBefore(node, before);
  else parent.insertBefore(node, before);
}

// Asking the browser for animations takes time for every animation on the page, however few are asked about. So render()
// first finds the elements a looping animation could be on, from the style sheets, and asks only when one has started.
let sheetsRead = [];
let loopSelectors = [];
function loopRules() {
  const sheets = [...document.styleSheets, ...document.adoptedStyleSheets];
  if (sheets.length === sheetsRead.length && sheets.every((sheet, index) => sheet === sheetsRead[index])) return loopSelectors;
  sheetsRead = sheets;
  const found = new Set();
  const read = (rules, nested) => {
    for (const rule of rules) {
      if (rule instanceof CSSKeyframesRule) continue;
      const style = rule.style;
      // A view transition's pseudo-elements are the page's, never part of a region.
      if (style && !rule.selectorText?.includes('::view-transition') && /infinite|var\(/.test(`${style.getPropertyValue('animation')} ${style.getPropertyValue('animation-iteration-count')}`)) {
        // A pseudo-element's animation is looked for on its element. A rule inside another, or one this cannot read, means any element.
        const selector = !nested && rule.selectorText?.replace(/::?(before|after|marker|first-line|first-letter)\b|::[\w-]+(\([^)]*\))?/g, '');
        try { document.createDocumentFragment().querySelector(selector || '*'); found.add(selector || '*'); } catch { found.add('*'); }
      }
      if (rule.cssRules) read(rule.cssRules, nested || Boolean(style) || rule.constructor.name === 'CSSScopeRule');
    }
  };
  for (const sheet of sheets) { try { read(sheet.cssRules, false); } catch { /* A sheet from elsewhere cannot be read. */ } }
  loopSelectors = [...found];
  return loopSelectors;
}
const PARTS = ['', '::before', '::after'];
/** The looping animations an element and its ::before and ::after are running, by name. */
const loops = element => {
  const found = new Set();
  for (const part of PARTS) {
    const { animationName, animationIterationCount } = getComputedStyle(element, part || null);
    if (animationName === 'none' || !animationIterationCount.includes('infinite')) continue;
    for (const name of animationName.split(', ')) found.add(`${part} ${name}`);
  }
  return found;
};
const loopingIn = (root, selectors) => {
  const found = new Set();
  for (const selector of selectors) for (const element of root.querySelectorAll(selector)) found.add(element);
  return found;
};
/**
 * Puts looping animations that started in this render on the shared clock: ones on what was put in, and new ones on
 * elements that lasted. `lasting` holds the looping animations each kept element ran before. One that only just started
 * has no start time yet, so one that was already running is left where it is.
 */
function syncLoops(root, lasting) {
  const selectors = loopRules();
  if (!selectors.length || (!arrived.size && !lasting.size)) return;
  const putIn = element => {
    for (let node = element; node && node !== root; node = node.parentElement) if (arrived.has(node)) return true;
    return false;
  };
  const started = new Set();
  for (const element of loopingIn(root, selectors)) {
    const had = putIn(element) ? null : lasting.get(element);
    if (had === undefined) continue;
    if ([...loops(element)].some(name => !had?.has(name))) started.add(element);
  }
  if (!started.size) return;
  for (const animation of root.getAnimations({ subtree: true })) {
    if (!(animation instanceof CSSAnimation) || !started.has(animation.effect?.target) || animation.startTime !== null) continue;
    if (animation.effect.getTiming().iterations === Infinity && animation.playState === 'running') animation.startTime = 0;
  }
}

/**
 * Replace a region while keeping keyboard focus, the text cursor and table scroll where they were.
 * Looping animations that start here share one clock, so a rebuilt element carries on where the old one was.
 *
 * An element built with `keep: 'name'` (one of each name and tag) is not rebuilt: the one on the page stays, and takes on
 * the new one's attributes, children, handlers, and any value or checked state it was given. Its handlers must not use
 * references to elements made in the same build, itself included: those may be copies that were thrown away. Use event.currentTarget.
 */
export function render(root, ...nodes) {
  const active = root.contains(document.activeElement) ? document.activeElement : null;
  const key = active?.dataset.key;
  const cursor = active?.matches('input[type=search],input[type=text]') ? [active.selectionStart, active.selectionEnd] : null;
  const scroll = root.querySelector('.table-wrap')?.scrollLeft;
  const next = nodes.flat().filter(Boolean).map(node => (node instanceof Node ? node : document.createTextNode(node)));
  const old = new Map([...root.querySelectorAll('[data-keep]')].reverse().map(node => [`${node.localName} ${node.dataset.keep}`, node]));
  const looping = loopRules().length ? loopingIn(root, loopRules()) : new Set();
  const lasting = new Map([...old.values()].map(element => [element, looping.has(element) ? loops(element) : new Set()]));
  const outer = arrived;
  arrived = new Set();
  try {
    fill(root, next, old, new Set());
    syncLoops(root, lasting);
  } finally { arrived = outer; }
  if (scroll) root.querySelector('.table-wrap')?.scrollTo({ left: scroll });
  const again = active && root.contains(active) ? active : findKey(root, key);
  if (again !== document.activeElement) again?.focus({ preventScroll: true });
  if (again && cursor && (again.selectionStart !== cursor[0] || again.selectionEnd !== cursor[1])) again.setSelectionRange(...cursor);
}

const calm = matchMedia('(prefers-reduced-motion: reduce)');
const openDialogs = () => document.querySelectorAll('dialog[open]');

/** What was last pressed, and where it was, so a window can open from there. A shortcut key has no place. */
let pressed = null;
window.addEventListener('click', event => {
  const element = event.target.closest?.('button, a, label, summary, [role=option], [data-key]');
  pressed = element && { element, box: element.getBoundingClientRect(), at: performance.now() };
}, true);
window.addEventListener('keydown', () => { pressed = null; }, true);

/** Sets --from, the point a window grows out of and folds back into. */
function aim(element, box) {
  element.style.setProperty('--from', `${box.left + box.width / 2 - element.offsetLeft}px ${box.top + box.height / 2 - element.offsetTop}px`);
}

/** Back to what opened a window, or its redrawn copy, or the page when it is gone. */
function giveFocus(opener) {
  if (!opener) return;
  for (const element of [opener, findKey(document, opener.dataset.key), document.querySelector('main')]) {
    element?.focus({ preventScroll: true });
    if (element && document.activeElement === element) return;
  }
}

/** The page's styles, for a stand-in that lives where page selectors cannot reach. */
let styles = null;
const pageStyles = () => styles ??= [...document.styleSheets].map(({ cssRules, media, href }) => {
  const copy = new CSSStyleSheet({ media: media.mediaText, baseURL: href ?? document.baseURI });
  copy.replaceSync([...cssRules].map(rule => rule.cssText).join('\n'));
  return copy;
});

let handing = null;
/**
 * Lets something be seen leaving. `hide` takes it away at once, and a stand-in plays the animation named by the
 * element's --leave property. Without one, it is simply gone. The stand-in is in a closed shadow root, so nothing
 * can press it, read it out or mistake it for the real one.
 */
export function leave(element, hide) {
  const look = getComputedStyle(element);
  if (calm.matches || document.hidden || look.display === 'none' || !look.getPropertyValue('--leave')) { hide(); return; }
  const stage = document.createElement('div');
  const ghost = document.createElement('div');
  for (const { name, value } of element.attributes) if (name !== 'popover') ghost.setAttribute(name, value);
  // It starts from how the real one looks now, even halfway through arriving.
  for (const name of ['display', 'inset', 'margin', 'width', 'height', 'color', 'opacity', 'transform', 'translate', 'scale']) ghost.style.setProperty(name, look.getPropertyValue(name));
  Object.assign(ghost.style, { position: 'fixed', maxWidth: 'none', maxHeight: 'none', animation: 'var(--leave)' });
  const settled = look.transform === 'none';
  const { backgroundColor, backdropFilter, opacity } = getComputedStyle(element, '::backdrop');
  const scrolled = [element, ...element.querySelectorAll('*')].filter(node => node.scrollTop || node.scrollLeft).map(node => [node === element ? ghost : node, node.scrollTop, node.scrollLeft]);
  hide();
  ghost.append(...element.childNodes);
  const room = stage.attachShadow({ mode: 'closed' });
  room.adoptedStyleSheets = pageStyles();
  room.append(ghost);
  Object.assign(stage, { inert: true, ariaHidden: 'true', popover: 'manual' });
  Object.assign(stage.style, { width: '0', height: '0', margin: '0', padding: '0', border: '0', overflow: 'visible', background: 'none' });
  document.body.append(stage);
  stage.showPopover();
  for (const [node, top, left] of scrolled) { node.scrollTop = top; node.scrollLeft = left; }
  const home = settled && document.activeElement !== document.body && !document.activeElement.matches('main') && document.activeElement.getBoundingClientRect();
  if (home && home.bottom > 0 && home.top < innerHeight) aim(ghost, home);
  const leaving = ghost.getAnimations({ subtree: true }).filter(animation => animation.effect.target === ghost || animation.cancel());
  const dim = element.localName === 'dialog' && stage.animate([{ backgroundColor, backdropFilter, opacity }, { backgroundColor, backdropFilter, opacity: 0 }], { pseudoElement: '::backdrop', duration: 180, easing: 'ease-out', fill: 'forwards' });
  Promise.allSettled(leaving.map(animation => animation.finished)).then(() => stage.remove());
  handing = dim;
  requestAnimationFrame(() => { if (handing === dim) handing = null; });
}

// Sheets that take the whole screen on a phone hold one history entry between them, so swipe-back closes the sheet instead of leaving the app.
let holding = 0;
// Set while the entry is being given back, so two sheets closing together step Back once between them.
let stepping = false;
/** An entry no sheet is holding, after a reload or Forward, is just the page: the next sheet takes one of its own. */
const letGo = () => { if (!holding && !stepping && history.state?.sheet === true) history.replaceState({ ...history.state, sheet: false }, ''); };
letGo();
window.addEventListener('popstate', letGo);
window.addEventListener('pageshow', letGo);
function holdHistory(dialog) {
  if (!holding && history.state?.sheet !== true) history.pushState({ ...history.state, sheet: true }, '');
  holding += 1;
  dialog.addEventListener('close', () => {
    holding -= 1;
    // One sheet handing over to the next keeps the entry.
    setTimeout(() => {
      if (holding || stepping || history.state?.sheet !== true) return;
      stepping = true;
      // This Back is the sheet's own: windows opened since it closed stay open, and a sheet that opened meanwhile takes a new entry.
      // Every listener for this popstate sees `stepping` before it is cleared.
      // The Back lands where the sheet's entry was opened from. A link followed while it is on its way is undone by it, so it is followed again once the Back is home.
      const home = location.href;
      let meanwhile = '';
      const settle = () => {
        window.removeEventListener('popstate', step);
        clearTimeout(late);
        setTimeout(() => {
          stepping = false;
          if (holding) { if (history.state?.sheet !== true) history.pushState({ ...history.state, sheet: true }, ''); }
          else if (meanwhile && location.href === home) location.assign(meanwhile);
        });
      };
      const step = () => { if (location.href === home) settle(); else meanwhile = location.href; };
      // A Back that never comes home, because another Back went past it, still ends the step.
      const late = setTimeout(settle, 1000);
      window.addEventListener('popstate', step);
      history.back();
    });
  }, { once: true });
}

/** Native dialog: the browser handles the focus trap and Escape. `build` runs again on refresh(). */
export function openDialog({ label, className = '', build, backCloses = false }) {
  const opener = document.activeElement !== document.body ? document.activeElement : pressed?.element;
  const dialog = h('dialog', { class: `dialog ${className}`.trim(), 'aria-label': label });
  const close = () => dialog.close();
  const messages = () => dialog.querySelectorAll(':scope > :popover-open');
  const refresh = () => render(dialog, build({ close, refresh }), [...messages()]);
  dialog.close = () => {
    if (!dialog.open) return;
    messages().forEach(message => { if (message.from && (dialog.contains(message.from) || !message.from.isConnected)) message.from = opener; moveMessage(message, document.body); });
    leave(dialog, () => {
      HTMLDialogElement.prototype.close.call(dialog);
      dialog.remove();
      if (document.activeElement === document.body) giveFocus(opener);
    });
    document.querySelectorAll('body > :is(.toast, .shell-note):popover-open').forEach(raise);
    linger();
  };
  dialog.addEventListener('click', event => { if (event.target === dialog) close(); });
  dialog.addEventListener('cancel', event => { if (event.target === dialog) close(); });
  // Back closes it, unless the Back is one a sheet took to give up its entry.
  const back = () => { if (!stepping) close(); };
  dialog.addEventListener('close', () => { window.removeEventListener('popstate', back); dialog.remove(); });
  window.addEventListener('popstate', back);
  refresh();
  document.body.append(dialog);
  // One window straight after another shares the dimmed page behind them.
  if (handing) { handing.cancel(); dialog.classList.add('follows'); }
  dialog.showModal();
  if (backCloses) holdHistory(dialog);
  if (pressed && performance.now() - pressed.at < 1000) aim(dialog, pressed.box);
  return { close, refresh, element: dialog };
}

export const dialogHeader = (title, detail, close) => h('header', { class: 'dialog-head' },
  h('div', {}, h('h2', {}, title), detail && h('p', { class: 'muted' }, detail)),
  button('', close, { kind: 'quiet square', icon: 'close', 'aria-label': 'Close', key: 'dialog-close' }));

/** Above everything opened since it appeared. */
const raise = message => { message.hidePopover(); message.showPopover(); };
/** Into or out of a window without arriving a second time. Only what is inside an open window can be pressed. */
function moveMessage(message, host) {
  if (message.parentElement === host) return;
  if (host.moveBefore) { host.moveBefore(message, null); return; }
  host.append(message);
  message.style.transition = 'none';
  message.showPopover();
  requestAnimationFrame(() => { message.style.transition = ''; });
}

let toastTimer;
let toastTime = 0;
let hideToast = () => {};
/** Counts down again from the start, and waits while someone is reaching for the button or a window covers it. */
function linger() {
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    const region = document.querySelector('.toast:popover-open');
    const reached = region?.querySelector('button') && (region.matches(':focus-within') || (matchMedia('(hover: hover)').matches && region.matches(':hover')));
    if (reached || (region?.parentElement === document.body && openDialogs().length)) linger(); else hideToast();
  }, toastTime);
}

/** The message changes size from the old words to the new. Only a number changing needs no announcement. */
function settle(region, before, words) {
  const after = region.getBoundingClientRect();
  if (Math.abs(after.top - before.top) < 80) region.animate([{ transformOrigin: '0 0', transform: `translate(${before.left - after.left}px, ${before.top - after.top}px) scale(${before.width / after.width}, ${before.height / after.height})` }, { transformOrigin: '0 0', transform: 'none' }], { duration: 240, easing: 'cubic-bezier(.2, .8, .2, 1)' });
  words.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: 'ease-out' });
}
const withoutNumbers = text => text.replace(/[\d,.]+/g, '');

export function toast(message, action) {
  const host = [...openDialogs()].at(-1) ?? document.body;
  let region = document.querySelector('.toast');
  if (!region) { region = h('div', { class: 'toast', role: 'status' }); region.popover = 'manual'; host.append(region); }
  const before = !calm.matches && region.getClientRects().length > 0 && region.getBoundingClientRect();
  const old = region.querySelector('span')?.textContent ?? '';
  const held = region.contains(document.activeElement);
  if (!held) region.from = document.activeElement === document.body ? null : document.activeElement;
  hideToast = () => {
    if (!region.matches(':popover-open')) return;
    const focused = region.contains(document.activeElement);
    region.hidePopover();
    if (focused) giveFocus(region.from ?? document.querySelector('main'));
  };
  const words = h('span', {}, message);
  // It can still be pressed while it leaves, but only once.
  let used = false;
  const act = action && h('button', { type: 'button', onclick: () => { if (used) return; used = true; hideToast(); action.run(); } }, action.label);
  region.replaceChildren(words, ...(act ? [act] : []));
  if (region.matches(':popover-open')) { moveMessage(region, host); raise(region); } else { host.append(region); region.showPopover(); }
  if (held) (act ?? region.from)?.focus({ preventScroll: true });
  if (before && withoutNumbers(old) !== withoutNumbers(message)) queueMicrotask(() => settle(region, before, words));
  toastTime = action ? 7000 : 3500;
  linger();
}

/** `message` is for screens that do not already say where the file went. A CSV starts with a byte order mark, so Excel reads it as UTF-8. */
const lastSaved = new Map();
export function download(name, text, type, message) {
  // A double or triple tap saves one file, not "name-1.csv" and "name-2.csv" next to it.
  const now = Date.now();
  if (now - (lastSaved.get(name) ?? -Infinity) < 1500) return false;
  lastSaved.set(name, now);
  const marked = type === 'text/csv' && typeof text === 'string' && !text.startsWith('\uFEFF') ? `\uFEFF${text}` : text;
  const url = URL.createObjectURL(new Blob([marked], { type: `${type};charset=utf-8` }));
  h('a', { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  if (message) toast(`${message} Look in your Downloads folder.`);
  return true;
}

export const plural = (count, one, many = `${one}s`) => `${count.toLocaleString()} ${count === 1 ? one : many}`;

export async function copyText(text, message) {
  try { await navigator.clipboard.writeText(text); toast(message); }
  catch { toast('Copying is blocked in this browser.'); }
}
