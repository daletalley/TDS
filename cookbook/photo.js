/** Reads the words in a photo or screenshot. The picture stays on this device; only the reader itself is downloaded, the first time. */
const READER = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.esm.min.js';
/** iPhone photos saved as HEIC open in Safari, but not in every browser. This turns them into an ordinary picture. */
const HEIC = 'https://cdn.jsdelivr.net/npm/heic2any@0.0.4/dist/heic2any.min.js';
const LARGEST = 2600;

/** Why a picture gave no recipe, so the cook can be told the right next step. */
const failure = (reason, message) => Object.assign(new Error(message), { reason });

const script = src => new Promise((resolve, reject) => document.head.append(Object.assign(document.createElement('script'), { src, crossOrigin: 'anonymous', onload: resolve, onerror: () => reject(new Error(`Could not load ${src}`)) })));
/** A JPEG's width and height, read from its header without opening the picture. */
async function jpegSize(file) {
  const head = new Uint8Array(await file.slice(0, 262144).arrayBuffer());
  if (head[0] !== 0xff || head[1] !== 0xd8) return null;
  let turned = false; // A phone stores a portrait photo sideways and says so in its EXIF orientation (5 to 8).
  for (let at = 2; at + 9 < head.length;) {
    if (head[at] !== 0xff) { at++; continue; }
    const marker = head[at + 1];
    const length = (head[at + 2] << 8) | head[at + 3];
    if (marker === 0xe1 && String.fromCharCode(...head.slice(at + 4, at + 8)) === 'Exif') {
      const tiff = at + 10;
      const little = head[tiff] === 0x49;
      const read = (offset, size) => { let value = 0; for (let i = 0; i < size; i++) value |= head[tiff + offset + (little ? i : size - 1 - i)] << (8 * i); return value >>> 0; };
      const ifd = read(4, 4);
      for (let entry = 0, count = read(ifd, 2); entry < count && tiff + ifd + 14 + entry * 12 < head.length; entry++) {
        if (read(ifd + 2 + entry * 12, 2) === 0x0112) turned = read(ifd + 2 + entry * 12 + 8, 2) >= 5;
      }
    }
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      const [height, width] = [(head[at + 5] << 8) | head[at + 6], (head[at + 7] << 8) | head[at + 8]];
      return turned ? { width: height, height: width } : { width, height };
    }
    at += 2 + length;
  }
  return null;
}
async function decode(file) {
  // A 48-megapixel photo opened whole takes about 190 MB, more than an iPhone allows a page. It is opened already shrunk.
  const size = await jpegSize(file).catch(() => null);
  if (size && size.width * size.height > 14e6) {
    try { return await createImageBitmap(file, { resizeWidth: Math.round(size.width * LARGEST / Math.max(size.width, size.height)), resizeQuality: 'high' }); } catch { /* Open it whole below. */ }
  }
  try { return await createImageBitmap(file); } catch { /* Try the other ways below. */ }
  const url = URL.createObjectURL(file);
  try { const image = new Image(); image.src = url; await image.decode(); return image; } catch { /* Not a picture this browser shows. */ } finally { URL.revokeObjectURL(url); }
  if (/^image\/hei[cf]/i.test(file.type) || /\.hei[cf]$/i.test(file.name ?? '')) {
    try {
      if (!window.heic2any) await script(HEIC);
      const made = await window.heic2any({ blob: file, toType: 'image/png' });
      return await createImageBitmap([made].flat()[0]);
    } catch (error) { throw failure(navigator.onLine ? 'format' : 'offline', error.message); }
  }
  throw failure('format', 'The picture could not be opened');
}

/** Small pictures are enlarged and dark screenshots turned light, because the reader does best with large dark letters. */
async function prepare(file) {
  const picture = await decode(file);
  const longest = Math.max(picture.width, picture.height);
  const scale = Math.min(LARGEST / longest, longest < 1300 ? 2 : 1);
  const canvas = Object.assign(document.createElement('canvas'), { width: Math.round(picture.width * scale), height: Math.round(picture.height * scale) });
  const pen = canvas.getContext('2d', { willReadFrequently: true });
  pen.drawImage(picture, 0, 0, canvas.width, canvas.height);
  picture.close?.();
  // Judge light or dark from the middle of the picture, where the recipe is. A card photographed on a dark table is still dark words on light paper.
  const { data } = pen.getImageData(Math.round(canvas.width / 4), Math.round(canvas.height / 4), Math.max(1, Math.round(canvas.width / 2)), Math.max(1, Math.round(canvas.height / 2)));
  let light = 0; let seen = 0;
  for (let at = 0; at < data.length; at += 4 * 97) { light += data[at] + data[at + 1] + data[at + 2]; seen += 3; }
  if (light / seen < 110) { pen.globalCompositeOperation = 'difference'; pen.fillStyle = '#fff'; pen.fillRect(0, 0, canvas.width, canvas.height); }
  return canvas;
}

