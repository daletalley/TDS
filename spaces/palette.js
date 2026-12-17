/** Color worlds. Each space has one; its tiles take their colors from it. Pure, so contrast can be tested. */
export const TINTS = [0, 1, 2, 3, 4];

const CREAM = '#fff3df', SUN = '#ffc233', CORAL = '#ff6f4d';
/* tiles: [face, main shape, second shape] */
const WORLDS = {
  iris: { label: 'Iris', base: '#5440dc', ink: '#ffffff', deep: '#22145a', night: '#150f38', tiles: [[CREAM, '#5440dc', CORAL], ['#22145a', '#c9bdff', SUN], [CORAL, CREAM, '#22145a'], ['#cbc0ff', '#5440dc', '#22145a'], [SUN, '#22145a', CORAL]] },
  coral: { label: 'Coral', base: '#ff7350', ink: '#470d1f', deep: '#5a1129', night: '#2c0a14', tiles: [[CREAM, '#f0532e', '#5a1129'], ['#5a1129', '#ffc9b4', SUN], [SUN, '#5a1129', '#fff3df'], ['#0f5c4d', CREAM, CORAL], ['#ffd2c0', '#5a1129', '#f0532e']] },
  leaf: { label: 'Leaf', base: '#087a55', ink: '#ffffff', deep: '#063a2b', night: '#06241b', tiles: [[CREAM, '#087a55', CORAL], ['#063a2b', '#aeebcb', SUN], ['#aeebcb', '#087a55', '#063a2b'], [SUN, '#063a2b', CREAM], [CORAL, CREAM, '#063a2b']] },
  sky: { label: 'Sky', base: '#1f62e0', ink: '#ffffff', deep: '#10265e', night: '#0b1838', tiles: [[CREAM, '#1f62e0', SUN], ['#10265e', '#b9d9ff', CORAL], ['#bfdcff', '#1f62e0', '#10265e'], [CORAL, CREAM, '#10265e'], [SUN, '#10265e', CREAM]] },
  rose: { label: 'Rose', base: '#f583ad', ink: '#42082a', deep: '#4f0b33', night: '#290619', tiles: [[CREAM, '#d92f72', SUN], ['#4f0b33', '#ffc6da', CORAL], ['#ffd5e3', '#d92f72', '#4f0b33'], ['#4338b8', CREAM, '#ffb3cf'], [SUN, '#4f0b33', '#fff3df']] },
  sun: { label: 'Sun', base: '#ffc12e', ink: '#3a2300', deep: '#432807', night: '#251703', tiles: [[CREAM, '#e0552f', '#432807'], ['#432807', SUN, CORAL], ['#2659cf', CREAM, SUN], ['#ff7a55', '#432807', CREAM], ['#ffe7a6', '#432807', '#e0552f']] },
  teal: { label: 'Teal', base: '#0b747c', ink: '#ffffff', deep: '#07363b', night: '#052326', tiles: [[CREAM, '#0b747c', CORAL], ['#07363b', '#a8e6e4', SUN], [SUN, '#07363b', '#0b747c'], ['#a8e6e4', '#0b747c', '#07363b'], [CORAL, CREAM, '#07363b']] },
  graphite: { label: 'Graphite', base: '#3d4250', ink: '#ffffff', deep: '#1d202a', night: '#14161c', tiles: [[CREAM, '#3d4250', CORAL], ['#1d202a', '#d5dae6', SUN], ['#d5dae6', '#3d4250', CORAL], [SUN, '#1d202a', '#3d4250'], [CORAL, CREAM, '#1d202a']] }
};
export const WORLD_KEYS = Object.keys(WORLDS);
export const worldLabel = key => WORLDS[key].label;

const channels = hex => [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16));
export const mix = (from, to, amount) => {
  const [a, b] = [channels(from), channels(to)];
  return `#${a.map((value, index) => Math.round(value + (b[index] - value) * amount).toString(16).padStart(2, '0')).join('')}`;
};
const luminance = hex => {
  const [r, g, b] = channels(hex).map(value => { const part = value / 255; return part <= .04045 ? part / 12.92 : ((part + .055) / 1.055) ** 2.4; });
  return .2126 * r + .7152 * g + .0722 * b;
};
export const contrast = (a, b) => { const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x); return (light + .05) / (dark + .05); };
const bestInk = (face, options) => options.sort((a, b) => contrast(b, face) - contrast(a, face))[0];

/** A softer version of an ink that still reads as body text. */
const quieter = (ink, face) => [.2, .14, .08, 0].map(amount => mix(ink, face, amount)).find(color => contrast(color, face) >= 4.6) ?? ink;

/** Everything the page needs to draw one world, in light or dark. */
export function world(key, dark = false) {
  const { base, ink, deep, night, tiles } = WORLDS[key];
  const page = dark ? night : base;
  const pageInk = dark ? '#f6f1ff' : ink;
  const surface = dark ? mix(night, '#ffffff', .07) : '#fffaf1';
  const surfaceInk = dark ? '#f6f1ff' : deep;
  const accent = dark ? mix(base, '#ffffff', .45) : contrast(base, '#ffffff') >= 4.5 ? base : deep;
  return {
    page, ink: pageInk,
    dim: mix(pageInk, page, dark ? .45 : .28),
    surface, surfaceInk, surfaceMuted: mix(surfaceInk, surface, .26), line: mix(surface, surfaceInk, .16), soft: mix(surface, accent, dark ? .16 : .1),
    accent, onAccent: bestInk(accent, ['#ffffff', night]),
    tiles: tiles.map(([face, main, second], index) => {
      // At night the paper tile turns to a raised panel, and deep tiles lift off the page.
      const shade = dark ? (index === 0 ? mix(mix(night, base, .2), '#ffffff', .1) : luminance(face) < .06 ? mix(deep, base, .34) : mix(face, night, .12)) : face;
      const light = dark && index === 0;
      const tileInk = bestInk(shade, ['#ffffff', night]);
      const lift = color => (light && contrast(color, shade) < 2.4 ? mix(color, '#ffffff', .45) : color);
      return { face: shade, main: lift(main), second: lift(second), ink: tileInk, muted: quieter(tileInk, shade) };
    })
  };
}
