import { INK, polar, range, circle, ellipse, path, line, box, at, leaf, segments } from './shapes.js';

/** Each drawing sits in a circle of radius 50. `outline` casts the shadow, `body` is what you see. */
const cut = (outline, fill, detail = '') => ({ outline, body: `<g fill="${fill}">${outline}</g>${detail}` });
const disc = (radius, fill, detail) => cut(circle(0, 0, radius), fill, detail);

const citrus = (rind, flesh, pith = INK.pith) => disc(48, rind, circle(0, 0, 43, pith) + segments(9, 7, 37, 9, flesh));
const dish = (fill, detail = '') => disc(46, INK.cream, circle(0, 0, 37, INK.shade) + circle(0, 0, 34, fill) + detail);
const shine = (fill, radius = 24) => line(`M${polar(radius, 190).join(' ')}A${radius} ${radius} 0 0 1 ${polar(radius, 250).join(' ')}`, fill, 4);
const specks = (fill, size = 2.6) => [[-12, -9], [6, -16], [14, 3], [-4, 8], [-17, 8], [4, 19], [18, -10], [-6, -22]].map(([x, y]) => circle(x, y, size, fill)).join('');
const heap = (fill, light) => dish(fill, path('M-24 8C-18 -18 -4 -24 6 -22C20 -18 26 -4 25 8C10 18 -10 18 -24 8Z', light));

const onion = (skin, ring, flesh) => cut(path('M-46 2C-46 -26 -24 -42 2 -42C30 -42 46 -24 46 2C46 28 28 44 0 44C-28 44 -46 28 -46 2Z'), skin,
  [[40, 37], [30, 28], [20, 18.500], [10, 9]].map(([rx, ry], index) => ellipse(0, 2, rx, ry, index % 2 ? ring : flesh) + ellipse(0, 2, rx - 3, ry - 3, flesh)).join('') + ellipse(0, 2, 4, 6, ring));

/** A whole head, with its papery neck and the cloves showing through. */
const garlic = () => cut(path('M-5 -48C-1 -50 6 -50 9 -47C9 -36 12 -27 22 -20C38 -10 47 4 44 20C41 37 22 44 0 44C-22 44 -41 37 -44 20C-47 4 -38 -10 -22 -20C-12 -27 -6 -36 -5 -48Z'), INK.cream,
  path('M9 -47C9 -36 12 -27 22 -20C38 -10 47 4 44 20C41 37 22 44 0 44C18 36 26 22 22 4C19 -10 8 -22 5 -49Z', INK.blush) +
  path('M-1 -22C-14 -6 -18 14 -8 43C-2 44.500 4 44.500 9 43.500C18 14 13 -6 3 -22Z', INK.pith) +
  line('M-3 -24C-17 -8 -20 16 -9 42M5 -24C17 -8 20 16 10 42M-9 -22C-32 -8 -38 14 -30 37M11 -22C33 -8 39 14 31 36', '#b98a86', 2.200) + line('M1 -44V-28', '#b98a86', 2) +
  range(5, index => line(`M${-8 + index * 4} 44L${-10 + index * 5} 49`, INK.crust, 2)).join(''));

const tomato = () => disc(47, INK.red, circle(0, 0, 41, INK.tomato) + segments(5, 12, 33, 20, INK.coral) +
  range(5, index => [-9, 9].map(turn => { const [x, y] = polar(25, index * 72 + 36 + turn); return ellipse(x, y, 4.500, 2.600, INK.pith, index * 72 + 36); }).join('')).join(''));

const pepper = (flesh, dark) => cut(path('M-38 -18C-40 -38 -14 -44 0 -34C14 -44 40 -38 38 -18C42 12 28 44 14 42C6 41 -6 41 -14 42C-28 44 -42 12 -38 -18Z'), flesh,
  path('M0 -34C14 -44 40 -38 38 -18C42 12 28 44 14 42C8 41 4 40 2 38C14 18 14 -14 0 -34Z', dark) + line('M0 -30C-1 -38 3 -44 9 -48', INK.olive, 7) + line('M-25 -18C-25 0 -22 14 -17 24', INK.cream, 4, 'opacity=".55"'));