const UNIT_FIRST = /^(?:tsp|tbsp|teaspoons?|tablespoons?|cups?|lbs?|pounds?|oz|ounces?|pinch|dash|cloves?|cans?|sticks?)\b/i;
const STARTS = /^\s*(?:[-*•▢☐◦–©®»«]|[oe¢]\s(?=[\d¼½¾⅓⅔⅛?]|(?:tsp|tbsp|teaspoons?|tablespoons?|cups?|lbs?|pounds?|oz|ounces?|pinch|dash|cloves?|cans?|sticks?)\b)|\[\s?\]|(?:step\s*)?\d{1,2}\s*[.):]\s)/i;
const AMOUNT = /^\s*[\d¼½¾⅓⅔⅛?]/;
const TIME = /^\s*\d+(?:\s*(?:-|–|to)\s*\d+)?\s*(?:°|degrees|min|minutes?|hours?|hrs?|seconds?|F\b|C\b)/i;
/** "Servings:" at the end of a line, with its number on the next. */
const LABEL = /\b(?:serves|servings?|yields?|makes|prep(?: time)?|cook(?: time)?|total(?: time)?)\s*:$/i;
/** A picture breaks long lines where the screen did. This puts them back together, so one step stays one step. */
export function unwrap(text) {
  const lines = text.split(/\r?\n/).map(line => line.trim());
  const widest = Math.max(...lines.map(line => line.length), 0);
  return lines.reduce((joined, line, index) => {
    if (!line) return joined;
    const next = lines[index - 1] ?? '';
    // A blank line between is a new paragraph, unless the line plainly carries on ("with paper cups.").
    const before = next || (/^[a-z]/.test(line) && !STARTS.test(line) ? joined.at(-1) ?? '' : '');
    const open = before && !/[.!?:]$/.test(before) && !STARTS.test(line);
    const runsOn = (open && (/^[a-z(,]/.test(line) || (before.length > widest * .7 && before.length > 28 && (!AMOUNT.test(line) || TIME.test(line))) || /[,(&]$|\b(?:and|or|the|a|with|for|to|of|until|in)$/i.test(before))) || (LABEL.test(before) && AMOUNT.test(line));
    if (runsOn && joined.length) joined[joined.length - 1] += ` ${line}`; else joined.push(line);
    return joined;
  }, []).join('\n').replace(/^[©®e¢o»«°*+]\s*(?=[\d¼½¾⅓⅔⅛?](?!\d*\s*[+-]\s*\d)|[A-Z]|(?:tsp|tbsp|teaspoons?|tablespoons?|cups?|lbs?|pounds?|oz|ounces?|pinch|dash|cloves?|cans?|sticks?)\b)/gm, '- ');
}

/** Letters a reader often gets wrong in a recipe: "11/2 cups" is 1 1/2, "3 Ibs" is 3 lbs, "1tbsp" is 1 tbsp. */
export const tidy = line => line
  .replace(/(^|[\s»«•-])([1-9])?%(?=\s*(?:\d|tsp|tbsp|teaspoons?|tablespoons?|cups?|c\b|lbs?|pounds?|oz|ounces?|pints?|quarts?|gallons?|sticks?|cans?|inch|in\b|pkgs?|packages?|dozen|t\b))/gi, (_, lead, whole) => `${lead}${whole ?? ''}½`)
  .replace(/(^|[\s»«•-])([1-9])([1-3]\/[2348])(?=\s)/g, (whole, lead, whole2, part) => (Number(part[0]) < Number(part[2]) ? `${lead}${whole2} ${part}` : whole))
  .replace(/\b(\d+)\s*Ibs?\b/g, (_, n) => `${n} lb${n === '1' ? '' : 's'}`)
  .replace(/([\d¼½¾⅓⅔⅛])\s+[I1]bs\b/g, '$1 lbs').replace(/\bthsp\b/g, 'tbsp').replace(/\b(\d)(tsp|tbsp)(?=[a-z]{3})/g, '$1 $2 ')
  .replace(/(^|\s)([1-9])1b(?=\s)/g, '$1$2 lb')
  .replace(/\b(\d)(tbsps?|tsps?|cups?|oz|lbs?|eggs?|inch(?:es)?|bags?|cans?|sticks?|cloves?)\b/gi, '$1 $2')
  .replace(/\b(\d+ )egy\b/g, '$1egg')
  .replace(/^(\W*)[TlI|](?=\s?(?:egg|cup|tsp|tbsp|can|lb|oz|stick)\b)/, '$11 ')
  .replace(/^((?:serves|servings?|makes|yields?|prep|cook)\b.*)$/i, facts => facts.replace(/\s[+\-•·*]\s(?=(?:prep|cook|bake|total|serves|makes)\b)/gi, ' · '))
  .replace(/\s+[§¢£©®@#|=_~]+$/, '');

/** Words that only ever belong to a search page or an AI chat app, read with the reader's usual slips ("Al" for "AI"). */
const A = 'A[Il1|]';
export const SEARCH_UI = new RegExp([
  `^\\W*(?:${A}\\s?mode|all|short\\s?videos|videos|images|forums|news|shopping|web|maps|books|flights|finance|more|tools)(?:\\s+(?:${A}\\s?mode|all|short\\s?videos|videos|images|forums|news|shopping|web|maps|books|flights|finance|more|tools))+\\W*$`,
  `^\\W*\\d?\\s*${A}\\s?overview\\b`, `\\bdive deeper in ${A}\\s?mode\\b`, `^\\W*${A}\\s?mode\\W*$`,
  `\\b${A} responses may include mistakes\\b`, `\\b(?:chatgpt|gemini|claude|copilot|meta ${A}|perplexity) (?:can|may) make mistakes\\b`, '\\bcheck important info\\b',
  '^\\W*(?:ask anything|ask gemini|ask copilot|ask meta ai|message chatgpt|message copilot|reply to claude|ask a follow-?up|ask follow-?up|search or ask)\\W*$',
  '^\\W*(?:show (?:more|all|less)|learn more|people also ask|related searches|sources|copy|share|edit|regenerate|retry|good response|bad response|thought for \\d+s?|thinking)\\W*$',
].join('|'), 'i');
/** The phone around a screenshot, and the parts of an app that are never the recipe. */
const CHROME = [
  /^\W*\d{1,2}:\d{2}(?:\s|$)/, // the clock in the status bar
  /^AA\b/, // Safari's address bar
  /\b(?:we|this site|our site) uses? cookies\b|\bcookies? (?:policy|settings|consent)\b|personali[sz]ed ads|^accept(?: all)?(?: cookies)?$|\bmanage (?:settings|preferences|cookies)\b|^reject all$/i,
  /\bshop now\b|\bsponsored\b|^advertisement$|\b\d+% off\b/i,
  /^(?:delivered|read(?: \d.*)?|imessage|text message.*|(?:today|yesterday|(?:mon|tues|wednes|thurs|fri|satur|sun)day) \d{1,2}:\d{2}\s*[ap]m)$/i, // Messages
  /\b\d[\d.,]*k?\s+(?:comments?|shares?|likes?|reactions?|followers?)\b|\blike\s+reply\b|^(?:visit|save|follow)(?:\s+(?:visit|save|follow))*$/i, // Facebook, Pinterest, Instagram
  /^[\p{Lu}][\p{Ll}]+(?: [\p{Lu}][\p{Ll}]+){1,2}\s*[»▸›>]/u, // "Linda Morris ▸ Old Fashioned Recipes"
  /^[<‹]\s*[\p{L}\d]+$|^[\p{Lu}][\p{L}'-]+(?: [\p{Lu}][\p{L}'-]+)?\s*[»›>]$/u, // a Back button, or the name at the top of a conversation
  /^(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\w* \d{1,2},? \d{4}(?: at \d{1,2}:\d{2}\s*[ap]m)?$/i, // the date Notes shows above a note
  /^\d{1,4}\s+[\p{Lu} &'-]{4,}$|^[\p{Lu} &'-]{4,}\s+\d{1,4}$|^\d{1,4}$/u, // a cookbook's running header and page number
  /^(?:chatgpt|gemini|copilot|perplexity|meta ai|claude)(?:\s+(?:[\d.]+\w*|v|pro|plus|flash|mini|opus|sonnet|haiku|o\d\w*|[^\p{L}\d\s]+))*\s*$/iu, // the app's name and model at the top of a chat
  SEARCH_UI, // Google's tabs and AI Overview, and the box and buttons of ChatGPT, Gemini, Claude and Copilot
  /^[Q@©]_?\s*(?!u)\p{Ll}/u, // the magnifying glass in front of a search box ("Q_ give me a recipe")
];
/** Under a post's Like, Comment and Share are the comments, which are other people talking. */
const COMMENTS = /\blike\b.*\bcomment\b.*\bshare\b/i;
const DOMAIN = /\b(?:https?:\/\/)?(?:www\.)?[\w-]+(?:\.[\w-]+)*\.(?:com|net|org|co|us|io|blog|ca|uk)\b\S*/i;
const letters = text => (text.match(/\p{L}/gu) ?? []).length;
function isChrome(text) {
  if (letters(text) < 3 || letters(text) / text.replace(/\s/g, '').length < 0.45) return true;
  if (DOMAIN.test(text) && letters(text.replace(DOMAIN, '').replace(/\bAA\b/, '')) < 5) return true;
  return chromeLine(text);
}
const chromeLine = text => [text, text.replace(/^[^\p{L}\d]+/u, '')].some(form => CHROME.some(pattern => pattern.test(form.trim())));

/** True when the words sit on a strong colour: a button, or the cook's own blue or green message bubble. */
function onColour(pen, { x0, y0, x1, y1 }) {
  const { width, height } = pen.canvas;
  const at = (x, y) => { const [r, g, b] = pen.getImageData(Math.max(0, Math.min(width - 1, x)), Math.max(0, Math.min(height - 1, y)), 1, 1).data; const top = Math.max(r, g, b); return top > 110 && (top - Math.min(r, g, b)) / top > 0.45; };
  const middle = Math.round((y0 + y1) / 2);
  return [at(x0 - 6, middle), at(x1 + 6, middle), at(Math.round((x0 + x1) / 2), y0 - 5), at(Math.round((x0 + x1) / 2), y1 + 5)].filter(Boolean).length >= 3;
}

/**
 * The reader's lines, cleaned: words in a separate column are split off, smudges and low-confidence scraps are dropped, and
 * a page set in two columns (a cookbook, or an index card with ingredients side by side) is read down one column, then the next.
 */
function linesOf(data, canvas) {
  const pen = canvas.getContext('2d', { willReadFrequently: true });
  const kept = [];
  const confidence = [];
  for (const [row, line] of (data.lines ?? []).entries()) {
    const words = line.words.filter(word => word.text.trim());
    if (!words.length) continue;
    const whole = tidy(line.text.trim());
    if (COMMENTS.test(whole)) break;
    if (chromeLine(whole)) continue;
    const tall = words.map(word => word.bbox.y1 - word.bbox.y0).sort((a, b) => a - b)[Math.floor(words.length / 2)];
    const pieces = [[words[0]]];
    for (let at = 1; at < words.length; at += 1) {
      if (words[at].bbox.x0 - words[at - 1].bbox.x1 > tall * 1.5) pieces.push([]);
      pieces.at(-1).push(words[at]);
    }
    for (const piece of pieces) {
      const text = piece.map(word => word.text).join(' ').trim();
      const sure = piece.reduce((sum, word) => sum + word.confidence * word.text.length, 0) / piece.reduce((sum, word) => sum + word.text.length, 0);
      const box = { x0: piece[0].bbox.x0, x1: piece.at(-1).bbox.x1, y0: Math.min(...piece.map(word => word.bbox.y0)), y1: Math.max(...piece.map(word => word.bbox.y1)) };
      const listed = STARTS.test(text);
      // Every scrap counts toward how sure the reader was, weighted by its letters, so a card of handwriting is caught.
      confidence.push([sure, letters(text)]);
      if (sure < (listed ? 25 : 45) || (sure < 65 && !/\p{Ll}{3}/u.test(text))) continue;
      if (onColour(pen, box)) continue;
      kept.push({ text, box, row });
    }
  }
  return { lines: columns(kept, canvas.width), confidence };
}

/** Reads a two-column stretch of page down the left column first. */
function columns(lines, width) {
  const paired = lines.map((line, index) => index > 0 && lines[index - 1].row === line.row);
  const starts = lines.filter((_, index) => paired[index]).map(line => line.box.x0).sort((a, b) => a - b);
  if (starts.length < 2) return lines;
  const gutter = starts[Math.floor(starts.length / 2)];
  const near = width * 0.06;
  const right = line => line.box.x0 > gutter - near;
  const fits = line => right(line) || line.box.x1 < gutter + near;
  const first = paired.findIndex((pair, index) => pair && Math.abs(lines[index].box.x0 - gutter) < near) - 1;
  if (first < 0) return lines;
  let end = first;
  while (end < lines.length && fits(lines[end])) end += 1;
  const region = lines.slice(first, end);
  if (region.filter(right).length < 2 || region.filter(line => !right(line)).length < 2) return lines;
  const byY = list => list.sort((a, b) => a.box.y0 - b.box.y0);
  return [...lines.slice(0, first), ...byY(region.filter(line => !right(line))), ...byY(region.filter(right)), ...lines.slice(end)];
}

/** One page's text, with the screen's own furniture taken out. */
function pageText(lines) {
  const out = [];
  let last = null;
  for (const line of lines) {
    const text = tidy(line.text);
    if (isChrome(text)) continue;
    // A paragraph break is kept where the reader saw one, so a new step is not run into the last.
    if (last && line.box.y0 - last.box.y1 > (last.box.y1 - last.box.y0) * 0.9 && line.box.x0 >= last.box.x0 - 4) out.push('');
    out.push(text);
    last = line;
  }
  return out.join('\n');
}

/** Screenshots picked out of order are put back in it: the name first, then the ingredients, then the steps by number. */
const INGREDIENTS = /^(?:ingredients|what you need|you will need|you'll need)\b/im;
const METHOD = /^(?:instructions?|directions?|method|steps?|preparation|how to make)\b/im;
function rank(text) {
  const ingredients = text.search(INGREDIENTS);
  const method = text.search(METHOD);
  const number = Number(text.match(/^(?:step\s*)?(\d{1,2})\s*[.):]\s/im)?.[1] ?? 0);
  if (ingredients >= 0 && (method < 0 || ingredients < method)) return 1;
  if (method >= 0 || number) return 2 + number / 100;
  return 0;
}

/**
 * Reading a whole page, the reader can pass over a big designed title (a Pinterest graphic, a magazine headline) and
 * leave an empty band above the ingredients. Each wide empty band there is read again on its own, and what it finds is
 * put back in its place, so the recipe keeps its name.
 */
async function fillGaps(worker, picture, lines) {
  const heading = lines.findIndex(line => INGREDIENTS.test(line.text.trim()));
  const end = heading >= 0 ? heading : lines.findIndex(line => AMOUNT.test(line.text) && !/^\s*\d{1,2}:\d\d/.test(line.text));
  if (end < 1 || !worker.recognize) return lines;
  const tall = lines.slice(0, end + 1).map(line => line.bbox.y1 - line.bbox.y0).sort((a, b) => a - b)[Math.floor((end + 1) / 2)];
  const out = [...lines];
  let added = 0;
  for (let at = end; at > 0 && added < 3; at -= 1) {
    const top = lines[at - 1].bbox.y1 + 2;
    const height = lines[at].bbox.y0 - 2 - top;
    if (height < Math.max(tall * 2.5, 60)) continue;
    added += 1;
    const band = Object.assign(document.createElement('canvas'), { width: picture.width, height });
    band.getContext('2d').drawImage(picture, 0, top, picture.width, height, 0, 0, picture.width, height);
    const moved = box => ({ ...box, y0: box.y0 + top, y1: box.y1 + top });
    const found = ((await worker.recognize(band)).data.lines ?? []).filter(line => line.confidence > 60 && letters(line.text) >= 3)
      .map(line => ({ ...line, bbox: moved(line.bbox), words: line.words.map(word => ({ ...word, bbox: moved(word.bbox) })) }));
    if (found.length) out.splice(out.indexOf(lines[at]), 0, ...found);
  }
  return out;
}

/** What a fraction on its own comes back as, read on its own. */
const UNIT_END = /^(.*?)(tsp|tbsp|thsp|teaspoons?|tablespoons?|cups?|[lI1]bs?|pounds?|oz|ounces?|pinch|dash|cloves?|cans?|sticks?)([.,:;)]?)$/i;
const CLEAN = /^(?:\d{1,3}(?:[.,]\d+)?|\d?[¼½¾⅓⅔⅛]|\d+\/\d|\d+-\d+)$/;
/** "%" is how the reader most often sees "½"; "1%" is "1½". */
const guessed = text => (CLEAN.test(text) ? text : /^\d?%$/.test(text) ? text.replace('%', '½') : '');

/** Each figure and fraction, drawn in the type a recipe is likely set in, to compare a mark in the picture against. */
const SHAPES = ['½', '¼', '¾', '⅓', '⅔', '⅛', '0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '/'];
const FACES = ['system-ui', 'Helvetica, Arial', 'Georgia', '"Times New Roman", Times, serif', 'Verdana', '"Courier New", monospace', 'Roboto, sans-serif'];
const GRID = 20;
/** A mark as a GRID×GRID picture of how much ink each square holds, evened out to compare, and how wide it is for its height. */
function signature(shade, width, x0, y0, x1, y1) {
  const cells = new Float32Array(GRID * GRID);
  const w = x1 - x0; const h = y1 - y0;
  for (let gy = 0; gy < GRID; gy += 1) for (let gx = 0; gx < GRID; gx += 1) {
    let sum = 0; let n = 0;
    for (let y = Math.floor(y0 + gy * h / GRID); y < Math.max(Math.floor(y0 + gy * h / GRID) + 1, Math.floor(y0 + (gy + 1) * h / GRID)); y += 1)
      for (let x = Math.floor(x0 + gx * w / GRID); x < Math.max(Math.floor(x0 + gx * w / GRID) + 1, Math.floor(x0 + (gx + 1) * w / GRID)); x += 1) { sum += shade[y * width + x]; n += 1; }
    cells[gy * GRID + gx] = sum / n;
  }
  let mean = 0; for (const cell of cells) mean += cell; mean /= cells.length;
  let size = 0; for (let at = 0; at < cells.length; at += 1) { cells[at] -= mean; size += cells[at] ** 2; }
  size = Math.sqrt(size) || 1; for (let at = 0; at < cells.length; at += 1) cells[at] /= size;
  return { cells, aspect: w / h };
}
/** Ink from 0 to 1 for each pixel of a canvas; dark marks on light. */
function inkOf(pen, width, height) {
  const { data } = pen.getImageData(0, 0, width, height);
  const ink = new Float32Array(width * height);
  let dark = 255; let light = 0;
  for (let at = 0; at < ink.length; at += 1) { ink[at] = (data[at * 4] + data[at * 4 + 1] + data[at * 4 + 2]) / 3; dark = Math.min(dark, ink[at]); light = Math.max(light, ink[at]); }
  const span = Math.max(1, light - dark);
  for (let at = 0; at < ink.length; at += 1) ink[at] = Math.min(1, Math.max(0, (light - ink[at]) / span * 1.25 - 0.1));
  return { ink, contrast: light - dark };
}
/** The marks across a strip: runs of columns with ink, each trimmed to its own top and bottom. */
function marksIn(ink, width, height) {
  const has = (x, y) => ink[y * width + x] > 0.5;
  const marks = [];
  let open = -1;
  for (let x = 0; x <= width; x += 1) {
    let any = false;
    if (x < width) for (let y = 0; y < height; y += 1) if (has(x, y)) { any = true; break; }
    if (any && open < 0) open = x;
    if (!any && open >= 0) {
      let y0 = height; let y1 = 0;
      for (let y = 0; y < height; y += 1) for (let xx = open; xx < x; xx += 1) if (has(xx, y)) { y0 = Math.min(y0, y); y1 = Math.max(y1, y + 1); }
      marks.push({ x0: open, x1: x, y0, y1 }); open = -1;
    }
  }
  return marks;
}
let shapes = null;
function drawnShapes() {
  if (shapes) return shapes;
  shapes = [];
  const size = 64;
  const pen = Object.assign(document.createElement('canvas'), { width: size * 2, height: size * 2 }).getContext('2d', { willReadFrequently: true });
  for (const face of FACES) for (const shape of SHAPES) {
    pen.fillStyle = '#fff'; pen.fillRect(0, 0, size * 2, size * 2);
    pen.fillStyle = '#000'; pen.font = `${size}px ${face}`; pen.textBaseline = 'middle';
    pen.fillText(shape, size * 0.4, size);
    const { ink } = inkOf(pen, size * 2, size * 2);
    const marks = marksIn(ink, size * 2, size * 2);
    if (!marks.length) continue;
    const box = { x0: marks[0].x0, x1: marks.at(-1).x1, y0: Math.min(...marks.map(mark => mark.y0)), y1: Math.max(...marks.map(mark => mark.y1)) };
    shapes.push({ shape, height: box.y1 - box.y0, ...signature(ink, size * 2, box.x0, box.y0, box.x1, box.y1) });
  }
  // How tall each shape is beside a "1" in the same type: a fraction stands about as tall as a figure, a slash taller.
  return shapes;
}
const VULGAR = { '1/2': '½', '1/4': '¼', '3/4': '¾', '1/3': '⅓', '2/3': '⅔', '1/8': '⅛' };
/** The closest shape to a mark, and how close. */
function closest(ink, width, mark, only) {
  const { cells, aspect } = signature(ink, width, mark.x0, mark.y0, mark.x1, mark.y1);
  let best = { shape: '', score: -1 };
  for (const known of drawnShapes()) {
    if (only && !only.includes(known.shape)) continue;
    let score = 0; for (let at = 0; at < cells.length; at += 1) score += cells[at] * known.cells[at];
    score -= 0.35 * Math.abs(Math.log(aspect / known.aspect));
    if (score > best.score) best = { shape: known.shape, score };
  }
  return best;
}

/** An amount read from the picture by the shape of each mark: "1", "½", or "1½". */
function readAmount(picture, box) {
  const width = Math.max(1, Math.round(box.x1 - box.x0)); const height = Math.max(1, Math.round(box.y1 - box.y0));
  const pen = Object.assign(document.createElement('canvas'), { width, height }).getContext('2d', { willReadFrequently: true });
  pen.drawImage(picture, Math.round(box.x0), Math.round(box.y0), width, height, 0, 0, width, height);
  const { ink, contrast } = inkOf(pen, width, height);
  if (contrast < 60) return '';
  const marks = marksIn(ink, width, height).filter(mark => mark.x1 - mark.x0 >= 1);
  if (!marks.length) return '';
  const tallest = Math.max(...marks.map(mark => mark.y1 - mark.y0));
  // A fraction drawn in parts ("2", then "/3") is one mark: a short piece close to the next one joins it.
  for (let at = 0; at < marks.length - 1; at += 1) {
    const [one, two] = [marks[at], marks[at + 1]];
    const short = one.y1 - one.y0 < tallest * 0.7 || two.y1 - two.y0 < tallest * 0.7;
    if (short && two.x0 - one.x1 <= Math.max(1, tallest * 0.12) && one.y0 < two.y1 && two.y0 < one.y1 + tallest * 0.2) {
      marks.splice(at, 2, { x0: one.x0, x1: two.x1, y0: Math.min(one.y0, two.y0), y1: Math.max(one.y1, two.y1) }); at -= 1;
    }
  }
  let said = '';
  for (const mark of marks) {
    if (mark.y1 - mark.y0 < tallest * 0.55) { if (said) break; continue; } // a bullet, or a speck
    let { shape, score } = closest(ink, width, mark);
    if (score < 0.5 || shape === '/') return '';
    // Fractions look alike at a glance (⅓ and ⅛, ¼ and ¾), so the small figures at the top left and bottom right are matched on their own.
    if ('½¼¾⅓⅔⅛'.includes(shape)) {
      const h = mark.y1 - mark.y0;
      // The fraction's pieces: its top figure, the slash, its bottom figure. A slash runs most of the height.
      const seen = new Uint8Array(width * (mark.y1 + 1));
      const pieces = [];
      for (let y = mark.y0; y < mark.y1; y += 1) for (let x = mark.x0; x < mark.x1; x += 1) {
        if (seen[y * width + x] || ink[y * width + x] <= 0.5) continue;
        const stack = [[x, y]]; const box = { x0: x, x1: x + 1, y0: y, y1: y + 1 }; let count = 0; seen[y * width + x] = 1;
        while (stack.length) {
          const [px, py] = stack.pop(); count += 1;
          box.x0 = Math.min(box.x0, px); box.x1 = Math.max(box.x1, px + 1); box.y0 = Math.min(box.y0, py); box.y1 = Math.max(box.y1, py + 1);
          for (const [nx, ny] of [[px + 1, py], [px - 1, py], [px, py + 1], [px, py - 1], [px + 1, py + 1], [px - 1, py - 1], [px + 1, py - 1], [px - 1, py + 1]]) {
            if (nx < mark.x0 || nx >= mark.x1 || ny < mark.y0 || ny >= mark.y1 || seen[ny * width + nx] || ink[ny * width + nx] <= 0.5) continue;
            seen[ny * width + nx] = 1; stack.push([nx, ny]);
          }
        }
        if (count >= 3) pieces.push(box);
      }
      const figures = pieces.filter(piece => piece.y1 - piece.y0 < h * 0.72).sort((one, two) => (one.y0 + one.y1) - (two.y0 + two.y1));
      // "8" is closed on its left where "3" is open; "1" is a narrow upright.
      const leftSide = box => { let rows = 0; let total = 0; for (let y = Math.floor(box.y0 + (box.y1 - box.y0) * 0.22); y < box.y0 + (box.y1 - box.y0) * 0.78; y += 1) { if (Math.abs(y - (box.y0 + box.y1) / 2) < (box.y1 - box.y0) * 0.12) continue; total += 1; for (let x = box.x0; x < box.x0 + Math.max(1, (box.x1 - box.x0) * 0.3); x += 1) if (ink[y * width + x] > 0.5) { rows += 1; break; } } return rows / Math.max(1, total); };
      const read = (box, choices) => {
        if ((box.x1 - box.x0) / (box.y1 - box.y0) < 0.36 && choices.includes('1')) return '1';
        const figure = closest(ink, width, box, choices).shape;
        return figure === '3' || figure === '8' ? (leftSide(box) > 0.55 && choices.includes('8') ? '8' : '3') : figure;
      };
      const tightIn = (x0, y0, x1, y1) => {
        let box = null;
        for (let y = Math.floor(y0); y < y1; y += 1) for (let x = Math.floor(x0); x < x1; x += 1) if (ink[y * width + x] > 0.5) box = box ? { x0: Math.min(box.x0, x), x1: Math.max(box.x1, x + 1), y0: Math.min(box.y0, y), y1: Math.max(box.y1, y + 1) } : { x0: x, x1: x + 1, y0: y, y1: y + 1 };
        return box && box.y1 - box.y0 > 2 ? box : null;
      };
      let top = ''; let bottom = '';
      if (figures.length >= 2) { top = read(figures[0], ['1', '2', '3']); bottom = read(figures.at(-1), ['2', '3', '4', '8']); }
      else if (figures.length === 1 && (figures[0].y0 + figures[0].y1) / 2 > mark.y0 + h / 2) {
        // The top figure touches the slash: it is read from the top left of what is left.
        bottom = read(figures[0], ['2', '3', '4', '8']);
        const rest = pieces.filter(piece => piece !== figures[0]).sort((one, two) => (two.x1 - two.x0) * (two.y1 - two.y0) - (one.x1 - one.x0) * (one.y1 - one.y0))[0];
        const corner = rest && tightIn(rest.x0, rest.y0, rest.x0 + (rest.x1 - rest.x0) * 0.5, rest.y0 + (rest.y1 - rest.y0) * 0.45);
        top = corner ? read(corner, ['1', '2', '3']) : '1';
      }
      shape = VULGAR[`${top}/${bottom}`] ?? shape;
    }
    said += shape;
  }
  return CLEAN.test(said) || /^\d[¼½¾⅓⅔⅛]$/.test(said) ? said : '';
}

/**
 * The reader is least sure of the amounts, and can't see "½" or "¼" at all: it skips them or reads "%", "Ys" or "2".
 * Each amount it was unsure of, a unit with none in front of it, and a "1" before a plural ("1 cups", which was "1¼")
 * is read again from the picture by shape and put back. One that still can't be read becomes "?", for the cook.
 */
async function fillAmounts(worker, picture, lines) {
  const jobs = [];
  for (const line of lines) {
    const words = line.words.filter(word => word.text.trim());
    words.forEach((word, index) => {
      const parts = word.text.match(UNIT_END);
      if (!parts) return;
      const [, lead, unit] = parts;
      const tall = word.bbox.y1 - word.bbox.y0;
      const y0 = Math.max(0, line.bbox.y0 - tall * 0.15); const y1 = Math.min(picture.height, line.bbox.y1 + tall * 0.15);
      if (lead) {
        // "Ystsp" or "%tsp": the amount and unit run together. The unit's letters are about half a line tall each.
        if ((CLEAN.test(lead) && word.confidence >= 80) || lead.length > 3 || /\p{L}{3,}/u.test(lead)) return;
        const x1 = word.bbox.x1 - (unit.length * tall * 0.5);
        if (x1 - word.bbox.x0 < tall * 0.3) return;
        jobs.push({ x0: word.bbox.x0 - 1, x1, y0, y1, put: amount => { word.text = `${amount} ${word.text.slice(lead.length)}`; }, keep: guessed(lead) });
        return;
      }
      const before = words[index - 1];
      const plural = /s$/i.test(unit) && !/^(?:cloves|cans|sticks)$/i.test(unit);
      if (before && CLEAN.test(before.text) && before.confidence >= 85 && !(before.text === '1' && plural)) return;
      const bullet = before && index === 1 && /^(?:[•·∙●○◦▪■□▢☐*«»©®¢+–-]|[eoc])$/.test(before.text);
      if (before && !bullet && before.text.length <= 4 && !/\p{L}{3}/u.test(before.text) && (letters(before.text) <= 2)) {
        const start = words[index - 2] && letters(words[index - 2].text) <= 1 && !/\d/.test(words[index - 2].text) ? before.bbox.x0 - 1 : before.bbox.x0 - 1;
        jobs.push({ x0: start, x1: word.bbox.x0 - 2, y0, y1, put: amount => { before.text = amount; }, keep: guessed(before.text.replace(/[:;.]$/, '')) });
        return;
      }
      // Nothing in front, or only a bullet: the amount was skipped. Look in the space before the unit.
      if (before && !bullet) return;
      if (!before && index > 0) return;
      const x0 = before ? before.bbox.x1 + 2 : Math.max(0, word.bbox.x0 - tall * 2.2);
      if (word.bbox.x0 - 2 - x0 < tall * 0.4) return;
      jobs.push({ x0, x1: word.bbox.x0 - 2, y0, y1, put: amount => { word.text = `${amount} ${word.text}`; }, keep: '' });
    });
  }
  for (const job of jobs.slice(0, 40)) {
    let amount = '';
    try { amount = readAmount(picture, job); } catch { /* Keep what the reader said. */ }
    job.put(amount || job.keep || '?');
  }
  for (const line of lines) line.text = line.words.map(word => word.text).join(' ');
  return lines;
}

/** Several pictures are read in order, for a recipe too long for one screenshot. */
export async function readPhotos(files, signal, onprogress) {
  const pictures = [];
  for (const file of files) pictures.push(await prepare(file));
  signal.throwIfAborted();
  const module = await import(READER);
  const { createWorker } = module.default ?? module;
  let done = 0;
  const worker = await createWorker('eng', 1, { logger: ({ status, progress }) => status === 'recognizing text' && onprogress?.((done + progress) / pictures.length) });
  const stop = () => worker.terminate();
  signal.addEventListener('abort', stop, { once: true });
  try {
    const pages = [];
    const sure = [];
    for (const picture of pictures) {
      const { data } = await worker.recognize(picture);
      if (data.lines && !pages.length) data.lines = await fillGaps(worker, picture, data.lines);
      if (data.lines) data.lines = await fillAmounts(worker, picture, data.lines);
      if (data.lines) {
        const { lines, confidence } = linesOf(data, picture);
        let text = unwrap(pageText(lines));
        // Read as one block, a card's title above a ruled line can be skipped, leaving the ingredients first. Reading the
        // page's own layout finds it; only the lines above the first one already read are taken from that second reading.
        if (!pages.length && AMOUNT.test(text) && worker.setParameters) {
          await worker.setParameters({ tessedit_pageseg_mode: '3' });
          const again = (await worker.recognize(picture)).data;
          await worker.setParameters({ tessedit_pageseg_mode: '6' });
          const top = lines[0]?.box.y0 ?? 0;
          const above = (again.lines ?? []).filter(line => line.bbox.y1 <= top + 4 && line.confidence > 60).map(line => tidy(line.text.trim())).filter(line => line && !isChrome(line));
          if (above.length) text = `${above.slice(-2).join('\n')}\n${text}`;
          signal.throwIfAborted();
        }
        pages.push(text);
        sure.push(...confidence);
      } else pages.push(unwrap(data.text));
      done++;
      signal.throwIfAborted();
    }
    if (!pages.join('').trim()) throw failure('blank', 'No words in the picture');
    // Printed words are read with confidence in the 80s and 90s. Handwriting comes back as guesses.
    const weight = sure.reduce((sum, [, count]) => sum + count, 0);
    const average = sure.reduce((sum, [value, count]) => sum + value * count, 0) / weight;
    if (weight > 20 && average < 62) throw failure('handwriting', `Unsure of the words (${Math.round(average)})`);
    const order = pages.map((text, index) => ({ text, index, rank: rank(text) }));
    if (pages.length > 1) order.sort((a, b) => a.rank - b.rank || a.index - b.index);
    return order.map(page => page.text).join('\n');
  } finally { signal.removeEventListener('abort', stop); await worker.terminate(); }
}
