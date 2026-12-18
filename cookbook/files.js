/**
 * Any file a recipe is likely to be kept in, turned into a recipe for the form: a picture or screenshot, a PDF (printed
 * web page or a scan), Word (.docx, and old .doc when its words can be found), OpenDocument, RTF, a saved web page,
 * a saved email (.eml), plain text, and exports from Paprika and Recipe Keeper.
 * Everything is read on this device. Only the PDF reader and the photo reader are downloaded, the first time.
 * The parts that need no browser (zip, Word, RTF) work in Node too, so they are tested there.
 */
import { readRecipe } from './importer.js';
import { fromEml } from './email.js';
import { readPhotos, unwrap } from './photo.js';
import { fromPage, Unreadable } from './online.js';

const PDF = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/legacy/build/pdf.min.mjs';
const PDF_WORKER = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/legacy/build/pdf.worker.min.mjs';
/**
 * Every kind the picker should offer. iOS greys out anything an accept list leaves out, so this is generous; leaving
 * accept off altogether also works on iOS and offers Photo Library, Take Photo and Choose File.
 */
export const ACCEPT = 'image/*,.heic,.heif,.pdf,application/pdf,.txt,.text,text/plain,.rtf,.docx,.doc,.odt,.pages,.htm,.html,text/html,.webarchive,.eml,.emlx,message/rfc822,.paprikarecipe,.paprikarecipes,.zip,.json';

/** Why a file gave no recipe: 'kind' (a kind we can't open), 'empty' (no recipe in it), or 'offline' (the reader can't be fetched). */
const failure = (reason, message) => new Unreadable(message, reason);

const kindOf = file => (String(file.name ?? '').match(/\.([a-z0-9]+)$/i)?.[1] ?? '').toLowerCase();
export const isPicture = file => /^image\//.test(file.type ?? '') || /^(?:heic|heif|png|jpe?g|webp|gif|bmp|tiff?)$/.test(kindOf(file));
const utf8 = bytes => new TextDecoder().decode(bytes);
const nameOf = file => String(file.name ?? '').replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim();
const inflate = async (bytes, format) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream(format))).arrayBuffer());
const entity = text => text.replace(/&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (all, name) => ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" })[name.toLowerCase()] ?? String.fromCodePoint(name[1].toLowerCase() === 'x' ? parseInt(name.slice(2), 16) : Number(name.slice(1))));

/** A .zip, .docx, .odt, .pages, .paprikarecipes or Recipe Keeper export: name -> bytes, using the browser's own inflate. */
export async function unzip(buffer) {
  const view = new DataView(buffer);
  let end = buffer.byteLength - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw failure('kind', 'Not a zip');
  const files = new Map();
  for (let at = view.getUint32(end + 16, true), count = view.getUint16(end + 10, true); count-- > 0;) {
    if (view.getUint32(at, true) !== 0x02014b50) break;
    const method = view.getUint16(at + 10, true);
    const size = view.getUint32(at + 20, true);
    const nameLength = view.getUint16(at + 28, true);
    const extra = view.getUint16(at + 30, true);
    const comment = view.getUint16(at + 32, true);
    const local = view.getUint32(at + 42, true);
    const name = utf8(new Uint8Array(buffer, at + 46, nameLength));
    const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    const raw = new Uint8Array(buffer, start, size);
    if (!name.endsWith('/') && !name.startsWith('__MACOSX/')) files.set(name, method === 8 ? await inflate(raw, 'deflate-raw') : raw.slice());
    at += 46 + nameLength + extra + comment;
  }
  return files;
}

/** Word: paragraphs in order, auto-numbered list items get their numbers back, and a table row becomes one line. */
export function fromDocx(xml) {
  const body = xml.match(/<w:body\b[^>]*>([\s\S]*)<\/w:body>/)?.[1] ?? xml;
  const textOf = part => entity(part.replace(/<w:tab\/>/g, ' ').replace(/<w:br\/>|<w:cr\/>/g, '\n').replace(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>|<[^>]+>/g, (_, text) => text ?? '')).trim();
  const lines = [];
  const counters = {};
  // The body's own paragraphs and tables, in order. A table's paragraphs are read with it, a row to a line.
  for (const [block] of body.matchAll(/<w:tbl>[\s\S]*?<\/w:tbl>|<w:p\b[\s\S]*?<\/w:p>/g)) {
    if (block.startsWith('<w:tbl>')) {
      for (const [row] of block.matchAll(/<w:tr\b[\s\S]*?<\/w:tr>/g)) lines.push([...row.matchAll(/<w:tc\b[\s\S]*?<\/w:tc>/g)].map(([cell]) => textOf(cell)).filter(Boolean).join(' '));
      continue;
    }
    const text = textOf(block);
    const style = block.match(/<w:pStyle w:val="([^"]+)"/)?.[1] ?? '';
    const list = block.match(/<w:numId w:val="(\d+)"/)?.[1] ?? (/ListNumber/i.test(style) ? style : '');
    // Bullets keep no number; a numbered list ("1.") counts up. Word's own list styles say which.
    if (list && text && !/ListBullet/i.test(style)) { counters[list] = (counters[list] ?? 0) + 1; lines.push(`${counters[list]}. ${text}`); }
    else lines.push(/^Heading|^Title/i.test(style) && text ? `${text}` : text);
  }
  return lines.join('\n').replace(/\n{3,}/g, '\n\n');
}

