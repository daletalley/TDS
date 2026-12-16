/* TDS Inventory rules, without a browser: node --test tests/apps/inventory-domain.mjs */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as stock from '../../inventory/domain.js';
import { demoWorkspace, hasOwnParts, hasSample, withoutSample } from '../../inventory/demo.js';
import { encodeCode128 } from '../../inventory/rules/barcode.js';
import { commandDelta, readCommand, searchParts } from '../../inventory/rules/commands.js';

const DAY = 86400000;
const part = (overrides = {}) => ({ name: 'Bolt', sku: 'B-1', supplier: 'Acme', quantity: 5, minimum: 10, cost: 2, ...overrides });
const shop = (...parts) => parts.reduce((next, entry) => stock.saveItem(next, entry), stock.emptyWorkspace());
const ago = days => new Date(Date.now() - days * DAY).toISOString();

test('demo: every history adds up, every balance is right, every bin is real and used once', () => {
  const demo = demoWorkspace();
  const codes = new Set(stock.allBins(demo).map(bin => bin.code));
  for (const item of demo.items) {
    const moves = demo.movements.filter(move => move.itemId === item.id).reverse();
    let level = 0;
    for (const move of moves) { level += move.delta; assert.equal(move.balance, level, item.name); assert(level >= 0, `${item.name} never goes below zero`); }
    assert.equal(level, item.quantity);
    assert(codes.has(item.bin));
  }
  assert.equal(stock.itemsByBin(demo).size, demo.items.length);
  assert(demo.movements.every((move, index) => !index || demo.movements[index - 1].at >= move.at), 'newest first');
  assert(demo.movements.every(move => Date.parse(move.at) <= Date.now()));
  for (const order of demo.orders.filter(entry => entry.status === 'received')) for (const line of order.lines) {
    assert(demo.movements.some(move => move.note === order.number && move.itemId === line.itemId && move.delta === line.quantity), 'deliveries match their orders');
  }
});

test('shelves: a part needs none, and one that names a shelf gets room on it', () => {
  let workspace = shop(part(), part({ sku: 'B-2', bin: 'a-2-1' }));
  assert.deepEqual(workspace.items.map(item => item.bin), ['', 'A-2-1']);
  assert.equal(shop(part()).bays.length, 0, 'no shelf is made up');
  assert.deepEqual(stock.itemsInWalkingOrder(workspace).map(item => item.bin), ['A-2-1', ''], 'parts without a shelf come last');
  assert.throws(() => stock.saveItem(workspace, part({ sku: 'B-3', bin: 'A-2-1' })), error => /already holds Bolt/.test(error.fields.bin));
  assert.throws(() => stock.saveItem(workspace, part({ sku: 'B-3', bin: 'shelf 9' })), error => Boolean(error.fields.bin));
  for (let index = 3; index <= 10; index += 1) workspace = stock.saveItem(workspace, part({ sku: `B-${index}`, bay: 'A' }));
  assert.equal(workspace.bays.length, 1);
  assert.equal(workspace.bays[0].shelves, 5, 'a full shelf gets another row');
  assert.equal(stock.saveItem(workspace, part({ sku: 'Z', bin: 'D-6-3' })).bays.find(bay => bay.code === 'D').shelves, 6);
});

test('bins: moving swaps with whatever is there, and bays with parts stay', () => {
  const workspace = shop(part({ bin: 'A-4-1' }), part({ sku: 'B-2', name: 'Nut', bin: 'A-4-2' }));
  const [bolt, nut] = workspace.items;
  const moved = stock.moveItem(workspace, bolt.id, nut.bin);
  assert.deepEqual(moved.items.map(item => item.bin), [nut.bin, bolt.bin]);
  assert.throws(() => stock.moveItem(workspace, bolt.id, 'Q-1-1'));
  assert.deepEqual(stock.moveItem(workspace, bolt.id, '').items.map(item => item.bin), ['', nut.bin]);
  assert.throws(() => stock.removeBay(workspace, 'A'), /Move the parts/);
  assert.equal(stock.removeBay(stock.addBay(workspace, 'Spare'), 'B').bays.length, 1);
});

