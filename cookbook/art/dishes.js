import { INK, polar, range, circle, ellipse, path, line, box, at, blob, leaf, scatter } from './shapes.js';
import { ingredientDrawing } from './ingredients.js';

/**
 * Dishes are drawn from directly above, inside a circle of radius 100; drinks stand side-on in the same space.
 * `random` is seeded by the recipe, `has(drawing)` says whether the recipe uses an ingredient,
 * `count(drawing)` how many, and `mentions(words)` looks for words in the title and ingredients.
 */
const ring = (radius, colour, width, more) => circle(0, 0, radius, 'none', `stroke="${colour}" stroke-width="${width}" ${more ?? ''}`);
const plate = (fill = INK.cream, rim = INK.red) => circle(0, 0, 100, fill) + ring(95, rim, 1.600) + circle(0, 0, 73, INK.shade) + circle(-1.500, -1.500, 71, fill);
const bowl = (fill, outside = INK.cream, band = INK.red) => circle(0, 0, 100, outside) + ring(92, band, 2.500) + circle(0, 0, 84, INK.shade) + circle(2, 2, 81, fill);
const piece = (name, x, y, turn, scale, shade) => {
  const drawing = ingredientDrawing(name);
  return at(x + 2.500, y + 3.500, 0, 1, at(0, 0, turn, scale, `<g fill="${shade}" color="${shade}">${drawing.outline}</g>`)) + at(x, y, turn, scale, drawing.body);
};
const loose = (random, count, radius, draw) => scatter(random, count, radius).map(([x, y]) => at(x, y, random(0, 360), 1, draw())).join('');
const petals = (random, count, radius, size = 13) => loose(random, count, radius, () => leaf(size, size * .42));
const green = has => ['herb', 'basil', 'sprig', 'greens'].find(has);
const shavings = (random, count, radius) => loose(random, count, radius, () => path('M-8 -2C-3 -6 5 -5 9 1C4 0 -2 1 -6 4Z', INK.shade, 'transform="translate(.8 1.400)"') + path('M-8 -2C-3 -6 5 -5 9 1C4 0 -2 1 -6 4Z', INK.cream));
const crumbled = (random, count, radius) => loose(random, count, radius, () => { const shape = blob(random, random(4, 8), random(3.500, 6), 5, .24); return path(shape, INK.shade, 'transform="translate(1 1.800)"') + path(shape, INK.cream); });
const cheeses = (has, random, count, radius) => (has('feta') ? crumbled(random, count, radius) : has('parmesan') || has('cheese') ? shavings(random, count, radius) : '');
const gloss = (radius, colour, width = 5, from = 195, to = 250) => line(`M${polar(radius, from).join(' ')}A${radius} ${radius} 0 0 1 ${polar(radius, to).join(' ')}`, colour, width, 'opacity=".75"');
const tool = (markup, x, y, turn, fill, shade) => at(x + 5, y + 7, turn, 1, `<g fill="${shade}">${markup}</g>`) + at(x, y, turn, 1, `<g fill="${fill}">${markup}</g>`);
const disc = circle(0, 0, 100);

const strands = (x, y, turn, size, random) => at(x, y, turn, 1, range(6, index => {
  const rx = size * (1 - index * .15);
  const ry = rx * random(.72, .86);
  const colour = [INK.lemon, INK.pith, INK.yolk][index % 3];
  const curve = `M${-rx} ${index}A${rx} ${ry} 0 1 1 ${rx * .5} ${ry * .86}`;
  return line(curve, INK.crust, 6.400) + line(curve, colour, 4.400);
}).join(''));

function pasta({ random, has }) {
  const nests = scatter(random, 15, 53, 4).reverse().map(([x, y]) => strands(x, y, random(0, 360), 25, random)).join('');
  return { outline: disc, body: plate() + path(blob(random, 66, 65, 14, .04), INK.yolk) + nests +
    (has('tinTomato') || has('tomato') ? path(blob(random, 32, 29, 9, .13), INK.red) + path(blob(random, 24, 20, 8, .13), INK.tomato) : '') +
    cheeses(has, random, 10, 50) + petals(random, green(has) ? 15 : 0, 52, 14) +
    (has('lemon') ? piece('lemon', 34, -30, 20, .46, INK.crust) : '') + (has('pepper') ? loose(random, 24, 60, () => circle(0, 0, 1.300, INK.ink)) : '') };
}

const SOUPS = [['blackBeans', '#4a2722', '#6d3b30'], ['tinTomato', INK.red, INK.tomato], ['tomato', INK.red, INK.tomato], ['sweetPotato', '#d8822a', INK.yolk], ['carrot', '#d8822a', INK.yolk], ['peas', INK.olive, INK.sage], ['greens', INK.olive, INK.sage], ['redBeans', INK.deep, INK.red], ['mushroom', '#a67c50', INK.tan]];
function soup({ random, has }) {
  const [, broth, light] = SOUPS.find(([name]) => has(name)) ?? ['', '#d99a3a', INK.lemon];
  const beans = ['blackBeans', 'whiteBeans', 'redBeans', 'peas'].find(has);
  const swirl = 'M-52 14C-44 48 14 56 40 26C62 -2 34 -44 -6 -38C-34 -34 -40 -2 -16 10C4 20 22 4 12 -10';
  const garnish = ['lime', 'lemon'].find(has);
  return { outline: disc, body: bowl(broth) + path(blob(random, 66, 64, 11, .06), light, 'opacity=".5"') + (has('milk') ? line(swirl, INK.pith, 8) + line(swirl, INK.cream, 3) : '') +
    (has('meat') ? loose(random, 22, 66, () => mince(random)) : '') + (has('corn') ? loose(random, 30, 70, () => path('M-4 -3C-2 -6 4 -5 4 0C4 5 -3 5 -5 1Z', INK.lemon)) : '') +
    (beans ? scatter(random, has('milk') ? 11 : 24, has('milk') ? 60 : 68, 6).map(([x, y]) => at(x, y, random(0, 360), .42, path('M-20 2C-22 -12 -8 -17 2 -12C12 -8 22 -10 24 2C25 14 12 18 0 14C-10 12 -19 14 -20 2Z', beans === 'blackBeans' ? INK.ink : beans === 'whiteBeans' ? INK.pith : beans === 'peas' ? INK.leaf : INK.deep) + line('M-12 -3C-8 -9 -2 -9 4 -6', INK.steel, 4))).join('') : '') +
    (garnish ? piece(garnish, 30, -28, 12, .48, broth) : '') + (has('oil') ? scatter(random, 9, 66, 5).map(([x, y]) => circle(x, y, random(1.500, 3.500), INK.yolk)).join('') : '') + petals(random, green(has) ? 14 : 7, 34, 13) + gloss(74, light) };
}

const pan = (fill, random) => ({
  outline: disc + at(0, 0, 38, 1, path('M86 -10H196C206 -10 206 10 196 10H86Z')),
  body: at(0, 0, 38, 1, path('M86 -10H196C206 -10 206 10 196 10H86Z', INK.iron) + circle(189, 0, 4, INK.steel)) + disc.replace('/>', `fill="${INK.iron}"/>`) + ring(96, INK.ink, 3) + circle(0, 0, 87, INK.ink) + path(blob(random, 82, 82, 16, .018), fill)
});
function sauce({ random, has }) {
  const red = has('tomato') || has('tinTomato') || !has('milk') && !has('cheese') && !has('meat') && !has('broth') && !has('herb') && !has('basil');
  const [deep, light, speck] = red ? [INK.red, INK.tomato, INK.coral] : has('herb') || has('basil') ? [INK.olive, INK.sage, INK.leaf] : has('milk') || has('cheese') ? ['#e0bd7c', INK.pith, INK.lemon] : ['#7b4526', '#a0622f', INK.crust];
  const base = pan(deep, random);
  const ladle = path('M-18 -32C-18 -50 18 -50 18 -32C18 -14 8 -8 5 0V138C5 145 -5 145 -5 138V0C-8 -8 -18 -14 -18 -32Z');
  return { outline: base.outline, body: base.body + range(3, index => path(blob(random, 70 - index * 19, 66 - index * 18, 10, .07), index % 2 ? deep : light)).join('') + loose(random, 14, 72, () => path(blob(random, 7, 5, 6, .2), speck)) +
    (has('garlic') ? loose(random, 8, 58, () => path('M-6 0C-6 -6 5 -7 7 -1C6 5 -5 6 -6 0Z', INK.pith)) : '') + (has('flakes') ? loose(random, 22, 74, () => path('M-2 -1.500L2.500 0L-1 2Z', INK.yolk)) : '') +
    tool(ladle, -14, 12, 132, INK.tan, red ? INK.deep : INK.brown) + (green(has) ? piece('basil', 34, -34, 24, .5, deep) : '') };
}
/** Where each egg sits, and how big it can be, for one to six of them. */
const EGGS = [[[0, 2, 1.350]], [[-32, -14, 1.200], [32, 16, 1.200]], [[-32, -28, 1], [34, -12, 1], [-10, 38, 1]], [[-32, -32, .94], [33, -30, .94], [-34, 33, .94], [31, 35, .94]], [[0, -48, .82], [46, -14, .82], [28, 40, .82], [-28, 40, .82], [-46, -14, .82]], [[0, -50, .76], [45, -20, .76], [43, 32, .76], [0, 52, .76], [-45, 30, .76], [-44, -22, .76]]];

function skillet({ random, has, count }) {
  const red = has('tomato') || has('tinTomato') || has('redPepper');
  const base = pan(red ? INK.red : INK.crust, random);
  const eggs = EGGS[Math.min(6, Math.max(1, Math.round(count('egg')))) - 1].map(([x, y, size]) => at(x, y, random(0, 360), size, path(blob(random, 32, 28, 9, .12), red ? INK.deep : INK.brown, 'transform="translate(2 3)"') + path(blob(random, 31, 27, 9, .12), INK.cream) + circle(1, 0, 12.500, INK.yolk)) + circle(x - 3 * size, y - 4 * size, 3 * size, INK.pith)).join('');
  return { outline: base.outline, body: base.body + path(blob(random, 68, 70, 12, .08), red ? INK.tomato : INK.tan) + loose(random, 10, 76, () => path(blob(random, 9, 6, 6, .2), red ? INK.coral : INK.crust)) + (has('egg') ? eggs : piece(['chicken', 'fish', 'shrimp', 'meat', 'mushroom'].find(has) ?? 'meat', 0, 0, random(0, 90), 1.050, INK.ink)) +
    cheeses(has, random, 22, 76) + petals(random, 14, 74, 13) };
}

