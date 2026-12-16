/** A fictional parts and supplies shop, so the app opens with something to explore. */
import { emptyWorkspace, saveItem, recordMovement, draftOrders, setLineQuantity, placeOrder, receiveOrder } from './domain.js';

const ITEMS = [
  ['Brake pads, ceramic front', 'BRK-2210', 'Brakes', 'Aisle 1', 'Midland Parts', 14, 8, 'set', 38.5],
  ['Brake rotor, 12 in', 'BRK-3104', 'Brakes', 'Aisle 1', 'Midland Parts', 6, 6, 'each', 54],
  ['Brake cleaner', 'BRK-0090', 'Brakes', 'Aisle 1', 'Union Supply', 31, 12, 'can', 4.25],
  ['Oil filter, standard', 'FLT-1001', 'Filters', 'Aisle 2', 'Midland Parts', 42, 20, 'each', 6.8],
  ['Cabin air filter', 'FLT-2040', 'Filters', 'Aisle 2', 'Midland Parts', 5, 10, 'each', 11.4],
  ['Engine air filter', 'FLT-2055', 'Filters', 'Aisle 2', 'Midland Parts', 18, 10, 'each', 13.75],
  ['Motor oil 5W-30, 5 qt', 'OIL-0530', 'Fluids', 'Back stock', 'Union Supply', 24, 18, 'jug', 22.9],
  ['Motor oil 0W-20, 5 qt', 'OIL-0020', 'Fluids', 'Back stock', 'Union Supply', 9, 18, 'jug', 26.4],
  ['Coolant, 50/50', 'FLD-5050', 'Fluids', 'Back stock', 'Union Supply', 16, 8, 'gal', 12.6],
  ['Washer fluid', 'FLD-1100', 'Fluids', 'Back stock', 'Union Supply', 0, 12, 'gal', 2.95],
  ['Wiper blade, 22 in', 'WPR-0022', 'Accessories', 'Front counter', 'Hartwell Trading', 11, 6, 'each', 8.2],
  ['Wiper blade, 26 in', 'WPR-0026', 'Accessories', 'Front counter', 'Hartwell Trading', 3, 6, 'each', 9.1],
  ['Battery, group 35', 'BAT-0035', 'Electrical', 'Aisle 3', 'Hartwell Trading', 7, 4, 'each', 118],
  ['Headlight bulb, H11', 'ELC-0011', 'Electrical', 'Aisle 3', 'Hartwell Trading', 22, 10, 'each', 10.5],
  ['Nitrile gloves, large', 'SHP-0410', 'Shop', 'Front counter', 'Union Supply', 8, 5, 'box', 13.2],
  ['Shop towels', 'SHP-0200', 'Shop', 'Front counter', 'Union Supply', 19, 6, 'roll', 3.6]
];

const DELIVERIES = [['BRK-0090', 20, 'Weekly use', 19], ['BAT-0035', 4, 'Installed', 12], ['FLD-5050', 8, 'Flush service', 4]];

const USAGE = [
  ['FLT-1001', -3, 'used', 'Oil changes', 2], ['OIL-0020', -4, 'used', 'Oil changes', 3], ['WPR-0026', -2, 'used', '', 6],
  ['BRK-2210', -1, 'used', 'Front brakes', 21], ['FLD-1100', -5, 'used', 'Top-offs', 26], ['SHP-0410', -1, 'damaged', 'Torn box', 30], ['FLT-2040', -2, 'used', '', 49]
];

export function demoWorkspace() {
  const ago = hours => new Date(Date.now() - hours * 3600000).toISOString();
  const find = (workspace, sku) => workspace.items.find(item => item.sku === sku);
  // Start higher than the final count, then record the usage that brings it down.
  let workspace = ITEMS.reduce((next, [name, sku, category, location, supplier, quantity, minimum, unit, cost]) => {
    const used = USAGE.filter(entry => entry[0] === sku).reduce((sum, entry) => sum - entry[1], 0);
    return saveItem(next, { name, sku, category, location, supplier, quantity: quantity + used, minimum, unit, cost });
  }, emptyWorkspace());
  workspace = { ...workspace, movements: workspace.movements.map(entry => ({ ...entry, at: ago(24 * 30) })) };

  // Finished deliveries, oldest first: stock is used, ordered, then received.
  for (const [sku, quantity, note, days] of DELIVERIES) {
    workspace = recordMovement(workspace, { itemId: find(workspace, sku).id, delta: -quantity, reason: 'used', note, at: ago(24 * days + 6) });
    workspace = draftOrders(workspace, [find(workspace, sku)]);
    const [order] = workspace.orders;
    workspace = placeOrder(setLineQuantity(workspace, order.id, order.lines[0].itemId, quantity), order.id);
    workspace = receiveOrder(workspace, order.id);
    workspace.orders[0] = { ...workspace.orders[0], createdAt: ago(24 * days + 5), orderedAt: ago(24 * days + 5), receivedAt: ago(24 * days) };
    workspace.movements[0] = { ...workspace.movements[0], at: ago(24 * days) };
  }

  for (const [sku, delta, reason, note, hours] of [...USAGE].reverse()) workspace = recordMovement(workspace, { itemId: find(workspace, sku).id, delta, reason, note, at: ago(hours) });
  workspace = draftOrders(workspace, ['WPR-0026'].map(sku => find(workspace, sku)));
  workspace = placeOrder(workspace, workspace.orders[0].id);
  workspace.orders[0] = { ...workspace.orders[0], createdAt: ago(5), orderedAt: ago(5) };
  return workspace;
}
