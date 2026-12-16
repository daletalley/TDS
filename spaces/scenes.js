/** The colored sheet behind each space, with one large flat form so a space is known by shape as well as color. */
import { h } from '../app-kit/ui.js';
import { drawing } from './tile-views.js';

const FORMS = {
  iris: '<path d="M96 0a48 48 0 1 0 0 96V70a22 22 0 0 1 0-44Z"/>',
  coral: '<path d="M0 96a48 48 0 0 1 96 0H78a30 30 0 0 0-60 0Z"/><path d="M32 96a16 16 0 0 1 32 0Z"/>',
  leaf: '<path d="M0 0h42a54 54 0 0 1 54 54v42H54A54 54 0 0 1 0 42Z"/>',
  sky: '<path d="M19 58h11a30 30 0 1 1 57 1 19 19 0 0 1-10 37H19a19 19 0 0 1 0-38Z"/>',
  rose: '<path d="M48 12a26 26 0 0 1 36 36 26 26 0 0 1-36 36 26 26 0 0 1-36-36 26 26 0 0 1 36-36Z"/>',
  sun: '<circle cx="48" cy="48" r="48"/>',
  teal: '<path d="M0 48a24 24 0 0 1 48 0 24 24 0 0 0 48 0V0a96 96 0 0 1-96 96Z"/>',
  graphite: '<path d="M48 0 96 48 48 96 0 48Z"/>'
};

/**
 * Draws the sheets and the moment between them: the next space's color rises from the lower right as one round
 * front, and the large form drifts in with it. Both follow the space's `away`, so a finger can push them back.
 */
const SOFT = 90; // How wide a band around the front the things on top take to change color, in pixels.
export function createSky(element) {
  const sheets = new Map(); // space id → { element, drift, key }
  return {
    /** `worlds` holds every space on screen or on its way out: { id, key, page }. Sheets are kept, so a new color can fade in. */
    sync(worlds) {
      for (const [id, sheet] of sheets) if (!worlds.some(world => world.id === id)) { sheet.element.remove(); sheets.delete(id); }
      for (const { id, key, page } of worlds) {
        let sheet = sheets.get(id);
        if (!sheet) {
          const drift = h('div', { class: 'drift' });
          sheet = { drift, element: h('div', { class: 'sheet', hidden: true }, drift) };
          sheets.set(id, sheet);
          element.append(sheet.element);
        }
        sheet.element.style.background = page;
        if (sheet.key !== key) { sheet.key = key; sheet.drift.replaceChildren(drawing(FORMS[key], 'scene')); }
      }
    },
    /** Returns how much of each space's color is under a point, so anything on the page can match what it sits on. */
    draw(views, { width, height }) {
      const x = width * .8, y = height * 1.06, reach = Math.hypot(x, y) + SOFT;
      const base = Math.max(0, views.findLastIndex(view => view.away <= 0)); // The topmost sheet that fills the screen.
      const fronts = views.map(({ id, away }, index) => ({ id, away, index, radius: index > base ? (1 - away) * reach : Infinity }));
      for (const { element: sheet } of sheets.values()) if (!fronts.some(({ id, index }) => index >= base && sheets.get(id)?.element === sheet)) sheet.hidden = true;
      for (const { id, away, index, radius } of fronts) {
        if (index < base || !sheets.has(id)) continue;
        const { element: sheet, drift } = sheets.get(id);
        sheet.hidden = false;
        sheet.style.zIndex = index;
        sheet.style.clipPath = index > base ? `circle(${radius.toFixed(1)}px at ${x.toFixed(1)}px ${y.toFixed(1)}px)` : '';
        drift.style.transform = away ? `translateX(${(away * 34).toFixed(3)}%) rotate(${(away * 24).toFixed(3)}deg)` : '';
      }
      return (px, py) => {
        const distance = Math.hypot(px - x, py - y);
        return fronts.slice(base).map(({ id, radius }) => ({ id, share: Math.max(0, Math.min(1, (radius - distance) / SOFT + .5)) })).filter(({ share }) => share > 0);
      };
    }
  };
}