/** A stack seen from a little in front, so every layer shows its edge. */
function pancakes({ random, has }) {
  const LAYERS = 5;
  const rise = 12;
  const floor = 25;
  const layers = range(LAYERS, index => ({ x: random(-5, 5), y: floor - index * rise, wide: 58 - index * .7, deep: 42 - index * .5 }));
  const edge = ({ x, y, wide, deep }) => `M${x - wide} ${y}V${y + 9}A${wide} ${deep} 0 0 0 ${x + wide} ${y + 9}V${y}Z`;
  const cake = (layer, index) => path(edge(layer), INK.brown, 'transform="translate(0 2.500)"') + path(edge(layer), '#efcf95') + ellipse(layer.x, layer.y, layer.wide, layer.deep, INK.tan) + ellipse(layer.x, layer.y, layer.wide - 2.500, layer.deep - 2.200, index % 2 ? '#b9712c' : INK.crust);
  const top = layers.at(-1);
  const syrup = 'M-34 -14C-22 -30 24 -32 37 -14C44 -4 40 4 40 14C40 26 41 40 36 41C30 42 31 28 29 21C27 15 20 18 18 25C15 36 18 62 10 63C2 63 5 42 2 31C0 24 -8 24 -11 30C-15 38 -12 50 -19 50C-26 49 -22 34 -26 24C-30 14 -44 0 -34 -14Z';
  return { outline: disc, body: plate() + ellipse(7, floor + 11, 63, 45, INK.shade) + layers.map(cake).join('') + ellipse(top.x, top.y, top.wide - 12, top.deep - 10, '#d08f45') +
    at(top.x, top.y - 2, 0, 1, path(syrup, INK.deep, 'transform="translate(2 2)" opacity=".45"') + path(syrup, '#8f4718') + path('M-29 -11C-18 -24 20 -25 31 -11C35 -3 28 6 16 8C2 10 -18 14 -25 6C-30 0 -33 -6 -29 -11Z', '#ab5c1f') + line('M8 34C10 42 11 50 10 56M-18 32C-18 38 -18 42 -18.500 45M36 20C37 26 37 31 36 35', INK.tan, 2.600) +
    (has('butter') ? path('M-22 -4C-20 -15 18 -18 24 -6C27 4 8 9 -4 8C-16 8 -24 3 -22 -4Z', INK.yolk) + path('M-15 -11L5 -17L18 -8V-1L-2 6L-15 -4Z', INK.lemon) + path('M-15 -11L5 -17L18 -8L-2 -1Z', INK.pith) + path('M-2 -1L18 -8V-1L-2 6Z', INK.yolk) : '')) +
    (has('blueberries') || has('berries') ? [[-70, 20], [-76, 2], [-60, 38], [72, 8], [76, -10], [-58, -30]].map(([x, y]) => circle(x + 1.500, y + 2, 7.500, INK.shade) + circle(x, y, 7.500, has('berries') ? INK.red : INK.plum) + circle(x - 2.500, y - 2.500, 2, INK.blush)).join('') : '') };
}

function tray({ random, has }) {
  const outline = box(-128, -92, 256, 184, 12);
  const main = ['fish', 'meat', 'chicken'].find(has);
  const side = ['potato', 'sweetPotato', 'carrot', 'mushroom', 'redPepper', 'onion', 'tomato'].filter(has);
  const mains = main ? [[-68, -38, 10], [2, -42, 150], [70, -32, 35], [-36, 34, 205], [44, 38, -12]] : [];
  const gaps = main ? [[-102, 8], [-104, 60], [-76, 70], [-34, -4], [4, 66], [36, -2], [92, 14], [100, 66], [104, -70], [-106, -70], [-34, -76], [36, -78], [6, 14], [78, 76]] : scatter(random, 18, 100, 8).map(([x, y]) => [x, y * .78]);
  const citrus = ['lemon', 'lime', 'orange'].find(has);
  const slices = [[-8, -2, 0], [94, 46, 30], [-92, 26, 60]];
  return { outline, body: `<g fill="${INK.iron}">${outline}</g>` + box(-121, -85, 242, 170, 8, INK.ink) + box(-117, -80, 234, 161, 6, '#4b3a31') +
    (side.length ? gaps.map(([x, y], index) => piece(side[index % side.length], x, y, random(0, 360), random(.29, .35), INK.ink)).join('') : '') + mains.map(([x, y, turn]) => piece(main, x, y, turn + random(-12, 12), .72, INK.ink)).join('') +
    (citrus ? slices.map(([x, y, turn]) => piece(citrus, x, y, turn, .36, INK.ink)).join('') : '') + (has('paprika') ? scatter(random, 60, 104, 12).map(([x, y]) => circle(x, y * .74, random(.8, 1.700), INK.coral)).join('') : '') + petals(random, green(has) ? 16 : 0, 78, 13) };
}

function salad({ random, has }) {
  const leaves = scatter(random, 22, 66, 7).map(([x, y]) => at(x, y, random(0, 360), 1, at(0, 0, 0, 1, leaf(38, 17, INK.sage, INK.olive)) + line('M3 0H30', INK.pith, 1.200))).join('');
  const extras = ['cucumber', 'tomato', 'redOnion', 'avocado', 'egg', 'berries', 'orange', 'apple', 'peach', 'carrot'].filter(has);
  const spots = scatter(random, extras.length ? 11 : 0, 58, 5);
  return { outline: disc, body: bowl(INK.leaf) + leaves + spots.map(([x, y], index) => piece(extras[index % extras.length], x, y, random(0, 360), .4, INK.leaf)).join('') + petals(random, 12, 64, 17) +
    cheeses(has, random, 18, 64) + (has('nuts') ? loose(random, 9, 60, () => path('M-8 0C-4 -6 4 -5 8 0C4 5 -4 6 -8 0Z', INK.crust)) : '') };
}

const tart = args => (args.has('plum') ? plumTart(args) : fruitTart(args));
/** A crimped pastry edge, scalloped by a fluted tin. */
function pastry() {
  const flutes = range(26, index => circle(...polar(89, index / 26 * 360), 13)).join('') + circle(0, 0, 92);
  return { outline: flutes, body: `<g fill="${INK.brown}">${flutes}</g><g fill="${INK.crust}" transform="scale(.975)">${flutes}</g>` + range(26, index => { const [x, y] = polar(90, index / 26 * 360); return ellipse(x, y, 8, 6.500, INK.tan, index / 26 * 360); }).join('') + circle(0, 0, 81, INK.brown) + circle(0, 0, 78, '#efcf95') };
}
/** Wedges of plum in two rings, dark skin outward, with a halved plum in the middle. */
function plumTart({ random, has }) {
  const { outline, body } = pastry();
  const wedge = path('M-21 5C-21 -19 21 -19 21 5C13 -3 -13 -3 -21 5Z', '#38142a') + path('M-19 6C-17 -10 17 -10 19 6C15 17 -15 17 -19 6Z', INK.tomato) + path('M-14 8C-11 -2 11 -2 14 8C10 14 -10 14 -14 8Z', '#ee8f4c') + line('M-15 -8C-9 -13 -3 -14 2 -14', '#9a5577', 2.500);
  const ringOf = (radius, count, scale) => range(count, index => { const turn = index / count * 360; return at(...polar(radius, turn), turn + 90, scale, path('M-21 5C-21 -19 21 -19 21 5C15 17 -15 17 -19 5Z', INK.deep, 'transform="translate(1 3)"') + wedge); }).join('');
  const half = circle(1, 2, 19, INK.deep) + circle(0, 0, 18, '#38142a') + circle(0, 0, 15, INK.tomato) + circle(0, 0, 11.500, '#ee8f4c') + ellipse(0, 0, 6.500, 4.500, INK.brown, 30);
  return { outline, body: body + circle(0, 0, 74, INK.deep) + ringOf(58, 13, 1) + ringOf(30, 7, .92) + half + (has('sugar') ? loose(random, 22, 92, () => circle(0, 0, 1.300, INK.cream)) : '') };
}
function fruitTart({ random, has }) {
  const fruit = ['peach', 'berries', 'blueberries', 'apple', 'lemon', 'sweetPotato'].find(has) ?? 'apple';
  const [skin, flesh, base] = { peach: [INK.coral, INK.yolk, INK.crust], apple: [INK.red, INK.pith, INK.crust], berries: [INK.deep, INK.tomato, INK.deep], blueberries: [INK.ink, INK.plum, INK.ink], lemon: [INK.yolk, INK.lemon, INK.yolk], sweetPotato: [INK.brown, INK.yolk, INK.crust] }[fruit];
  const slice = path('M-17 0C-13 -15 13 -15 17 0C9 6 -9 6 -17 0Z', skin) + path('M-15 1C-10 -10 10 -10 15 1C8 5 -8 5 -15 1Z', flesh);
  const rings = [[60, 19], [42, 14], [24, 9], [8, 4]].map(([radius, count]) => range(count, index => { const [x, y] = polar(radius, index / count * 360); return at(x, y, index / count * 360 + 78, 1, slice); }).join('')).join('');
  const { outline, body } = pastry();
  return { outline, body: body + circle(0, 0, 76, base) + rings + (has('sugar') ? loose(random, 26, 92, () => circle(0, 0, 1.400, INK.cream)) : '') };
}

const SLICE = 'M-30 -16C-38 -34 -16 -38 0 -36C16 -38 38 -34 30 -16C28 -10 29 -4 29 2V26C29 31 27 33 22 33H-22C-27 33 -29 31 -29 26V2C-29 -4 -28 -10 -30 -16Z';
const flourDust = (random, count, wide, tall) => scatter(random, count, 1, .06).map(([x, y]) => circle(x * wide, y * tall, random(.6, 1.500), INK.cream)).join('');

/** A hand-shaped loaf on a board, with two slices cut from its end. */
function boule(random) {
  const board = box(-124, -78, 248, 156, 16);
  const crust = path('M-104 -12C-106 -44 -64 -62 -20 -62C18 -62 44 -54 47 -50C52 -30 52 12 46 34C20 48 -14 48 -40 46C-80 44 -102 18 -104 -12Z');
  const cuts = [[-72, -8], [-38, -9], [-4, -9], [28, -9]].map(([x, y]) => at(x, y, 66, 1, path('M-40 2C-22 -13 20 -14 40 -3C22 13 -20 15 -40 2Z', INK.brown) + path('M-36 3C-18 -7 18 -8 36 -1C20 11 -18 13 -36 3Z', '#efcf95') + path('M-30 4C-14 0 14 -1 30 1C16 8 -14 10 -30 4Z', INK.pith))).join('');
  const holes = [[-12, -20, 4], [8, -24, 3], [14, -6, 5], [-16, 0, 3], [0, 4, 4], [-8, 18, 5], [14, 16, 3], [-20, 22, 2.500], [2, -12, 2.500], [20, 24, 2]];
  const slice = (x, y, turn) => at(x + 3, y + 5, turn, 1, path(SLICE, INK.brown, 'opacity=".75"')) + at(x, y, turn, 1, path(SLICE, '#9a5a28') + path(SLICE, INK.pith, 'transform="translate(0 0) scale(.86 .88)"') + holes.map(([left, top, size]) => ellipse(left, top, size, size * .65, '#ead3a3', 24)).join(''));
  return { outline: board, body: `<g fill="${INK.brown}">${board}</g>` + box(-124, -81, 248, 155, 16, INK.tan) + range(5, index => line(`M-112 ${-56 + index * 28}C-40 ${-62 + index * 29} 40 ${-50 + index * 26} 112 ${-58 + index * 29}`, '#d39c55', 1.600)).join('') + circle(109, -65, 5, INK.brown) +
    `<g fill="${INK.brown}" transform="translate(5 7)">${crust}</g><g fill="#9a5a28">${crust}</g><g fill="${INK.crust}" transform="translate(-4 -4) scale(.93 .9)">${crust}</g>` + cuts + at(-26, -8, 0, 1, flourDust(random, 46, 70, 46)) + slice(62, 14, -12) + slice(88, 32, 9) + range(7, () => circle(random(-96, 60), random(56, 66), random(1, 2.600), INK.brown)).join('') };
}
/** Quick breads are baked in a tin, where the top splits down the middle. */
function tinLoaf(random, has, mentions) {
  const outline = box(-120, -62, 240, 124, 14) + box(-134, -24, 268, 48, 12);
  const top = 'M-100 -38C-80 -48 80 -48 100 -38C106 -20 106 20 100 38C80 48 -80 48 -100 38C-106 20 -106 -20 -100 -38Z';
  const split = 'M-86 2L-66 -7L-48 -3L-28 -10L-8 -4L14 -10L34 -4L56 -8L84 -1L60 8L40 5L20 11L-4 6L-24 11L-46 6L-66 9Z';
  const half = path('M-58 4C-34 -20 34 -20 58 4C62 9 56 12 50 10C26 -2 -26 -2 -50 10C-56 12 -62 9 -58 4Z', INK.brown, 'transform="translate(1 3)"') + path('M-58 4C-34 -20 34 -20 58 4C62 9 56 12 50 10C26 -2 -26 -2 -50 10C-56 12 -62 9 -58 4Z', INK.lemon) + line('M-48 3C-26 -11 26 -11 48 3', INK.pith, 6) + range(9, index => { const x = -40 + index * 10; return ellipse(x, -7.500 + (x * x) / 190, 1.900, 1, INK.brown, x * .8); }).join('');
  const [rim, wall, floor] = [[INK.steel, '#8f8375', INK.ink], ['#b8562a', '#d9774a', '#8c3a1a'], ['#dfe6e3', '#b9c6c2', '#8fa19c']][Math.floor(random(0, 3))];
  const streusel = mentions(/streusel|crumb|crumble|topping|oat/);
  const bananas = has('banana') ? Math.floor(random(0, 3)) : -1;
  const sliced = random() < .45;
  const crumbs = streusel ? scatter(random, 46, 1, .04).map(([x, y]) => path(blob(random, 6, 5, 6, .25), random() < .5 ? INK.crust : INK.tan, `transform="translate(${x * 86} ${y * 32})"`)).join('') : '';
  const chips = has('chocolate') ? scatter(random, 18, 1, .05).map(([x, y]) => box(x * 86 - 3, y * 32 - 2.500, 6, 5, 1.500, '#3b2116')).join('') : '';
  const end = sliced ? at(150, 6, 90, .62, path(SLICE, INK.brown, 'opacity=".75" transform="translate(3 5)"') + path(SLICE, '#9a5a28') + path(SLICE, has('banana') || has('chocolate') ? '#c98e4e' : INK.pith, 'transform="scale(.86 .88)"') + (has('chocolate') ? range(5, index => circle(-14 + index * 7, (index % 2) * 10 - 4, 2.500, '#3b2116')).join('') : '')) : '';
  return { outline: outline + (sliced ? at(150, 6, 90, .62, path(SLICE)) : ''), body: `<g fill="${rim}">${outline}</g>` + box(-114, -56, 228, 112, 10, wall) + box(-109, -51, 218, 102, 9, floor) + path(top, INK.brown) + path(top, '#a9642b', 'transform="translate(-1 -1.500) scale(.96 .93)"') + path(top, INK.crust, 'transform="translate(-2 -2) scale(.88 .78)"') + path(split, INK.brown) + path(split, '#efcf95', 'transform="translate(1 1.500) scale(.96 .72)"') +
    crumbs + chips + (bananas === 0 ? at(-6, -22, 2, 1, half) + at(8, 25, 180, 1, half) : bananas === 1 ? at(0, 0, 4, 1.25, half) : bananas === 2 ? range(3, index => at(-58 + index * 58, index % 2 ? 18 : -18, index % 2 ? 180 : 0, .62, half)).join('') : '') + end + (has('nuts') ? scatter(random, 16, 1, .05).map(([x, y]) => at(x * 88, y * 34, random(0, 360), .8, path('M-8 0C-4 -6 4 -5 8 0C4 5 -4 6 -8 0Z', INK.brown) + line('M-4 -1C-1 -3 2 -3 4 -1', INK.tan, 1.500))).join('') : '') + scatter(random, 26, 1, .05).map(([x, y]) => circle(x * 90, y * 36, random(.8, 1.600), INK.brown)).join('') };
}
const loaf = ({ random, has, mentions }) => (has('banana') || mentions(/baking (soda|powder)/) ? tinLoaf(random, has, mentions) : boule(random));

