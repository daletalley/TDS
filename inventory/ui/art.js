/**
 * A small flat drawing for every kind of part, picked from its name, so a shelf of parts can be read at a glance.
 * Each is drawn once and copied after that, so redrawing a list costs nothing.
 */
const INK = '#3b2f24';
const STEEL = '#cdd0d3';
const STEEL_DARK = '#959ca3';
const RUBBER = '#4d433b';
const CREAM = '#fff6e3';
const RED = '#e0583f';
const ORANGE = '#ee8b3a';
const AMBER = '#f2b33d';
const SHADOW = `<ellipse cx="32" cy="57.5" rx="19" ry="3.2" fill="${INK}" opacity=".13" stroke="none"/>`;
const shine = d => `<path d="${d}" fill="none" stroke="#fff" stroke-width="2" opacity=".55"/>`;

const jug = (body, cap, label = CREAM) => `${SHADOW}
  <path d="M17 23c0-4.4 3.1-8 7-8h4v-4h9v4h2c5 0 8.5 3.8 8.5 8.6V51c0 2.8-2.2 5-5 5H22c-2.8 0-5-2.2-5-5z" fill="${body}"/>
  <path d="M40 19.5h2.6c1.5 0 2.6 1.1 2.6 2.6v6.4H40z" fill="#fffdf8"/>
  <rect x="27.5" y="6.5" width="10" height="5.5" rx="1.6" fill="${cap}"/>
  ${shine('M21.5 25v22')}
  <rect x="21.5" y="32" width="21" height="15" rx="2" fill="${label}"/>
  <path d="M25.5 37h13M25.5 42h8" stroke-width="1.8"/>`;