test('saved data from version 1 keeps everything and gains a bin per item', () => {
  const items = Array.from({ length: 11 }, (_, index) => ({ id: `i${index}`, name: `Part ${index}`, sku: `P-${index}`, category: 'General', location: index < 9 ? 'Aisle 1' : 'Back stock', supplier: 'Acme', unit: 'each', quantity: index, minimum: 2, cost: 1 }));
  const saved = { version: 1, items, orders: [{ id: 'o', lines: [], status: 'draft' }], movements: [{ id: 'm', itemId: 'i1', delta: 1, at: ago(1) }], nextOrder: 1044 };
  const copy = structuredClone(saved);
  const workspace = stock.restoreWorkspace(saved);
  assert.deepEqual(saved, copy, 'the saved copy is untouched');
  assert.equal(workspace.items.length, 11);
  assert.equal(new Set(workspace.items.map(item => item.bin)).size, 11);
  assert.deepEqual(workspace.bays.map(bay => bay.name), ['Aisle 1', 'Back stock']);
  assert.deepEqual([workspace.orders, workspace.movements, workspace.nextOrder], [saved.orders, saved.movements, 1044]);
  for (const item of workspace.items) assert.equal(item.quantity, items.find(entry => entry.id === item.id).quantity);
  assert.deepEqual(stock.restoreWorkspace(saved), workspace, 'the same every time it loads');
  assert.deepEqual(stock.restoreWorkspace(workspace), workspace);
});

test('partial or damaged saved data still loads as a complete workspace', () => {
  for (const nothing of [undefined, null, 'text', []]) assert.equal(stock.restoreWorkspace(nothing), null);
  assert.deepEqual(stock.restoreWorkspace({ version: 2 }), stock.emptyWorkspace());
  assert.deepEqual(stock.restoreWorkspace({ version: 2, items: 'broken', orders: null, shop: null }), stock.emptyWorkspace());
  const workspace = stock.restoreWorkspace({ version: 2, bays: [{ code: 'A' }], items: [{ name: 'Bolt', bin: 'A-1-1', quantity: '4' }, { name: 'Nut', bin: 'A-1-1' }, { bin: 'A-99-1' }, null], movements: [{ at: 'never' }, null], orders: [{ id: 'o', status: 'draft' }] });
  assert.deepEqual(workspace.items.map(item => [item.name, item.bin, item.quantity]), [['Bolt', 'A-1-1', 4], ['Nut', '', 0], ['Unnamed part', '', 0]]);
  assert.deepEqual([workspace.movements, workspace.orders[0].lines, workspace.bays[0].shelves], [[], [], 4]);
  assert.equal(stock.buildTimeline(workspace).first, 0);
});

test('export and import keep bins and bay names', () => {
  const demo = demoWorkspace();
  const { workspace, added, skipped } = stock.importItems(stock.emptyWorkspace(), stock.exportItems(demo.items, demo));
  assert.deepEqual([added, skipped.length], [demo.items.length, 0]);
  const summary = source => source.items.map(item => [item.sku, item.bin, item.quantity, item.cost]).sort();
  assert.deepEqual(summary(workspace), summary(demo));
  assert.deepEqual(workspace.bays.map(bay => [bay.code, bay.name]), demo.bays.map(bay => [bay.code, bay.name]));
});

test('orders: parts already covered are never ordered twice by accident', () => {
  let workspace = stock.draftOrders(shop(part(), part({ sku: 'B-2', name: 'Nut' })));
  const [bolt, nut] = workspace.items;
  const before = structuredClone(workspace.orders);
  workspace = stock.draftOrders(workspace, [bolt, nut]);
  assert.deepEqual(workspace.orders, before, 'a draft counts as covered');
  workspace = stock.placeOrder(workspace, workspace.orders[0].id);
  assert.equal(stock.draftOrders(workspace, [bolt]).orders.length, 1, 'so does an order on the way');
  assert.deepEqual([stock.onTheWay(workspace, bolt.id), stock.inDraft(workspace, bolt.id)], [15, 0]);
  workspace = stock.draftOrders(workspace, [bolt], { more: true });
  assert.deepEqual([stock.onTheWay(workspace, bolt.id), stock.inDraft(workspace, bolt.id)], [15, 10], 'extra is still possible on purpose');
  const short = stock.recordMovement(workspace, { itemId: bolt.id, delta: -5, reason: 'used' });
  assert.equal(stock.isCovered(short, short.items[0]), true);
});