const SPOTS = [[-76, -50], [-4, -62], [72, -44], [-46, 18], [32, 10], [-82, 78], [2, 76], [84, 62]];
/** Chips only when there are some. Molasses and ginger cookies are dark, cracked and sugared. */
function cookies({ random, has, mentions }) {
  const shapes = SPOTS.map(([x, y]) => [x, y, blob(random, 33, 32, 10, .045)]);
  const dark = mentions(/molasses|ginger/) || has('chocolate') && mentions(/cocoa/);
  const [edge, middle, top] = dark ? ['#4f2a17', '#7d4322', '#96542b'] : [INK.brown, INK.crust, INK.tan];
  const chip = has('chocolate') ? INK.ink : has('nuts') ? INK.brown : '';
  const face = () => (dark ? loose(random, 6, 17, () => line('M-9 1L-4 -3L1 1L8 -2M1 1L2 6', edge, 2)) : '') +
    (chip ? loose(random, 8, 24, () => box(-3.500, -3, 7, 6, 1.500, chip)) : loose(random, dark ? 34 : 14, 22, () => circle(0, 0, dark ? 1 : 1.200, dark ? INK.pith : INK.crust)));
  return { outline: shapes.map(([x, y, shape]) => at(x, y, 0, 1, path(shape))).join(''), body: shapes.map(([x, y, shape]) => at(x, y, random(0, 360), 1, path(shape, edge) + path(shape, middle, 'transform="translate(-1.500 -2) scale(.94)"') + path(shape, top, 'transform="translate(-3 -4) scale(.76)"') + face())).join('') };
}
/** Tall cut biscuits seen a little from the side, so the flaky layers show. One is split and buttered. */
function biscuits({ random }) {
  const spots = [[-74, -44], [0, -58], [74, -40], [-40, 18], [40, 22], [-84, 80], [0, 86], [84, 80]];
  const side = 'M-33 -8V17C-33 37 33 37 33 17V-8Z';
  const body = spots.map(([x, y]) => at(x, y, random(-5, 5), 1, path(side, '#e3b878') + line('M-32 6C-20 22 18 20 32 7M-32 14C-16 30 16 28 32 13M-31 22C-14 36 14 35 31 21', '#c58a47', 1.900) + line('M-32 10C-18 26 16 24 32 10', INK.pith, 2) +
    ellipse(0, -9, 34, 24, '#b8732f') + ellipse(-1, -10.500, 31, 21, '#d9964a') + path(blob(random, 22, 13, 9, .14), INK.tan, 'transform="translate(-3 -12)"') + [[-14, -15], [7, -18], [12, -5], [-6, -4]].map(([left, top]) => circle(left, top, 1.500, INK.brown)).join(''))).join('');
  return { outline: spots.map(([x, y]) => at(x, y, 0, 1, path(side) + ellipse(0, -9, 34, 24))).join(''), body };
}

const mince = random => path(blob(random, 8, 6, 7, .24), '#4d2415') + path(blob(random, 6, 4, 7, .24), '#7c4327', 'transform="translate(-1 -1.500)"');
/** Goulash, stew, chili, macaroni cheese: a full bowl, in the colour its own ingredients would give it. */
function stew({ random, has, mentions }) {
  const red = has('tinTomato') || has('tomato') || has('redBeans');
  const [base, light] = red ? ['#9c2f1a', '#c24a26'] : has('cheese') && !has('meat') ? ['#e39a26', INK.lemon] : ['#7b4526', '#a0622f'];
  const elbow = line('M-10 7C-12 -9 12 -9 10 7', '#8a4a1c', 11) + line('M-10 7C-12 -9 12 -9 10 7', red ? '#f0b65c' : INK.lemon, 8) + line('M-8 1C-5 -5 5 -5 8 1', INK.pith, 1.800) + [-10, 10].map(x => circle(x, 8, 2, '#8a4a1c')).join('');
  const minced = mentions(/ground|hamburger|minced?/);
  const meat = () => (minced ? mince(random) : path(blob(random, 14, 11, 7, .12), '#4d2415') + path(blob(random, 12, 9, 7, .12), '#7c4327', 'transform="translate(-1 -2)"'));
  const beans = ['blackBeans', 'redBeans', 'whiteBeans'].find(has);
  const bean = path('M-9 1C-9 -7 9 -7 9 1C8 7 3 3 0 3C-3 3 -8 7 -9 1Z', { blackBeans: INK.ink, redBeans: INK.deep, whiteBeans: INK.pith }[beans]) + line('M-5 -2C-2 -4 2 -4 5 -2', INK.blush, 1.500);
  const vegetables = ['potato', 'carrot', 'mushroom', 'corn', 'peas'].filter(has);
  return { outline: disc, body: bowl(base) + path(blob(random, 70, 68, 12, .06), light, 'opacity=".75"') +
    (has('meat') || has('chicken') ? loose(random, minced ? 26 : 11, 72, meat) : '') + (has('pasta') ? scatter(random, 24, 66, 5).map(([x, y]) => at(x, y, random(0, 360), 1, elbow)).join('') : '') +
    (has('pasta') && has('meat') ? loose(random, 12, 64, meat) : '') + (beans ? loose(random, 22, 68, () => bean) : '') +
    (vegetables.length ? scatter(random, 8, 60, 6).map(([x, y], index) => piece(vegetables[index % vegetables.length], x, y, random(0, 360), .28, base)).join('') : '') +
    (red ? loose(random, 9, 66, () => path(blob(random, 6, 4, 6, .2), INK.tomato)) : '') + petals(random, green(has) ? 10 : 0, 60, 11) + gloss(75, light) };
}

/** When nothing else fits: an empty plate, a napkin and a fork and knife. */
function plain() {
  const napkin = path('M-146 -76L-104 -80L-100 78L-142 82Z');
  const fork = path('M-129 -62V-34C-129 -24 -124 -20 -122 -18V66C-122 73 -112 73 -112 66V-18C-110 -20 -105 -24 -105 -34V-62H-109V-36H-115V-62H-119V-36H-125V-62Z');
  const knife = path('M111 -62C111 -66 115 -67 118 -62C124 -50 125 -22 122 2L121 66C121 73 111 73 111 66Z');
  return { outline: disc + napkin + knife, body: path('M-146 -76L-104 -80L-100 78L-142 82Z', INK.paper) + line('M-140 -70L-136 76', INK.red, 2) + `<g fill="${INK.steel}">${fork}${knife}</g>` + plate() + ring(71, INK.shade, 1.500) + gloss(62, INK.paper, 4) };
}

function rice({ random, has }) {
  const main = ['chicken', 'shrimp', 'fish', 'meat', 'egg', 'avocado', 'whiteBeans', 'redBeans', 'blackBeans'].filter(has).slice(0, 2);
  const veg = ['carrot', 'cucumber', 'greens', 'mushroom', 'redPepper', 'peas', 'tomato', 'corn'].filter(has);
  return { outline: disc, body: bowl(INK.paper, INK.cream, INK.leaf) + scatter(random, 150, 78, 3).map(([x, y]) => ellipse(x, y, 4.200, 1.900, INK.cream, random(0, 180))).join('') + path('M-80 6C-40 -18 30 -22 79 -16A81 81 0 0 1 -80 6Z', '#c8761f') + path('M-72 14C-34 -8 30 -12 72 -6A73 73 0 0 1 -72 14Z', INK.yolk) +
    main.map((name, index) => piece(name, index * 46 - 20, 30 - index * 18, random(0, 60), .62, '#b3661a')).join('') + veg.slice(0, 3).map((name, index) => piece(name, -42 + index * 42, 58 - (index % 2) * 46, random(0, 90), .38, '#b3661a')).join('') + petals(random, 11, 48, 14) };
}