const chili = () => cut(path('M-38 -22C-30 -36 -14 -32 -4 -18C10 2 26 18 47 24C22 34 -6 24 -22 4C-30 -6 -38 -12 -38 -22Z'), INK.tomato,
  path('M-38 -22C-22 -14 -10 14 47 24C22 34 -6 24 -22 4C-30 -6 -38 -12 -38 -22Z', INK.deep) + line('M-32 -27C-38 -32 -42 -38 -42 -46', INK.olive, 6));

/** Flat parsley and similar: fans of small rounded leaves on a stem. */
const herb = (light = INK.olive, dark = INK.leaf) => {
  const fan = [[-62, 30], [-30, 34], [0, 38], [30, 34], [62, 30]];
  const cluster = fan.map(([turn, size]) => at(0, 0, turn, 1, leaf(size, 13, light, dark))).join('');
  const places = [[8, -4, -90, 1], [-4, 14, -165, .8], [12, 18, -18, .8]];
  return { outline: places.map(([x, y, turn, scale]) => at(x, y, turn, scale, cluster)).join(''), body: line('M2 48C6 30 8 12 8 -6M4 32C0 24 -2 20 -6 14M6 28C10 22 12 20 14 18', dark, 3.500) + places.map(([x, y, turn, scale]) => at(x, y, turn, scale, cluster)).join('') };
};
const basil = () => {
  const leaves = at(0, 18, -90, 1, leaf(66, 30)) + at(0, 18, -168, 1, leaf(46, 22)) + at(0, 18, -12, 1, leaf(46, 22));
  return { outline: leaves, body: line('M0 46V12', INK.leaf, 4) + leaves };
};
/** Thyme, rosemary, dill: many narrow leaves in pairs. */
const sprig = () => {
  const leaves = range(7, index => [-1, 1].map(side => at(0, 38 - index * 12, -90 + side * 52, 1, leaf(28 - index * 2, 6, INK.sage, INK.leaf))).join('')).join('') + at(0, -40, -90, 1, leaf(13, 5, INK.sage, INK.leaf));
  return { outline: leaves, body: line('M0 48V-42', INK.brown, 3) + leaves };
};
const greens = () => cut(path('M-6 48C-40 34 -50 4 -38 -20C-34 -34 -20 -32 -16 -42C-6 -52 10 -50 16 -40C28 -38 38 -28 38 -14C50 8 36 36 6 48Z'), INK.sage,
  path('M0 48C0 10 2 -20 4 -47C8 -47 13 -45 16 -40C28 -38 38 -28 38 -14C50 8 36 36 6 48Z', INK.olive) + line('M0 46C0 10 2 -10 4 -30M1 22L-18 4M1 22L22 2M2 0L-12 -16M2 0L18 -18', INK.pith, 3));