test('orders: partial deliveries keep the rest open, and the rest can be cancelled', () => {
  let workspace = stock.draftOrders(shop(part(), part({ sku: 'B-2', name: 'Nut' })));
  const [bolt, nut] = workspace.items;
  const { id } = workspace.orders[0];
  workspace = stock.placeOrder(workspace, id);
  assert.throws(() => stock.receiveOrder(workspace, id, { [bolt.id]: 16 }), error => /only 15 still to come/.test(error.fields[bolt.id]));
  assert.throws(() => stock.receiveOrder(workspace, id, { [bolt.id]: NaN }), error => Boolean(error.fields[bolt.id]));
  assert.throws(() => stock.receiveOrder(workspace, id, {}), /at least one/);
  const part1 = stock.receiveOrder(workspace, id, { [bolt.id]: 15, [nut.id]: 4 });
  assert.deepEqual(part1.items.map(item => item.quantity), [20, 9]);
  assert.equal(part1.orders[0].status, 'ordered');
  assert.deepEqual([stock.onTheWay(part1, bolt.id), stock.onTheWay(part1, nut.id)], [0, 11]);
  const complete = stock.receiveOrder(part1, id);
  assert.deepEqual([complete.orders[0].status, complete.items[1].quantity], ['received', 20]);
  const cancelled = stock.cancelOrder(part1, id);
  assert.deepEqual([cancelled.orders[0].status, cancelled.items[1].quantity, stock.onTheWay(cancelled, nut.id)], ['received', 9, 0], 'an order that came in part is never called cancelled');
  assert.deepEqual(stock.cameIn(cancelled.orders[0]), { came: 19, of: 30 });
  const none = stock.cancelOrder(workspace, id);
  assert.deepEqual([none.orders[0].status, stock.cameIn(none.orders[0]).came], ['cancelled', 0]);
  assert.deepEqual(stock.arrivals(part1).map(order => order.id), [id], 'part of it arrived');
  assert.deepEqual(stock.arrivals(workspace), []);
  assert.equal(stock.needsOrder(cancelled).length, 1, 'what was cancelled needs ordering again');
  assert.throws(() => stock.cancelOrder(cancelled, id), /moved on/);
});

test('the order list: what is low, what was added by hand, and nothing that is already coming', () => {
  let workspace = shop(part(), part({ sku: 'N-1', name: 'Nut', supplier: 'Other' }), part({ sku: 'T-1', name: 'Tape', quantity: 50 }));
  const [bolt, nut, tape] = workspace.items;
  const list = () => stock.toOrder(workspace).map(entry => [entry.item.name, entry.quantity]);
  assert.deepEqual(list(), [['Bolt', 15], ['Nut', 15]]);
  workspace = stock.draftOrders(workspace, [tape], { more: true });
  assert.deepEqual(list(), [['Bolt', 15], ['Nut', 15], ['Tape', 10]]);
  assert.throws(() => stock.orderParts(workspace, { [bolt.id]: 0 }), /at least one/);
  workspace = stock.orderParts(workspace, { [bolt.id]: 20, [nut.id]: 0, [tape.id]: 4 });
  const ordered = workspace.orders.filter(order => order.status === 'ordered');
  assert.deepEqual(ordered.map(order => [order.supplier, order.lines.map(line => line.quantity)]), [['Acme', [20, 4]]]);
  assert.equal(workspace.orders.length, 1, 'the list entry became the order');
  assert.deepEqual(list(), [['Nut', 15]], 'a part left out is still low');
  workspace = stock.orderParts(workspace, { [nut.id]: 15 });
  assert.equal(new Set(workspace.orders.map(order => order.number)).size, 2);
  assert.deepEqual(list(), []);
});