/** Tea, coffee, cocoa and the like are served hot: no ice in them, and a little steam instead. */
const HOT = /\b(?:tea|chai|coffee|cocoa|hot chocolate|toddy|latte|cappuccino|espresso|mocha|mulled|wassail|cider|eggnog|sahlab|salep|atole|champurrado|posset)\b/;
const COLD = /\b(?:iced|ice|frapp\w*|cold|chilled|smoothie|(?:milk)?shakes?|lemonade|punch|slush\w*|float|sangria|kombucha|soda)\b/;
const HOT_NAMES = /\b(?:hot|warm|mulled|toddy|boilo|wass[ae]i?l|chai|tea|tisane|coffee|cocoa|latte|cappuccino|espresso|caf[eé])/;
const COLD_NAMES = /\bcola\b|soda|juice|lemonade|lassi|smoothie|shake|cocktail|martini|daiquiri|liqueur|cordial|limoncello|kefir|ayran|sharbat|cherbet|sangr|bitters|fizz|mojito|horchata|jigarthanda|bubble tea|boba|dalgona|extract|concentrate|eggs?\b|\bmix\b|\bmilk\b(?! tea)/;
/** What is in the glass, by colour. The title is asked first, so "Banana Coffee Frappe" is coffee and not banana. */
const POURS = [
  [/white (?:sangr|wine)|elderflower|white grape/, '#ecd27e'], [/\bcola\b|sarsaparilla|root beer|pepper soda|coffee liqueur|kahl[uú]a/, '#3d1d12'],
  [/chapman|campari|aperol/, '#d4472b'], [/hibiscus|sorrel|bissap|karkanji|zobo|grenadine|cherr|sangr|mulled|wine|wassail|feuerzangen|dogwood|dereni|cranberr|pomegranate|grape|boilo/, '#93203a'],
  [/strawberr|raspberr|watermelon|berry|rhubarb|prickly pear|daiquiri|rose/, '#e2667a'], [/chocolate|cocoa|nesquik|xocolatl|champurrado|mocha/, '#7b4630'],
  [/frapp|dalgona|latte|au lait|cappuccino|mazagran|iced coffee/, '#a9724a'], [/coffee|espresso/, '#4a2819'],
  [/butter tea|sahlab|salep|atole/, '#dcbc8a'], [/chai|karak|milk tea|dud patti|london fog|bubble tea|boba|yogi tea|jigarthanda/, '#c0895a'],
  [/green tea|matcha|green leaf|avocado|kiwi|cucumber|mojito|aam panna|green mango|spinach|kale|mint tea|tisane|louisa/, '#a5b85a'],
  [/rooibos|hawthorn/, '#a3431c'], [/\btea\b/, '#b5631e'], [/tomato/, INK.tomato], [/carrot/, '#e88130'],
  [/mango|papaya|orange|tropic|peach|apricot|calamansi|sherbet|agbalumo|baobab/, '#f2a23c'],
  [/ginger ale|cream soda|switchel|apple|cider|kombucha|beer|pito|ginger|hazelnut|holiday soda/, '#ddaa4e'],
  [/date|tamarind|raisin|lekhchef|tmer|peanut butter|carrot cake/, '#9c6b45'], [/banana|eggnog|egg punch|eierpunsch|egg soda|custard/, '#f1d88f'],
  [/lemon|lime|citrus|sour mix|limoncello|sharbat|shikanjvi|jal-?jeera|energy|sports|rehydration|anise|habet|soda|fizz/, '#f3df8a'],
  [/milk|lassi|ayran|kefir|leben|yogh?urt|horchata|borhani|ogi|adoyo|kunun|tiger nut|almond|oat|soy|sesame|vanilla|cream|thobwa|shake|creamy|white russian/, '#fbf3e2']
];
const WHITE = '#fbf3e2';
const mix = (one, two, share) => `#${[1, 3, 5].map(at => Math.round(parseInt(one.slice(at, at + 2), 16) * (1 - share) + parseInt(two.slice(at, at + 2), 16) * share).toString(16).padStart(2, '0')).join('')}`;
const GLASS = '#e8eee6';
const outlined = (d, width) => line(d, 'currentColor', width);
/** Wisps of steam rising from a hot drink, starting at `from`. */
const steamFrom = (x, from, count = 3) => range(count, index => {
  const left = x + (index - (count - 1) / 2) * 22;
  const top = from - 64 + index % 2 * 10;
  return line(`M${left} ${from}C${left - 11} ${from - 14} ${left + 11} ${from - 26} ${left} ${from - 38}C${left - 10} ${from - 50} ${left + 8} ${top + 6} ${left + 2} ${top}`, INK.cream, 5 - index % 2, 'opacity=".75"');
}).join('');
/** A striped straw from (x, y) inside the drink, out over the rim to (tipX, tipY); under the surface it is seen through the drink. */
const straw = (x, y, tipX, tipY, surface, colour = INK.red, width = 7) => {
  const share = (y - surface) / (y - tipY);
  const [midX, midY] = [x + (tipX - x) * share, surface];
  const above = `M${midX} ${midY}L${tipX} ${tipY}`;
  return line(`M${x} ${y}L${midX} ${midY}`, colour, width, 'opacity=".35"') + line(above, INK.cream, width) + line(above, colour, width, `stroke-dasharray="${width} ${width}" stroke-linecap="butt"`);
};
const cube = (x, y, turn, size = 22) => at(x, y, turn, 1, box(-size / 2, -size / 2, size, size, 4, INK.cream).replace('/>', ' opacity=".5"/>') + line(`M${-size / 2 + 5} ${size / 2 - 7}V${-size / 2 + 5}H${size / 2 - 7}`, INK.cream, 2.500));
const bubbles = (random, count, left, right, top, bottom) => range(count, () => circle(random(left, right), random(top, bottom), random(1.500, 3), 'none', `stroke="${INK.cream}" stroke-width="1.400" opacity=".7"`)).join('');
const mint = (x, y, turn, size = 1) => at(x, y, turn, size, at(-4, 0, -30, 1, leaf(26, 10, INK.sage, INK.olive)) + at(4, -2, -150, 1, leaf(24, 9, INK.sage, INK.olive)) + at(0, 0, -90, 1, leaf(22, 9, INK.lime, INK.olive)));
const shine = (d, width = 5) => line(d, '#ffffff', width, 'opacity=".55"');
/** Fruit perched on the rim of a glass, cut to sit on it. */
const onRim = (name, x, y, size = .42) => name ? piece(name, x, y, name === 'banana' ? -30 : 0, size, INK.ink) : '';

