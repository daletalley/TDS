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
 * Draws the sheets and the moment between two of them: the next space's color rises from the lower right as
 * one round front. Its radius follows the world's position, so a finger can push it forward and back.
 */
export function createSky(element) {
  let sheets = [];
  let drawn = '';
  return {
    sync(palette, keys) {
      const wanted = JSON.stringify([keys, palette.map(colors => colors.page)]);
      if (wanted === drawn) return;
      drawn = wanted;
      sheets = palette.map((colors, index) => h('div', { class: 'sheet', style: { background: colors.page } }, drawing(FORMS[keys[index]], 'scene')));
      element.replaceChildren(...sheets);
    },
    /** Returns the round front, so anything on the page can tell which color it is sitting on. */
    draw(from, to, share, { width, height }) {
      const x = width * .8, y = height * 1.06;
      const radius = to === from ? 0 : share * Math.hypot(x, y);
      sheets.forEach((sheet, index) => {
        const rising = index === to && to !== from;
        sheet.hidden = index !== from && !(rising && share > 0);
        sheet.style.clipPath = rising ? `circle(${radius.toFixed(1)}px at ${x.toFixed(1)}px ${y.toFixed(1)}px)` : '';
      });
      return (px, py) => Math.hypot(px - x, py - y) < radius;
    }
  };
}