const DRAWINGS = {
  pads: `<ellipse cx="32" cy="55" rx="21" ry="3" fill="${INK}" opacity=".13" stroke="none"/>
    <path d="M10 28c7.5-7 36.5-7 44 0l-2 16c-8.5-5-31.5-5-40 0z" fill="${STEEL_DARK}"/>
    <path d="M10 19c7.5-7 36.5-7 44 0l-2 16c-8.5-5-31.5-5-40 0z" fill="${STEEL}"/>
    <path d="M15 22.5c6.5-5 27.5-5 34 0l-1.6 10.5c-7.5-3.6-23.3-3.6-30.8 0z" fill="${RUBBER}"/>
    <path d="M32 18.6V31" stroke="#8a7d70" stroke-width="1.6"/>
    <circle cx="12.6" cy="31" r="1.5" fill="${INK}" stroke="none"/><circle cx="51.4" cy="31" r="1.5" fill="${INK}" stroke="none"/>
    ${shine('M15 15.8c7-3.4 27-3.4 34 0')}`,
  rotor: `${SHADOW}
    <circle cx="32" cy="31" r="23" fill="${STEEL}"/>
    <g fill="${INK}" stroke="none" opacity=".55"><circle cx="32" cy="13.5" r="1.3"/><circle cx="44.4" cy="18.6" r="1.3"/><circle cx="49.5" cy="31" r="1.3"/><circle cx="44.4" cy="43.4" r="1.3"/><circle cx="32" cy="48.5" r="1.3"/><circle cx="19.6" cy="43.4" r="1.3"/><circle cx="14.5" cy="31" r="1.3"/><circle cx="19.6" cy="18.6" r="1.3"/></g>
    <circle cx="32" cy="31" r="11.5" fill="${STEEL_DARK}"/>
    <g fill="${INK}" stroke="none"><circle cx="32" cy="24.2" r="1.8"/><circle cx="38.5" cy="28.9" r="1.8"/><circle cx="36" cy="36.5" r="1.8"/><circle cx="28" cy="36.5" r="1.8"/><circle cx="25.5" cy="28.9" r="1.8"/></g>
    <circle cx="32" cy="31" r="3.4" fill="#fffdf8"/>
    ${shine('M13.5 25a19.5 19.5 0 0 1 12-11.6')}`,
  can: `${SHADOW}
    <rect x="20.5" y="17" width="23" height="39" rx="4" fill="${RED}"/>
    ${shine('M24.5 20.5v31')}
    <path d="M22.5 17.5c0-4.2 4.3-6.5 9.5-6.5s9.5 2.3 9.5 6.5z" fill="${STEEL}"/>
    <rect x="28.5" y="5" width="7" height="6" rx="1.5" fill="#fffdf8"/><path d="M35.5 7.5H40"/>
    <rect x="20.5" y="27" width="23" height="15" fill="${CREAM}"/>
    <path d="M25 32h14M25 37h9" stroke-width="1.8"/>`,
  oilFilter: `${SHADOW}
    <rect x="16" y="18" width="32" height="38" rx="5" fill="${ORANGE}"/>
    ${shine('M21 22v29')}
    <rect x="17.5" y="11.5" width="29" height="7.5" rx="2.5" fill="${STEEL_DARK}"/>
    <path d="M22 11.5v7.5M27 11.5v7.5M32 11.5v7.5M37 11.5v7.5M42 11.5v7.5" stroke-width="1.4"/>
    <rect x="16" y="28" width="32" height="15" fill="${CREAM}"/>
    <path d="M21 33h18M21 38h11" stroke-width="1.8"/>`,
  airFilter: `<ellipse cx="32" cy="52" rx="22" ry="3.2" fill="${INK}" opacity=".13" stroke="none"/>
    <path d="M7 27v8l25 13.5L57 35v-8L32 40.5z" fill="#b8432d"/>
    <path d="M7 27l25-12 25 12-25 13.5z" fill="${RED}"/>
    <path d="M14 27L32 18.5 50 27 32 36z" fill="#fff0c8"/>
    <path d="M17.6 25.3l18 8.9M21.2 23.6l18 8.9M24.8 21.9l18 8.9M28.4 20.2l18 8.9" stroke="#d9a24c" stroke-width="1.5"/>`,
  oil: jug(AMBER, RUBBER),
  washer: jug('#7cbbea', '#fffdf8'),
  coolant: jug('#62b878', '#fffdf8'),
  fluid: jug(RED, RUBBER),
  headlight: `${SHADOW}
    <g stroke="${AMBER}" stroke-width="2.4"><path d="M32 2.5v3.5M15 9l2.6 2.6M49 9l-2.6 2.6M9 22h3.6M55 22h-3.6"/></g>
    <path d="M24.5 32c-4-3.2-6.5-8-6.5-12.5a14 14 0 0 1 28 0c0 4.5-2.5 9.3-6.5 12.5z" fill="#fff0ad"/>
    ${shine('M22.5 17a10 10 0 0 1 6-6.5')}
    <path d="M28 28v-6l2-2 2 2 2-2 2 2v6" stroke-width="1.6"/>
    <rect x="24" y="31" width="16" height="7.5" rx="1.5" fill="${STEEL}"/>
    <rect x="18.5" y="38.5" width="27" height="5" rx="1.6" fill="${STEEL_DARK}"/>
    <path d="M26 43.5h12V50c0 2.2-1.8 4-4 4h-4c-2.2 0-4-1.8-4-4z" fill="${RUBBER}"/>`,
  smallBulb: `${SHADOW}
    <path d="M25.5 34.5c-3.4-2.4-5.5-6.3-5.5-10.5a12 12 0 0 1 24 0c0 4.2-2.1 8.1-5.5 10.5z" fill="#f5a593"/>
    ${shine('M24.5 22.5a8 8 0 0 1 4.5-5.5')}
    <path d="M29 32v-5.5h6V32" stroke-width="1.6"/>
    <rect x="25" y="34.5" width="14" height="15" rx="2" fill="#e3b45c"/>
    <path d="M25 39.5h14M25 44.5h14" stroke-width="1.5"/>
    <circle cx="24" cy="41.5" r="1.6" fill="${INK}" stroke="none"/><circle cx="40" cy="41.5" r="1.6" fill="${INK}" stroke="none"/>
    <path d="M29 49.5h6v3.5c0 1-1 2-2 2h-2c-1 0-2-1-2-2z" fill="${RUBBER}"/>`,
  wiper: `<ellipse cx="33" cy="56" rx="22" ry="3" fill="${INK}" opacity=".13" stroke="none"/>
    <path d="M7.5 50.5C22 44 38 30 54 10.5l3.4 2.8C42 33 26 47 10 54.5z" fill="${RUBBER}"/>
    <path d="M10 54.5C26 47 42 33 57.4 13.3" stroke="#241c14" stroke-width="1.2"/>
    ${shine('M13 49c11-5.5 23-15 35-28.5')}
    <rect x="27.5" y="26.5" width="11" height="7.5" rx="2" fill="${STEEL}" transform="rotate(-39 33 30.2)"/>`,
  battery: `${SHADOW}
    <rect x="15" y="11" width="7.5" height="7" rx="1.2" fill="${RED}"/><rect x="41.5" y="11" width="7.5" height="7" rx="1.2" fill="${STEEL}"/>
    <rect x="9.5" y="21" width="45" height="35" rx="3.5" fill="${RUBBER}"/>
    <rect x="7.5" y="17" width="49" height="8.5" rx="2.5" fill="#6a6058"/>
    <rect x="15" y="32" width="34" height="14" rx="2" fill="${AMBER}"/>
    <path d="M20 39h5.5M22.75 36.25v5.5M38.5 39H44" stroke-width="2"/>`,
  towel: `${SHADOW}
    <path d="M18 15v35c0 3.6 6.3 6.5 14 6.5S46 53.6 46 50V15" fill="${RED}"/>
    <path d="M18 27c3.2 2.6 24.8 2.6 28 0M18 39c3.2 2.6 24.8 2.6 28 0" stroke="#fff" stroke-dasharray="2.2 2.6" opacity=".75"/>
    <ellipse cx="32" cy="15" rx="14" ry="6" fill="#f2907a"/>
    <ellipse cx="32" cy="15" rx="7.5" ry="3.2" fill="none" stroke="#c94a34" stroke-width="1.4"/>
    <ellipse cx="32" cy="15" rx="4" ry="1.8" fill="#d8a56a"/>`,
  glove: `${SHADOW}
    <path d="M23 56V43l-7.5-7.5a3.2 3.2 0 0 1 4.5-4.5l6 5V16a3 3 0 0 1 6 0v11V12.5a3 3 0 0 1 6 0V27V15.5a3 3 0 0 1 6 0V29v-8a2.5 2.5 0 0 1 5 0v22c0 4.5-2.5 7-6 8v5z" fill="#7189e2"/>
    ${shine('M28.5 18v14')}
    <path d="M23 50.5h20" stroke-width="1.6"/>`,
  box: `${SHADOW}
    <path d="M11 24.5l21 9.5v22l-21-9.5z" fill="#d9a66b"/>
    <path d="M53 24.5L32 34v22l21-9.5z" fill="#c38d54"/>
    <path d="M11 24.5L32 15l21 9.5L32 34z" fill="#ebc48f"/>
    <path d="M21.5 19.8l21 9.5" stroke="#f8e7c6" stroke-width="4" opacity=".9"/>
    <path d="M15 37l12 5.4v6.2L15 43.2z" fill="${CREAM}" stroke-width="1.4"/>`,
  plug: `${SHADOW}
    <rect x="29" y="4.5" width="6" height="6" rx="1" fill="${STEEL_DARK}"/>
    <path d="M27 10.5h10l-.6 18H27.6z" fill="#fffdf8"/>
    <path d="M27.4 15.5h9.2M27.4 20.5h9.2" stroke-width="1.4"/>
    <path d="M22.5 28.5h19l-1.5 8.5H24z" fill="${STEEL}"/>
    <rect x="26" y="37" width="12" height="13" fill="${STEEL_DARK}"/>
    <path d="M26 41l12-2M26 45l12-2M26 49l12-2" stroke-width="1.3"/>
    <path d="M31 50v4.5h5" stroke-width="2"/>`,
  bolt: `${SHADOW}
    <rect x="12.5" y="10" width="16" height="10" rx="1.8" fill="${STEEL_DARK}"/>
    <rect x="17" y="20" width="7" height="34" fill="${STEEL}"/>
    <path d="M17 27l7-2M17 32l7-2M17 37l7-2M17 42l7-2M17 47l7-2" stroke-width="1.3"/>
    <path d="M37 29.5l7-4 7 4v8l-7 4-7-4z" fill="${STEEL}"/>
    <circle cx="44" cy="33.5" r="3" fill="#fffdf8"/>`,
  bottle: `${SHADOW}
    <path d="M30 12V8h10v3.5" stroke-width="2"/>
    <rect x="28" y="12" width="8" height="8" rx="1" fill="#fffdf8"/>
    <path d="M21.5 25.5c0-3 2.4-5.5 5.5-5.5h10c3.1 0 5.5 2.5 5.5 5.5v27.5c0 1.7-1.3 3-3 3h-15c-1.7 0-3-1.3-3-3z" fill="#e58fb1"/>
    ${shine('M25.5 26v24')}
    <rect x="21.5" y="31" width="21" height="14" fill="${CREAM}"/>
    <path d="M26 36h12M26 40.5h7" stroke-width="1.8"/>`,
  tape: `<ellipse cx="32" cy="52" rx="21" ry="3.5" fill="${INK}" opacity=".13" stroke="none"/>
    <path d="M10 28v12c0 6.6 9.8 12 22 12s22-5.4 22-12V28" fill="#d99a2b"/>
    <ellipse cx="32" cy="28" rx="22" ry="12" fill="${AMBER}"/>
    <ellipse cx="32" cy="28" rx="11" ry="5.8" fill="#fffdf8"/>
    <path d="M54 36l5 9" stroke-width="2"/>`,
  paint: `${SHADOW}
    <path d="M15 19v32c0 3 7.6 5.5 17 5.5S49 54 49 51V19" fill="#4f7be0"/>
    <path d="M15 31c0 3 7.6 5.5 17 5.5S49 34 49 31" stroke-width="1.6"/>
    <ellipse cx="32" cy="19" rx="17" ry="5.5" fill="${STEEL}"/>
    <rect x="21" y="38" width="22" height="11" rx="2" fill="${CREAM}"/>
    <path d="M24 9.5c4-3 12-3 16 0" stroke-width="2"/>`
};