/** Glasses, cups and jugs, all seen from the side and a little above, so the top of the drink shows as an ellipse. */
function tumbler({ random, pour, ice, fizz, garnish, sprig, thick, froth, pearls, scoop }) {
  const body = 'M-40 -62L-33 78Q-33 85 -26 85H26Q33 85 33 78L40 -62Z';
  const level = thick ? -52 : -42;
  const side = 36 - (level + 62) * .048;
  const drink = `M${-side} ${level}L-30 72Q-30 78 -24 78H24Q30 78 30 72L${side} ${level}Z`;
  const top = mix(pour, '#ffffff', .22);
  const withStraw = !scoop && (pearls || thick ? random() < .85 : random() < .6);
  const tip = random() < .5 ? [28, -100] : [-26, -100];
  const strawUnder = withStraw ? straw(tip[0] < 0 ? 10 : -8, 60, ...tip, level, pearls ? INK.leaf : [INK.red, INK.leaf, INK.ink][Math.floor(random(0, 3))], pearls ? 11 : 7) : '';
  return {
    outline: path(body) + ellipse(0, -62, 40, 9) + (withStraw ? outlined(`M0 -62L${tip.join(' ')}`, pearls ? 11 : 7) : '') + (scoop ? circle(0, -66, 30) : ''),
    body: path(body, GLASS) + ellipse(0, -62, 40, 9, '#d9e2d6') + path(drink, pour) + (pearls ? range(14, index => circle(-22 + index % 5 * 11 + random(-2, 2), 70 - Math.floor(index / 5) * 10 + random(-2, 2), 5, INK.ink)).join('') : '') +
      ellipse(0, level, side, 7.500, top) + (fizz ? bubbles(random, 16, -26, 26, level + 10, 70) : '') +
      (froth ? path(blob(random, side + 1, froth === WHITE ? 10 : 16, 12, .08), froth === WHITE ? '#ffffff' : froth, `transform="translate(0 ${level - (froth === WHITE ? 3 : 8)})"`) + at(0, level - 4, 0, 1, loose(random, 8, 20, () => circle(0, 0, 1.800, froth === WHITE ? INK.shade : '#ffffff'))) : '') +
      (ice ? cube(-14, level + 4, 18) + cube(13, level + 8, -14) + cube(-2, level + 26, 36, 20) : '') + strawUnder +
      (scoop ? circle(0, -66, 30, scoop) + path('M-30 -60C-20 -52 -10 -62 0 -54C10 -62 20 -52 30 -60V-56C20 -46 10 -56 0 -48C-10 -56 -20 -46 -30 -56Z', scoop) + circle(-10, -76, 7, '#ffffff', 'opacity=".45"') : '') +
      (sprig ? mint(-16, level - 8, 0, .9) : '') + shine('M-31 -50L-25 70') + line(`M${-40} -62A40 9 0 0 0 40 -62`, '#ffffff', 2, 'opacity=".8"') + onRim(garnish, 34, -64)
  };
}
function sundae({ random, pour, chocolate, garnish }) {
  const bowl = 'M-46 -36C-44 8 -26 34 -8 40H8C26 34 44 8 46 -36Z';
  const foot = 'M-6 38V70C-6 72 -34 72 -34 80Q-34 84 -28 84H28Q34 84 34 80C34 72 6 72 6 70V38Z';
  const tip = random() < .5 ? [34, -100] : [-34, -100];
  const cream = [[0, -42, 44, 11], [-24, -52, 17, 13], [0, -58, 22, 16], [24, -52, 17, 13], [-11, -72, 15, 12], [11, -71, 14, 12], [0, -84, 10, 9]];
  return {
    outline: path(bowl) + path(foot) + cream.map(([x, y, rx, ry]) => ellipse(x, y, rx, ry)).join('') + outlined(`M0 -50L${tip.join(' ')}`, 8) + circle(3, -93, 7),
    body: path(foot, GLASS) + path(bowl, GLASS) + path('M-41 -32C-39 6 -23 29 -7 34H7C23 29 39 6 41 -32Z', pour) + straw(tip[0] < 0 ? 8 : -8, 20, ...tip, -48, INK.red, 8) +
      cream.map(([x, y, rx, ry]) => ellipse(x, y + 3, rx, ry, INK.shade) + ellipse(x, y, rx, ry, WHITE)).join('') + line('M-16 -74C-8 -80 8 -80 14 -74M-30 -55C-20 -62 -8 -60 0 -62C10 -60 20 -62 30 -55', INK.cream, 2.500) +
      (chocolate ? line('M-34 -48C-30 -38 -26 -40 -22 -50M-14 -62C-12 -50 -6 -52 -4 -60M8 -66C10 -56 16 -54 18 -62M28 -50C30 -40 34 -40 38 -46', '#5a2e1c', 4) : at(0, -62, 0, 1, loose(random, 9, 20, () => box(-2.500, -1, 5, 2, 1, [INK.red, INK.lemon, INK.sage, INK.blush][Math.floor(random(0, 4))])))) +
      line('M3 -93C5 -102 10 -104 14 -104', INK.leaf, 2.500) + circle(3, -92, 7.500, INK.red) + circle(1, -94, 2.200, INK.blush) + shine('M-36 -24C-34 0 -24 20 -12 28') + onRim(garnish, -40, -38, .32)
  };
}
function jug({ random, pour, fruit, ice }) {
  const body = 'M-56 -62L-52 -50C-70 -20 -72 40 -60 70Q-56 84 -42 84H34Q48 84 52 70C64 40 62 -20 44 -50L48 -62Z';
  const spout = 'M-56 -62L-78 -70L-52 -48Z';
  const handle = 'M44 -40C80 -44 84 30 50 46';
  const wheels = [[-26, 20, 0], [14, 44, 40], [22, -6, 80], [-36, 58, 20]].map(([x, y, turn], index) => fruit[index % fruit.length] ? piece(fruit[index % fruit.length], x, y, turn, .32, mix(pour, '#000000', .3)) : '').join('');
  return {
    outline: path(body) + path(spout) + ellipse(-4, -62, 52, 8) + outlined(handle, 12),
    body: line(handle, GLASS, 12) + line(handle, '#ffffff', 3, 'opacity=".6"') + path(spout, '#d9e2d6') + path(body, GLASS) + ellipse(-4, -62, 52, 8, '#d9e2d6') +
      path('M-52 -30C-64 0 -66 42 -55 68Q-52 77 -41 77H33Q44 77 47 68C58 40 56 0 42 -30Z', pour) + ellipse(-5, -30, 47, 7, mix(pour, '#ffffff', .2)) + wheels +
      (ice ? cube(-22, -28, 14) + cube(8, -26, -20) + cube(30, -20, 30, 18) : '') + shine('M-50 -24C-58 6 -58 40 -50 62') + line('M-56 -62A52 8 0 0 0 48 -62', '#ffffff', 2, 'opacity=".8"')
  };
}
function stemmed({ random, pour, garnish, martini }) {
  const bowl = martini ? 'M-64 -50L-4 22H4L64 -50Z' : 'M-60 -40C-58 6 -26 22 -4 22H4C26 22 58 6 60 -40Z';
  const inside = martini ? 'M-53 -40L0 16L53 -40Z' : 'M-54 -30C-50 4 -24 15 0 15C24 15 50 4 54 -30Z';
  const level = martini ? -40 : -30;
  const foot = 'M-4 20V70C-4 72 -36 72 -36 80Q-36 84 -30 84H30Q36 84 36 80C36 72 4 72 4 70V20Z';
  const top = martini ? -50 : -40;
  const pick = martini || random() < .5;
  return {
    outline: path(bowl) + path(foot) + ellipse(0, top, martini ? 64 : 60, 10) + (pick ? outlined('M-20 -2L30 -86', 3) : ''),
    body: path(foot, GLASS) + path(bowl, GLASS) + ellipse(0, top, martini ? 64 : 60, 10, '#d9e2d6') + path(inside, pour) + ellipse(0, level, martini ? 53 : 54, 7, mix(pour, '#ffffff', .2)) +
      (pick ? line('M-20 -2L30 -86', INK.brown, 2.500) + (martini ? [[2, -38], [10, -52]].map(([x, y]) => circle(x, y, 7, INK.olive) + circle(x - 2, y - 2, 2, INK.lime)).join('') : circle(16, -62, 9, INK.red) + circle(13, -65, 2.500, INK.blush) + circle(22, -74, 7, INK.red)) : onRim(garnish ?? 'lime', 50, -44, .38)) +
      shine(martini ? 'M-48 -40L-14 0' : 'M-48 -24C-44 -6 -32 4 -20 8') + line(`M${martini ? -64 : -60} ${top}A${martini ? 64 : 60} 10 0 0 0 ${martini ? 64 : 60} ${top}`, '#ffffff', 2, 'opacity=".8"')
  };
}
function bottle({ random, pour }) {
  const body = 'M-74 78V0C-74 -22 -54 -32 -52 -50V-70H-28V-50C-26 -32 -6 -22 -6 0V78Q-6 85 -14 85H-66Q-74 85 -74 78Z';
  const glass = 'M30 14C30 42 40 52 52 52C64 52 74 42 74 14Z';
  const foot = 'M50 50V74C50 76 34 76 34 80Q34 84 38 84H66Q70 84 70 80C70 76 54 76 54 74V50Z';
  const label = random() < .5 ? INK.cream : INK.pith;
  return {
    outline: path(body) + box(-54, -88, 28, 22, 4) + path(glass) + path(foot) + ellipse(52, 14, 22, 5),
    body: path(body, mix(pour, '#3a2a20', .25)) + path('M-68 72V4C-68 -14 -50 -24 -47 -40H-33C-30 -24 -12 -14 -12 4V72Q-12 78 -18 78H-62Q-68 78 -68 72Z', pour) + box(-54, -88, 28, 22, 4, INK.brown) + line('M-50 -80H-30', INK.crust, 3) +
      box(-70, 14, 60, 44, 4, label) + line('M-60 28H-20M-56 38H-24', INK.red, 3) + circle(-40, 48, 4, INK.red) + shine('M-64 -4V8M-64 64V70', 5) +
      path(foot, GLASS) + path(glass, GLASS) + ellipse(52, 14, 22, 5, '#d9e2d6') + path('M33 20C34 40 42 47 52 47C62 47 70 40 71 20Z', pour) + ellipse(52, 20, 19, 4, mix(pour, '#ffffff', .2)) + shine('M36 24C38 36 42 42 46 44', 3)
  };
}
const china = random => [[INK.cream, INK.red], [INK.cream, INK.leaf], [INK.pith, INK.olive], [INK.cream, INK.yolk], [INK.blush, INK.cream]][Math.floor(random(0, 5))];
function teacup({ random, pour, milky, art, bag, lemon }) {
  const [cup, band] = china(random);
  const body = 'M-62 -6C-62 40 -36 62 -18 64H18C36 62 62 40 62 -6Z';
  const handle = 'M56 8C84 2 88 36 50 40';
  const saucer = ellipse(0, 72, 88, 17);
  return {
    outline: saucer + path(body) + ellipse(0, -6, 62, 13) + outlined(handle, 10) + (bag ? box(-90, 18, 22, 20, 2) : ''),
    body: ellipse(0, 72, 88, 17, INK.shade) + ellipse(0, 69, 86, 15, cup) + ellipse(0, 69, 50, 8, mix(cup, '#000000', .07)) + line(handle, mix(cup, '#000000', .1), 10) + line(handle, cup, 6) +
      path(body, cup) + path('M-60 10C-58 18 -56 22 -54 26C-30 34 30 34 54 26C56 22 58 18 60 10C30 20 -30 20 -60 10Z', band) + box(-20, 62, 40, 6, 2, mix(cup, '#000000', .1)) +
      ellipse(0, -6, 62, 13, mix(cup, '#000000', .1)) + ellipse(0, -4, 56, 10, pour) + (milky ? path(blob(random, 34, 6, 10, .12), WHITE, 'transform="translate(0 -4)"') : '') +
      (art ? path('M0 4C-8 -2 -18 -4 -16 -10C-14 -14 -6 -14 0 -8C6 -14 14 -14 16 -10C18 -4 8 -2 0 4Z', mix(pour, '#000000', .1)) : ellipse(-18, -7, 14, 3, '#ffffff', -4).replace('/>', ' opacity=".3"/>')) +
      (bag ? line('M-20 -6C-40 -18 -58 -14 -62 -8C-70 4 -78 10 -79 18', INK.cream, 1.400) + box(-90, 18, 22, 20, 2, INK.yolk) + box(-86, 22, 14, 6, 1, INK.cream) : '') + shine('M-50 6C-46 26 -34 42 -22 50', 4) +
      (lemon ? piece('lemon', 62, 70, 0, .3, INK.shade) : '') + steamFrom(0, -24)
  };
}
function mug({ random, pour, topping, stick }) {
  const [cup, band] = china(random);
  const body = 'M-52 -34V60Q-52 82 -30 82H22Q44 82 44 60V-34Z';
  const handle = 'M42 -14C76 -18 78 48 42 46';
  const whip = topping === 'cream';
  return {
    outline: path(body) + ellipse(-4, -34, 48, 10) + outlined(handle, 13) + (whip ? ellipse(-4, -42, 44, 20) : '') + (stick ? outlined('M14 -30L36 -82', 8) : ''),
    body: line(handle, mix(cup, '#000000', .1), 13) + line(handle, cup, 7) + path(body, cup) + box(-52, 6, 96, 14, 0, band) + line('M-52 28H44', band, 2.500) +
      ellipse(-4, -34, 48, 10, mix(cup, '#000000', .12)) + ellipse(-4, -32, 43, 8, pour) +
      (stick ? line('M14 -30L36 -82', INK.brown, 8) + line('M16 -36L34 -78', INK.crust, 3) : '') +
      (whip ? [[-4, -38, 40, 10], [-20, -46, 18, 11], [8, -48, 20, 12], [-6, -58, 16, 11], [-4, -68, 8, 7]].map(([x, y, rx, ry]) => ellipse(x, y + 3, rx, ry, INK.shade) + ellipse(x, y, rx, ry, WHITE)).join('') + at(-4, -50, 0, 1, loose(random, 10, 24, () => circle(0, 0, 1.600, INK.brown))) : '') +
      (topping === 'marshmallow' ? [[-26, -36, 10], [-8, -40, -14], [12, -34, 24], [-12, -30, 4]].map(([x, y, turn]) => at(x, y, turn, 1, box(-8, -6, 16, 12, 3, INK.shade) + box(-8, -8, 16, 12, 3, INK.cream))).join('') : '') +
      (topping === 'foam' ? path(blob(random, 26, 4.500, 9, .14), mix(pour, '#ffffff', .6), 'transform="translate(-4 -32)"') : '') + shine('M-42 -20V62', 5) + steamFrom(-4, whip ? -76 : -46, whip ? 2 : 3)
  };
}
function teaGlass({ random, pour, sprig }) {
  const body = 'M-30 -44C-34 -4 -24 24 -24 54Q-24 64 -14 64H14Q24 64 24 54C24 24 34 -4 30 -44Z';
  const drink = 'M-28 -30C-30 -2 -21 24 -21 52Q-21 59 -13 59H13Q21 59 21 52C21 24 30 -2 28 -30Z';
  return {
    outline: ellipse(0, 72, 76, 15) + path(body) + ellipse(0, -44, 30, 7) + (sprig ? circle(-6, -58, 18) : ''),
    body: ellipse(0, 74, 76, 15, mix(INK.steel, '#000000', .15)) + ellipse(0, 71, 74, 13, INK.steel) + ellipse(0, 71, 58, 9, mix(INK.steel, '#ffffff', .3)) + path(body, GLASS) + ellipse(0, -44, 30, 7, '#d9e2d6') +
      path(drink, pour) + ellipse(0, -30, 28, 5.500, mix(pour, '#ffffff', .2)) + box(-26, 8, 52, 8, 0, INK.yolk) + range(7, index => circle(-21 + index * 7, 12, 1.800, INK.cream)).join('') + line('M-22 36C-8 30 8 30 22 36', INK.yolk, 3) +
      (sprig ? mint(-6, -46, 0, 1.100) : '') + shine('M-22 -34C-24 -10 -18 16 -18 46', 4) + steamFrom(4, sprig ? -66 : -52, 2) + (random() < .5 ? box(48, 58, 14, 11, 2, INK.cream) + box(58, 52, 14, 11, 2, INK.pith) : '')
  };
}
function glassMug({ pour, fruit }) {
  const body = 'M-48 -46L-42 70Q-40 82 -28 82H22Q34 82 36 70L42 -46Z';
  const handle = 'M38 -24C74 -26 76 46 36 44';
  return {
    outline: path(body) + ellipse(-3, -46, 45, 9) + outlined(handle, 12) + outlined('M10 -40L30 -92', 8),
    body: line(handle, GLASS, 12) + line(handle, '#ffffff', 3, 'opacity=".6"') + path(body, GLASS) + ellipse(-3, -46, 45, 9, '#d9e2d6') + path('M-44 -30L-39 68Q-37 76 -28 76H22Q31 76 33 68L38 -30Z', pour) + ellipse(-3, -30, 41, 7, mix(pour, '#ffffff', .2)) +
      line('M10 -40L30 -92', INK.brown, 8) + line('M12 -46L28 -88', INK.crust, 3) + (fruit ? piece(fruit, -20, -36, 10, .36, mix(pour, '#000000', .3)) : '') + at(26, -32, 20, .8, range(8, index => at(0, 0, index * 45, 1, path('M0 0L12 -3L16 0L12 3Z', INK.brown))).join('')) +
      shine('M-38 -20L-33 66') + line('M-48 -46A45 9 0 0 0 42 -46', '#ffffff', 2, 'opacity=".8"') + steamFrom(-6, -58, 2)
  };
}

