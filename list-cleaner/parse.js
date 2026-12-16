/** Splits delimited text into rows, keeping track of where each one came from and of quotes that don't add up. */

/**
 * A quote that never closes would swallow the rest of the file, so it is read as an ordinary character instead.
 * @returns { rows: [{ number, cells }], badQuotes: [{ line, row, column }] } with blank rows left out but still counted
 */
export function parseRows(text, delimiter) {
  const rows = [];
  const badQuotes = [];
  let cells = [];
  let cell = '';
  let number = 1;
  let line = 1;
  let plainQuote = -1;
  const endRow = () => {
    cells.push(cell);
    if (cells.some(value => value.trim())) rows.push({ number, cells });
    number += 1;
    cells = [];
    cell = '';
  };
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (char === '"' && i !== plainQuote && !cell.trim()) {
      const quoted = readQuoted(text, i + 1, delimiter);
      if (quoted) {
        cell = quoted.value;
        line += quoted.lines;
        i = quoted.end;
      } else {
        badQuotes.push({ line, row: rows.length, column: cells.length });
        plainQuote = i;
        i -= 1;
      }
    } else if (char === delimiter) { cells.push(cell); cell = ''; }
    else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[i + 1] === '\n') i += 1;
      line += 1;
      endRow();
    } else cell += char;
  }
  if (cell || cells.length) endRow();
  return { rows, badQuotes };
}

/** Reads from just after an opening quote. Returns null unless it closes right before a delimiter or a line end. */
function readQuoted(text, start, delimiter) {
  let value = '';
  let from = start;
  for (;;) {
    const quote = text.indexOf('"', from);
    if (quote < 0) return null;
    value += text.slice(from, quote);
    if (text[quote + 1] === '"') { value += '"'; from = quote + 2; continue; }
    let end = quote;
    while (text[end + 1] === ' ' && delimiter !== ' ') end += 1;
    const next = text[end + 1];
    if (next !== undefined && next !== delimiter && next !== '\n' && next !== '\r') return null;
    return { value, end, lines: value.split('\n').length - 1 };
  }
}
