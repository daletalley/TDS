/**
 * A recipe copied out of an email, or a whole saved .eml, comes with the email around it: forwarding headers,
 * "On Tue, Aunt Jo wrote:", "> " quote marks, greetings, sign-offs, "Sent from my iPhone" and signatures. This takes
 * those away and hands back the recipe text, the email's subject (a title when the recipe has none) and the chatter
 * worth keeping as a note. Text that is not an email comes back only tidied (odd spaces, tables).
 */
import { parseLine } from './measure.js';
import { lookup } from './pantry.js';

const HEADER = /^(?:from|sent|to|cc|bcc|date|subject|reply-to)\s*:\s*/i;
const RAW_HEADER = /^(?:return-path|received|mime-version|content-type|content-transfer-encoding|message-id|x-[\w-]+|dkim-signature|delivered-to)\s*:/i;
const FORWARD = /^(?:-{2,}\s*(?:forwarded|original) message\s*-{2,}|begin forwarded message:?|_{8,}|-{5,}|={5,})$/i;
const WROTE = /^on\b.{4,160}\bwrote:$/i;
const SENT_FROM = /^(?:sent from (?:my |yahoo|mail for|outlook|aol)|get outlook for|sent (?:via|with) |download (?:the )?(?:yahoo|outlook))/i;
const DISCLAIMER = /^(?:confidentiality|disclaimer|privileged|notice:)|^this (?:e-?mail|message)\b.*\b(?:intended|confidential|privileged)/i;
const GREETING = /^(?:(?:hi|hello|hey|dear|good (?:morning|afternoon|evening))\b[^.!?]{0,30}[,!.:]?|[\p{Lu}][\p{L}'’]+(?: [\p{Lu}][\p{L}'’]+)?\s*[,:])$/u;
const SIGN_OFF = /^(?:love|lots of love|much love|blessings|many blessings|thanks|thank you|talk soon|cheers|best|best wishes|regards|warmly|hugs|xo+|x+|enjoy|merry christmas|happy\b[^,]*|god bless|take care|sincerely|love you\b[^.]*|see you\b[^.]*|let me know\b[^.]*|hope you\b[^.]*)\s*[,!.]*(?:\s+[\p{Lu}][\p{L}'’]*)?\s*[,!.]*$/iu;
const SIGNATURE = /^--\s?$/;
const CONTACT = /\b[\w.+-]+@[\w-]+\.[\w.]+\b|\bwww\.|https?:\/\/|\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}/;
const NAME = /^[\p{Lu}][\p{L}'’.]*(?: [\p{Lu}][\p{L}'’.]*){0,2}$/u;
const TABLE_HEAD = /^(?:amount|qty|quantity|measure|ingredients?|items?|notes?|what|how much|unit)$/i;

const amountFirst = line => /^\s*(?:about\s+)?[\d¼½¾⅓⅔⅛]/.test(line);
const ingredientish = line => line.length < 90 && !/[.!?]$/.test(line) && (parseLine(line).low > 0 || /\bto taste\b|^(?:pinch|dash|handful) of\b/i.test(line));
const stepish = line => /[.!]$/.test(line) && line.split(/\s+/).length > 3;
const headingish = line => /^(?:ingredients|what you need|you will need|directions|instructions|method)\b/i.test(line);
const factish = line => /^(?:serves|servings?|makes|yields?|feeds|prep|cook|bake)\b/i.test(line);

// ---- A saved .eml file: headers, then a body that may be split into parts and encoded.

