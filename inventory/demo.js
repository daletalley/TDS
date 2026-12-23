/**
 * A fictional repair shop, so the app opens with something to explore. The last 90 days are built backwards
 * from today's counts: parts go back on the shelf, deliveries come off it, so every history adds up exactly.
 */
import { emptyWorkspace } from './rules/items.js';
import { DAY, newId } from './rules/values.js';

const SHOP = { name: 'Demo Repair Shop', address: '100 Example Street, Springfield', phone: '' };
const BAYS = [['A', 'Brakes'], ['B', 'Oil and filters'], ['C', 'Electrical'], ['D', 'Shop supplies']];

// Bin, name, SKU, category, supplier, on hand, minimum, unit, cost, used per week
const ITEMS = [
  ['A-2-1', 'Front brake pads', 'BRK-2210', 'Brakes', 'Midland Parts', 14, 8, 'set', 38.5, 3.2],
  ['A-2-2', 'Rear brake pads', 'BRK-2215', 'Brakes', 'Midland Parts', 9, 6, 'set', 34, 2.1],
  ['A-1-1', 'Brake rotors', 'BRK-3104', 'Brakes', 'Midland Parts', 5, 6, 'each', 54, 1.8],
  ['A-1-2', 'Brake cleaner', 'BRK-0090', 'Brakes', 'Union Supply', 21, 12, 'can', 4.25, 8],
  ['B-2-1', 'Oil filters', 'FLT-1001', 'Filters', 'Midland Parts', 42, 20, 'each', 6.8, 14],
  ['B-2-2', 'Air filters', 'FLT-2055', 'Filters', 'Midland Parts', 4, 10, 'each', 13.75, 4],
  ['B-1-1', 'Motor oil 5W-30', 'OIL-0530', 'Fluids', 'Union Supply', 24, 18, 'jug', 22.9, 11],
  ['B-1-2', 'Motor oil 0W-20', 'OIL-0020', 'Fluids', 'Union Supply', 9, 18, 'jug', 26.4, 12],
  ['C-2-1', 'Headlight bulbs', 'ELC-0011', 'Electrical', 'Hartwell Trading', 16, 10, 'each', 10.5, 4],
  ['C-2-2', 'Tail light bulbs', 'ELC-1157', 'Electrical', 'Hartwell Trading', 4, 10, 'each', 2.4, 3],
  ['C-1-1', 'Wiper blades', 'WPR-0026', 'Electrical', 'Hartwell Trading', 0, 6, 'each', 9.1, 2.6],
  ['C-1-2', 'Car batteries', 'BAT-0035', 'Electrical', 'Hartwell Trading', 7, 4, 'each', 118, 1.4],
  ['D-2-1', 'Shop towels', 'SHP-0200', 'Shop', 'Union Supply', 19, 10, 'roll', 3.6, 4],
  ['D-2-2', 'Nitrile gloves', 'SHP-0410', 'Shop', 'Union Supply', 8, 5, 'box', 13.2, 1.8],
  ['D-1-1', 'Washer fluid', 'FLD-1100', 'Fluids', 'Union Supply', 0, 12, 'gal', 2.95, 7],
  ['D-1-2', 'Coolant', 'FLD-5050', 'Fluids', 'Union Supply', 13, 8, 'gal', 12.6, 3]
];

/** Days ago each supplier delivered, and how long they usually take. */
const SUPPLIERS = {
  'Midland Parts': { lead: 3, days: [8, 22, 36, 50, 64, 78] },
  'Union Supply': { lead: 5, days: [12, 26, 40, 54, 68, 82] },
  'Hartwell Trading': { lead: 8, days: [17, 38, 59, 80] }
};
const JOBS = { Brakes: 'brake job', Filters: 'service', Ignition: 'tune-up', Electrical: 'repair', Fluids: 'service', Shop: '' };
const OPENED = 91;

/** The same numbers every time, so the demo always tells the same story. */
function sequence(seed) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