test('arrived orders come newest first, whenever they were ordered', () => {
  const order = (number, status, orderedAt, receivedAt) => ({ id: number, status, orderedAt: ago(orderedAt), receivedAt: receivedAt && ago(receivedAt), lines: [{ itemId: 'x', quantity: 2 }] });
  const workspace = { orders: [order('c', 'received', 3, 2), order('a', 'received', 30, 1), order('b', 'received', 20, 5), order('d', 'ordered', 1)] };
  assert.deepEqual(stock.arrivals(workspace).map(entry => entry.id), ['a', 'c', 'b']);
  assert.deepEqual(stock.cameIn(workspace.orders[0]), { came: 2, of: 2 });
});

test('the sample can be taken away without touching what was added', () => {
  const demo = demoWorkspace();
  const mixed = stock.saveItem(demo, part({ bay: 'B' }));
  assert.deepEqual([hasSample(demo), hasOwnParts(demo), hasOwnParts(mixed)], [true, false, true]);
  const own = withoutSample(mixed);
  assert.deepEqual([own.items.map(item => item.name), own.bays.map(bay => bay.code), own.orders.length, own.movements.length, own.shop.name], [['Bolt'], ['B'], 0, 1, '']);
  assert.deepEqual(withoutSample(demo), stock.emptyWorkspace());
});

test('a part did not exist before it was added', () => {
  const workspace = shop(part({ quantity: 0 }));
  const demo = demoWorkspace();
  const timeline = stock.buildTimeline({ ...demo, items: [...demo.items, ...workspace.items] });
  assert.deepEqual([-1, 0].map(day => timeline.itemsOn(day).at(-1).quantity), [null, 0]);
  assert(timeline.itemsOn(-90).slice(0, 16).every(item => item.quantity !== null));
});

test('made-up part numbers are marked, and stop being made up once changed', () => {
  let workspace = stock.saveItem(stock.emptyWorkspace(), part({ sku: 'P-1001', autoSku: true }));
  const { id } = workspace.items[0];
  assert.equal(stock.partNumber(workspace.items[0]), '');
  workspace = stock.saveItem(workspace, part({ sku: 'P-1001', name: 'Renamed' }), id);
  assert.equal(stock.partNumber(workspace.items[0]), '');
  assert.equal(stock.partNumber(stock.saveItem(workspace, part({ sku: 'REAL' }), id).items[0]), 'REAL');
});

test('how full a spot looks: low is never more than half', () => {
  const full = (quantity, minimum) => stock.fullness({ quantity, minimum });
  assert.deepEqual([full(0, 6), full(6, 6), full(9, 6), full(40, 6), full(3, 0), full(0, 0)], [0, 0.5, 0.75, 1, null, null]);
  assert.equal(stock.suggestSku({ items: [{ sku: 'P-1001' }] }), 'P-1002');
});

test('forecast: rate, days left, lead time, and levels for any day', () => {
  let workspace = shop(part({ quantity: 40, minimum: 5 }));
  const [{ id }] = workspace.items;
  workspace.movements[0].at = ago(60);
  for (const days of [40, 30, 20, 10]) workspace = stock.recordMovement(workspace, { itemId: id, delta: -7, reason: 'used', at: ago(days) });
  const timeline = stock.buildTimeline(workspace);
  const { levels, rate, days } = timeline.parts.get(id);
  assert.equal(rate, 0.5, '28 used in 56 days');
  assert.equal(days, 24, '12 left at half a unit a day');
  assert.deepEqual([levels.get(-50), levels.get(-25), levels.get(0), levels.get(10), levels.get(24), levels.get(30)], [40, 26, 12, 7, 0, 0]);
  assert.equal(stock.daysLeft(12, null), null, 'no guess without history');
  workspace.orders = [{ supplier: 'Acme', status: 'received', orderedAt: ago(20), receivedAt: ago(14), lines: [] }, { supplier: 'Acme', status: 'ordered', orderedAt: ago(1), lines: [{ itemId: id, quantity: 20 }] }];
  assert.equal(stock.leadTime(workspace, 'Acme'), 6);
  assert.equal(stock.leadTime(workspace, 'Other'), null);
  const restocked = stock.buildTimeline(workspace).parts.get(id).levels;
  assert.deepEqual([restocked.get(4), restocked.get(5), restocked.get(30)], [10, 30, 17], 'a placed order arrives after the usual wait');
});

