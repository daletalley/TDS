/* Rules of the four studio apps, without a browser: node --test tests/domain-checks.mjs */
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseDelimited, toCsv } from '../app-kit/csv.js';
import * as stock from '../inventory/domain.js';
import { demoWorkspace } from '../inventory/demo.js';
import * as tidy from '../list-cleaner/engine.js';
import { demoText } from '../list-cleaner/demo.js';
import * as spaces from '../spaces/domain.js';
import * as cookbook from '../cookbook/domain.js';

const item = (overrides = {}) => ({ name: 'Bolt', sku: 'B-1', supplier: 'Acme', quantity: 5, minimum: 10, cost: 2, ...overrides });
const workspaceWith = (...items) => items.reduce((next, entry) => stock.saveItem(next, entry), stock.emptyWorkspace());

test('CSV round-trips quotes, commas, and line breaks', () => {
  const rows = [['a', 'b'], ['say "hi"', 'x,y'], ['two\nlines', '']];
  assert.deepEqual(parseDelimited(toCsv(rows)), rows);
  assert.deepEqual(parseDelimited('﻿a,b\r\n1,2\r\n'), [['a', 'b'], ['1', '2']]);
});
test('CSV defuses formulas but keeps numbers and phones', () => {
  assert.equal(toCsv([['=1+1', '-5', '+1 913 555 0100', '@x']]), "'=1+1,-5,+1 913 555 0100,'@x");
});

test('TDS Inventory: history always adds up to the count', () => {
  const demo = demoWorkspace();
  for (const entry of demo.items) assert.equal(demo.movements.filter(move => move.itemId === entry.id).reduce((sum, move) => sum + move.delta, 0), entry.quantity, entry.name);
  assert.deepEqual([...demo.movements].sort((a, b) => b.at.localeCompare(a.at)).map(move => move.id), demo.movements.map(move => move.id), 'newest first');
});
test('TDS Inventory: stock cannot go below zero, and the original is untouched', () => {
  const before = workspaceWith(item());
  assert.throws(() => stock.recordMovement(before, { itemId: before.items[0].id, delta: -6, reason: 'used' }), /Only 5/);
  stock.recordMovement(before, { itemId: before.items[0].id, delta: -5, reason: 'used' });
  assert.equal(before.items[0].quantity, 5);
});
test('TDS Inventory: low stock becomes one order per supplier, then stock', () => {
  let workspace = workspaceWith(item(), item({ sku: 'B-2', name: 'Nut' }), item({ sku: 'C-1', name: 'Tape', supplier: 'Other' }), item({ sku: 'D-1', name: 'Plenty', quantity: 99 }));
  workspace = stock.draftOrders(workspace);
  assert.equal(workspace.orders.length, 2);
  assert.equal(stock.needsOrder(workspace).length, 0, 'drafts count as on the way');
  const { id } = workspace.orders.find(order => order.supplier === 'Acme');
  assert.throws(() => stock.receiveOrder(workspace, id), /moved on/);
  workspace = stock.receiveOrder(stock.placeOrder(workspace, id), id);
  assert.equal(workspace.items[0].quantity, 20);
  assert.throws(() => stock.receiveOrder(workspace, id), /moved on/, 'cannot be received twice');
});
test('TDS Inventory: validation names every bad field', () => {
  const workspace = workspaceWith(item());
  assert.throws(() => stock.saveItem(workspace, { name: '', sku: 'b-1', minimum: '-1', cost: 'x' }), error => ['name', 'sku', 'minimum', 'cost'].every(name => error.fields[name]));
});
test('TDS Inventory: import updates, adds, and reports bad rows', () => {
  const result = stock.importItems(workspaceWith(item()), 'name,sku,quantity\nBolt,b-1,8\nWasher,W-1,3\n,X-1,1\nGear,G-1,two');
  assert.deepEqual([result.added, result.updated, result.skipped.length], [1, 1, 2]);
  assert.equal(result.workspace.items[0].quantity, 8);
  assert.equal(result.workspace.items[0].minimum, 10, 'columns missing from the file are kept');
  const again = stock.importItems(result.workspace, stock.exportItems(result.workspace.items));
  assert.deepEqual([again.added, again.updated, again.skipped.length], [0, 2, 0]);
});
test('TDS Inventory: brings across items from the first version', () => {
  const workspace = stock.fromLegacyItems([{ name: 'Towels', sku: '', quantity: 4, minimum: 1, cost: 2 }, { name: 'Gloves', sku: 'G' }, { name: 'Gloves L', sku: 'g', quantity: 2 }]);
  assert.equal(workspace.items.length, 3);
  assert.equal(new Set(workspace.items.map(entry => entry.sku)).size, 3);
  assert.equal(workspace.items[0].quantity, 4);
});