function itemHistory(row, index, at) {
  const [, , , category, supplier, quantity, minimum, , , weekly] = row;
  const random = sequence(index * 7919 + 17);
  const events = [];
  let level = quantity;
  for (let day = quantity === 0 ? 3 : 1; day < OPENED; day += 1) {
    if (SUPPLIERS[supplier].days.includes(day)) {
      const before = Math.round(minimum * (0.6 + random() * 0.7));
      if (level - before >= Math.max(2, minimum / 2)) {
        events.push({ day, delta: level - before, reason: 'received', at: at(day, 9) });
        level = before;
      }
    }
    if (new Date(at(day, 12)).getDay() === 0) continue;
    const expected = weekly / 6;
    const used = Math.floor(expected) + (random() < expected % 1 ? 1 : 0);
    if (!used) continue;
    const job = JOBS[category];
    const torn = !job && random() < 0.12;
    events.push({ day, delta: -used, reason: torn ? 'damaged' : 'used', note: torn ? 'Torn packaging' : job && `Repair order ${4480 - day * 5 + Math.floor(random() * 5)}, ${job}`, at: at(day, 10 + random() * 7) });
    level += used;
  }
  events.push({ delta: level, reason: 'opening', at: at(OPENED, 8) });
  return events.sort((a, b) => a.at - b.at);
}

export function demoWorkspace() {
  const now = Date.now();
  const at = (day, hour) => new Date(now - day * DAY).setHours(0, 0, 0, 0) + Math.round(hour * 3600000);
  const iso = time => new Date(time).toISOString();
  // Fixed ids, so a count in progress still matches its parts before anything else has been saved.
  const items = ITEMS.map(([bin, name, sku, category, supplier, quantity, minimum, unit, cost]) => ({ id: `demo-${sku}`, bin, name, sku, category, supplier, quantity, minimum, unit, cost, updatedAt: iso(now) }));
  const histories = ITEMS.map((row, index) => itemHistory(row, index, at));
  const line = (item, quantity) => ({ itemId: item.id, name: item.name, sku: item.sku, unit: item.unit, quantity, cost: item.cost });

  const orders = Object.entries(SUPPLIERS).flatMap(([supplier, { lead, days }]) => days.map(day => {
    const lines = items.flatMap((item, index) => histories[index].filter(event => item.supplier === supplier && event.day === day && event.reason === 'received').map(event => line(item, event.delta)));
    return { id: newId(), supplier, lines, status: 'received', createdAt: iso(at(day + lead, 15)), orderedAt: iso(at(day + lead, 16)), receivedAt: iso(at(day, 9)), day };
  })).filter(order => order.lines.length);
  const find = sku => items.find(item => item.sku === sku);
  orders.push({ id: newId(), supplier: 'Hartwell Trading', lines: [line(find('WPR-0026'), 12), line(find('ELC-0011'), 10)], status: 'ordered', createdAt: iso(at(3, 15)), orderedAt: iso(at(3, 16)) });
  orders.sort((a, b) => a.createdAt.localeCompare(b.createdAt)).forEach((order, index) => { order.number = `PO-${1001 + index}`; });

  const movements = items.flatMap((item, index) => {
    let balance = 0;
    return histories[index].map(event => {
      balance += event.delta;
      const order = event.reason === 'received' && orders.find(entry => entry.supplier === item.supplier && entry.day === event.day);
      return { id: newId(), itemId: item.id, itemName: item.name, delta: event.delta, balance, reason: event.reason, note: order ? order.number : event.note || '', at: iso(event.at) };
    });
  }).sort((a, b) => b.at.localeCompare(a.at));

  return {
    ...emptyWorkspace(),
    bays: BAYS.map(([code, name]) => ({ code, name, shelves: 2, slots: 2 })),
    items, movements,
    orders: orders.map(({ day, ...order }) => order).reverse(),
    nextOrder: 1001 + orders.length,
    shop: SHOP
  };
}

const isSample = itemId => itemId.startsWith('demo-');
export const hasSample = workspace => workspace.items.some(item => isSample(item.id));
export const hasOwnParts = workspace => workspace.items.some(item => !isSample(item.id));

/** Take the sample away and keep everything the visitor added. */
export function withoutSample(workspace) {
  const items = workspace.items.filter(item => !isSample(item.id));
  const orders = workspace.orders.map(order => ({ ...order, lines: order.lines.filter(line => !isSample(line.itemId)) })).filter(order => order.lines.length);
  const inUse = new Set(items.map(item => item.bin.split('-')[0]));
  const blank = emptyWorkspace();
  return {
    ...workspace, items, orders, movements: workspace.movements.filter(entry => !isSample(entry.itemId)),
    bays: workspace.bays.filter(bay => inUse.has(bay.code) || !BAYS.some(([code]) => code === bay.code)),
    nextOrder: orders.length ? workspace.nextOrder : blank.nextOrder, shop: workspace.shop.name === SHOP.name ? blank.shop : workspace.shop
  };
}