test('counting: parts used during a count are not lost', () => {
  let workspace = shop(part({ quantity: 10, bin: 'A-4-1' }), part({ sku: 'B-2', quantity: 4, bin: 'A-4-2' }), part({ sku: 'B-3', quantity: 6 }));
  const [first, second, third] = workspace.items;
  let count = stock.enterCount(stock.enterCount(stock.startCount(), first, 8), second, 4);
  workspace = stock.recordMovement(workspace, { itemId: first.id, delta: -3, reason: 'used' });
  const review = stock.reviewCount(workspace, count);
  assert.deepEqual([review.differences.length, review.matched.length, review.skipped.length, review.value], [1, 1, 1, -4]);
  const applied = stock.applyCount(workspace, count);
  assert.deepEqual(applied.items.map(item => item.quantity), [5, 4, 6]);
  assert(applied.bays[0].countedAt);
  count = stock.skipCount(count, first.id);
  assert.equal(stock.reviewCount(workspace, count).differences.length, 0);
  assert.equal(stock.countRoute(workspace, count).at(-1).id, third.id);
});

test('commands: read, matched, and refused when impossible', () => {
  const demo = demoWorkspace();
  assert.deepEqual(readCommand('use 3 oil filter'), { reason: 'used', amount: 3, query: 'oil filter' });
  assert.equal(readCommand('Receive 12 x OIL-0530').reason, 'received');
  assert.equal(readCommand('constructor 3 x'), null);
  assert.equal(readCommand('oil filter'), null);
  assert(searchParts(demo, 'oil').every(item => !item.name.includes('coil')));
  assert.equal(searchParts(demo, 'OIL-0530')[0].sku, 'OIL-0530');
  assert.equal(commandDelta({ reason: 'used', amount: 9 }, { quantity: 4 }), null);
  assert.equal(commandDelta({ reason: 'counted', amount: 1 }, { quantity: 4 }), -3);
});

/** Reads bar widths back to text, the way a scanner does. Published patterns for a few known symbols anchor the table. */
function scan(widths) {
  const table = new Map(Array.from({ length: 95 }, (_, value) => [encodeCode128(String.fromCharCode(value + 32)).slice(6, 12).join(''), value]));
  const digits = Array.from({ length: 100 }, (_, value) => encodeCode128(String(value).padStart(2, '0').repeat(2)).slice(6, 12).join(''));
  digits.forEach((pattern, value) => table.set(pattern, value));
  const starts = { 211214: 104, 211232: 105 };
  assert.equal(widths.slice(-7).join(''), '2331112', 'stop');
  const groups = [];
  for (let index = 0; index < widths.length - 7; index += 6) groups.push(widths.slice(index, index + 6).join(''));
  assert(groups.every(group => [...group].reduce((sum, width) => sum + Number(width), 0) === 11), 'every symbol is 11 wide');
  const start = starts[groups[0]];
  const read = pattern => table.get(pattern) ?? { 114131: 100 }[pattern];
  const check = groups.at(-1);
  const values = groups.slice(1, -1).map(read);
  const sum = values.reduce((total, value, index) => total + value * (index + 1), start) % 103;
  if (table.has(check)) assert.equal(read(check), sum, 'check symbol');
  let set = start === 105 ? 'C' : 'B';
  return values.map(value => {
    if (set === 'B' && value === 99) { set = 'C'; return ''; }
    if (set === 'C' && value === 100) { set = 'B'; return ''; }
    return set === 'C' ? String(value).padStart(2, '0') : String.fromCharCode(value + 32);
  }).join('');
}

test('barcode: matches the published symbols and reads back', () => {
  // Start B, P, J, J, 1, 2, 3, C, then check symbol 55 (879 mod 103), then stop.
  assert.equal(encodeCode128('PJJ123C').join(''), ['211214', '313121', '112133', '112133', '123221', '223211', '221132', '131321', '311321', '2331112'].join(''));
  for (const text of ['BRK-2210', 'PO-1017', '12345678', 'AB123456CD', 'A1', '12345', 'x 99 y', '0012', 'FLT-1001-200300']) assert.equal(scan(encodeCode128(text)), text);
  assert.throws(() => encodeCode128('café'));
  assert.throws(() => encodeCode128(''));
});
