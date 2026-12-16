import { INK, polar, range, circle, ellipse, path, line, box, at, blob, leaf, scatter } from './shapes.js';
import { ingredientDrawing } from './ingredients.js';

/**
 * Dishes are drawn from directly above, inside a circle of radius 100.
 * `random` is seeded by the recipe, `has(drawing)` says whether the recipe uses an ingredient,
 * `count(drawing)` how many, and `mentions(words)` looks for words in the title and ingredients.
 */
const ring = (radius, colour, width, more) => circle(0, 0, radius, 'none', `stroke="${colour}" stroke-width="${width}" ${more ?? ''}`);
const plate = (fill = INK.cream) => circle(0, 0, 100, fill) + ring(95, INK.red, 1.600) + circle(0, 0, 73, INK.shade) + circle(-1.500, -1.500, 71, fill);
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
  return { outline: base.outline, body: base.body + path(blob(random, 68, 70, 12, .08), red ? INK.tomato : INK.tan) + loose(random, 10, 76, () => path(blob(random, 9, 6, 6, .2), red ? INK.coral : INK.crust)) + (has('egg') ? eggs : piece('meat', 0, 0, random(0, 90), 1.050, INK.ink)) +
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
function tinLoaf(random, has) {
  const outline = box(-120, -62, 240, 124, 14) + box(-134, -24, 268, 48, 12);
  const top = 'M-100 -38C-80 -48 80 -48 100 -38C106 -20 106 20 100 38C80 48 -80 48 -100 38C-106 20 -106 -20 -100 -38Z';
  const split = 'M-86 2L-66 -7L-48 -3L-28 -10L-8 -4L14 -10L34 -4L56 -8L84 -1L60 8L40 5L20 11L-4 6L-24 11L-46 6L-66 9Z';
  const half = path('M-58 4C-34 -20 34 -20 58 4C62 9 56 12 50 10C26 -2 -26 -2 -50 10C-56 12 -62 9 -58 4Z', INK.brown, 'transform="translate(1 3)"') + path('M-58 4C-34 -20 34 -20 58 4C62 9 56 12 50 10C26 -2 -26 -2 -50 10C-56 12 -62 9 -58 4Z', INK.lemon) + line('M-48 3C-26 -11 26 -11 48 3', INK.pith, 6) + range(9, index => { const x = -40 + index * 10; return ellipse(x, -7.500 + (x * x) / 190, 1.900, 1, INK.brown, x * .8); }).join('');
  return { outline, body: `<g fill="${INK.steel}">${outline}</g>` + box(-114, -56, 228, 112, 10, '#8f8375') + box(-109, -51, 218, 102, 9, INK.ink) + path(top, INK.brown) + path(top, '#a9642b', 'transform="translate(-1 -1.500) scale(.96 .93)"') + path(top, INK.crust, 'transform="translate(-2 -2) scale(.88 .78)"') + path(split, INK.brown) + path(split, '#efcf95', 'transform="translate(1 1.500) scale(.96 .72)"') +
    (has('banana') ? at(-6, -22, 2, 1, half) + at(8, 25, 180, 1, half) : '') + (has('nuts') ? scatter(random, 16, 1, .05).map(([x, y]) => at(x * 88, y * 34, random(0, 360), .8, path('M-8 0C-4 -6 4 -5 8 0C4 5 -4 6 -8 0Z', INK.brown) + line('M-4 -1C-1 -3 2 -3 4 -1', INK.tan, 1.500))).join('') : '') + scatter(random, 26, 1, .05).map(([x, y]) => circle(x * 90, y * 36, random(.8, 1.600), INK.brown)).join('') };
}
const loaf = ({ random, has, mentions }) => (has('banana') || mentions(/baking (soda|powder)/) ? tinLoaf(random, has) : boule(random));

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

function drink({ random, has }) {
  const fruit = ['lemon', 'lime', 'orange'].find(has);
  const fill = has('darkCup') ? '#4a2a1c' : has('berries') ? INK.tomato : has('milk') ? INK.pith : INK.lemon;
  return { outline: disc, body: circle(0, 0, 100, INK.cream) + ring(94, INK.steel, 2) + circle(0, 0, 85, fill) + [[-34, -24, 15], [28, 34, -20], [-26, 42, 40]].map(([x, y, turn]) => at(x, y, turn, 1, box(-19, -19, 38, 38, 5, INK.cream).replace('/>', ' opacity=".55"/>') + line('M-11 8V-11H8', INK.cream, 3.500))).join('') + (fruit ? piece(fruit, 34, -34, 10, .8, INK.crust) : '') + petals(random, green(has) ? 7 : 0, 26, 24) + gloss(76, INK.cream, 6) };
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

export const DISHES = { pasta, soup, sauce, skillet, pancakes, tray, salad, tart, loaf, cookies, rice, drink, tacos, stew, biscuits, plate: plain, board };
