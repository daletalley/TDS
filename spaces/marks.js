/** Chooses a drawing for each site from its name and address. Nothing is requested from the site itself. */
import { DRAWINGS, PATTERNS } from './mark-shapes.js';

export const MARK_NAMES = Object.keys(DRAWINGS);
export const markLabel = name => DRAWINGS[name][0];

function hash(source) {
  let value = 2166136261;
  for (const letter of source) value = Math.imul(value ^ letter.codePointAt(0), 16777619) >>> 0;
  return value;
}
/** The same site always gives the same numbers, so its mark never changes between visits. */
function picker(source) {
  let state = hash(source);
  return limit => {
    state = (state + 1831565813) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) % limit;
  };
}
const siteOf = url => { const { hostname, pathname, protocol } = new URL(url); return protocol === 'mailto:' ? 'mailto' : `${hostname.replace(/^www\./, '')} ${pathname.split('/')[1] ?? ''}`; };

/** The drawing's name, or null when the site gets a pattern. The saved name counts before the address. */
export function drawingFor({ title, url, mark }) {
  if (DRAWINGS[mark]) return mark;
  const match = words => MARK_NAMES.find(name => DRAWINGS[name][1].test(words.toLowerCase()));
  return match(title ?? '') ?? match(siteOf(url)) ?? null;
}
export function markShapes(link) {
  const name = drawingFor(link);
  if (name) return DRAWINGS[name][2];
  const site = siteOf(link.url).split(' ')[0];
  const pick = picker(site);
  return PATTERNS[pick(PATTERNS.length)](pick);
}
export const drawingShapes = name => DRAWINGS[name][2];