const egg = () => cut(path('M0 -48C24 -48 37 -14 37 8C37 32 21 45 0 45C-21 45 -37 32 -37 8C-37 -14 -24 -48 0 -48Z'), INK.cream, path('M14 -42C28 -32 37 -10 37 8C37 32 21 45 0 45C-12 45 -22 41 -29 32C10 34 26 0 14 -42Z', INK.blush));
const butter = () => cut(path('M-44 -14L22 -30L44 -6V16L-22 33L-44 8Z'), INK.lemon, path('M-44 -14L22 -30L44 -6L-22 11Z', INK.pith) + path('M-22 11L44 -6V16L-22 33Z', INK.yolk) + line('M-8 8V29M8 4V25M24 0V21', INK.crust, 2));
const bean = (light, dark) => {
  const one = 'M-20 2C-22 -12 -8 -17 2 -12C12 -8 22 -10 24 2C25 14 12 18 0 14C-10 12 -19 14 -20 2Z';
  const places = [[-18, -18, 20], [20, -10, -40], [-10, 20, -12], [26, 24, 60]];
  return { outline: places.map(([x, y, turn]) => at(x, y, turn, .85, path(one))).join(''), body: places.map(([x, y, turn]) => at(x, y, turn, .85, path(one, dark) + line('M-12 -3C-8 -9 -2 -9 4 -6', light, 4))).join('') };
};
const potato = (skin, flesh) => cut(path('M-46 4C-48 -20 -24 -34 2 -32C30 -34 48 -18 47 4C46 28 22 34 -4 33C-28 34 -45 24 -46 4Z'), skin, path('M-40 2C-41 -16 -22 -28 2 -26C26 -28 41 -14 40 2C39 20 20 27 -4 26C-24 27 -39 18 -40 2Z', flesh) + ellipse(-14, -8, 12, 5, INK.cream, -14));
const carrot = () => cut(path('M-48 -10C-44 -22 -30 -22 -16 -17C10 -10 34 2 49 13C30 18 2 18 -20 13C-38 10 -50 4 -48 -10Z'), INK.coral, path('M-48 -10C-30 2 16 8 49 13C30 18 2 18 -20 13C-38 10 -50 4 -48 -10Z', INK.tomato) + line('M-28 -16L-25 -8M-10 -13L-8 -5M8 -6L9 0', INK.deep, 2.500) + at(-44, -10, 205, .6, leaf(38, 9)) + at(-44, -8, 168, .6, leaf(40, 9)));
const mushroom = () => cut(path('M-46 -2C-46 -30 -22 -42 0 -42C22 -42 46 -30 46 -2C46 10 32 10 18 8C16 20 20 34 16 42C10 46 -10 46 -16 42C-20 34 -16 20 -18 8C-32 10 -46 10 -46 -2Z'), INK.paper, path('M-46 -2C-46 -30 -22 -42 0 -42C22 -42 46 -30 46 -2C40 -20 22 -31 0 -31C-22 -31 -40 -20 -46 -2Z', INK.brown) + path('M4 -18C20 -16 30 -8 34 2C22 2 10 0 4 4Z', INK.shade) + path('M-4 -18C-20 -16 -30 -8 -34 2C-22 2 -10 0 -4 4Z', INK.shade));
const cheese = () => cut(path('M-46 12L30 -34C42 -26 47 -10 46 6V28L-46 34Z'), INK.yolk, path('M-46 12L30 -34C42 -26 47 -10 46 6Z', INK.pith) + circle(-16, 23, 6, INK.crust) + circle(16, 17, 8, INK.crust) + circle(36, 21, 4, INK.crust));
/** Hard cheese: a grainy wedge with a rind and no holes. */
const parmesan = () => cut(path('M-47 10L18 -34C34 -34 45 -26 47 -14V16L-46 34Z'), '#e9cc85',
  path('M-47 10L18 -34C34 -34 45 -26 47 -14Z', INK.pith) + path('M18 -34C34 -34 45 -26 47 -14L39 -11.500C36 -21 27 -27 10 -28.500Z', INK.crust) + path('M47 -14V16L39 17.500V-11.500Z', INK.brown) +
  line('M-22 4L-18 2M-4 -10L1 -12M10 -18L14 -19M6 -4L11 -5M-12 10L-8 9M22 -10L26 -11', '#e0bf76', 2.500) + line('M-34 24L-30 21M-14 22L-11 15M4 16L8 19M20 12L23 6M28 17L31 14M-24 16L-22 19', '#d0ad63', 2));
