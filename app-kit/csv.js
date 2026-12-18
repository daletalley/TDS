/**
 * Read delimited text into rows of strings. Handles quotes, escaped quotes, CRLF and a BOM. Blank rows are left out,
 * so each row carries `line`, the line of the file it starts on (not enumerable, so it is not a cell).
 */
export function parseDelimited(text, delimiter = ',') {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  let line = 1;
  let start = 1;
  const source = text.replace(/^\uFEFF/, '');
  const endRow = () => {
    row.push(cell);
    if (row.some(value => value.trim())) rows.push(Object.defineProperty(row, 'line', { value: start }));
    row = [];
    cell = '';
    start = line;
  };
  for (let i = 0; i < source.length; i += 1) {
    const char = source[i];
    const breaks = char === '\n' || char === '\r';
    if (breaks) {
      if (char === '\r' && source[i + 1] === '\n') i += 1;
      line += 1;
    }
    if (quoted) {
      if (breaks) cell += char === '\r' && source[i] === '\n' ? '\r\n' : char;
      else if (char !== '"') cell += char;
      else if (source[i + 1] === '"') { cell += '"'; i += 1; }
      else quoted = false;
    } else if (char === '"' && !cell.trim()) { quoted = true; cell = ''; }
    else if (char === delimiter) { row.push(cell); cell = ''; }
    else if (breaks) endRow();
    else cell += char;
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