test('TDS List Cleaner: cleans the sample and leaves the source alone', () => {
  const source = tidy.readTable(demoText);
  const copy = structuredClone(source);
  const result = tidy.cleanTable(source, tidy.allFixes());
  assert.deepEqual(source, copy);
  assert.deepEqual(result.types, ['name', 'email', 'phone', 'name', 'date', 'text']);
  assert.deepEqual(result.rows[0].cells.slice(0, 5), ['Maria Delgado', 'maria.delgado@example.com', '(913) 555-0142', 'Overland Park', '2026-03-09']);
  assert.equal(result.rows.length, 12);
  assert.equal(result.problems, 3);
});
test('TDS List Cleaner: fixes can be turned off, and edits win', () => {
  const source = tidy.readTable(demoText);
  const none = tidy.cleanTable(source, {});
  assert.deepEqual(none.rows.map(row => row.cells), source.rows);
  assert.equal(none.changes, 0);
  assert.equal(tidy.cleanTable(source, tidy.allFixes(), new Map([['3:1', 'jordan@example.com']])).problems, 2);
});
test('TDS List Cleaner: will not guess', () => {
  const source = tidy.readTable('Last Visit,Phone,Name\n2/30/2026,12345,McDonald\n2026-01-02,9135550100,DeShawn');
  assert.deepEqual(tidy.cleanTable(source, tidy.allFixes()).rows[0].cells, ['2/30/2026', '12345', 'McDonald']);
});
test('TDS List Cleaner: reads every format it writes', () => {
  const source = { columns: ['Name', 'Note'], rows: [['Ann', 'a | b'], ['Bo', 'x, "y"']] };
  const { rows } = tidy.cleanTable(source, {});
  const columns = [{ index: 0, name: 'Name' }, { index: 1, name: 'Note' }];
  for (const format of Object.keys(tidy.FORMATS)) assert.deepEqual(tidy.readTable(tidy.writeTable(rows, columns, format)), source, format);
});
test('TDS List Cleaner: odd input', () => {
  assert.deepEqual(tidy.readTable('[{"a":{"b":1}},{"c":null}]'), { columns: ['a b', 'c'], rows: [['1', ''], ['', '']] });
  assert.deepEqual(tidy.readTable('x,x,\n1,2,3').columns, ['x', 'x 2', 'Column 3']);
  assert.throws(() => tidy.readTable('{oops'), /mistake/);
  assert.throws(() => tidy.readTable('  '), /nothing/);
});

test('TDS Spaces: refuses unsafe addresses', () => {
  for (const bad of ['javascript:alert(1)', 'data:text/html,x', 'file:///etc', 'hello', '']) assert.equal(spaces.safeUrl(bad), null, bad);
  assert.equal(spaces.safeUrl('example.com'), 'https://example.com/');
  assert.equal(spaces.safeUrl('localhost:4174/x'), 'https://localhost:4174/x');
});
test('TDS Spaces: opens data saved by the earlier version, in its order', () => {
  const data = spaces.normalize({ version: 1, settings: { openMode: 'tabs' }, activeFolderId: 'b', folders: [{ id: 'a', name: 'Second', order: 1, links: [] }, { id: 'b', name: 'First', emoji: '🧠', order: 0, links: [{ id: 'l2', url: 'https://b.com', order: 1 }, { id: 'l1', url: 'https://a.com', title: 'A', order: 0, pinned: true }, { id: 'x', url: 'javascript:1' }] }] });
  assert.deepEqual(data.folders.map(folder => folder.name), ['First', 'Second']);
  assert.deepEqual(data.folders[0].links.map(link => link.id), ['l1', 'l2']);
  assert.equal(data.settings.openMode, 'tabs');
  assert.deepEqual(spaces.normalize(data), data);
  assert.equal(spaces.normalize({}), null);
});
test('TDS Spaces: edit, move, and bulk add', () => {
  let data = spaces.starter();
  const [work, home] = data.folders;
  data = spaces.saveLink(data, { url: 'example.com/new', title: 'Moved', folderId: home.id }, work.links[0].id);
  assert.equal(data.folders[0].links.length, work.links.length - 1);
  assert.equal(data.folders[1].links.at(-1).id, work.links[0].id);
  const result = spaces.addLines(data, home.id, 'Weather radar.example.com\n[Docs](https://docs.example.com)\nNotes | notes.example.com\nnot a link\nradar.example.com');
  assert.deepEqual([result.added, result.skipped], [3, ['not a link', 'radar.example.com']]);
  assert.deepEqual(result.data.folders[1].links.slice(-3).map(link => link.title), ['Weather', 'Docs', 'Notes']);
});

test('TDS Cookbook: scales amounts and nothing else', () => {
  const cases = [['1 1/2 cups flour', 2, '3 cups flour'], ['1/2 cup milk', 3, '1½ cup milk'], ['½ tsp salt', .5, '¼ tsp salt'], ['1½ lb beef', 2, '3 lb beef'], ['2-3 cloves', 2, '4-6 cloves'], ['0.5 oz yeast', 2, '1 oz yeast'], ['1 can (28 oz) tomatoes', 2, '2 can (28 oz) tomatoes'], ['Salt to taste', 2, 'Salt to taste'], ['1/3 cup oil', 2, '⅔ cup oil'], ['10 pancakes', .5, '5 pancakes']];
  for (const [line, factor, expected] of cases) assert.equal(cookbook.scaleLine(line, factor), expected);
});
test('TDS Cookbook: timers come from the step', () => {
  assert.equal(cookbook.stepMinutes('Simmer for 20 minutes.'), 20);
  assert.equal(cookbook.stepMinutes('Roast 1 hour at 350°F'), 60);
  assert.equal(cookbook.stepMinutes('Heat the oven to 425°F.'), 0);
});
test('TDS Cookbook: keeps saved recipes, and restoring only replaces matches', () => {
  const old = { id: 'recipe_1', title: 'Soup', tags: ['a', 'A'], ingredients: ['x'], steps: ['y'], createdAt: '2026-01-01', updatedAt: '2026-01-02' };
  assert.equal(cookbook.normalize([old])[0].id, 'recipe_1');
  assert.deepEqual(cookbook.normalize([]), [], 'an emptied library stays empty');
  const merged = cookbook.mergeRecipes(cookbook.starter(), cookbook.normalize([{ ...old, title: 'red sauce' }, { ...old, id: 'z', title: 'New' }]));
  assert.equal(merged.length, 6);
  assert.throws(() => cookbook.saveRecipe([], { title: 'T', ingredients: 'a', steps: '' }), /step/);
});
