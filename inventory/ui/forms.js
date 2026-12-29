/** Dialogs for adding and changing parts, shelves, and shop details. */
import { button, dialogHeader, h, openDialog } from '../../app-kit/ui.js';
import * as stock from '../domain.js';
import { change } from './changes.js';
import { store } from './session.js';
import { readWhole } from './pieces.js';
import { whole } from './format.js';

function showErrors(form, error) {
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
  inputs.forEach(input => { const details = input.closest('details'); if (details) details.open = true; });
  inputs[0]?.focus();
}

const field = (name, label, value = '', { wide, options, ...props } = {}) => h('label', { class: `field ${wide ? 'wide' : ''}` }, h('span', {}, label),
  h('input', { name, type: 'text', value, autocomplete: 'off', list: options && `${name}-options`, ...props }),
  options && h('datalist', { id: `${name}-options` }, options.map(option => h('option', { value: option }))));

/** Anything already in the first field is selected, so typing replaces it. */
export function focusFirstField(dialog) {
  const first = dialog.element.querySelector('input, select');
  first?.focus();
  if (first?.matches('[type=text]')) first.select();
}

/** A dialog around one form. `save` gets the typed values; field errors are shown beside their fields. */
function formDialog({ title, detail, fields, submit, save, remove, draft, focus }) {
  // A new part's typing is kept for this tab, so a reload or a swipe back and return doesn't lose it.
  const kept = draft && (() => { try { return JSON.parse(sessionStorage.getItem(draft)); } catch { return null; } })();
  const forget = () => { if (draft) try { sessionStorage.removeItem(draft); } catch { /* Nothing kept. */ } };
  // A double tap saves once: while one save is under way, the form ignores the next.
  let busy = false;
  const once = async (form, task) => {
    if (busy) return;
    busy = true;
    form.setAttribute('aria-busy', 'true');
    try { await task(); }
    catch (error) { showErrors(form, error); }
    finally { busy = false; form.removeAttribute('aria-busy'); }
  };
  const dialog = openDialog({
    label: title,
    build: ({ close }) => [h('form', {
      novalidate: true,
      onsubmit: event => {
        event.preventDefault();
        const form = event.currentTarget;
        return once(form, () => save(Object.fromEntries(new FormData(form)), () => { forget(); close(); }));
      },
      ...(draft && { oninput: event => { try { sessionStorage.setItem(draft, JSON.stringify(Object.fromEntries(new FormData(event.currentTarget)))); } catch { /* Not kept. */ } } })
    },
    dialogHeader(title, detail, close),
    h('div', { class: 'dialog-body form-grid' }, fields),
    h('footer', { class: 'dialog-foot' },
      remove && button(remove.label, event => once(event.currentTarget.form, () => remove.run(close)), { kind: 'quiet danger push', key: 'delete' }),
      button('Cancel', () => { forget(); close(); }), h('button', { class: 'button primary', type: 'submit' }, submit)))]
  });
  // On iPhone, swiping back closes the sheet rather than leaving the app.
  if (draft) {
    history.pushState({ sheet: draft }, '');
    dialog.element.addEventListener('close', () => { if (history.state?.sheet === draft) history.back(); });
  }
  if (kept) for (const [name, value] of Object.entries(kept)) { const input = dialog.element.querySelector(`form [name="${CSS.escape(name)}"]`); if (input && value && !input.value) input.value = value; }
  if (kept && Object.entries(kept).some(([name, value]) => value && ['sku', 'cost', 'unit', 'category'].includes(name))) dialog.element.querySelector('details')?.setAttribute('open', '');
  focusFirstField(dialog);
  if (focus) dialog.element.querySelector(`form [name="${CSS.escape(focus)}"]`)?.focus();
}

function spotField(item) {
  const held = stock.itemsByBin(store.data);
  return h('label', { class: 'field wide' }, h('span', {}, 'Spot'), h('select', { name: 'bin' }, h('option', { value: '', selected: !item.bin }, 'No shelf'), store.data.bays.map(bay => h('optgroup', { label: bay.name }, stock.binsIn(bay).map(bin => {
    const holder = held.get(bin.code);
    return h('option', { value: bin.code, selected: bin.code === item.bin }, `${bin.code}: ${holder === item ? 'where it is now' : holder ? `trade places with ${holder.name}` : 'free'}`);
  })))));
}

const shelfField = () => h('label', { class: 'field' }, h('span', {}, 'Shelf (optional)'), h('select', { name: 'bay' }, h('option', { value: '' }, 'No shelf yet'), store.data.bays.map(bay => h('option', { value: bay.code }, bay.name))));

/** A part just added is shown where it landed in the list, which is often far below. */
function showAdded(itemId) {
  setTimeout(() => {
    const link = document.querySelector(`#main [data-key="part-${CSS.escape(itemId)}"]`);
    if (!link) return;
    link.focus({ preventScroll: true });
    link.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  });
}

/** A new part needs a starting count: a blank box would quietly save none, and the part would show as out at once. */
function askForCount(input) {
  if (String(input.quantity ?? '').trim() !== '') return;
  let fields = {};
  try { stock.validateItem(store.data, { ...input, sku: input.sku.trim() || stock.suggestSku(store.data), quantity: 0 }); }
  catch (error) { if (!(error instanceof stock.ValidationError)) throw error; fields = error.fields; }
  // Problems are listed in the order of the boxes, so the first one gets the focus.
  throw new stock.ValidationError({ ...(fields.name && { name: fields.name }), quantity: 'How many do you have now? Enter 0 if none.', ...fields });
}

