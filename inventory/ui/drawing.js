/** A barcode as an SVG. */
import { encodeCode128 } from '../rules/barcode.js';

function svg(tag, props, ...children) {
  const element = document.createElementNS('http://www.w3.org/2000/svg', tag);
  Object.entries(props).forEach(([name, value]) => element.setAttribute(name, value));
  element.append(...children);
  return element;
}

export function drawBarcode(text) {
  const widths = encodeCode128(text);
  const total = widths.reduce((sum, width) => sum + width, 0) + 20;
  let x = 10;
  let d = '';
  widths.forEach((width, index) => {
    if (index % 2 === 0) d += `M${x} 0h${width}v10h-${width}z`;
    x += width;
  });
  return svg('svg', { class: 'barcode', viewBox: `0 0 ${total} 10`, preserveAspectRatio: 'none', role: 'img', 'aria-label': `Barcode for ${text}`, 'shape-rendering': 'crispEdges' }, svg('path', { d }));
}