/** OpenDocument (.odt, from LibreOffice or Google Docs): headings, paragraphs and list items, one to a line. */
export function fromOdt(xml) {
  const body = xml.match(/<office:text\b[^>]*>([\s\S]*)<\/office:text>/)?.[1] ?? xml;
  return entity(body.replace(/<text:tab\/>|<text:s\/>/g, ' ').replace(/<text:line-break\/>/g, '\n').replace(/<\/text:(?:p|h)>/g, '\n').replace(/<table:table-cell\b[^>]*>/g, ' ').replace(/<[^>]+>/g, ''))
    .split('\n').map(line => line.replace(/\s+/g, ' ').trim()).join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

/** RTF from TextEdit or WordPad: drop the font and colour tables, keep the words, and turn \'bd into ½. */
export function fromRtf(rtf) {
  const ansi = new TextDecoder('windows-1252');
  let out = '';
  let depth = 0;
  const skipAt = [];
  let unicodeSkip = 1;
  for (let i = 0; i < rtf.length; i++) {
    const ch = rtf[i];
    if (ch === '{') { depth++; const ahead = rtf.slice(i + 1, i + 20); if (/^\\\*|^\\(?:fonttbl|colortbl|stylesheet|info|pict|expandedcolortbl|listtable|listoverridetable|header|footer)/.test(ahead)) skipAt.push(depth); continue; }
    if (ch === '}') { if (skipAt.at(-1) === depth) skipAt.pop(); depth--; continue; }
    const skipping = skipAt.length > 0;
    if (ch === '\\') {
      const next = rtf[i + 1];
      if (next === '\n' || next === '\r') { if (!skipping) out += '\n'; i++; continue; }
      if (next === "'") { if (!skipping) out += ansi.decode(new Uint8Array([parseInt(rtf.substr(i + 2, 2), 16)])); i += 3; continue; }
      if ('\\{}'.includes(next)) { if (!skipping) out += next; i++; continue; }
      if (next === '~') { if (!skipping) out += ' '; i++; continue; }
      const [word = '', name, arg] = rtf.slice(i + 1).match(/^([a-z]+)(-?\d+)? ?/i) ?? [];
      i += word.length || 1;
      if (skipping) continue;
      if (name === 'uc') unicodeSkip = Number(arg);
      else if (name === 'u') { out += String.fromCharCode(Number(arg) < 0 ? Number(arg) + 65536 : Number(arg)); i += unicodeSkip; }
      else if (name === 'par' || name === 'line' || name === 'row') out += '\n';
      else if (name === 'tab' || name === 'cell') out += ' ';
      else if (name === 'bullet') out += '•';
      else if (name === 'endash') out += '–';
      else if (name === 'emdash') out += '—';
      else if (name === 'lquote' || name === 'rquote') out += name === 'lquote' ? '‘' : '’';
      else if (name === 'ldblquote' || name === 'rdblquote') out += name === 'ldblquote' ? '“' : '”';
      continue;
    }
    if (ch === '\r' || ch === '\n') continue;
    if (!skipping) out += ch;
  }
  return out.split('\n').map(line => line.trim()).join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

/**
 * Old Word (.doc, 97-2003) keeps its words in one long run, paragraphs ended by a carriage return. There is no format
 * reader for it here, so the longest stretch of readable words is taken, and kept only if it reads as a recipe.
 */
export function fromDoc(bytes) {
  const tries = [new TextDecoder('windows-1252').decode(bytes), new TextDecoder('utf-16le').decode(bytes.byteLength % 2 ? bytes.slice(0, -1) : bytes)];
  for (const text of tries) {
    const runs = text.match(/[\t\r\n\x20-\x7e\u00a0-\u00ff\u2018-\u201d\u2022\u2026\u00bc-\u00be\u2153-\u215e]{60,}/g) ?? [];
    const words = runs.filter(run => (run.match(/[a-z]{3,}/gi) ?? []).length > 8).sort((a, b) => b.length - a.length)[0];
    if (!words) continue;
    const recipe = readRecipe(words.replace(/\r\n?|\u0007/g, '\n'));
    if (recipe.found.ingredients >= 2 && recipe.found.steps >= 1) return recipe;
  }
  return null;
}

/** Paprika keeps each part of the recipe in its own field, so nothing has to be guessed. */
export function fromPaprika(json) {
  const recipe = readRecipe(`${json.name ?? ''}\n\nIngredients\n${json.ingredients ?? ''}\n\nDirections\n${json.directions ?? ''}`);
  const minutes = text => String(text ?? '').trim();
  return {
    ...recipe, title: String(json.name ?? recipe.title).trim(),
    servings: json.servings ? (/^\d+$/.test(String(json.servings).trim()) ? `${String(json.servings).trim()} servings` : String(json.servings).trim()) : recipe.servings,
    prepTime: minutes(json.prep_time) || recipe.prepTime, cookTime: minutes(json.cook_time) || recipe.cookTime, time: !json.prep_time && !json.cook_time ? minutes(json.total_time) : '',
    category: [json.categories].flat().filter(Boolean)[0] ?? '', source: /^https?:\/\//.test(json.source_url ?? '') ? json.source_url : '',
    notes: [json.notes, json.source && `From ${json.source}.`, json.source_url].filter(Boolean).join('\n'), more: []
  };
}

const savedFrom = html => html.match(/<!-- saved from url=\(\d+\)(\S+?) ?-->/)?.[1] ?? html.match(/<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']+)/i)?.[1] ?? html.match(/property=["']og:url["'][^>]+content=["']([^"']+)/i)?.[1] ?? '';
/** A saved web page: its recipe data if it has any, else the words on it, the same way a link is read. */
function fromHtml(html) {
  const from = /^https?:\/\//.test(savedFrom(html)) ? savedFrom(html) : '';
  try {
    const recipe = fromPage(html, from || 'https://saved-page.invalid/');
    return from ? recipe : { ...recipe, source: '', notes: recipe.notes.replace(/\n?From saved-page\.invalid\. \S+/, '').trim() };
  } catch {
    const page = new DOMParser().parseFromString(html, 'text/html');
    page.querySelectorAll('script,style,head,nav,header,footer,aside').forEach(node => node.remove());
    page.querySelectorAll('p,li,h1,h2,h3,h4,h5,h6,br,div,tr').forEach(node => node.append('\n'));
    return readRecipe(page.body.textContent);
  }
}