const bytesOf = text => Uint8Array.from(text, c => c.charCodeAt(0) & 255);
function decodeBytes(bytes, charset = 'utf-8') {
  try { return new TextDecoder(charset.toLowerCase() === 'us-ascii' ? 'utf-8' : charset).decode(bytes); } catch { return new TextDecoder().decode(bytes); }
}
function quotedPrintableBytes(text) {
  const soft = text.replace(/=\r?\n/g, '');
  const bytes = [];
  for (let at = 0; at < soft.length; at++) {
    const pair = soft[at] === '=' && /^[0-9A-F]{2}$/i.test(soft.slice(at + 1, at + 3)) ? soft.slice(at + 1, at + 3) : '';
    if (pair) { bytes.push(parseInt(pair, 16)); at += 2; } else bytes.push(...new TextEncoder().encode(soft[at]));
  }
  return new Uint8Array(bytes);
}
const base64Bytes = text => { try { return bytesOf(atob(text.replace(/[^A-Za-z0-9+/=]/g, ''))); } catch { return new Uint8Array(); } };
const quotedPrintable = (text, charset) => decodeBytes(quotedPrintableBytes(text), charset);
const base64 = (text, charset) => decodeBytes(base64Bytes(text), charset);
/** "=?UTF-8?Q?Banana_bread_=F0=9F=8D=8C?=" is "Banana bread 🍌". */
const encodedWords = text => text.replace(/\?=\s+=\?/g, '?==?').replace(/=\?([\w-]+)\?([QB])\?([^?]*)\?=/gi, (_, charset, kind, body) => (kind.toUpperCase() === 'B' ? base64(body, charset) : quotedPrintable(body.replace(/_/g, ' '), charset)));
const ENTITIES = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', frac12: '½', frac14: '¼', frac34: '¾', deg: '°', ndash: '–', mdash: '—', hellip: '…', bull: '•' };
/** An email's HTML as lines of text. A bold or underlined word alone on its line ("Crust", "Filling") names a group of ingredients. */
export const htmlText = html => html.replace(/<(?:style|script|head|title)[\s\S]*?<\/(?:style|script|head|title)>/gi, '').replace(/<!--[\s\S]*?-->/g, '')
  .replace(/(^|<br\s*\/?>|<(?:p|div|li|tr|h\d)\b[^>]*>)\s*<(b|strong|u)\b[^>]*>([^<]{2,40}?)<\/\2>\s*(?=<br|<\/(?:p|div|li|h\d)>)/gi, (all, before, tag, words) => (/[.:!?]$/.test(words.trim()) || words.trim().split(/\s+/).length > 3 ? all : `${before}${words.trim()}:`))
  .replace(/<br\s*\/?>|<\/(?:p|div|li|tr|h\d|blockquote)>/gi, '\n').replace(/<\/t[dh]>/gi, '\t').replace(/<[^>]+>/g, '')
  .replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (all, name) => (name[0] === '#' ? String.fromCodePoint(name[1].toLowerCase() === 'x' ? parseInt(name.slice(2), 16) : Number(name.slice(1))) : ENTITIES[name.toLowerCase()] ?? all))
  .replace(/[ \t]*\n[ \t]*/g, '\n').replace(/\n{3,}/g, '\n\n');

function headersOf(block) {
  const fields = {};
  for (const line of block.replace(/\r?\n[ \t]+/g, ' ').split(/\r?\n/)) { const [, name, value] = line.match(/^([\w-]+):\s*(.*)$/) ?? []; if (name) fields[name.toLowerCase()] ??= value; }
  return fields;
}
const splitPart = raw => { const at = raw.search(/\r?\n\r?\n/); return at < 0 ? [raw, ''] : [raw.slice(0, at), raw.slice(at).replace(/^\r?\n\r?\n/, '')]; };
/** Every part of a message: its texts (plain and HTML) and any pictures attached. */
function walk(fields, body, found) {
  const type = (fields['content-type'] ?? 'text/plain').toLowerCase();
  const boundary = (fields['content-type'] ?? '').match(/boundary="?([^";]+)"?/i)?.[1];
  if (type.startsWith('multipart/') && boundary) {
    for (const part of body.split(`--${boundary}`).slice(1)) {
      if (part.startsWith('--')) break;
      const [head, rest] = splitPart(part.replace(/^\r?\n/, ''));
      walk(headersOf(head), rest, found);
    }
    return;
  }
  if (type.startsWith('message/rfc822')) { const [head, rest] = splitPart(body); walk(headersOf(head), rest, found); return; }
  const coding = (fields['content-transfer-encoding'] ?? '').toLowerCase();
  const charset = (fields['content-type'] ?? '').match(/charset="?([\w-]+)/i)?.[1] ?? 'utf-8';
  const bytes = coding === 'quoted-printable' ? quotedPrintableBytes(body) : coding === 'base64' ? base64Bytes(body) : bytesOf(body);
  if (type.startsWith('image/')) {
    const name = encodedWords((fields['content-disposition'] ?? '').match(/filename="?([^";]+)/i)?.[1] ?? (fields['content-type'] ?? '').match(/name="?([^";]+)/i)?.[1] ?? 'attached picture');
    if (typeof File === 'function' && bytes.length > 200) found.pictures.push(new File([bytes], name, { type: type.split(';')[0].trim() }));
    return;
  }
  if (/^attachment/i.test(fields['content-disposition'] ?? '') && !type.startsWith('text/plain')) return;
  if (type.startsWith('text/html')) found.html.push(htmlText(decodeBytes(bytes, charset)));
  else if (type.startsWith('text/')) found.plain.push(decodeBytes(bytes, charset));
}
/**
 * A whole saved email (.eml, Gmail's "Show original"), or null when the text is not one. Its subject, sender, the words
 * of the message (the plain part, or the HTML part when it marks group names or there is no plain part) and any pictures.
 */