/** The few things everyone needs come first. The rest waits under “More details”. */
export function itemForm(item, { name = '', focus } = {}) {
  // “No supplier” and “General” are what blank means, so a blank box shows them, not the words.
  const BLANK = { supplier: 'No supplier', category: 'General' };
  const shown = key => (item?.[key] === BLANK[key] ? '' : item?.[key]);
  const used = key => [...new Set(store.data.items.map(entry => entry[key]))].filter(value => value && value !== BLANK[key]).sort((a, b) => a.localeCompare(b));
  const whole = { inputmode: 'numeric' };
  formDialog({
    title: item ? 'Edit part' : 'Add a part', submit: item ? 'Save' : 'Add part',
    fields: [
      field('name', 'Name', item?.name ?? name, { wide: true, maxlength: 80 }),
      !item && field('quantity', 'How many you have now', '', { ...whole, placeholder: 'e.g. 12', 'aria-required': 'true' }), field('minimum', 'Order more when down to (optional)', item?.minimum || '', whole),
      field('supplier', 'Supplier (optional)', shown('supplier'), { options: used('supplier'), maxlength: 60 }), !item && store.data.bays.length > 0 && shelfField(),
      h('details', { class: 'wide' }, h('summary', {}, 'More details'), h('div', { class: 'form-grid' },
        field('sku', 'Part number', item && stock.partNumber(item), { maxlength: 40, autocapitalize: 'characters', spellcheck: 'false' }), field('cost', 'Cost of one ($)', item?.cost || '', { inputmode: 'decimal', placeholder: 'optional' }),
        field('unit', 'Counted in', item?.unit === 'each' ? '' : item?.unit, { placeholder: 'box, jug, set', maxlength: 20 }), field('category', 'Category', shown('category'), { options: used('category'), maxlength: 40 })))
    ],
    save: (input, close) => { if (!item) askForCount(input); return change(workspace => stock.saveItem(workspace, { ...input, sku: input.sku.trim() || (item?.autoSku && item.sku) || stock.suggestSku(workspace), autoSku: !input.sku.trim() }, item?.id), `${input.name.trim().replace(/\s+/g, ' ')} ${item ? 'saved' : 'added'}.`, { onSaved: () => { close(); if (!item) showAdded(store.data.items.at(-1).id); } }); },
    focus,
    draft: !item && 'tds:inventory:new-part-draft',
    remove: item && { label: 'Delete part', run: close => change(workspace => stock.removeItem(workspace, item.id), `${item.name} deleted.`, { onSaved: () => { close(); location.hash = '#/parts'; } }) }
  });
}

export const moveForm = item => formDialog({
  title: `Move ${item.name}`, submit: 'Move', fields: spotField(item),
  save: async ({ bin }, close) => (bin === item.bin ? close() : change(workspace => stock.moveItem(workspace, item.id, bin), `${item.name} moved.`, { onSaved: close }))
});

/** One number. Saving the `unchanged` one just closes. */
export const amountForm = ({ title, label, value, unchanged, submit, save }) => formDialog({
  title, submit, fields: field('quantity', label, value, { wide: true, inputmode: 'numeric' }),
  save: async ({ quantity }, close) => {
    const amount = readWhole(quantity);
    if (amount === null) throw new stock.ValidationError({ quantity: 'Enter a whole number.' });
    if (amount === unchanged) return close();
    return save(amount, { onSaved: close });
  }
});

export const bayForm = bay => formDialog({
  title: bay ? 'Edit shelf' : 'Add a shelf', submit: bay ? 'Save name' : 'Add shelf',
  fields: field('name', 'Name', bay?.name, { wide: true }),
  save: ({ name }, close) => change(workspace => (bay ? stock.renameBay(workspace, bay.code, name) : stock.addBay(workspace, name)), bay ? `Shelf renamed to ${name}.` : 'Shelf added.', { onSaved: close }),
  remove: bay && { label: 'Remove shelf', run: close => change(workspace => stock.removeBay(workspace, bay.code), `${bay.name} removed.`, { onSaved: close }) }
});

/** The minimum, asked the way people say it. */
export const minimumForm = item => amountForm({
  title: item.name, label: 'Order more when down to', value: item.minimum || '', unchanged: item.minimum, submit: 'Save',
  save: (amount, options) => change(workspace => stock.setMinimum(workspace, item.id, amount), amount ? `${item.name}: order more when down to ${whole(amount)}.` : `${item.name}: no reminder to order.`, options)
});

/** Ask once before something large. */
export function confirmChange({ title, detail, submit, run, danger }) {
  const dialog = openDialog({
    label: title,
    build: ({ close }) => [dialogHeader(title, null, close), h('div', { class: 'dialog-body' }, h('p', {}, detail)),
      h('footer', { class: 'dialog-foot' }, button('Cancel', close, { key: 'keep' }), button(submit, () => { close(); run(); }, { kind: danger ? 'danger solid' : 'primary', key: 'confirm' }))]
  });
  dialog.element.querySelector('[data-key=keep]').focus();
}

export function shopForm() {
  const { shop } = store.data;
  formDialog({
    title: 'Shop details', detail: 'Printed on your orders.', submit: 'Save',
    fields: [field('name', 'Shop name', shop.name, { wide: true }), field('address', 'Address', shop.address, { wide: true }), field('phone', 'Phone', shop.phone, { wide: true, type: 'tel', inputmode: 'tel', autocomplete: 'tel', placeholder: 'e.g. 913-555-0142' })],
    save: (input, close) => change(workspace => stock.saveShop(workspace, input), 'Shop details saved.', { onSaved: close })
  });
}