/** PDF: the words if it has them, read in lines; a scan has none, so its pages become pictures for the photo reader. */
async function fromPdf(file, signal) {
  const pdfjs = await import(PDF).catch(error => { throw failure(navigator.onLine ? 'kind' : 'offline', error.message); });
  pdfjs.GlobalWorkerOptions.workerSrc = PDF_WORKER;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false }).promise.catch(error => { throw failure('kind', error.message); });
  const pages = [];
  for (let n = 1; n <= Math.min(doc.numPages, 8); n++) {
    signal?.throwIfAborted();
    const { items } = await (await doc.getPage(n)).getTextContent();
    // Words on the same line share a baseline; a jump down starts a new line even when the PDF doesn't say so.
    let last = null;
    const text = items.map(item => { const y = item.transform?.[5]; const gap = last !== null && y !== undefined && Math.abs(y - last) > 2 ? '\n' : ''; if (y !== undefined) last = y; return gap + item.str + (item.hasEOL ? '\n' : ''); }).join('');
    pages.push(text.split('\n').map(line => line.replace(/\s+/g, ' ').trim()).filter(Boolean));
  }
  if (pages.flat().join('').replace(/\s/g, '').length > 60) {
    // A printed web page repeats its date, title and address on every page. Lines seen on most pages are not the recipe.
    const shape = line => line.replace(/\d+/g, '#');
    const seen = new Map();
    pages.forEach(page => new Set(page.map(shape)).forEach(line => seen.set(line, (seen.get(line) ?? 0) + 1)));
    const kept = pages.flat().filter(line => pages.length < 2 || seen.get(shape(line)) < Math.max(2, pages.length * 0.6))
      .filter(line => !/^(?:https?:\/\/\S+|\d{1,2}\/\d{1,2}\/\d{2,4},? \d{1,2}:\d{2}.*|page \d+ of \d+|\d+\/\d+)$/i.test(line));
    const text = unwrap(kept.join('\n'));
    // The file is usually named after the page: "Classic Glazed Meatloaf - Jenny Cooks.pdf" names the dish, so that line leads.
    const named = nameOf(file).split(/\s+[-|–—]\s+/)[0].toLowerCase();
    const title = named && text.split('\n').find(line => line.toLowerCase() === named);
    return { text: title ? `${title}\n${text}` : text };
  }
  const pictures = [];
  for (let n = 1; n <= Math.min(doc.numPages, 4); n++) {
    signal?.throwIfAborted();
    const page = await doc.getPage(n);
    const viewport = page.getViewport({ scale: Math.min(2.2, 2600 / Math.max(page.getViewport({ scale: 1 }).width, 1)) });
    const canvas = Object.assign(document.createElement('canvas'), { width: Math.round(viewport.width), height: Math.round(viewport.height) });
    await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
    pictures.push(await new Promise(resolve => { canvas.toBlob(resolve, 'image/png'); }));
  }
  return { pictures };
}

