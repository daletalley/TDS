/** Where tiles sit on the board. Pure: sizes in, cells out. */
const SPANS = { small: [1, 1], wide: [2, 1], tall: [1, 2], large: [2, 2] };
/** A size is a name, or a [width, height] pair for tiles that grow. */
const spanOf = (size, columns) => { const [w, h] = SPANS[size] ?? size; return [Math.min(w, columns), h]; };
export const sizeFromSpan = (width, height) => Object.keys(SPANS).find(size => SPANS[size][0] === width && SPANS[size][1] === height);

/** Place each tile, in order, in the first gap it fits. Returns cells in the same order, and how many rows they need. */
export function pack(sizes, columns) {
  const taken = new Set();
  const free = (x, y, w, h) => { for (let dy = 0; dy < h; dy += 1) for (let dx = 0; dx < w; dx += 1) if (taken.has((y + dy) * columns + x + dx)) return false; return true; };
  let rows = 0;
  const cells = sizes.map(size => {
    const [w, h] = spanOf(size, columns);
    for (let at = 0; ; at += 1) {
      const x = at % columns, y = Math.floor(at / columns);
      if (x + w > columns || !free(x, y, w, h)) continue;
      for (let dy = 0; dy < h; dy += 1) for (let dx = 0; dx < w; dx += 1) taken.add((y + dy) * columns + x + dx);
      rows = Math.max(rows, y + h);
      return { x, y, w, h };
    }
  });
  return { cells, rows };
}

/** For a tile being carried: the cell it would land in at every possible position in the order. */
export const landings = (sizes, size, columns) => Array.from({ length: sizes.length + 1 }, (_, index) => pack(sizes.toSpliced(index, 0, size), columns).cells[index]);

/** The position whose landing cell is nearest to a point given in cells. Ties keep the current position. */
export function nearestSlot(cells, point, current) {
  const distance = cell => (cell.x - point.x) ** 2 + (cell.y - point.y) ** 2;
  return cells.reduce((best, cell, index) => {
    const gap = distance(cell) - distance(cells[best]);
    return gap < -.01 || (Math.abs(gap) <= .01 && index === current) ? index : best;
  }, 0);
}

export function columnsFor(width) {
  if (width < 600) return width < 320 ? 2 : 3;
  return Math.min(6, Math.floor((width + 16) / 176));
}
/** A short screen, like a phone on its side, takes smaller cells so a whole row of tiles fits under the names. */
export const columnsForScreen = (width, height) => (height < 500 && width >= 600 ? Math.min(6, Math.floor((width + 12) / 140)) : columnsFor(width));
