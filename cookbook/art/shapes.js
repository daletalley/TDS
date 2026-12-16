/** Shared geometry and colour for the illustrations. Everything is flat cut paper, lit from the upper left. */
export const INK = {
  cream: '#fbf5ea', paper: '#f4e7d0', shade: '#e4cfab', red: '#b3261e', deep: '#7f1812', tomato: '#cc3b24', coral: '#e2683f',
  yolk: '#eea228', lemon: '#f1c23a', pith: '#fcf0c8', leaf: '#3d5731', olive: '#66763a', sage: '#97a561', lime: '#a9bb4b',
  brown: '#87502a', crust: '#c57f35', tan: '#e7ba76', ink: '#2a1c16', iron: '#3b2c25', blush: '#ecbca2', plum: '#5b2438', steel: '#b9ad9c'
};
const round = value => Math.round(value * 10) / 10;
export const polar = (radius, degrees, x = 0, y = 0) => [round(x + radius * Math.cos(degrees * Math.PI / 180)), round(y + radius * Math.sin(degrees * Math.PI / 180))];
export const range = (count, make) => Array.from({ length: count }, (_, index) => make(index));

/** The same recipe always gets the same picture. */
export function randomFrom(text) {
  let seed = 2166136261;
  for (const letter of text) seed = Math.imul(seed ^ letter.codePointAt(0), 16777619);
  return (low = 0, high = 1) => {
    seed = seed + 0x6d2b79f5 | 0;
    let mixed = Math.imul(seed ^ seed >>> 15, 1 | seed);
    mixed = mixed + Math.imul(mixed ^ mixed >>> 7, 61 | mixed) ^ mixed;
    return low + ((mixed ^ mixed >>> 14) >>> 0) / 4294967296 * (high - low);
  };
}

export const circle = (x, y, r, fill = '', more = '') => `<circle cx="${round(x)}" cy="${round(y)}" r="${round(r)}" ${fill && `fill="${fill}"`} ${more}/>`;
export const ellipse = (x, y, rx, ry, fill = '', turn = 0) => `<ellipse cx="${round(x)}" cy="${round(y)}" rx="${round(rx)}" ry="${round(ry)}" ${fill && `fill="${fill}"`} transform="rotate(${round(turn)} ${round(x)} ${round(y)})"/>`;
export const path = (d, fill = '', more = '') => `<path d="${d}" ${fill && `fill="${fill}"`} ${more}/>`;
export const line = (d, stroke, width, more = '') => `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" ${more}/>`;
export const box = (x, y, width, height, radius, fill = '') => `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${radius}" ${fill && `fill="${fill}"`}/>`;
export const at = (x, y, turn, scale, markup) => `<g transform="translate(${round(x)} ${round(y)}) rotate(${round(turn)}) scale(${round(scale * 100) / 100})">${markup}</g>`;

/** A closed, slightly uneven outline, as if cut with scissors. */
export function blob(random, radiusX, radiusY, points = 9, wobble = .07) {
  const spots = range(points, index => {
    const angle = index / points * 360;
    const reach = 1 + random(-wobble, wobble);
    return [round(radiusX * reach * Math.cos(angle * Math.PI / 180)), round(radiusY * reach * Math.sin(angle * Math.PI / 180))];
  });
  const middle = (a, b) => `${round((a[0] + b[0]) / 2)} ${round((a[1] + b[1]) / 2)}`;
  return `M${middle(spots.at(-1), spots[0])}${spots.map((spot, index) => `Q${spot.join(' ')} ${middle(spot, spots[(index + 1) % points])}`).join('')}Z`;
}

/** A pointed leaf along the x axis, one half darker than the other. */
export function leaf(length, width, light = INK.olive, dark = INK.leaf) {
  const half = side => `M0 0C${round(length * .25)} ${side * width} ${round(length * .7)} ${side * width} ${length} 0Z`;
  return path(half(-1), light) + path(half(1), dark);
}

/** Rounded segments arranged in a wheel: citrus, tomato, and so on. */
export function segments(count, inner, outer, gap, fill) {
  return range(count, index => {
    const from = index / count * 360 + gap / 2;
    const to = (index + 1) / count * 360 - gap / 2;
    const tip = polar(inner, (from + to) / 2);
    return path(`M${tip.join(' ')}L${polar(outer, from).join(' ')}A${outer} ${outer} 0 0 1 ${polar(outer, to).join(' ')}Z`, fill, `stroke="${fill}" stroke-width="3" stroke-linejoin="round"`);
  }).join('');
}

/** Spread points evenly over a disc, sunflower style, with a little drift. */
export const scatter = (random, count, radius, drift = 8) => range(count, index => {
  const [x, y] = polar(radius * Math.sqrt((index + .5) / count), index * 137.5);
  return [x + random(-drift, drift), y + random(-drift, drift)];
});
