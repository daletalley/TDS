/** Writes an Excel workbook: text stays text, so no formula can run and no leading zero is lost. Dates and money stay numbers. */
import { zip } from './zip.js';
import { dateToSerial, showStored } from './formats.js';
import { styleCode } from './dates.js';
import { readAmounts } from './amounts.js';
import { keepsNumber, mayHoldAmounts, settle } from './rules.js';
import { couldRun } from './write.js';

const MAX_TEXT = 32767;
const MAX_ROWS = 1048576;
const NAMESPACE = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const RELATIONS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';

const escape = text => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const inText = text => escape(text.replace(/\r\n?/g, '\n').replace(/_(?=x[0-9a-f]{4}_)/gi, '_x005F_').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, char => `_x${char.charCodeAt(0).toString(16).padStart(4, '0').toUpperCase()}_`));
const letters = index => (index >= 26 ? letters(Math.floor(index / 26) - 1) : '') + String.fromCharCode(65 + (index % 26));

/** The cleaned rows, each cell either { text } or { number, code }. */
export function typedRows({ list, result }) {
  const { source } = list;
  // In an Excel file, a number kept as text was somebody's choice. In a CSV or a paste, everything is text.
  const amounts = source.columns.map((name, column) => (!source.sheet && result.rules[column].type === 'text' && mayHoldAmounts(name) ? readAmounts(result.rows.map(row => row.cells[column])) : null));
  return result.rows.map(row => row.cells.map((value, column) => {
    const key = `${row.index}:${column}`;
    // A value taken from another row when two were combined keeps that row's number.
    const from = list.combined.get(key) ?? row.index;
    const stored = source.stored.get(`${from}:${column}`);
    const rule = result.rules[column];
    if (stored && value === source.rows[from][column] && (stored.date || keepsNumber(source.columns[column], rule, stored, value))) return { number: stored.raw, code: stored.code };
    if (rule.type === 'date' && value) {
      const { date } = settle(value, rule);
      const cell = date >= '1900-03-01' && { number: String(dateToSerial(date)), code: styleCode(value, rule.order) };
      if (cell && showStored(cell.number, cell.code) === value) return cell;
    }
    return amounts[column]?.get(value) ?? { text: value };
  }));
}

/**
 * @param columns  the column names
 * @param rows     rows of { text } or { number, code }
 * @returns the .xlsx file as bytes
 */
export async function writeWorkbook(columns, rows, sheetName = 'Clean list') {
  if (rows.length >= MAX_ROWS) throw new Error('Excel can’t hold this many rows. Use “Download as CSV”.');
  const codes = [];
  // Styles 0 to 4: plain, the header, text, text that starts like a formula, and text on several lines.
  const numberStyle = code => { const at = codes.indexOf(code); return 5 + (at < 0 ? codes.push(code) - 1 : at); };
  const widths = columns.map(name => name.length + 2);
  const textCell = (reference, text, style) => {
    if (text.length > MAX_TEXT) throw new Error(`Cell ${reference} is too long for Excel. Use “Download as CSV”.`);
    return `<c r="${reference}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${inText(text)}</t></is></c>`;
  };
  const body = rows.map((row, index) => `<row r="${index + 2}">${row.map(({ text, number, code }, column) => {
    const reference = `${letters(column)}${index + 2}`;
    if (number !== undefined) { widths[column] = Math.max(widths[column], 12); return `<c r="${reference}" s="${numberStyle(code)}"><v>${escape(number)}</v></c>`; }
    if (!text) return '';
    widths[column] = Math.max(widths[column], ...text.split('\n', 20).map(line => line.length + 2));
    return textCell(reference, text, couldRun(text) ? 3 : text.includes('\n') ? 4 : 2);
  }).join('')}</row>`);
  const range = `A1:${letters(columns.length - 1)}${rows.length + 1}`;
  const sheet = `${XML}<worksheet xmlns="${NAMESPACE}"><dimension ref="${range}"/><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A2" sqref="A2"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/><cols>${widths.map((width, index) => `<col min="${index + 1}" max="${index + 1}" width="${Math.min(50, Math.max(9, width))}" customWidth="1"/>`).join('')}</cols><sheetData><row r="1">${columns.map((name, column) => textCell(`${letters(column)}1`, name, 1)).join('')}</row>${body.join('')}</sheetData><ignoredErrors><ignoredError sqref="${range}" numberStoredAsText="1"/></ignoredErrors></worksheet>`;
  const styles = `${XML}<styleSheet xmlns="${NAMESPACE}">${codes.length ? `<numFmts count="${codes.length}">${codes.map((code, index) => `<numFmt numFmtId="${164 + index}" formatCode="${escape(code)}"/>`).join('')}</numFmts>` : ''}<fonts count="2"><font><sz val="11"/><name val="Calibri"/><family val="2"/></font><font><b/><sz val="11"/><name val="Calibri"/><family val="2"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${5 + codes.length}"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="49" fontId="1" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"/><xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" quotePrefix="1" applyNumberFormat="1"/><xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>${codes.map((_, index) => `<xf numFmtId="${164 + index}" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>`).join('')}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
  return zip({
    '[Content_Types].xml': `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`,
    '_rels/.rels': `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${RELATIONS}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `${XML}<workbook xmlns="${NAMESPACE}" xmlns:r="${RELATIONS}"><sheets><sheet name="${escape(sheetName)}" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${RELATIONS}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${RELATIONS}/styles" Target="styles.xml"/></Relationships>`,
    'xl/worksheets/sheet1.xml': sheet,
    'xl/styles.xml': styles
  });
}
export const WORKBOOK_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