/** Soft white cheese: a block with its corner crumbled away. */
const feta = () => {
  const block = 'M-46 -14L4 -30L34 -14L30 -6L34 0V16L-14 31L-46 10Z';
  const crumbs = [[38, 24, 8], [24, 35, 6], [46, 8, 4.500], [42, 40, 3.500]].map(([x, y, size]) => [x, y, `M${-size} 1L${-size * .4} ${-size}L${size * .7} ${-size * .7}L${size} ${size * .5}L${-size * .2} ${size}Z`]);
  return { outline: path(block) + crumbs.map(([x, y, shape]) => at(x, y, 0, 1, path(shape))).join(''),
    body: path(block, INK.cream) + path('M-46 -14L-14 2V31L-46 10Z', '#e6d8bd') + path('M-14 2L34 -14L30 -6L34 0V16L-14 31Z', INK.paper) + [[-30, -12], [-8, -18], [6, -8], [-14, -7]].map(([x, y]) => ellipse(x, y, 3.600, 1.800, '#e6d8bd', -16)).join('') + [[-4, 14], [12, 12], [4, 21], [22, 3], [-36, 0], [-25, 14]].map(([x, y]) => ellipse(x, y, 2.600, 2, '#d3c2a1', -16)).join('') +
      crumbs.map(([x, y, shape]) => at(x, y, 0, 1, path(shape, INK.cream))).join('') };
};
/** A ribbed stalk with a pale cut end and leaves at the top. */
const celery = () => {
  const stalk = 'M-48 26C-50 14 -40 6 -30 4C-8 -2 8 -12 20 -27L33 -15C22 3 2 20 -24 38C-34 45 -47 40 -48 26Z';
  const top = at(22, -19, -80, 1, leaf(30, 13, INK.sage, INK.olive)) + at(26, -22, -42, 1, leaf(34, 14, INK.sage, INK.olive)) + at(28, -18, -4, 1, leaf(26, 12, INK.sage, INK.olive));
  return { outline: path(stalk) + top, body: top + path(stalk, '#b4c266') + path('M-24 38C2 20 22 3 33 -15L28 -19.500C16 -2 -6 14 -30 30Z', INK.sage) + line('M-36 14C-10 6 10 -6 24 -22M-34 21C-8 10 12 -3 27 -19M-31 28C-4 14 16 0 30 -16', '#dfe5ab', 2) +
    path('M-48 26C-49 16 -41 8 -32 6C-28 10 -38 14 -38 22C-38 30 -28 28 -24 33C-33 43 -46 40 -48 26Z', '#e9ecc4') };
};
const banana = () => cut(path('M-45 -27L-36 -32C-30 -8 -6 10 34 8L46 15L42 24C0 42 -42 20 -45 -27Z'), INK.lemon,
  path('M-41 -14C-34 10 -6 24 44 18L42 24C2 41 -34 24 -41 -14Z', INK.yolk) + line('M-38 -18C-28 4 -4 16 36 13', INK.pith, 3) + path('M-45 -27L-36 -32L-34 -25L-43.500 -18Z', INK.brown) + path('M38 9L46 15L42 24L37 24Z', INK.brown) + line('M-14 14L-8 17M4 23L12 23', INK.crust, 2.500));