export function fromEml(input) {
  const text = input.replace(/^\uFEFF/, '').replace(/^\d+\s*\n(?=[\w-]+:)/, ''); // .emlx starts with a byte count
  const start = text.search(/^(?:return-path|received|mime-version|delivered-to|from|date|message-id|subject|content-type|x-[\w-]+):/im);
  if (start < 0 || start > 400 || !/^(?:mime-version|content-type):/im.test(text)) return null;
  const [head, body] = splitPart(text.slice(start));
  const fields = headersOf(head);
  if (!fields['content-type'] && !fields['mime-version']) return null;
  const found = { plain: [], html: [], pictures: [] };
  walk(fields, body, found);
  const plain = found.plain.join('\n\n');
  const html = found.html.join('\n\n');
  // The HTML part keeps what plain text loses: which words were bold headings over a group of ingredients.
  const marked = html && /^[^\n:]{2,30}:$/m.test(html) && !/^[^\n:]{2,30}:$/m.test(plain.replace(/^(?:from|sent|to|cc|date|subject):.*$/gim, ''));
  return { subject: encodedWords(fields.subject ?? ''), from: encodedWords(fields.from ?? ''), body: (marked || !plain.trim() ? html : plain), pictures: found.pictures };
}

// ---- Text copied out of an email

/** A pasted table keeps its columns apart with tabs: "2 lbs\tground beef\tdiced" is "2 lbs ground beef, diced". */
function untabbed(line) {
  if (!line.includes('\t')) return line;
  const cells = line.split('\t').map(cell => cell.trim()).filter(Boolean);
  // Mail indents a list with tabs: "\t•\t1 stick butter" and "\t1.\tHeat the oven" keep their marker in front.
  if (/^(?:[-*•▪◦·–]|\d{1,2}[.)])$/.test(cells[0] ?? '') && cells.length > 1) return `${cells[0]} ${untabbed(cells.slice(1).join('\t'))}`;
  if (cells.every(cell => TABLE_HEAD.test(cell))) return '';
  if (HEADER.test(cells[0] ?? '')) return cells.join(' ');
  if (cells.length > 1 && amountFirst(cells[0]) && !amountFirst(cells[1])) return `${cells[0]} ${cells[1]}${cells.length > 2 ? `, ${cells.slice(2).join(', ')}` : ''}`;
  if (cells.length > 1 && amountFirst(cells[1]) && !amountFirst(cells[0])) return `${cells[1]} ${cells[0]}${cells.length > 2 ? `, ${cells.slice(2).join(', ')}` : ''}`;
  return cells.join(' ');
}
/** Email breaks long lines where the window did. This joins them back, so one step stays one step. */
function unwrapped(lines) {
  return lines.reduce((joined, line) => {
    const before = joined.at(-1);
    const open = before && line && !/[.!?:]$/.test(before) && !/^(?:[-*•]|\d{1,2}[.)]\s)/.test(line);
    const unclosed = (before?.match(/\(/g)?.length ?? 0) > (before?.match(/\)/g)?.length ?? 0);
    const runsOn = open && (unclosed || (before.length >= 60 && (!amountFirst(line) || before.split(/\s+/).length >= 10)) || /^(?:in|into|to|for|or|and|about|until|then|with|without|of)\b/.test(line));
    if (runsOn) joined[joined.length - 1] = `${before} ${line}`; else joined.push(line);
    return joined;
  }, []);
}

