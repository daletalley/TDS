/** Read delimited text into rows of strings. Handles quotes, escaped quotes, CRLF and a BOM. */
export function parseDelimited(text, delimiter = ',') {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  const source = text.replace(/^﻿/, '');
  const endRow = () => {
    row.push(cell);
    if (row.some(value => value.trim())) rows.push(row);
    row = [];
    cell = '';
  };
  for (let i = 0; i < source.length; i += 1) {
    const char = source[i];
    if (quoted) {
      if (char !== '"') cell += char;
      else if (source[i + 1] === '"') { cell += '"'; i += 1; }
      else quoted = false;
    } else if (char === '"' && !cell.trim()) { quoted = true; cell = ''; }
    else if (char === delimiter) { row.push(cell); cell = ''; }
    else if (char === '\n' || char === '\r') {
      if (char === '\r' && source[i + 1] === '\n') i += 1;
      endRow();
    } else cell += char;
  }
  endRow();
  return rows;
}

// Spreadsheets run cells that start like a formula. Plain numbers and phone numbers are left alone.
const looksLikeFormula = text => /^[=@\t\r]/.test(text) || (/^[+-]/.test(text) && !/^[+-][\d\s().,-]+$/.test(text));

/** Undo toCsv's guard, so a file this app wrote reads back as the same values. */
export const unguard = text => typeof text === 'string' && text.startsWith("'") && looksLikeFormula(text.slice(1)) ? text.slice(1) : text;

export function toCsv(rows, delimiter = ',') {
  return rows.map(row => row.map(value => {
    let text = String(value ?? '');
    if (looksLikeFormula(text)) text = `'${text}`;
    return text.includes(delimiter) || /["\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  }).join(delimiter)).join('\r\n');
}