const pasta = () => {
  const strands = range(9, index => `M${-48} ${-18 + index * 4.500}C-20 ${-22 + index * 4.500} 20 ${-14 + index * 4} 48 ${-26 + index * 6.500}`).join('');
  return { outline: path('M-50 -20C-20 -24 20 -16 50 -28V30C20 18 -20 24 -50 20Z'), body: line(strands, INK.crust, 5) + line(strands, INK.lemon, 3) + box(-9, -24, 15, 46, 4, INK.cream) + line('M-5 -16V14M2 -17V14', INK.red, 2) };
};
const bottle = (fill, label) => cut(path('M-11 -49H11V-26C11 -18 23 -14 23 0V42C23 46 20 49 16 49H-16C-20 49 -23 46 -23 42V0C-23 -14 -11 -18 -11 -26Z'), fill, box(-12, -49, 24, 12, 2, INK.ink) + box(-23, 4, 46, 28, 0, INK.cream) + circle(0, 18, 8, label) + line('M-15 0C-14 -8 -6 -12 -5 -22', INK.cream, 3, 'opacity=".6"'));
const tin = (fill, mark) => cut(path('M-34 -36H34V36C34 44 -34 44 -34 36Z'), fill, box(-34, -22, 68, 46, 0, INK.cream) + circle(0, 1, 15, mark) + ellipse(0, -36, 34, 9, INK.steel) + ellipse(0, -36, 27, 6, INK.paper));
/** A bone-in thigh, skin side up: broad, browned unevenly, with the end of the bone showing. */
const chicken = () => {
  const skin = path('M-42 2C-48 -22 -26 -42 0 -40C20 -39 34 -32 37 -16C39 -6 34 2 33 12C31 28 14 40 -8 39C-28 38 -39 24 -42 2Z');
  const bone = 'M0 -6L13 -7C13 -14 23 -15 24 -8C30 -7 30 1 25 3C27 9 18 13 14 7L0 7Z';
  return {
    outline: skin + at(28, 13, 24, 1, path(bone)),
    body: at(28, 13, 24, 1, path(bone, INK.cream) + path('M12 7C17 5 19 -1 24 -8C30 -7 30 1 25 3C27 9 18 13 14 7Z', INK.shade)) + `<g fill="${INK.brown}">${skin}</g>` +
      path('M16 36C30 30 33 20 33 12C33 6 35 2 36 -4C26 2 20 18 16 36Z', INK.blush) +
      path('M-40 0C-45 -21 -25 -39 0 -37C18 -36 31 -30 33 -16C34 -6 24 2 20 14C16 28 4 34 -10 33C-27 33 -37 21 -40 0Z', INK.crust) +
      path('M-32 -8C-34 -24 -16 -32 2 -30C16 -29 25 -22 24 -13C22 -4 10 -8 2 0C-8 10 -2 22 -14 23C-26 23 -31 8 -32 -8Z', '#dd9c4b') +
      path('M-26 -13C-24 -23 -12 -26 -2 -25C-4 -18 -16 -18 -26 -13Z', INK.tan) +
      path('M6 10C12 4 20 2 22 -4C28 -2 18 8 17 16C14 26 4 30 0 26C6 22 2 16 6 10Z', INK.brown) + path('M-34 8C-28 10 -28 20 -20 25C-28 26 -34 18 -34 8Z', INK.brown) + path('M8 -27C16 -28 24 -23 25 -18C18 -20 14 -22 8 -27Z', INK.brown) +
      line('M-14 -8C-8 -12 -2 -12 3 -10M-18 4C-15 0 -12 -1 -9 -1', INK.crust, 3)
  };
};
const fish = () => cut(path('M-48 0C-30 -26 8 -30 26 -8L48 -24C44 -6 44 8 48 24L26 8C8 30 -30 26 -48 0Z'), INK.blush, path('M-48 0C-20 6 8 6 26 0L34 -2L48 24L26 8C8 30 -30 26 -48 0Z', INK.coral) + circle(-30, -5, 4, INK.ink) + line('M-14 -14C-8 -4 -8 6 -14 14', INK.cream, 3.500));
const meat = () => cut(path('M-46 -8C-42 -34 -6 -42 20 -34C46 -28 52 0 38 18C26 36 2 28 -14 34C-36 42 -50 18 -46 -8Z'), INK.pith, path('M-38 -6C-34 -27 -6 -34 17 -27C38 -22 43 0 31 13C21 27 2 20 -14 26C-32 32 -41 14 -38 -6Z', INK.tomato) + line('M-22 -8C-8 -18 8 -6 24 -14M-18 12C-6 2 8 10 20 2', INK.blush, 4));
const avocado = () => cut(path('M0 -48C18 -48 22 -22 32 -2C42 22 26 47 0 47C-26 47 -42 22 -32 -2C-22 -22 -18 -48 0 -48Z'), INK.leaf, path('M0 -42C14 -42 17 -19 26 0C35 20 22 41 0 41C-22 41 -35 20 -26 0C-17 -19 -14 -42 0 -42Z', INK.lime) + path('M0 -33C9 -33 12 -14 19 2C27 18 17 34 0 34C-17 34 -27 18 -19 2C-12 -14 -9 -33 0 -33Z', INK.pith) + circle(0, 14, 15, INK.brown) + circle(-5, 9, 4, INK.tan));
const apple = () => cut(path('M0 -30C12 -44 46 -36 45 -2C44 28 22 48 8 44C3 42 -3 42 -8 44C-22 48 -44 28 -45 -2C-46 -36 -12 -44 0 -30Z'), INK.red, path('M0 -25C11 -36 38 -30 38 -2C37 23 19 41 7 37C3 36 -3 36 -7 37C-19 41 -37 23 -38 -2C-38 -30 -11 -36 0 -25Z', INK.pith) + at(0, 4, 90, 1, leaf(20, 8, INK.brown, INK.ink)) + at(0, 4, -90, 1, leaf(15, 8, INK.brown, INK.ink)) + line('M0 -28C0 -36 3 -42 8 -47', INK.brown, 4));
const stone = (skin, flesh) => disc(45, skin, circle(0, 0, 39, flesh) + path('M-15 0C-13 -17 13 -17 15 0C13 17 -13 17 -15 0Z', INK.brown, 'transform="rotate(50)"') + line('M-6 -7L7 8', INK.tan, 3));
const berries = fill => { const spots = [[-20, -12], [18, -18], [2, 20], [32, 18]]; return { outline: spots.map(([x, y]) => circle(x, y, 19)).join(''), body: spots.map(([x, y]) => circle(x, y, 19, fill) + circle(x - 6, y - 6, 4.500, INK.blush)).join('') }; };
const chocolate = () => cut(box(-42, -30, 84, 60, 4), INK.ink, range(6, index => box(-37 + index % 3 * 26, -25 + Math.floor(index / 3) * 27, 22, 23, 2, INK.brown)).join(''));
const nuts = () => { const places = [[-18, -14, 30], [20, -8, -50], [0, 24, 100]]; const one = 'M-24 0C-14 -18 12 -14 24 0C12 14 -14 18 -24 0Z'; return { outline: places.map(([x, y, turn]) => at(x, y, turn, 1, path(one))).join(''), body: places.map(([x, y, turn]) => at(x, y, turn, 1, path(one, INK.crust) + line('M-14 -2C-4 -7 6 -6 14 -2M-12 5C-4 2 6 2 12 4', INK.brown, 2.500))).join('') }; };
const bread = () => cut(path('M-40 -20C-50 -42 -20 -46 0 -44C20 -46 50 -42 40 -20C38 -14 38 -8 38 0V38C38 43 35 44 30 44H-30C-35 44 -38 43 -38 38V0C-38 -8 -38 -14 -40 -20Z'), INK.brown, path('M-33 -20C-40 -36 -18 -39 0 -37C18 -39 40 -36 33 -20C31 -14 31 -8 31 0V37H-31V0C-31 -8 -31 -14 -33 -20Z', INK.tan) + [[-14, -14], [10, -22], [16, 8], [-8, 14], [4, -2], [-20, 28], [14, 28]].map(([x, y]) => ellipse(x, y, 4, 2.800, INK.pith, 20)).join(''));
const cucumber = () => disc(44, INK.leaf, circle(0, 0, 40, INK.lime) + circle(0, 0, 36, INK.pith) + range(9, index => { const [x, y] = polar(19, index * 40); return ellipse(x, y, 7, 3, INK.lime, index * 40); }).join(''));
const corn = () => cut(path('M-46 0C-40 -24 10 -26 44 -8C50 -4 50 4 44 8C10 26 -40 24 -46 0Z'), INK.yolk, range(4, row => range(9 - Math.abs(row - 1.5), column => circle(-34 + column * 9, -11 + row * 7.500, 3.700, INK.lemon)).join('')).join('') + at(-50, 0, -14, 1, leaf(54, 12)) + at(-50, 4, 18, 1, leaf(50, 12)));
const ginger = () => cut(path('M-44 10C-48 -6 -30 -14 -20 -10C-18 -28 -2 -40 8 -30C16 -22 8 -12 12 -6C24 -12 46 -10 46 6C46 20 28 22 18 18C14 32 -4 36 -12 22C-24 28 -40 24 -44 10Z'), INK.tan, line('M-30 -8C-26 0 -26 8 -30 18M-14 -18C-6 -16 2 -16 8 -20M22 -6C20 2 22 10 26 18', INK.brown, 2.500) + ellipse(45, 5, 5, 10, INK.lemon, -8));
const shrimp = () => ({ outline: line('M30 -24C-10 -46 -44 -8 -24 22C-14 36 8 38 20 28', 'currentColor', 24), body: line('M30 -24C-10 -46 -44 -8 -24 22C-14 36 8 38 20 28', INK.coral, 24) + line('M12 -38L6 -20M-18 -32L-8 -18M-38 -6L-22 -4M-34 24L-20 14M-8 40L-6 24', INK.blush, 3) + at(24, 26, -20, 1, leaf(24, 12, INK.tomato, INK.red)) });
const cup = fill => disc(42, INK.cream, circle(0, 0, 36, INK.shade) + circle(0, 0, 34, fill) + shine(INK.cream) + path('M36 -20L52 -10L36 2Z', INK.cream));