export function fromEmail(input) {
  const eml = fromEml(input);
  let subject = eml?.subject ?? '';
  const text = (eml ? eml.body : input).replace(/\r/g, '').replace(/[\u00a0\u202f\u2007]/g, ' ').replace(/[\u200b\u200c\u2060\ufeff]/g, '');
  let lines = text.split('\n').map(line => line.replace(/[ \t]+$/, ''));
  const quoted = lines.filter(line => /^\s*>/.test(line)).length;
  const isEmail = Boolean(eml) || quoted > 1 || lines.some(line => FORWARD.test(line.trim()) || WROTE.test(line.trim()) || SENT_FROM.test(line.trim()) || SIGNATURE.test(line.trim()))
    || lines.filter(line => HEADER.test(line.trim())).length >= 2 || /^\s*subject:/i.test(lines.find(line => line.trim()) ?? '');
  lines = lines.map(line => untabbed(line.replace(/^\s*(?:>\s?)+/, '')).trim());
  if (!isEmail) return { text: lines.join('\n'), subject: '', chatter: [], email: false, pictures: [] };

  // Headers, forwarding lines, "wrote:" lines, "Sent from my iPhone", the signature and any legal notice go.
  const kept = [];
  for (let at = 0; at < lines.length; at++) {
    const line = lines[at];
    if (SIGNATURE.test(line)) { while (at + 1 < lines.length && lines[at + 1] && !/^(?:on\b.*wrote:|from:)/i.test(lines[at + 1])) at++; continue; }
    if (HEADER.test(line)) { const [, value = ''] = line.match(/^subject\s*:\s*(.*)$/i) ?? []; if (value && !subject) subject = value; continue; }
    if (RAW_HEADER.test(line) || FORWARD.test(line) || WROTE.test(line) || SENT_FROM.test(line) || DISCLAIMER.test(line)) continue;
    // "On Tue, Mar 3, 2026 at 4:12 PM Aunt Jo <jo@" / "example.com> wrote:" wraps.
    if (/^on\b.{4,160}$/i.test(line) && /\bwrote:$/i.test(lines[at + 1] ?? '') && (/@|\d{4}/.test(line))) { at++; continue; }
    if (CONTACT.test(line) && line.split(/\s+/).length < 9 && !ingredientish(line)) continue;
    kept.push(line);
  }
  lines = unwrapped(kept.map(line => line.replace(/^\*{1,2}([^*]+?)\*{1,2}(:?)$/, '$1$2')));

  // The recipe starts at its first run of ingredients (or its Ingredients heading), under its name.
  const content = lines.filter(Boolean);
  let first = content.findIndex((line, index) => headingish(line) || (ingredientish(line) && ingredientish(content[index + 1] ?? '')));
  const chatter = [];
  if (first > 0) {
    let title = first - 1;
    while (title > 0 && (factish(content[title]) || /:$/.test(content[title]) || /^for the\b/i.test(content[title]))) title--;
    const named = content[title] && !/[.?,]$/.test(content[title]) && content[title].split(/\s+/).length < 8 && !GREETING.test(content[title]) ? title : title + 1;
    chatter.push(...content.slice(0, named).filter(line => !GREETING.test(line) && !NAME.test(line)));
    first = named;
  }
  let recipe = first > 0 ? content.slice(first) : content;
  // From a sign-off ("Love, Mom", "Blessings,") down is the end of the letter. A lone name at the very end is too.
  const end = recipe.findIndex((line, index) => index > 2 && SIGN_OFF.test(line) && !ingredientish(line));
  if (end > 0) {
    const [bye, who] = recipe.slice(end);
    chatter.push(who && NAME.test(who) ? `${bye} ${who}` : bye);
    recipe = recipe.slice(0, end);
  }
  // A recipe told in one paragraph can end in its sign-off: "...Top with the bacon. Love you, Jo".
  const last = recipe.at(-1) ?? '';
  const [, told, bye] = last.match(/^(.*[.!])\s+([^.!]{2,40})$/) ?? [];
  if (told && SIGN_OFF.test(bye)) { recipe[recipe.length - 1] = told; chatter.push(bye); }
  while (recipe.length > 3 && NAME.test(recipe.at(-1)) && !lookup(recipe.at(-1)) && !headingish(recipe.at(-1))) recipe.pop();
  subject = subject.replace(/^(?:(?:re|fw|fwd|aw)\s*:\s*)+/i, '').replace(/[\p{Extended_Pictographic}\u{FE0F}]/gu, '').replace(/[!?.\s]+$/, '').trim();
  return { text: recipe.join('\n'), subject, chatter, email: true, pictures: eml?.pictures ?? [] };
}

/** One email can hold several recipes: a new one starts at a name with its own ingredients under it, after some method. */
export function splitRecipes(text) {
  const lines = text.split('\n');
  const starts = [0];
  let method = false;
  let listed = 0; // A recipe has its own ingredients before its method; a story above a recipe has none.
  lines.forEach((line, index) => {
    const trimmed = line.trim();
    if (ingredientish(trimmed)) listed++;
    if (stepish(trimmed) && listed >= 2) method = true;
    if (!method || !trimmed || ingredientish(trimmed) || stepish(trimmed) || /[.,;]$/.test(trimmed) || trimmed.split(/\s+/).length > 7 || headingish(trimmed) || /:$/.test(trimmed)) return;
    const after = lines.slice(index + 1).map(next => next.trim()).filter(next => next && !factish(next) && !headingish(next));
    if (ingredientish(after[0] ?? '') && ingredientish(after[1] ?? '')) { starts.push(index); method = false; listed = 0; }
  });
  return starts.map((start, index) => lines.slice(start, starts[index + 1]).join('\n'));
}
