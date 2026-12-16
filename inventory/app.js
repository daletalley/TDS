import { h, button, render, openDialog, dialogHeader, toast, download, icon, plural } from '../app-kit/ui.js';
import * as stock from './domain.js';
import { createStore } from '../app-kit/store.js';
import { demoWorkspace } from './demo.js';

const main = document.querySelector('#main');
const store = createStore({ storage: window.TDSStorage, key: 'tds:inventory:v2', initial: demoWorkspace, restore: async saved => saved ?? fromFirstVersion() });
const view = { query: '', status: '', location: '', sort: 'status', descending: false, selected: new Set() };

/** Bring across anything saved in the original Inventory tool. */
async function fromFirstVersion() {
  const items = await window.TDSStorage.get('tds:inventory:v1');
  return Array.isArray(items) && items.length ? stock.fromLegacyItems(items) : null;
}

const money = (value, digits = 2) => value.toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: digits, maximumFractionDigits: digits });
const signed = value => (value > 0 ? `+${value}` : `−${Math.abs(value)}`);
const relative = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
function when(date) {
  const minutes = Math.round((new Date(date) - Date.now()) / 60000);
  if (minutes > -60) return minutes > -2 ? 'just now' : relative.format(minutes, 'minute');
  if (minutes > -60 * 24) return relative.format(Math.round(minutes / 60), 'hour');
  if (minutes > -60 * 24 * 7) return relative.format(Math.round(minutes / 1440), 'day');
  return new Date(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

/** Save a change and offer to undo it. Validation errors go back to the form that asked. */
async function change(update, message) {
  try {
    await store.commit(update);
    toast(message, { label: 'Undo', run: () => store.undo().catch(error => toast(error.message)) });
    return true;
  } catch (error) {
    if (error instanceof stock.ValidationError && error.fields && !error.fields.order) throw error;
    toast(error.message);
    return false;
  }
}

const statusTag = item => h('span', { class: `tag ${stock.itemStatus(item)}` }, stock.STATUS[stock.itemStatus(item)]);
const orderTag = order => h('span', { class: `tag ${{ draft: '', ordered: 'low', received: 'ok' }[order.status]}` }, { draft: 'Draft', ordered: 'On the way', received: 'Received' }[order.status]);
const pageHead = (title, detail, ...actions) => h('div', { class: 'page-head' }, h('div', {}, h('h1', {}, title), h('p', {}, detail)), h('div', { class: 'actions' }, actions));
const card = (title, action, ...content) => h('section', { class: 'card' }, h('header', { class: 'card-head' }, h('h2', {}, title), action), content);
const movementRow = (entry, showItem = true) => h('li', {},
  h('span', { class: `delta ${entry.delta > 0 ? 'in' : ''}` }, signed(entry.delta)),
  h('div', { class: 'grow' },
    h('div', { class: 'truncate' }, showItem ? entry.itemName : stock.REASONS[entry.reason]),
    h('div', { class: 'small muted truncate' }, [showItem && stock.REASONS[entry.reason], entry.note, `${entry.balance} left`].filter(Boolean).join(' · '))),
  h('time', { class: 'small muted', datetime: entry.at }, when(entry.at)));

async function createOrders(items) {
  const before = store.data.orders.length;
  const made = stock.draftOrders(store.data, items).orders.length - before;
  if (await change(workspace => stock.draftOrders(workspace, items), `${plural(made, 'draft order')} created.`)) {
    view.selected.clear();
    location.hash = '#/orders';
  }
}

/** A small gauge. Half full means the item is right at its minimum. */
const level = item => h('span', { class: `level ${item.quantity <= item.minimum ? 'low' : ''}`, 'aria-hidden': 'true' }, h('span', { style: { '--fill': `${Math.min(100, item.minimum ? (item.quantity / item.minimum) * 50 : 100)}%` } }));

// ---------- Pages ----------

function overviewPage(workspace) {
  const summary = stock.summarize(workspace);
  const reorder = stock.needsOrder(workspace);
  const metric = (label, value, note) => h('div', {}, h('dt', {}, label), h('dd', {}, value), h('dd', {}, note));
  const largest = summary.categories[0]?.value || 1;
  return [
    pageHead('Overview', 'What’s on the shelf, and what needs you today.', button('Add item', () => itemForm(), { kind: 'primary', icon: 'plus', key: 'add' })),
    h('dl', { class: 'card metrics' },
      metric('Stock value', money(summary.value, 0), plural(workspace.items.length, 'item')),
      metric('Running low', summary.low, 'At or under minimum'),
      metric('Out of stock', summary.out, summary.out ? 'Needs ordering now' : 'Nothing is out'),
      metric('On the way', money(summary.incoming, 0), plural(summary.openOrders, 'open order'))),
    h('div', { class: 'columns' },
      card('Reorder now', reorder.length > 0 && button('Create orders', () => createOrders(), { kind: 'primary', key: 'create-orders' }),
        reorder.length
          ? h('ul', { class: 'rows' }, reorder.map(item => h('li', {},
            h('div', { class: 'grow' }, h('button', { type: 'button', class: 'link', key: `low-${item.id}`, onclick: () => itemDrawer(item.id) }, item.name), h('div', { class: 'small muted' }, `${item.quantity} left, minimum ${item.minimum} · ${item.supplier}`), level(item)),
            h('span', { class: 'small number' }, `Order ${stock.reorderQuantity(workspace, item)}`), statusTag(item))))
          : h('div', { class: 'empty' }, h('h2', {}, 'Nothing to reorder'), h('p', {}, 'Every item is stocked or already on the way.'))),
      h('div', { class: 'stack' },
        card('Value by category', null, h('ul', { class: 'bars card-body' }, summary.categories.map(({ name, value }) => h('li', {}, h('span', {}, name), h('span', { class: 'number' }, money(value, 0)), h('span', { class: 'track' }, h('span', { style: { '--share': `${(value / largest) * 100}%` } })))))),
        card('Recent activity', h('a', { class: 'link', href: '#/activity' }, 'See all'), h('ul', { class: 'rows' }, workspace.movements.slice(0, 5).map(entry => movementRow(entry))))))
  ];
}

function itemsPage(workspace) {
  const items = stock.findItems(workspace, view);
  const visible = new Set(items.map(item => item.id));
  view.selected = new Set([...view.selected].filter(itemId => visible.has(itemId)));
  const chosen = items.filter(item => view.selected.has(item.id));
  const set = (name, value) => { view[name] = value; update(); };
  const sortHead = (name, label, className = '') => {
    const active = view.sort === name;
    return h('th', { class: className, scope: 'col', 'aria-sort': active ? (view.descending ? 'descending' : 'ascending') : 'none' },
      h('button', { type: 'button', key: `sort-${name}`, onclick: () => { view.descending = active && !view.descending; set('sort', name); } }, label, active && icon(view.descending ? 'down' : 'up')));
  };
  const toggle = (itemId, on) => { view.selected[on ? 'add' : 'delete'](itemId); update(); };
  return [
    pageHead('Items', `${plural(workspace.items.length, 'item')} across ${plural(new Set(workspace.items.map(item => item.location)).size, 'location')}`,
      button('Import', importDialog, { icon: 'upload', key: 'import' }),
      button('Export', () => download('inventory-items.csv', stock.exportItems(items), 'text/csv'), { icon: 'download', key: 'export', disabled: !items.length }),
      button('Add item', () => itemForm(), { kind: 'primary', icon: 'plus', key: 'add' })),
    h('div', { class: 'toolbar' },
      h('label', { class: 'search' }, icon('search'), h('span', { class: 'sr-only' }, 'Search items'), h('input', { type: 'search', key: 'search', placeholder: 'Search name, SKU, or supplier', value: view.query, oninput: event => set('query', event.target.value) })),
      h('select', { key: 'status', 'aria-label': 'Status', onchange: event => set('status', event.target.value) }, [['', 'Any status'], ['attention', 'Needs attention'], ...Object.entries(stock.STATUS)].map(([value, label]) => h('option', { value, selected: view.status === value }, label))),
      h('select', { key: 'location', 'aria-label': 'Location', onchange: event => set('location', event.target.value) }, ['', ...new Set(workspace.items.map(item => item.location).sort())].map(value => h('option', { value, selected: view.location === value }, value || 'All locations')))),
    h('section', { class: 'card', 'aria-label': 'Item list' },
      chosen.length > 0 && h('div', { class: 'selection' }, h('strong', { class: 'push' }, `${chosen.length} selected`), button('Order selected', () => createOrders(chosen), { key: 'order-selected' }), button('Clear', () => { view.selected.clear(); update(); }, { kind: 'quiet', key: 'clear-selected' })),
      items.length ? h('div', { class: 'table-wrap' }, h('table', { class: 'items-table' },
        h('thead', {}, h('tr', {},
          h('th', { class: 'check', scope: 'col' }, h('input', { type: 'checkbox', key: 'select-all', 'aria-label': 'Select all shown', checked: chosen.length === items.length, indeterminate: chosen.length > 0 && chosen.length < items.length, onchange: event => { view.selected = new Set(event.target.checked ? visible : []); update(); } })),
          sortHead('name', 'Item'), sortHead('location', 'Location', 'optional'), sortHead('quantity', 'On hand', 'end'), h('th', { class: 'end optional', scope: 'col' }, 'Minimum'), sortHead('status', 'Status', 'optional'), sortHead('value', 'Value', 'end optional'))),
        h('tbody', {}, items.map(item => h('tr', {},
          h('td', { class: 'check' }, h('input', { type: 'checkbox', key: `select-${item.id}`, 'aria-label': `Select ${item.name}`, checked: view.selected.has(item.id), onchange: event => toggle(item.id, event.target.checked) })),
          h('td', {}, h('div', { class: 'item-name' }, h('button', { type: 'button', class: 'link', key: `item-${item.id}`, onclick: () => itemDrawer(item.id) }, item.name), h('span', { class: 'small muted' }, `${item.sku} · ${item.category}`), h('span', { class: 'mobile-meta' }, statusTag(item)))),
          h('td', { class: 'optional' }, item.location),
          h('td', { class: 'end number' }, h('strong', {}, item.quantity), ` ${item.unit}`, level(item)),
          h('td', { class: 'end number muted optional' }, item.minimum),
          h('td', { class: 'optional' }, statusTag(item)),
          h('td', { class: 'end number optional' }, money(stock.itemValue(item))))))))
        : h('div', { class: 'empty' }, h('h2', {}, 'No matching items'), button('Clear filters', () => { Object.assign(view, { query: '', status: '', location: '' }); update(); }, { key: 'clear-filters' })))
  ];
}

function ordersPage(workspace) {
  return [
    pageHead('Orders', 'Draft it, place it, and receive it into stock.', button('Order low stock', () => createOrders(), { kind: 'primary', icon: 'plus', key: 'create-orders', disabled: !stock.needsOrder(workspace).length })),
    h('section', { class: 'card', 'aria-label': 'Purchase orders' }, workspace.orders.length
      ? h('ul', { class: 'rows' }, workspace.orders.map(order => h('li', {},
        h('div', { class: 'grow' }, h('button', { type: 'button', class: 'link', key: `order-${order.id}`, onclick: () => orderDrawer(order.id) }, `${order.number} · ${order.supplier}`), h('div', { class: 'small muted' }, `${plural(order.lines.length, 'item')} · ${when(order.receivedAt ?? order.orderedAt ?? order.createdAt)}`)),
        h('span', { class: 'number' }, money(stock.orderTotal(order))), orderTag(order))))
      : h('div', { class: 'empty' }, h('h2', {}, 'No orders yet'), h('p', {}, 'When something runs low, start an order from here.')))
  ];
}

const activityPage = workspace => [
  pageHead('Activity', 'Every stock change, with the reason behind it.'),
  h('section', { class: 'card', 'aria-label': 'Stock changes' }, workspace.movements.length
    ? h('ul', { class: 'rows' }, workspace.movements.slice(0, 200).map(entry => movementRow(entry)))
    : h('div', { class: 'empty' }, h('h2', {}, 'No activity yet')))
];

// ---------- Dialogs ----------

/** Keep a drawer in step with the workspace for as long as it is open. */
function liveDrawer(label, build) {
  let unsubscribe;
  const drawer = openDialog({ label, className: 'drawer', build });
  unsubscribe = store.subscribe(() => drawer.refresh());
  drawer.element.addEventListener('close', () => unsubscribe());
}

const showErrors = (form, error) => {
  if (!(error instanceof stock.ValidationError)) throw error;
  form.querySelectorAll('small').forEach(node => node.remove());
  form.querySelectorAll('[aria-invalid]').forEach(node => { node.removeAttribute('aria-invalid'); node.removeAttribute('aria-describedby'); });
  const inputs = Object.entries(error.fields).map(([name, message]) => {
    const input = form.elements[name];
    input.setAttribute('aria-invalid', 'true');
    input.setAttribute('aria-describedby', `error-${name}`);
    input.after(h('small', { id: `error-${name}` }, message));
    return input;
  });
  inputs[0]?.focus();
};

function itemDrawer(itemId) {
  let mode = 'used';
  liveDrawer('Item details', ({ close }) => {
    const { data: workspace } = store;
    const item = workspace.items.find(entry => entry.id === itemId);
    if (!item) { queueMicrotask(close); return [h('p', { class: 'dialog-body' }, 'This item was removed.')]; }
    const incoming = stock.onOrder(workspace, itemId);
    const adjust = async event => {
      event.preventDefault();
      const form = event.currentTarget;
      const amount = Number(form.elements.quantity.value);
      const delta = { used: -amount, damaged: -amount, received: amount, counted: amount - item.quantity }[mode];
      try {
        if (form.elements.quantity.value === '' || amount < 0) throw new stock.ValidationError({ quantity: 'Enter a whole number, zero or more.' });
        if (mode === 'counted' && delta === 0) return toast('The count matches. Nothing to change.');
        await change(current => stock.recordMovement(current, { itemId, delta, reason: mode, note: form.elements.note.value }), `${item.name} updated.`);
      } catch (error) { showErrors(form, error); }
    };
    const facts = [['Location', item.location], ['Supplier', item.supplier], ['Minimum', `${item.minimum} ${item.unit}`], ['Unit cost', money(item.cost)], ['Stock value', money(stock.itemValue(item))], ['On order', incoming ? `${incoming} ${item.unit}` : 'None']];
    const history = workspace.movements.filter(entry => entry.itemId === itemId);
    return [
      dialogHeader(item.name, `${item.sku} · ${item.category}`, close),
      h('div', { class: 'dialog-body' },
        h('div', { class: 'stock' }, h('div', {}, h('strong', {}, item.quantity), ` ${item.unit} on hand`), statusTag(item)),
        h('form', { class: 'adjust', novalidate: true, onsubmit: adjust },
          h('label', { class: 'field' }, h('span', {}, 'What happened?'), h('select', { key: 'reason', onchange: event => { mode = event.target.value; event.target.form.querySelector('.amount').textContent = mode === 'counted' ? 'Counted total' : 'Quantity'; } }, ['used', 'received', 'counted', 'damaged'].map(reason => h('option', { value: reason, selected: reason === mode }, stock.REASONS[reason])))),
          h('label', { class: 'field' }, h('span', { class: 'amount' }, mode === 'counted' ? 'Counted total' : 'Quantity'), h('input', { name: 'quantity', type: 'number', min: 0, step: 1, inputmode: 'numeric', key: 'quantity' })),
          h('label', { class: 'field wide' }, h('span', {}, 'Note (optional)'), h('input', { name: 'note', type: 'text', maxlength: 160, key: 'note' })),
          h('button', { class: 'button primary wide', type: 'submit', key: 'save-stock' }, 'Update stock')),
        h('dl', { class: 'facts' }, facts.map(([term, value]) => h('div', {}, h('dt', {}, term), h('dd', {}, value)))),
        h('section', {}, h('h3', { class: 'section-title' }, 'History'), h('ul', { class: 'rows history' }, history.length ? history.slice(0, 20).map(entry => movementRow(entry, false)) : h('li', { class: 'muted' }, 'No stock changes yet.')))),
      h('footer', { class: 'dialog-foot' },
        button('Delete', async () => { close(); await change(current => stock.removeItem(current, itemId), `${item.name} deleted.`); }, { kind: 'quiet danger push', key: 'delete' }),
        button('Edit details', () => { close(); itemForm(item); }, { key: 'edit' }))
    ];
  });
}

function itemForm(item) {
  const options = name => [...new Set(store.data.items.map(entry => entry[name]))].sort();
  const field = (name, label, props = {}) => h('label', { class: `field ${props.wide ? 'wide' : ''}` }, h('span', {}, label),
    h('input', { name, type: 'text', value: item?.[name] ?? props.value ?? '', autocomplete: 'off', inputmode: props.inputmode, list: props.list && `${name}-options` }),
    props.list && h('datalist', { id: `${name}-options` }, options(name).map(value => h('option', { value }))));
  openDialog({
    label: item ? 'Edit item' : 'Add item',
    build: ({ close }) => [h('form', {
      novalidate: true,
      onsubmit: async event => {
        event.preventDefault();
        const form = event.currentTarget;
        const input = Object.fromEntries(new FormData(form));
        try { if (await change(workspace => stock.saveItem(workspace, input, item?.id), item ? 'Changes saved.' : `${input.name} added.`)) close(); }
        catch (error) { showErrors(form, error); }
      }
    },
    dialogHeader(item ? 'Edit item' : 'Add item', item && 'To change the count, update stock from the item’s page.', close),
    h('div', { class: 'dialog-body form-grid' },
      field('name', 'Name', { wide: true }), field('sku', 'SKU'), field('category', 'Category', { list: true }), field('location', 'Location', { list: true }), field('supplier', 'Supplier', { list: true }),
      !item && field('quantity', 'Starting quantity', { inputmode: 'numeric', value: 0 }), field('minimum', 'Minimum', { inputmode: 'numeric', value: 0 }), field('unit', 'Unit', { value: 'each' }), field('cost', 'Unit cost ($)', { inputmode: 'decimal' })),
    h('footer', { class: 'dialog-foot' }, button('Cancel', close), h('button', { class: 'button primary', type: 'submit' }, item ? 'Save changes' : 'Add item')))]
  });
}

function orderDrawer(orderId) {
  liveDrawer('Order details', ({ close }) => {
    const order = store.data.orders.find(entry => entry.id === orderId);
    if (!order) { queueMicrotask(close); return [h('p', { class: 'dialog-body' }, 'This order was removed.')]; }
    const act = (update, message) => change(update, message);
    return [
      dialogHeader(`${order.number}`, order.supplier, close),
      h('div', { class: 'dialog-body' },
        h('div', { class: 'stock' }, h('div', {}, h('strong', {}, money(stock.orderTotal(order)))), orderTag(order)),
        h('ul', { class: 'rows history' }, order.lines.map(line => h('li', {},
          h('div', { class: 'grow' }, h('div', {}, line.name), h('div', { class: 'small muted' }, `${line.sku} · ${money(line.cost)} per ${line.unit}`)),
          order.status === 'draft'
            ? h('input', { class: 'quantity', type: 'number', min: 1, step: 1, value: line.quantity, key: `line-${line.itemId}`, 'aria-label': `Quantity of ${line.name}`, onchange: async event => {
              try { await change(workspace => stock.setLineQuantity(workspace, orderId, line.itemId, Number(event.target.value)), 'Quantity updated.'); }
              catch (error) { event.target.value = line.quantity; toast(error.message); }
            } })
            : h('strong', { class: 'number' }, line.quantity))))),
      h('footer', { class: 'dialog-foot' },
        order.status === 'draft' && [button('Delete draft', () => { close(); act(workspace => stock.removeOrder(workspace, orderId), `${order.number} deleted.`); }, { kind: 'quiet danger push', key: 'delete' }), button('Mark as ordered', () => act(workspace => stock.placeOrder(workspace, orderId), `${order.number} marked as ordered.`), { kind: 'primary', key: 'advance' })],
        order.status === 'ordered' && button('Receive into stock', () => act(workspace => stock.receiveOrder(workspace, orderId), `${order.number} received. Stock is updated.`), { kind: 'primary', icon: 'check', key: 'advance' }),
        order.status === 'received' && h('p', { class: 'muted push' }, `Received ${when(order.receivedAt)}`))
    ];
  });
}

function importDialog() {
  let preview = null;
  let problem = '';
  openDialog({
    label: 'Import items',
    build: ({ close, refresh }) => [
      dialogHeader('Import items', 'Bring in a CSV. Matching SKUs are updated, new ones are added.', close),
      h('div', { class: 'dialog-body' },
        h('label', { class: 'field' }, h('span', {}, 'CSV file'), h('input', { type: 'file', accept: '.csv,text/csv', key: 'file', onchange: async event => {
          const [file] = event.target.files;
          if (!file) return;
          preview = null; problem = '';
          try { preview = { text: await file.text() }; Object.assign(preview, stock.importItems(store.data, preview.text)); }
          catch (error) { preview = null; problem = error.message; }
          refresh();
        } })),
        h('p', { class: 'small muted' }, 'Needs name and sku. Can also read category, location, supplier, quantity, minimum, unit, and cost.'),
        problem && h('p', { class: 'notice', role: 'alert' }, icon('alert'), problem),
        preview && h('div', { role: 'status' }, h('strong', {}, `${preview.added} new, ${preview.updated} updated`), preview.skipped.length > 0 && h('ul', { class: 'small muted' }, h('li', {}, `${plural(preview.skipped.length, 'row')} will be skipped:`), preview.skipped.slice(0, 5).map(text => h('li', {}, text))))),
      h('footer', { class: 'dialog-foot' }, button('Cancel', close), button('Import', async () => {
        if (await change(workspace => stock.importItems(workspace, preview.text).workspace, 'Items imported.')) close();
      }, { kind: 'primary', disabled: !preview || preview.added + preview.updated === 0, key: 'confirm-import' }))
    ]
  });
}

// ---------- Shell ----------

const PAGES = {
  overview: { label: 'Overview', page: overviewPage },
  items: { label: 'Items', page: itemsPage, count: workspace => workspace.items.length },
  orders: { label: 'Orders', page: ordersPage, count: workspace => workspace.orders.filter(order => order.status !== 'received').length },
  activity: { label: 'Activity', page: activityPage }
};
const currentPage = () => { const name = location.hash.replace('#/', ''); return Object.hasOwn(PAGES, name) ? name : 'overview'; };

function update() {
  const current = currentPage();
  document.title = `${PAGES[current].label} · TDS Inventory`;
  render(document.querySelector('#nav'), Object.entries(PAGES).map(([name, { label, count }]) => h('a', { href: `#/${name}`, key: `nav-${name}`, 'aria-current': current === name && 'page' }, icon(name), label, count && h('span', { class: 'count' }, count(store.data)))));
  render(main, PAGES[current].page(store.data));
}

document.querySelector('#reset').addEventListener('click', () => change(demoWorkspace, 'Demo reset.'));
document.querySelector('.skip').addEventListener('click', event => { event.preventDefault(); main.focus(); });
window.addEventListener('hashchange', () => { if (!location.hash.startsWith('#/')) return; update(); window.scrollTo(0, 0); });
document.addEventListener('keydown', event => {
  if (event.key !== '/' || event.metaKey || event.ctrlKey || event.target.closest('input, select, textarea, dialog')) return;
  event.preventDefault();
  if (currentPage() !== 'items') { location.hash = '#/items'; update(); }
  main.querySelector('[data-key=search]').focus();
});
store.subscribe(update);
store.load();
