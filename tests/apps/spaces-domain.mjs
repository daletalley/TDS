/* TDS Spaces rules, without a browser. Run with: node --test tests/apps/spaces-domain.mjs */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as spaces from '../../spaces/domain.js';
import { starter } from '../../spaces/starter.js';
import { launch } from '../../spaces/launch.js';
import { pack, landings, nearestSlot, columnsFor } from '../../spaces/layout.js';
import { WORLD_KEYS, world, contrast } from '../../spaces/palette.js';
import { drawingFor, markShapes } from '../../spaces/marks.js';

const OLD = { version: 1, settings: { openMode: 'tabs', sortMode: 'alpha' }, activeFolderId: 'b', folders: [
  { id: 'a', name: 'Later', order: 1, links: [] },
  { id: 'b', name: 'First', emoji: '', order: 0, links: [
    { id: 'z', url: 'https://z.com', title: 'Zed', order: 0, lastOpened: 5 }, { id: 'p', url: 'https://p.com', title: 'Pinned', order: 1, pinned: true }, { id: 'm', url: 'https://m.com', title: 'Mid', order: 2, notes: 'kept' }, { id: 'bad', url: 'javascript:1' }] }] };
const board = (...titles) => titles.reduce((data, title) => spaces.saveLink(data, { title, url: `${title.toLowerCase()}.com`, folderId: 'a' }), spaces.normalize({ folders: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }] }));
const titles = (data, index = 0) => data.folders[index].links.map(spaces.titleOf);