/** First match wins, so the more particular names come first. */
const KINDS = [
  [/wash(er)? ?fluid|windshield|windscreen/i, 'washer'],
  [/coolant|antifreeze/i, 'coolant'],
  [/air ?filter|cabin filter/i, 'airFilter'],
  [/filter|oil ?filter/i, 'oilFilter'],
  [/pad(?!lock)|shoe/i, 'pads'],
  [/rotor|disc(?!ount)|drum/i, 'rotor'],
  [/clean|spray|aerosol|lube|degreas|penetrat|wd-?40|carb/i, 'can'],
  [/oil|lubricant/i, 'oil'],
  [/tail|brake light|turn signal|signal bulb|indicator/i, 'smallBulb'],
  [/bulb|headl|lamp|light|led\b|flashl/i, 'headlight'],
  [/wiper|blade/i, 'wiper'],
  [/batter/i, 'battery'],
  [/towel|rag|wipe|paper/i, 'towel'],
  [/glove/i, 'glove'],
  [/spark|plug|ignit/i, 'plug'],
  [/bolt|screw|nut|washer|clamp|zip tie|fastener|rivet|nail|anchor|clip/i, 'bolt'],
  [/fluid|transmission|atf|brake fluid|steering|diesel|def\b|grease/i, 'fluid'],
  [/shampoo|conditioner|dye|colou?r|developer|lotion|soap|gel|polish|bottle|serum|sanitiz|spray bottle/i, 'bottle'],
  [/tape/i, 'tape'],
  [/paint|primer|stain(?!less)|caulk|sealant|varnish/i, 'paint']
];