/** A drink is drawn standing up, in the cup or glass it is poured into, so it never looks like a bowl of soup. */
function drink({ random, has, mentions, title = '' }) {
  const name = title.toLowerCase();
  const says = pattern => pattern.test(name);
  const either = pattern => says(pattern) || mentions(pattern);
  // The title settles it when it can ("Café au Lait" made with cold concentrate is still hot); otherwise the ingredients do.
  const hot = !says(COLD) && !says(COLD_NAMES) && (says(HOT_NAMES) || mentions(HOT) && !mentions(COLD));
  const found = POURS.find(([pattern]) => says(pattern)) ?? POURS.find(([pattern]) => mentions(pattern));
  let pour = found?.[1] ?? (hot ? '#b5631e' : has('milk') ? WHITE : '#f0c75a');
  const creamy = either(/smoothie|lassi|shake|frapp|milk|yogh?urt|kefir|cream|banana/) && pour !== WHITE;
  if (creamy && !says(/chocolate|coffee|cocoa|tea|chai|caf[eé]|lait|latte/)) pour = mix(pour, WHITE, .3);
  const citrus = ['lemon', 'lime', 'orange'].find(has) ?? (either(/lemon/) ? 'lemon' : either(/\blime/) ? 'lime' : either(/orange/) ? 'orange' : undefined);
  const fruit = ['berries', 'banana', 'peach', 'apple', 'blueberries'].find(has);
  const leafy = either(/\bmint|mojito|ayran|borhani|herb/) || green(has);
  if (hot) {
    if (says(/mint tea|algerian|moroccan|maghreb|russian tea|turkish tea|atay|tisane|louisa|habet/)) return teaGlass({ random, pour, sprig: leafy || says(/mint|tisane|louisa/) });
    if (either(/mulled|wass[ae]i?l|toddy|boilo|feuerzangen|punch|cider|wine|eggnog|posset/)) return glassMug({ pour, fruit: citrus ?? 'orange' });
    if (either(/cocoa|chocolate|xocolatl|champurrado|atole|sahlab|salep|nesquik/)) return mug({ random, pour, topping: random() < .55 ? 'cream' : 'marshmallow' });
    if (either(/coffee|espresso|latte|cappuccino|caf[eé]|mocha/)) {
      const milky = either(/latte|au lait|cappuccino|milk|cream/);
      return random() < .6 ? teacup({ random, pour, milky: false, art: milky }) : mug({ random, pour, topping: milky ? 'foam' : '' });
    }
    if (either(/chai|karak|masala|dud patti|london fog/)) return random() < .45 ? teacup({ random, pour, milky: true }) : mug({ random, pour, topping: 'foam', stick: random() < .5 });
    return random() < .7 ? teacup({ random, pour, bag: says(/\btea\b/) && !says(/chai|milk/) && random() < .6, lemon: citrus === 'lemon' }) : mug({ random, pour });
  }
  if (says(/liqueur|limoncello|cordial|^grenadine$|syrup|extract|concentrate|sour mix|bitters|ume-?shu|dereni|cola de mono/)) return bottle({ random, pour });
  if (says(/milkshake|shake\b|frapp|sundae/) && !says(/poultry/)) return sundae({ random, pour, chocolate: either(/chocolate|oreo|cocoa|coffee|mocha/), garnish: fruit === 'banana' ? 'banana' : undefined });
  if (says(/punch|sangr|pitcher|jug/)) return jug({ random, pour, fruit: [citrus ?? 'orange', fruit === 'apple' || fruit === 'peach' ? fruit : 'lemon'], ice: !says(/percolator|egg/) });
  if (says(/martini|daiquiri|margarita|cosmopolitan|cocktail|south side|fizz/) && !says(/white russian/)) return stemmed({ random, pour, garnish: citrus, martini: says(/martini/) });
  if (either(/bubble tea|boba|tapioca pearl/)) return tumbler({ random, pour, thick: true, pearls: true });
  const float = says(/float/);
  const thick = either(/smoothie|lassi|ayran|kefir|leben|borhani|horchata|milk\b|lait|kunun|ogi|adoyo|thobwa|yogh?urt|shake/);
  const fizz = either(/soda|fizz|sparkling|\bcola\b|ginger ale|seltzer|tonic|club soda|pop\b|kombucha|beer|pito/);
  if (says(/dalgona/)) return tumbler({ random, pour: WHITE, thick: true, froth: '#c98d4f' });
  return tumbler({ random, pour, thick, fizz, float, froth: either(/ayran|lassi|leben|kefir|borhani/) && !either(/smoothie/) && WHITE, sprig: leafy, scoop: float ? (either(/orange|sherbet/) ? '#f6b26b' : WHITE) : '',
    ice: !thick && !float && !says(/juice|milk|warm/) && (says(/iced|lemonade|soda|cola|tea/) || random() < .8), garnish: thick ? (fruit === 'berries' ? 'berries' : fruit === 'banana' ? 'banana' : citrus && random() < .5 ? citrus : undefined) : citrus ?? (random() < .4 ? 'lemon' : undefined) });
}

function tacos({ random, has }) {
  const main = ['fish', 'shrimp', 'chicken', 'meat', 'blackBeans', 'mushroom', 'egg'].find(has) ?? 'redBeans';
  const spots = [[-58, -44], [58, -34], [-4, 58]];
  const shells = spots.map(([x, y]) => [x, y, blob(random, 58, 57, 12, .025)]);
  return { outline: shells.map(([x, y, shape]) => at(x, y, 0, 1, path(shape))).join(''), body: shells.map(([x, y, shape]) => at(x + 2, y + 4, 0, 1, path(shape, INK.brown)) + at(x, y, 0, 1, path(shape, INK.tan) + path(shape, INK.pith, 'transform="scale(.93)"') + loose(random, 7, 48, () => path(blob(random, 5, 4, 6, .2), INK.tan)) +
    range(5, index => at(-18 + index * 9, random(-6, 6), random(60, 120), 1, leaf(30, 12, INK.sage, INK.olive))).join('') + range(3, index => piece(main, -20 + index * 20, random(-6, 8), random(0, 360), .36, INK.crust)).join('') + (has('redOnion') || has('onion') ? loose(random, 5, 30, () => line('M-8 3C-3 -5 5 -5 8 3', INK.plum, 2.500)) : '') + (has('lime') ? piece('lime', 26, 20, 0, .26, INK.crust) : '') + petals(random, 5, 28, 10))).join('') };
}

/** For anything without a vessel of its own: the ingredients on a wooden board, with a knife. */
function board({ random, drawings }) {
  const outline = path('M-104 -74C-104 -82 -98 -86 -90 -86H76C86 -86 90 -80 90 -72V-20C104 -20 132 -18 132 0C132 18 104 20 90 20V72C90 82 84 86 76 86H-90C-98 86 -104 82 -104 74Z');
  const picks = drawings.length ? drawings : ['herb', 'tomato', 'onion'];
  const spots = [[-58, -40, .8], [26, -38, .8], [-18, 36, .86], [56, 40, .62], [-76, 44, .56]].slice(0, Math.max(3, Math.min(5, picks.length)));
  const knife = path('M-70 -9C-20 -14 20 -10 34 -7V8H-58C-66 8 -72 0 -70 -9Z', INK.steel) + box(34, -8, 52, 17, 5, INK.ink);
  return { outline, body: `<g fill="${INK.brown}">${outline}</g><g fill="${INK.tan}" transform="translate(-2 -3)">${outline}</g>` + range(6, index => line(`M-98 ${-66 + index * 26}C-40 ${-74 + index * 27} 30 ${-58 + index * 24} 84 ${-68 + index * 27}`, INK.crust, 1.600, 'opacity=".6"')).join('') + circle(115, -2, 7, INK.brown) +
    spots.map(([x, y, scale], index) => piece(picks[index % picks.length], x, y, random(-35, 35), scale, INK.crust)).join('') + (picks.length < 5 ? at(40, 66, -8, .9, knife) : '') };
}

/** What a dessert or bowl is topped with, from what is in it. */
const topping = (random, has, radius) => {
  const fruit = ['berries', 'blueberries', 'banana', 'apple', 'peach', 'orange'].find(has);
  if (fruit === 'berries' || fruit === 'blueberries') return loose(random, 9, radius, () => circle(1.500, 2, 7, INK.shade, 'opacity=".5"') + circle(0, 0, 7, fruit === 'berries' ? INK.red : INK.plum) + circle(-2.500, -2.500, 2, INK.blush));
  if (fruit) return scatter(random, 5, radius * .8, 6).map(([x, y]) => piece(fruit, x, y, random(0, 360), .36, INK.shade)).join('');
  if (has('nuts')) return loose(random, 10, radius, () => path('M-8 0C-4 -6 4 -5 8 0C4 5 -4 6 -8 0Z', INK.crust));
  if (has('chocolate')) return loose(random, 16, radius, () => box(-3.500, -2.500, 7, 5, 1.200, INK.ink));
  return loose(random, 3, radius * .5, () => leaf(24, 10, INK.sage, INK.olive)) + loose(random, 30, radius, () => circle(0, 0, 1.300, INK.brown));
};
const frostingFor = (has, mentions) => (has('chocolate') || mentions(/cocoa|chocolate/) ? ['#4f2a17', '#6e3a1f'] : has('berries') || mentions(/strawberr|raspberr|red velvet/) ? [INK.blush, '#f3d2bf'] : has('lemon') || has('orange') ? [INK.lemon, INK.pith] : mentions(/carrot|spice|coffee|caramel|honey/) ? [INK.tan, INK.pith] : [INK.paper, INK.cream]);

/** A round cake on a stand, with one slice pulled out so the sponge shows. Cheesecake is pale with a crumb edge. */
function cake({ random, has, mentions }) {
  const cheese = mentions(/cheesecake/);
  const iced = mentions(/frost|icing|icied|glaze|ganache|butter ?cream|whipped|cream cheese/) || has('chocolate');
  const [deep, light] = cheese ? [INK.lemon, INK.pith] : iced ? frostingFor(has, mentions) : [INK.crust, INK.tan];
  const [from, to] = [random(-30, 10), 0];
  const end = from + 44;
  const wedge = radius => `M0 0L${polar(radius, from).join(' ')}A${radius} ${radius} 0 0 1 ${polar(radius, end).join(' ')}Z`;
  const [dx, dy] = polar(16, from + 22);
  const piping = range(30, index => { const [x, y] = polar(78, index * 12); return circle(x, y, 5.500, light) + circle(x - 1.500, y - 1.500, 2.500, INK.cream, 'opacity=".6"'); }).join('');
  const top = circle(0, 0, 82, cheese ? INK.crust : deep) + circle(0, 0, cheese ? 74 : 72, cheese ? INK.lemon : light) + (cheese ? circle(-3, -3, 64, INK.pith, 'opacity=".6"') : path(blob(random, 52, 50, 12, .05), deep, 'opacity=".35"')) + (cheese ? '' : piping) + topping(random, has, 46);
  return { outline: disc, body: circle(0, 0, 100, INK.cream) + ring(94, INK.steel, 2) + circle(0, 0, 90, INK.shade) + circle(-1, -1, 89, INK.cream) +
    top + path(wedge(84), INK.shade) + path(wedge(80), INK.cream) +
    at(dx + 4, dy + 6, to, 1, path(wedge(82), INK.brown, 'opacity=".35"')) + at(dx, dy, to, 1, path(wedge(82), cheese ? INK.crust : '#efcf95') + path(wedge(78), cheese ? INK.pith : '#e0b46a') + line(`M${polar(10, from).join(' ')}L${polar(76, from).join(' ')}`, cheese ? INK.lemon : deep, 5) + path(wedge(72).replace('M0 0', `M${polar(18, from + 22).join(' ')}`), cheese ? INK.lemon : light)) };
}

/** A pie with a lid: crimped edge, glazed top and steam slits. A quiche stays open, set and speckled. */
function pie({ random, has, mentions }) {
  const { outline, body } = pastry();
  if (mentions(/quiche|frittata|custard tart/)) {
    const bits = ['greens', 'herb', 'mushroom', 'tomato', 'redPepper', 'meat', 'onion'].filter(has);
    return { outline, body: body + circle(0, 0, 77, INK.yolk) + path(blob(random, 70, 68, 14, .05), INK.lemon) + loose(random, 12, 64, () => path(blob(random, 9, 6, 7, .2), INK.tan, 'opacity=".8"')) +
      (bits.length ? scatter(random, 9, 58, 6).map(([x, y], index) => piece(bits[index % bits.length], x, y, random(0, 360), .3, INK.crust)).join('') : petals(random, 12, 60, 12)) + cheeses(has, random, 12, 60) };
  }
  const lid = path(blob(random, 80, 80, 16, .02), INK.brown) + path(blob(random, 78, 78, 16, .02), INK.crust, 'transform="translate(-1 -1)"') + path(blob(random, 66, 64, 14, .04), INK.tan, 'opacity=".75"');
  const slits = range(5, index => at(...polar(30, index * 72 + 18), index * 72 + 18, 1, line('M-10 0C-4 -4 4 -4 10 0', INK.brown, 4))).join('');
  const sprig = at(0, 0, random(0, 90), 1, leaf(34, 14, INK.tan, INK.crust) + at(0, 0, 140, 1, leaf(30, 12, INK.tan, INK.crust)) + at(0, 0, 250, 1, leaf(28, 12, INK.tan, INK.crust)));
  return { outline, body: body + lid + slits + sprig + gloss(60, INK.pith, 6) + (has('egg') ? '' : loose(random, 18, 70, () => circle(0, 0, 1.200, INK.pith))) };
}