test('old saved data opens in the order it was last shown, with nothing lost', () => {
  const data = spaces.normalize(OLD);
  assert.deepEqual(titles(data), ['Pinned', 'Mid', 'Zed']);
  assert.equal(data.settings.openMode, 'tabs');
  assert.equal(data.folders[0].links[1].notes, 'kept');
  assert.equal(data.folders[0].links[2].lastOpened, 5);
  assert.equal(spaces.sizeOf(data.folders[0].links[0]), 'wide');
  assert.deepEqual(spaces.normalize(JSON.parse(JSON.stringify(data))), data, 'loading again changes nothing');
});
test('positions set by hand survive a reload, even ahead of a pinned link', () => {
  const data = spaces.placeTile(spaces.normalize(OLD), 'z', 'b', 0);
  assert.deepEqual(titles(spaces.normalize(data)), ['Zed', 'Pinned', 'Mid']);
});
test('every kind of tile is saved and checked', () => {
  let data = board();
  data = spaces.addTile(data, 'a', { kind: 'note', text: 'Line one\nLine two' });
  data = spaces.addTile(data, 'a', { kind: 'list', title: 'Jobs', items: [{ text: ' Paint ' }, { text: '' }] });
  data = spaces.addTile(data, 'a', { kind: 'clock', zone: 'Asia/Tokyo' });
  assert.throws(() => spaces.addTile(data, 'a', { kind: 'clock', zone: 'Mars/Base' }));
  assert.deepEqual(titles(data), ['Line one', 'Jobs', 'Tokyo']);
  assert.deepEqual(spaces.normalize(data), data);
  const [, list] = data.folders[0].links;
  assert.deepEqual(list.items.map(item => item.text), ['Paint']);
  assert.equal(spaces.toggleItem(data, list.id, list.items[0].id).folders[0].links[1].items[0].done, true);
  assert.equal(spaces.normalize({ folders: [{ links: [{ kind: 'mystery' }, null, 4] }] }).folders[0].links.length, 0);
});
test('tiles move within and between spaces, and keep their color', () => {
  const data = board('One', 'Two', 'Three');
  const [one, two] = data.folders[0].links;
  assert.deepEqual(titles(spaces.stepTile(data, one.id, 1)), ['Two', 'One', 'Three']);
  assert.equal(spaces.stepTile(data, one.id, -1), data);
  const moved = spaces.placeTile(data, two.id, 'b');
  assert.deepEqual([titles(moved), titles(moved, 1)], [['One', 'Three'], ['Two']]);
  assert.equal(moved.folders[1].links[0].tint, two.tint);
  assert.throws(() => spaces.placeTile(spaces.saveLink(data, { url: 'one.com', folderId: 'b' }), one.id, 'b'), /already saved in B/);
});
test('sizes stay within what a tile allows', () => {
  const data = spaces.addTile(board('One'), 'a', { kind: 'list', items: [] });
  const [link, list] = data.folders[0].links;
  assert.equal(spaces.sizeOf(spaces.findTile(spaces.stepSize(data, link.id, 1), link.id).tile), 'wide');
  assert.equal(spaces.stepSize(data, link.id, -1).folders[0].links[0].size, 'small');
  assert.equal(spaces.patchTile(data, list.id, { size: 'small' }).folders[0].links[1].size, undefined);
});
test('moving a space does not change any space’s color', () => {
  const data = spaces.normalize({ folders: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }, { id: 'c', name: 'C' }] });
  const before = Object.fromEntries(data.folders.map(folder => [folder.id, spaces.colorOf(data, folder)]));
  for (const next of [spaces.placeFolder(data, 'a', 1), spaces.removeFolder(data, 'a')]) for (const folder of next.folders) assert.equal(spaces.colorOf(next, folder), before[folder.id]);
});
test('tiles pack without overlapping, and fill earlier gaps', () => {
  const { cells, rows } = pack(['large', 'small', 'wide', 'small', 'tall'], 4);
  assert.deepEqual(cells[1], { x: 2, y: 0, w: 1, h: 1 });
  assert.deepEqual(cells[2], { x: 2, y: 1, w: 2, h: 1 });
  assert.deepEqual(cells[3], { x: 3, y: 0, w: 1, h: 1 });
  const used = cells.flatMap(({ x, y, w, h }) => Array.from({ length: w * h }, (_, i) => `${x + (i % w)},${y + Math.floor(i / w)}`));
  assert.equal(new Set(used).size, used.length);
  assert.equal(rows, 4);
  assert.equal(nearestSlot(landings(['small', 'small', 'small'], 'small', 3), { x: 1.2, y: .1 }, 0), 1);
  assert.deepEqual([288, 358, 925, 1200].map(columnsFor), [2, 3, 5, 6]);
});
test('the launcher ranks name matches first, then habit, and offers to add an address', () => {
  const now = Date.now();
  let data = board('Mail', 'Gmail', 'Maps');
  assert.deepEqual(launch(data, 'ma', now).slice(0, 2).map(result => result.tile.title).sort(), ['Mail', 'Maps']);
  data = spaces.markOpened(data, [data.folders[0].links[2].id]);
  assert.equal(launch(data, 'ma', now)[0].tile.title, 'Maps');
  assert.equal(launch(data, '', now)[0].tile.title, 'Maps');
  assert.equal(launch(data, 'example.org/page')[0].source, 'https://example.org/page');
  assert.equal(launch(data, 'mail.com')[0].tile.title, 'Mail', 'a saved address is opened, not added twice');
  assert.deepEqual(launch(data, 'nothing here').map(result => result.type), ['web']);
  assert.equal(launch(data, 'a(').at(-1).type, 'web');
});
test('pasted text is only treated as addresses when it is nothing else', () => {
  for (const yes of ['example.com', 'https://a.com/x?y=1 b.org']) assert.equal(spaces.isAddressList(yes), true, yes);
  for (const no of ['call Dana', 'see example.com today', 'javascript:alert(1)', '']) assert.equal(spaces.isAddressList(no), false, no);
});
test('marks are steady for a site and follow its name', () => {
  assert.equal(drawingFor({ title: 'Email', url: 'https://example.com/' }), 'mail');
  assert.equal(drawingFor({ title: 'Email', url: 'https://example.com/', mark: 'map' }), 'map');
  const shapes = url => markShapes({ title: 'Acme', url });
  assert.equal(shapes('https://www.acme.com/a'), shapes('https://acme.com/b'));
  assert.equal(new Set(Array.from({ length: 40 }, (_, index) => shapes(`https://site${index}.com/`))).size > 20, true);
});
test('text meets AA contrast in every world, light and dark', () => {
  for (const key of WORLD_KEYS) for (const dark of [false, true]) {
    const colors = world(key, dark);
    const pairs = [[colors.ink, colors.page], [colors.surfaceInk, colors.surface], [colors.surfaceMuted, colors.surface], [colors.onAccent, colors.accent], ...colors.tiles.flatMap(tile => [[tile.ink, tile.face], [tile.muted, tile.face]])];
    for (const [ink, face] of pairs) assert(contrast(ink, face) >= 4.5, `${key} ${dark ? 'dark' : 'light'} ${ink} on ${face}: ${contrast(ink, face).toFixed(2)}`);
  }
});
test('clearing the samples keeps everything the person added or changed', () => {
  let data = starter();
  assert.equal(data.folders.length, 4);
  assert(data.folders.every(folder => folder.links.length > 8 && folder.links.every(tile => tile.sample)));
  const [work] = data.folders;
  data = spaces.saveLink(data, { title: 'Mine', url: 'mine.com', folderId: work.id });
  data = spaces.patchTile(data, work.links[0].id, { title: 'My mail' });
  data = spaces.placeTile(data, work.links[1].id, data.folders[1].id);
  data = spaces.stepTile(data, data.folders[2].links[2].id, 1);
  const stepped = data.folders[2].links[3].title;
  data = spaces.normalize(JSON.parse(JSON.stringify(data)));
  assert.deepEqual(titles(spaces.removeSamples(data)), ['My mail', 'Mine']);
  assert.deepEqual([titles(spaces.removeSamples(data), 1), titles(spaces.removeSamples(data), 2)], [['Calendar'], [stepped]], 'moved tiles are theirs too');
  assert(spaces.removeSamples(data).deleted.length > 40, 'and the rest wait in Recently deleted');
  const older = spaces.normalize({ ...OLD, settings: { arranged: true, sample: true } });
  assert.deepEqual(spaces.removeSamples(older), older, 'data saved before the mark existed belongs to the person');
});
test('repeated checklist items are separate, also in data saved with one shared id', () => {
  const data = spaces.normalize({ folders: [{ id: 'a', name: 'A', links: [{ id: 'l', kind: 'list', items: [{ id: 'x', text: 'Eggs' }, { id: 'x', text: 'Eggs' }] }] }] });
  const [first, second] = data.folders[0].links[0].items;
  assert.equal(first.id, 'x');
  assert.notEqual(first.id, second.id);
  assert.deepEqual(spaces.toggleItem(data, 'l', 'x').folders[0].links[0].items.map(item => item.done), [true, false]);
});
test('a pasted link is named after its page, and names stay apart', () => {
  const name = url => spaces.nameFromUrl(url);
  assert.equal(name('https://example.com/blog/my-first-post.html'), 'My first post');
  assert.equal(name('https://example.com/recipes/pasta-12345678'), 'Pasta');
  assert.equal(name('https://docs.google.com/document/d/1aB2cD3eF4/edit'), 'docs.google.com');
  assert.equal(name('https://example.com/%E0%A4%A'), 'example.com');
  const data = spaces.addLines(board(), 'a', 'x.com/a/report\nx.com/b/report').data;
  assert.deepEqual(titles(data), ['Report', 'X']);
  const own = spaces.addLines(board(), 'a', 'mariascleaning.com\nyelp.com/biz/marias-cleaning\nfacebook.com/mariascleaning').data;
  assert.deepEqual(titles(own), ['mariascleaning.com', 'Yelp', 'Facebook']);
});
test('pasted lists of links are read, and prose stays prose', () => {
  assert.deepEqual(spaces.parseLines(spaces.readPaste('Node.js | nodejs.org\nhttps://a.com/x')).map(entry => [entry.title, entry.url]), [['Node.js', 'https://nodejs.org/'], ['', 'https://a.com/x']]);
  for (const prose of ['Call Dana\nBuy milk', 'see example.com', 'a | b', 'Lunch at noon']) assert.equal(spaces.readPaste(prose), null, prose);
});
test('email addresses are kept as clearly named email tiles, and nothing else unusual is', () => {
  assert.equal(spaces.safeUrl('mailto:dana@example.com'), 'mailto:dana@example.com');
  assert.equal(spaces.safeUrl('dana@example.com'), 'mailto:dana@example.com');
  for (const no of ['javascript:alert(1)', 'data:text/html,x', 'file:///etc/hosts', 'tel:555']) assert.equal(spaces.safeUrl(no), null, no);
});
test('deleted tiles and spaces can be put back, and old data has none', () => {
  let data = board('One', 'Two');
  const [one] = data.folders[0].links;
  data = spaces.normalize(JSON.parse(JSON.stringify(spaces.removeFolder(spaces.removeTile(data, one.id), 'a'))));
  assert.equal(data.deleted.length, 2);
  data = spaces.restoreDeleted(data, 'a');
  data = spaces.restoreDeleted(data, one.id);
  assert.deepEqual(data.folders.map(folder => folder.name), ['A', 'B']);
  assert.deepEqual(titles(data), ['One', 'Two']);
  assert.equal(data.deleted, undefined);
  assert.equal(spaces.normalize(OLD).deleted, undefined);
});
test('tiles go back where they were, in whatever order they return', () => {
  const data = board('One', 'Two', 'Three', 'Four');
  const [one, two, three] = data.folders[0].links.map(tile => tile.id);
  const gone = [two, three].reduce(spaces.removeTile, data);
  for (const back of [[two, three], [three, two]]) assert.deepEqual(titles(back.reduce(spaces.restoreDeleted, gone)), ['One', 'Two', 'Three', 'Four']);
  assert.deepEqual(titles(spaces.restoreDeleted(spaces.removeTile(data, one), one))[0], 'One');
});
test('undo stays in the open space unless the change is only somewhere else', () => {
  const data = board('One');
  const inB = spaces.selectFolder(spaces.removeTile(data, data.folders[0].links[0].id), 'b');
  assert.equal(spaces.bringBack(data, inB).activeFolderId, 'a');
  const moved = spaces.selectFolder(spaces.placeTile(data, data.folders[0].links[0].id, 'b'), 'b');
  assert.equal(spaces.bringBack(data, moved).activeFolderId, 'b');
});
test('several pasted links are offered together in search', () => {
  const [first, second] = launch(board(), 'https://a-one.com/x https://b-two.com https://c-three.com');
  assert.deepEqual([first.type, first.count, second.type], ['add', 3, 'web']);
  assert.equal(launch(board(), 'Node.js | nodejs.org\nDeno | deno.com')[0].count, 2);
});