// Each word is matched from its start, so a hose clamp is not a lamp and a coil is not oil.
const STARTS = KINDS.map(([pattern, kind]) => [new RegExp(`(?:^|[^a-z])(?:${pattern.source})`, 'i'), kind]);
export const kindOf = name => STARTS.find(([pattern]) => pattern.test(name))?.[1] ?? 'box';

const drawn = new Map();
/** The drawing for a part's name, as a fresh copy. */
export function partArt(name = '') {
  const kind = kindOf(name);
  if (!drawn.has(kind)) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 64 64');
    svg.setAttribute('class', `art art-${kind}`);
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    svg.innerHTML = `<g fill="none" stroke="${INK}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${DRAWINGS[kind]}</g>`;
    drawn.set(kind, svg);
  }
  return drawn.get(kind).cloneNode(true);
}

/** An empty parts bin, for screens with nothing on them yet. */
export function emptyArt() {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 160 120');
  svg.setAttribute('class', 'empty-art');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  svg.innerHTML = `<g fill="none" stroke="${INK}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
    <ellipse cx="80" cy="108" rx="54" ry="6" fill="${INK}" opacity=".1" stroke="none"/>
    <path d="M30 36h100l-8 68H38z" fill="#e9dfcd"/>
    <path d="M38 40h84l-2 18H40z" fill="#d9ccb5" stroke="none"/>
    <path d="M24 56h112l-10 50H34z" fill="#2a44c9"/>
    <path d="M30 62h100" stroke="#5b70dc" stroke-width="3" opacity=".9"/>
    <rect x="62" y="74" width="36" height="16" rx="3" fill="#fffdf8"/>
    <path d="M69 82h22" stroke-width="2" opacity=".35"/>
    <g fill="${AMBER}" stroke="none">
      <path d="M126 14l2.6 6.4 6.4 2.6-6.4 2.6-2.6 6.4-2.6-6.4-6.4-2.6 6.4-2.6z"/>
      <path d="M40 10l1.8 4.2 4.2 1.8-4.2 1.8-1.8 4.2-1.8-4.2-4.2-1.8 4.2-1.8z"/>
      <circle cx="108" cy="24" r="2.4"/><circle cx="56" cy="24" r="1.8"/>
    </g></g>`;
  return svg;
}