/** A casserole, gratin or lasagne in its baking dish, browned on top. Rolled dishes show their rolls, meatloaf its loaf. */
function bake({ random, has, mentions }) {
  const outline = box(-132, -84, 264, 168, 30) + box(-150, -30, 300, 60, 20);
  const red = has('tinTomato') || has('tomato') || mentions(/enchilada|lasagn|parmigiana|marinara/);
  const cheesy = has('cheese') || has('parmesan') || mentions(/gratin|au gratin|cheese|lasagn|mac/);
  const [base, light] = red ? ['#a8361f', INK.tomato] : cheesy ? [INK.crust, INK.lemon] : has('sweetPotato') || has('carrot') ? ['#c46a1f', INK.yolk] : ['#9a5a28', INK.tan];
  const inside = 'M-104 -58C-104 -66 -98 -70 -90 -70H90C98 -70 104 -66 104 -58V58C104 66 98 70 90 70H-90C-98 70 -104 66 -104 58Z';
  const dish = `<g fill="${INK.cream}">${outline}</g>` + box(-150, -30, 300, 60, 20, INK.paper) + box(-124, -76, 248, 152, 24, INK.red) + box(-118, -70, 236, 140, 20, INK.cream) + path(inside, INK.shade);
  const rolls = mentions(/enchilada|cannelloni|manicotti|cabbage roll|stuffed shells/) ? range(4, index => box(-94, -58 + index * 30, 188, 26, 13, '#e8c48a') + box(-94, -58 + index * 30, 188, 9, 5, INK.pith, '')).join('') : '';
  const loafShape = mentions(/meat ?loaf|nut roast|terrine/) ? box(-76, -40, 152, 80, 24, '#5f2f17') + box(-72, -38, 144, 70, 22, '#7d4322') + line('M-60 -16C-20 -26 20 -6 60 -16M-60 8C-20 -2 20 18 60 8', INK.red, 9) : '';
  const top = loafShape ? path(inside, base) + loafShape : path(inside, base) + rolls + path(blob(random, 92, 56, 16, .08), light, 'opacity=".7"') +
    (cheesy ? loose(random, 18, 60, () => path(blob(random, 11, 8, 7, .25), red ? INK.lemon : INK.brown, `opacity="${red ? .95 : .55}"`)).replace(/translate\(([-\d.]+) ([-\d.]+)\)/g, (all, x, y) => `translate(${x * 1.45} ${y * .85})`) : '') +
    loose(random, 10, 60, () => circle(0, 0, random(2, 4), INK.brown, 'opacity=".5"')).replace(/translate\(([-\d.]+) ([-\d.]+)\)/g, (all, x, y) => `translate(${x * 1.45} ${y * .85})`);
  return { outline, body: dish + top + petals(random, green(has) ? 10 : 4, 50, 12) + gloss(58, INK.pith, 4, 200, 230) };
}

const JARS = { jam: [INK.deep, INK.red], marmalade: ['#c46a1f', INK.yolk], chutney: ['#7d3d1c', '#b0602a'], pickle: [INK.olive, INK.sage], mayo: [INK.paper, INK.cream], honey: [INK.crust, INK.yolk], mustard: ['#c08a1a', INK.lemon], green: [INK.leaf, INK.olive] };
/** Preserves, pickles, dressings and spreads: an open jar with its lid beside it and a spoon resting in it. */
function jar({ random, has, mentions }) {
  const kind = mentions(/marmalade|orange curd|lemon curd/) ? 'marmalade' : mentions(/jam|jelly|berry|conserve|preserve|compote/) ? 'jam' : mentions(/pickle|gherkin|cucumber|relish|kimchi|sauerkraut/) ? 'pickle' : mentions(/chutney|achar|ketchup|barbecue|bbq/) ? 'chutney' : mentions(/mustard/) ? 'mustard' : mentions(/honey|syrup|caramel|dulce/) ? 'honey' : mentions(/pesto|chimichurri|herb|chermoula|zhoug|green/) || green(has) && !has('milk') ? 'green' : mentions(/mayo|aioli|ranch|caesar|cream|yog|tahini|blue cheese/) || has('milk') || has('egg') ? 'mayo' : has('tomato') || has('tinTomato') || has('chili') ? 'jam' : 'honey';
  const [deep, light] = JARS[kind];
  const lid = circle(0, 0, 34, INK.steel) + range(24, index => { const [x, y] = polar(32, index * 15); return circle(x, y, 2.200, '#8f8375'); }).join('') + circle(0, 0, 26, INK.paper) + circle(-2, -2, 22, '#d9cdb8');
  const spoon = path('M-12 -26C-12 -42 12 -42 12 -26C12 -12 6 -6 4 0V98C4 104 -4 104 -4 98V0C-6 -6 -12 -12 -12 -26Z');
  return { outline: circle(-12, 8, 82) + circle(80, -66, 36), body: at(80, -66, random(0, 90), 1, lid) + circle(-12, 8, 82, '#dfe3d6') + ring(78, INK.cream, 4, 'transform="translate(-12 8)"') + circle(-12, 8, 70, '#b9c2ad') + circle(-14, 6, 66, deep) + at(-14, 6, 0, 1, path(blob(random, 54, 52, 12, .06), light, 'opacity=".8"') +
    (kind === 'pickle' ? loose(random, 9, 44, () => ellipse(0, 0, 13, 9, INK.leaf) + ellipse(0, 0, 9, 6, INK.lime) + circle(0, 0, 1.500, INK.pith)) : kind === 'jam' || kind === 'chutney' ? loose(random, 14, 50, () => path(blob(random, 6, 4, 6, .25), light)) : kind === 'mustard' ? loose(random, 30, 50, () => circle(0, 0, 1.600, '#a06a10')) : '') + gloss(52, INK.cream, 5)) +
    tool(spoon, 10, 0, 128, INK.steel, deep) };
}

const DIPS = [['avocado', INK.olive, INK.lime], ['blackBeans', '#5a3324', '#7c4a35'], ['redBeans', '#8a3b2a', '#a85a42'], ['redPepper', INK.red, INK.coral], ['tomato', INK.red, INK.tomato], ['milk', INK.paper, INK.cream], ['cheese', INK.yolk, INK.lemon]];
/** A dip, spread or hummus in a low bowl, swirled with oil and spice, with something to scoop it on the side. */
function dip({ random, has, mentions }) {
  const [, deep, light] = mentions(/hummus|houmous|chickpea|baba|tahini/) ? ['', INK.tan, INK.pith] : DIPS.find(([name]) => has(name)) ?? ['', INK.tan, INK.pith];
  const swirl = 'M-40 0C-38 -30 30 -36 38 -6C44 18 14 36 -8 26C-26 18 -22 -8 -2 -10C12 -11 16 4 6 8';
  const scoops = [[-92, -42, -30], [-96, 28, 10], [-62, 78, 50], [70, 78, 120], [98, 24, 170]].map(([x, y, turn]) => at(x + 3, y + 4, turn, 1, path('M-24 -14L26 0L-24 14Z', INK.shade)) + at(x, y, turn, 1, path('M-24 -14L26 0L-24 14Z', INK.tan) + path('M-20 -10L18 0L-20 10Z', INK.lemon, 'opacity=".55"'))).join('');
  return { outline: disc, body: scoops + circle(0, 0, 74, INK.cream) + ring(70, INK.red, 2) + circle(0, 0, 64, INK.shade) + circle(1.500, 1.500, 62, deep) + path(blob(random, 50, 48, 12, .06), light) +
    line(swirl, deep, 6) + line(swirl, has('oil') || mentions(/hummus|olive/) ? INK.yolk : light, 2.500) + (has('paprika') || has('chili') || mentions(/hummus|spic|hot/) ? loose(random, 26, 44, () => circle(0, 0, 1.300, INK.red)) : '') + petals(random, green(has) ? 8 : 3, 40, 11) + gloss(56, INK.cream, 4) };
}

/** Puddings, custards, jellies, porridge and ice cream: a bowl of something soft, with what tops it. */
function pudding({ random, has, mentions }) {
  const ice = mentions(/ice cream|gelato|sorbet|sherbet|frozen|kulfi|semifreddo/);
  const grain = mentions(/porridge|oat|rice pudding|kheer|grits|congee|semolina|tapioca|sago|muesli|granola|cereal/) || has('oats') || has('rice');
  const [deep, light] = has('chocolate') || mentions(/chocolate|cocoa|coffee|mocha/) ? ['#5a2f19', '#7d4322'] : mentions(/jelly|gelatin|agar|jello/) ? [INK.deep, INK.tomato] : mentions(/caramel|toffee|date|sticky|bread pudding|treacle/) ? ['#9a5a28', INK.crust] : mentions(/custard|egg|flan|lemon|mango|pumpkin/) || has('egg') ? [INK.yolk, INK.lemon] : has('berries') ? [INK.blush, '#f3d2bf'] : [INK.tan, INK.pith];
  const scoops = ice ? range(3, index => { const [x, y] = polar(26, index * 120 + random(-20, 20)); const colour = [[deep, light], [INK.shade, INK.cream], [INK.blush, '#f3d2bf']][index]; return circle(x + 2, y + 4, 31, INK.shade) + path(blob(random, 31, 30, 10, .07), colour[0], `transform="translate(${x} ${y})"`) + path(blob(random, 24, 22, 10, .1), colour[1], `transform="translate(${x - 4} ${y - 5})"`); }).join('') : '';
  const surface = ice ? scoops : path(blob(random, 70, 68, 12, .05), light) + (grain ? scatter(random, 90, 64, 3).map(([x, y]) => ellipse(x, y, 3.400, 1.800, deep, random(0, 180))).join('') : line('M-46 6C-34 -28 30 -30 38 0C44 24 6 34 -12 20', deep, 6, 'opacity=".7"')) + (mentions(/cinnamon|nutmeg/) ? loose(random, 40, 56, () => circle(0, 0, 1.100, INK.brown)) : '');
  return { outline: disc, body: bowl(deep, INK.cream, INK.plum) + surface + topping(random, has, ice ? 52 : 48) + gloss(74, light) };
}