/** Pulls the HTML out of a Safari .webarchive, which keeps the page's own bytes inside a property list. */
function fromWebarchive(bytes) {
  const text = utf8(bytes);
  const start = text.search(/<!doctype html|<html[\s>]/i);
  const end = text.lastIndexOf('</html>');
  if (start < 0 || end < start) throw failure('kind', "Can't open .webarchive");
  return fromHtml(text.slice(start, end + 7));
}

/**
 * One file as what the Add window needs: { recipe } ready for the form, or { pictures } for the photo reader.
 * Throws Unreadable with a reason ('kind', 'empty' or 'offline') when it can't.
 */
export async function readFile(file, signal) {
  const type = kindOf(file);
  if (isPicture(file)) return { pictures: [file] };
  if (type === 'pdf' || file.type === 'application/pdf') { const got = await fromPdf(file, signal); return got.text ? { recipe: readRecipe(got.text) } : got; }
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const zipped = bytes[0] === 0x50 && bytes[1] === 0x4b;
  if (type === 'paprikarecipe' || (bytes[0] === 0x1f && bytes[1] === 0x8b)) {
    try { return { recipe: fromPaprika(JSON.parse(utf8(await inflate(buffer, 'gzip')))) }; } catch { throw failure('kind', 'Not a Paprika recipe'); }
  }
  if (zipped) {
    const files = await unzip(buffer);
    if (files.has('word/document.xml')) return { recipe: readRecipe(fromDocx(utf8(files.get('word/document.xml')))) };
    if (files.has('content.xml') && /opendocument/.test(utf8(files.get('mimetype') ?? new Uint8Array()))) return { recipe: readRecipe(fromOdt(utf8(files.get('content.xml')))) };
    const paprika = [...files].filter(([name]) => name.endsWith('.paprikarecipe'));
    if (paprika.length) {
      const all = await Promise.all(paprika.map(async ([, packed]) => fromPaprika(JSON.parse(utf8(await inflate(packed, 'gzip'))))));
      return { recipe: { ...all[0], more: all.slice(1) } };
    }
    const page = [...files].find(([name]) => /\.html?$/i.test(name));
    if (page) return { recipe: fromHtml(utf8(page[1])) };
    const words = [...files].find(([name]) => /\.(?:txt|text|md)$/i.test(name));
    if (words) return { recipe: readRecipe(utf8(words[1])) };
    // Pages keeps a picture of its first page, which the photo reader can read.
    const preview = [...files].find(([name]) => /(?:^|\/)preview\.jpg$|QuickLook\/Thumbnail\.jpg$/i.test(name));
    if (preview) return { pictures: [new File([preview[1]], 'preview.jpg', { type: 'image/jpeg' })] };
    throw failure('kind', `Can't open .${type || 'zip'}`);
  }
  if (type === 'doc' || (bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0)) {
    const recipe = fromDoc(bytes);
    if (recipe) return { recipe };
    throw failure('kind', "Can't open .doc");
  }
  if (type === 'webarchive' || utf8(bytes.slice(0, 8)) === 'bplist00') return { recipe: fromWebarchive(bytes) };
  if (['pages', 'numbers', 'key', 'rtfd', 'xls', 'xlsx', 'ppt', 'pptx'].includes(type)) throw failure('kind', `Can't open .${type}`);
  const text = utf8(bytes).replace(/^\uFEFF/, '');
  if (/[\u0000-\u0008\u000e-\u001a]/.test(text.slice(0, 2000)) || (text.match(/\uFFFD/g)?.length ?? 0) > 20) throw failure('kind', `Can't open .${type || 'file'}`);
  if (type === 'rtf' || /^\{\\rtf/.test(text)) return { recipe: readRecipe(fromRtf(text)) };
  if (type === 'eml' || type === 'emlx' || file.type === 'message/rfc822' || fromEml(text)) {
    const mail = fromEml(text);
    // An email whose recipe is a picture of a card: the picture goes to the photo reader.
    if (mail?.pictures.length && readRecipe(text).found.ingredients < 2) return { pictures: mail.pictures, subject: mail.subject };
    return { recipe: readRecipe(text) };
  }
  if (['htm', 'html', 'xhtml'].includes(type) || file.type === 'text/html' || /^\s*(?:<!doctype html|<html|<!-- saved from)/i.test(text)) return { recipe: fromHtml(text) };
  if (type === 'json' || /^\s*\{\s*"/.test(text)) {
    try { const json = JSON.parse(text); if (json && (json.ingredients || json.directions)) return { recipe: fromPaprika(json) }; } catch { /* Plain text after all. */ }
  }
  return { recipe: readRecipe(text) };
}

/**
 * Everything the Add window needs for picked, dropped or pasted files: a recipe ready for the form, its title taken from
 * the file's name when the words give none. Pictures (several screenshots of one recipe) are read together.
 * Throws an error with a reason the cook can be told: 'kind', 'empty', 'offline', or the photo reader's own
 * ('handwriting', 'format', 'blank').
 */
export async function readFiles(files, signal, onprogress) {
  const list = [...files];
  if (!list.length) throw failure('empty', 'No file');
  const pictures = list.every(isPicture);
  let got = pictures ? { pictures: list } : await readFile(list[0], signal);
  signal?.throwIfAborted();
  if (got.pictures) got = { recipe: readRecipe(await readPhotos(got.pictures, signal ?? new AbortController().signal, part => onprogress?.(part))), from: 'photo' };
  const { recipe } = got;
  if (!recipe.found.ingredients && !recipe.found.steps) throw failure('empty', 'No recipe in it');
  const named = nameOf(list[0]).replace(/^(?:IMG|DSC|Scan|Document|Screenshot|Untitled|PXL|image)\b[\s\d_-]*.*$/i, '').replace(/\s+[-|–—]\s+.*$/, '').replace(/\s*\((?:\d+|copy)\)$/i, '').trim();
  if (!recipe.title && !pictures && named) recipe.title = named;
  return { ...recipe, more: recipe.more ?? [] };
}
