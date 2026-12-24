/** The list cleaner's own small pictures: one stroke weight, one corner, drawn on a 24px square. Always decoration, never the only label. */
const GLYPHS = {
  back: '<path d="M15 5.5 8.5 12l6.5 6.5"/>',
  next: '<path d="M5 12h13m-5-5.5L18.5 12 13 17.5"/>',
  table: '<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><path d="M3.5 9.5h17M9.5 9.5v10"/>',
  lock: '<rect x="5" y="10.5" width="14" height="9.5" rx="2.5"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/>',
  paste: '<rect x="5.5" y="4.5" width="13" height="16" rx="2.5"/><path d="M9.5 4.5V3.8c0-.7.6-1.3 1.3-1.3h2.4c.7 0 1.3.6 1.3 1.3v.7M9 11h6M9 15h4"/>',
  sample: '<path d="M12 3.5 13.9 9l5.6.4-4.3 3.6 1.4 5.5L12 15.4l-4.6 3.1 1.4-5.5-4.3-3.6L10.1 9 12 3.5Z"/>',
  file: '<path d="M6.5 3.5h7l5 5v10a2 2 0 0 1-2 2h-10a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2Z"/><path d="M13.5 3.5v5h5M12 17.5v-6m0 0-2.5 2.5m2.5-2.5 2.5 2.5"/>',
  info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5M12 7.8v.1"/>',
  question: '<circle cx="12" cy="12" r="8.5"/><path d="M9.6 9.5a2.5 2.5 0 1 1 3.4 2.3c-.6.3-1 .8-1 1.5v.4M12 16.6v.1"/>',
  undo: '<path d="M9 13.5 4.5 9 9 4.5"/><path d="M4.5 9h9.5a5.5 5.5 0 0 1 0 11H10"/>',
  restart: '<path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3M4.5 4.5v4h4"/>',
  log: '<path d="M8 6.5h11M8 12h11M8 17.5h11M4.5 6.5h.1M4.5 12h.1M4.5 17.5h.1"/>',
  check: '<path d="m5.5 12.5 4 4 9-9.5"/>',
  // One for each kind of fix.
  spaces: '<path d="M4 9v3.5h16V9"/><path d="m8 16.5-2.5 2 2.5 2M16 16.5l2.5 2-2.5 2"/>',
  names: '<path d="m3.5 17.5 4-11 4 11M5 13.5h5M14.5 11.5c.6-.9 1.6-1.3 2.7-1.3 1.7 0 2.8 1 2.8 2.7v4.6M20 14.2c-3.6 0-5.7.6-5.7 2 0 1 .8 1.5 2 1.5 1.9 0 3.7-1.2 3.7-3.5"/>',
  emails: '<circle cx="12" cy="12" r="3.5"/><path d="M15.5 12v1.3a2.6 2.6 0 0 0 5 0V12a8.5 8.5 0 1 0-3.4 6.8"/>',
  phones: '<path d="M7.6 3.8 9.7 8a1.4 1.4 0 0 1-.3 1.6L8 11c1 2.2 2.8 4 5 5l1.4-1.4a1.4 1.4 0 0 1 1.6-.3l4.2 2.1c.5.3.8.9.6 1.4l-.6 1.7c-.3.9-1.2 1.5-2.2 1.4C10.5 20.2 3.8 13.5 3.1 6c-.1-1 .5-1.9 1.4-2.2l1.7-.6c.5-.2 1.1.1 1.4.6Z"/>',
  dates: '<rect x="4" y="5.5" width="16" height="14.5" rx="2.5"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4M8 14h2M14 14h2"/>',
  states: '<path d="M12 20.5s6.5-5.6 6.5-11a6.5 6.5 0 0 0-13 0c0 5.4 6.5 11 6.5 11Z"/><circle cx="12" cy="9.5" r="2.3"/>',
  duplicates: '<rect x="8.5" y="8.5" width="11" height="11" rx="2.5"/><path d="M15.5 8.5V6.5a2 2 0 0 0-2-2h-7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2"/>'
};

export function glyph(name, className = '') {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', `glyph ${className}`.trim());
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  svg.innerHTML = GLYPHS[name] ?? '';
  return svg;
}

/** Put a picture at the start of a button made by the kit, in place of its own icon. */
export function withGlyph(button, name) {
  button.querySelector(':scope > .icon')?.remove();
  button.prepend(glyph(name));
  return button;
}