/** Brownies, bars, fudge and sweets, cut into squares in their tin, one lifted out. */
function squares({ random, has, mentions }) {
  const dark = has('chocolate') || mentions(/brownie|chocolate|cocoa|fudge|truffle/);
  const pale = mentions(/coconut ice|meringue|marshmallow|white chocolate|nougat|turkish delight/);
  const [edge, middle, top] = dark ? ['#3a1d10', '#5a2f19', '#7d4322'] : pale ? [INK.shade, INK.paper, INK.cream] : [INK.brown, INK.crust, INK.tan];
  const outline = box(-124, -96, 248, 192, 10);
  const lifted = Math.floor(random(0, 12));
  const cell = (x, y) => box(x - 27, y - 27, 54, 54, 5, edge) + box(x - 26, y - 27, 51, 50, 5, middle) + box(x - 22, y - 23, 42, 40, 4, top) + (has('nuts') ? at(x - 6, y - 4, random(0, 360), .7, path('M-8 0C-4 -6 4 -5 8 0C4 5 -4 6 -8 0Z', INK.tan)) : dark ? line(`M${x - 16} ${y - 6}L${x - 4} ${y - 12}L${x + 8} ${y - 4}`, '#9a5a35', 1.600) : pale ? loose(random, 6, 14, () => circle(0, 0, 1.400, INK.tan)).replace(/translate\(/g, `translate(${x} ${y}) translate(`) : '');
  const cells = range(12, index => { const x = -84 + (index % 4) * 56; const y = -56 + Math.floor(index / 4) * 56; return index === lifted ? box(x - 27, y - 27, 54, 54, 4, '#2a1c16') : cell(x, y); }).join('');
  const [lx, ly] = [-84 + (lifted % 4) * 56 + 18, -56 + Math.floor(lifted / 4) * 56 + 22];
  return { outline, body: `<g fill="${INK.steel}">${outline}</g>` + box(-118, -90, 236, 180, 7, '#8f8375') + box(-114, -86, 228, 172, 6, edge) + cells +
    at(lx + 5, ly + 8, 14, 1, box(-28, -28, 56, 56, 6, INK.ink).replace('/>', ' opacity=".35"/>')) + at(lx, ly, 14, 1, cell(0, 0)) + (mentions(/icing sugar|powdered sugar|confectioner/) || pale ? loose(random, 40, 110, () => circle(0, 0, 1.300, INK.cream)) : '') };
}

/** Muffins and cupcakes in their paper cases, six in a tin. */
function muffins({ random, has, mentions }) {
  const outline = box(-128, -88, 256, 176, 16);
  const frosted = mentions(/cupcake|frosting|icing|butter ?cream/);
  const [deep, light] = frosted ? frostingFor(has, mentions) : has('chocolate') && mentions(/cocoa|chocolate muffin|double/) ? ['#5a2f19', '#7d4322'] : [INK.crust, INK.tan];
  const spots = [[-82, -42], [0, -42], [82, -42], [-82, 42], [0, 42], [82, 42]];
  const one = (x, y) => circle(x, y, 37, '#5c4c42') + range(20, index => { const [a, b] = polar(36, index * 18, x, y); return line(`M${x} ${y}L${a} ${b}`, INK.paper, 3, 'opacity=".5"'); }).join('') + circle(x, y, 34, INK.paper) +
    path(blob(random, 34, 33, 11, .06), frosted ? INK.shade : INK.brown, `transform="translate(${x + 2} ${y + 3})"`) + path(blob(random, 33, 32, 11, .06), deep, `transform="translate(${x} ${y})"`) + path(blob(random, 24, 22, 9, .12), light, `transform="translate(${x - 5} ${y - 6})"`) +
    (frosted ? line(`M${x - 14} ${y + 4}C${x - 12} ${y - 14} ${x + 12} ${y - 14} ${x + 12} ${y}C${x + 12} ${y + 10} ${x - 4} ${y + 10} ${x - 2} ${y}`, INK.cream, 3, 'opacity=".7"') : '') +
    (has('blueberries') || has('berries') ? range(5, () => circle(x + random(-20, 20), y + random(-20, 20), 4.500, has('berries') ? INK.red : INK.plum)).join('') : has('chocolate') ? range(7, () => box(x + random(-22, 18), y + random(-22, 18), 6, 5, 1.400, INK.ink)).join('') : mentions(/streusel|crumb|oat/) || has('oats') ? range(12, () => circle(x + random(-24, 24), y + random(-24, 24), random(2, 3.500), INK.pith)).join('') : has('nuts') ? range(4, () => at(x + random(-18, 18), y + random(-18, 18), random(0, 360), .7, path('M-8 0C-4 -6 4 -5 8 0C4 5 -4 6 -8 0Z', INK.brown))).join('') : '');
  return { outline, body: `<g fill="${INK.steel}">${outline}</g>` + box(-122, -82, 244, 164, 12, '#8f8375') + spots.map(([x, y]) => one(x + random(-3, 3), y + random(-3, 3))).join('') };
}

const PIECES = /\b(?:fritters?|patt(?:y|ies)|tikki|croquettes?|falafel|cutlets?|cakes|vadai?|pakora|bhajj?i|kofta|meatballs?|rissoles?|nuggets?|balls|puffs?|samosas?|empanadas?|spring rolls?|egg rolls?|dumplings?|momos?|gyoza|pierogi|wontons?|bao|buns?|rolls|kebabs?|skewers?|satay)\b/;
/** Food served on a plate: the main thing with its sides, or a few pieces of it, or a soft mound with sauce. Never an empty plate. */
function served({ random, has, mentions, drawings }) {
  const main = ['fish', 'chicken', 'meat', 'shrimp', 'egg', 'mushroom', 'potato', 'sweetPotato', 'avocado'].find(has);
  const sides = ['greens', 'carrot', 'tomato', 'redPepper', 'cucumber', 'peas', 'corn', 'lemon', 'lime', 'onion', 'herb'].filter(has);
  const fried = mentions(/fried|fritter|crisp|crumb|breaded|tempura|katsu|pakora|bhaj|vada|falafel|samosa|empanada|spring roll|egg roll|nugget|tenders|wings|tikki|popcorn/);
  const shaped = mentions(PIECES) || fried && !mentions(/fried rice|stir/);
  const steamed = mentions(/dumpling|momo|gyoza|wonton|bao|siu|pierogi|steam/);
  const piece0 = () => { const shape = blob(random, 24, 20, 9, .1); return path(shape, INK.shade, 'transform="translate(2 3)"') + (steamed ? path(shape, INK.cream) + line('M-14 -4C-8 -10 8 -10 14 -4M-10 2C-4 -4 4 -4 10 2', INK.shade, 2) : path(shape, fried ? INK.crust : '#7d4322') + path(blob(random, 16, 12, 8, .12), fried ? INK.tan : '#a0622f', 'transform="translate(-4 -4)"')); };
  const flavour = mentions(/bbq|barbecue|hickory|cola|teriyaki|soy sauce|hoisin|jerk|balsamic|gravy|adobo|mole/) ? '#6b3419' : mentions(/curry|masala|turmeric|korma|butter chicken|tikka|saffron/) ? INK.yolk
    : mentions(/paprika|chil|peri|sriracha|harissa|buffalo|cajun/) || has('tinTomato') ? INK.coral : mentions(/pesto|herb|green|spinach|cilantro|basil|chimichurri/) ? INK.sage : mentions(/lemon|orange|honey|mustard|apricot/) ? INK.lemon : mentions(/cream|alfredo|parmesan|white wine|yogh?urt|coconut/) ? INK.pith : '';
  const sauce = Boolean(flavour) || mentions(/sauce|stew/);
  const sauceColour = flavour || (has('tomato') ? INK.tomato : '#9a5a28');
  const skewered = mentions(/kebab|kabob|skewer|satay|souvlaki|yakitori|brochette|shashlik|tikka|suya/);
  const grilled = mentions(/grill|bbq|barbecue|charr|jerk|blacken|seared|broil/);
  const flesh = { chicken: '#d9a066', meat: '#7d4322', fish: INK.blush, shrimp: INK.coral }[main] ?? INK.tan;
  const skewers = () => [-26, 26].map(y => at(0, y + random(-4, 4), random(-18, 18), 1, line('M-84 0H84', INK.brown, 6) + line('M-84 0H84', INK.tan, 3) +
    range(5, index => { const x = -56 + index * 28; return index % 2 ? box(x - 9, -9, 18, 18, 4, [INK.red, INK.sage, INK.yolk][Math.floor(random(0, 3))]) : path(blob(random, 14, 12, 7, .12), INK.brown, `transform="translate(${x + 1.500} 2)"`) + path(blob(random, 13, 11, 7, .12), flesh, `transform="translate(${x} 0)"`); }).join(''))).join('');
  const marks = grilled && main ? at(-8, -6, 35, 1, range(4, index => line(`M-26 ${-18 + index * 12}H26`, '#3a1d10', 3.500, 'opacity=".55"')).join('')) : '';
  const fan = main && !grilled && random() < .5;
  const swallow = mentions(/fufu|ugali|amala|eba|banku|nshima|sadza|pounded|swallow|mash|polenta|grits|couscous|pap\b/) || has('rice');
  const mound = mentions(/amala|yam flour|teff|millet/) ? ['#4f3526', '#6b4a35'] : mentions(/polenta|grits|ugali|eba|banku|corn|couscous|garri/) ? [INK.crust, INK.lemon] : [INK.steel, INK.paper];
  const bed = sauce ? sauceColour : green(has) || has('greens') ? INK.sage : mentions(/cheese|cream|potato/) ? INK.lemon : INK.tan;
  const heart = skewered ? skewers()
    : shaped ? scatter(random, 7, 36, 4).map(([x, y]) => at(x, y, random(0, 360), 1.05, piece0())).join('')
    : fan ? range(4, index => piece(main, ...polar(30, 200 + index * 38), 200 + index * 38 + 90, .52, INK.shade)).join('')
    : main && grilled && random() < .5 ? piece(main, -24, -14, random(-40, 0), .68, INK.shade) + piece(main, 20, 12, random(0, 40), .64, INK.shade) + at(-24, -14, 35, .7, range(4, index => line(`M-26 ${-18 + index * 12}H26`, '#3a1d10', 3.500, 'opacity=".55"')).join(''))
    : main ? piece(main, -8, -6, random(-30, 30), main === 'egg' || main === 'avocado' ? .78 : .9, INK.shade) + marks
    : swallow ? path(blob(random, 42, 38, 10, .06), mound[0], 'transform="translate(-12 4)"') + path(blob(random, 40, 36, 10, .06), mound[1], 'transform="translate(-16 -2)"') + ellipse(-28, -16, 13, 6, INK.cream, -20)
    : drawings.length ? scatter(random, 6, 34, 6).map(([x, y], index) => piece(drawings[index % drawings.length], x, y, random(0, 360), .52, INK.shade)).join('')
    : loose(random, 16, 40, () => path(blob(random, 10, 8, 7, .2), INK.olive) + path(blob(random, 7, 5, 6, .2), INK.lime, 'transform="translate(-1 -1)"'));
  // The same dish turns up under many names, so mains come on one of four things: a plate, a green-rimmed plate, a skillet or a board.
  const vessel = main && !skewered ? Math.floor(random(0, 4)) : 0;
  const handle = box(88, -13, 96, 26, 12);
  const slab = box(-124, -96, 248, 192, 18);
  const under = vessel === 2 ? `<g fill="${INK.ink}">${circle(0, 0, 102)}${handle}</g>` + circle(0, 0, 90, '#4a403b') + circle(2, 3, 84, '#2f2724') + ring(96, '#5b514b', 2) + circle(162, 0, 6, '#4a403b')
    : vessel === 3 ? `<g fill="${INK.brown}">${slab}</g><g fill="${INK.tan}" transform="translate(-2 -3)">${slab}</g>` + range(7, index => line(`M-116 ${-80 + index * 27}C-40 ${-86 + index * 28} 40 ${-74 + index * 25} 116 ${-82 + index * 28}`, '#d39c55', 1.500)).join('')
    : vessel === 1 ? plate(INK.paper, INK.sage) : plate();
  return { outline: vessel === 2 ? disc + handle : vessel === 3 ? slab : disc, body: under + path(blob(random, 56, 50, 12, .08), bed, `opacity="${sauce ? .9 : .55}" transform="translate(4 6)"`) + heart +
    (sides.length ? sides : main ? [['corn', 'greens', 'potato', 'lemon', 'tomato', 'peas'][Math.floor(random(0, 6))]] : []).slice(0, 2).map((name, index) => piece(name, index ? -40 : 44, index ? 46 : 34, random(0, 360), .4, INK.shade)).join('') + petals(random, green(has) ? 8 : 4, 54, 11) + (has('pepper') ? loose(random, 16, 56, () => circle(0, 0, 1.200, INK.ink)) : '') };
}

export const DISHES = { pasta, soup, sauce, skillet, pancakes, tray, salad, tart, pie, cake, bake, jar, dip, pudding, squares, muffins, loaf, cookies, rice, drink, tacos, stew, biscuits, served, plate: plain, board };