const DRAWINGS = {
  lemon: () => citrus(INK.lemon, INK.lemon), lime: () => citrus(INK.olive, INK.lime), orange: () => citrus(INK.coral, INK.yolk),
  onion: () => onion(INK.crust, INK.tan, INK.cream), redOnion: () => onion(INK.plum, INK.plum, INK.blush), garlic, tomato,
  redPepper: () => pepper(INK.tomato, INK.red), greenPepper: () => pepper(INK.sage, INK.olive), chili, herb, basil, sprig, greens, egg, butter,
  blackBeans: () => bean(INK.steel, INK.ink), whiteBeans: () => bean(INK.cream, INK.tan), redBeans: () => bean(INK.blush, INK.deep), peas: () => berries(INK.olive),
  potato: () => potato(INK.crust, INK.pith), sweetPotato: () => potato(INK.brown, INK.yolk), carrot, mushroom, cheese, parmesan, feta, celery, banana, pasta, oil: () => bottle(INK.olive, INK.olive), vinegar: () => bottle(INK.deep, INK.red),
  tinTomato: () => tin(INK.red, INK.tomato), tin: () => tin(INK.olive, INK.sage), flour: () => heap(INK.paper, INK.cream), sugar: () => heap(INK.shade, INK.cream), salt: () => dish(INK.paper, specks(INK.steel, 2)),
  paprika: () => heap(INK.red, INK.tomato), brownSpice: () => heap(INK.brown, INK.crust), goldSpice: () => heap(INK.yolk, INK.lemon), pepper: () => dish(INK.shade, specks(INK.ink, 4)), flakes: () => dish(INK.paper, specks(INK.tomato, 4) + specks(INK.yolk, 1.500)),
  milk: () => cup(INK.pith), broth: () => cup(INK.yolk), water: () => cup('#d4dccd'), darkCup: () => cup(INK.ink), honey: () => cup(INK.crust), rice: () => heap(INK.paper, INK.cream), oats: () => heap(INK.tan, INK.pith),
  chicken, fish, meat, shrimp, avocado, apple, peach: () => stone(INK.coral, INK.yolk), plum: () => stone(INK.plum, INK.coral), berries: () => berries(INK.red), blueberries: () => berries(INK.plum), chocolate, nuts, bread, cucumber, corn, ginger
};
export const ingredientDrawing = name => DRAWINGS[name]?.() ?? null;
