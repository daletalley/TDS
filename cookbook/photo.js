/** Reads the words in a photo or screenshot. The picture stays on this device; only the reader itself is downloaded, the first time. */
const READER = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.esm.min.js';
const LARGEST = 2600;

/** Small pictures are enlarged and dark screenshots turned light, because the reader does best with large dark letters. */
async function prepare(file) {
  const picture = await createImageBitmap(file);
  const longest = Math.max(picture.width, picture.height);
  const scale = Math.min(LARGEST / longest, longest < 1300 ? 2 : 1);
  const canvas = Object.assign(document.createElement('canvas'), { width: Math.round(picture.width * scale), height: Math.round(picture.height * scale) });
  const pen = canvas.getContext('2d', { willReadFrequently: true });
  pen.drawImage(picture, 0, 0, canvas.width, canvas.height);
  picture.close();
  const { data } = pen.getImageData(0, 0, canvas.width, canvas.height);
  let light = 0; let seen = 0;
  for (let at = 0; at < data.length; at += 4 * 97) { light += data[at] + data[at + 1] + data[at + 2]; seen += 3; }
  if (light / seen < 110) { pen.globalCompositeOperation = 'difference'; pen.fillStyle = '#fff'; pen.fillRect(0, 0, canvas.width, canvas.height); }
  return canvas;
}

const STARTS = /^\s*(?:[-*•▢☐◦–©®»«]|[oe]\s(?=[\d¼½¾⅓⅔⅛])|\[\s?\]|(?:step\s*)?\d{1,2}\s*[.):]\s)/i;
const AMOUNT = /^\s*[\d¼½¾⅓⅔⅛]/;
const TIME = /^\s*\d+(?:\s*(?:-|–|to)\s*\d+)?\s*(?:°|degrees|min|minutes?|hours?|hrs?|seconds?|F\b|C\b)/i;
/** A picture breaks long lines where the screen did. This puts them back together, so one step stays one step. */
export function unwrap(text) {
  const lines = text.split(/\r?\n/).map(line => line.trim());
  const widest = Math.max(...lines.map(line => line.length), 0);
  return lines.reduce((joined, line, index) => {
    const before = lines[index - 1] ?? '';
    if (!line) return joined;
    const open = before && !/[.!?:]$/.test(before) && !STARTS.test(line);
    const runsOn = open && (/^[a-z(,]/.test(line) || (before.length > widest * .7 && before.length > 28 && (!AMOUNT.test(line) || TIME.test(line))) || /[,(&]$|\b(?:and|or|the|a|with|for|to|of|until|in)$/i.test(before));
    if (runsOn && joined.length) joined[joined.length - 1] += ` ${line}`; else joined.push(line);
    return joined;
  }, []).join('\n').replace(/^[©®e¢o»«°*]\s+(?=[\d¼½¾⅓⅔⅛A-Z])/gm, '- ');
}

/** Several pictures are read in order, for a recipe too long for one screenshot. */
export async function readPhotos(files, signal, onprogress) {
  const pictures = [];
  for (const file of files) pictures.push(await prepare(file));
  signal.throwIfAborted();
  const module = await import(READER);
  const { createWorker } = module.default ?? module;
  let done = 0;
  const worker = await createWorker('eng', 1, { logger: ({ status, progress }) => status === 'recognizing text' && onprogress((done + progress) / pictures.length) });
  const stop = () => worker.terminate();
  signal.addEventListener('abort', stop, { once: true });
  try {
    const pages = [];
    for (const picture of pictures) { pages.push(unwrap((await worker.recognize(picture)).data.text)); done++; signal.throwIfAborted(); }
    return pages.join('\n');
  } finally { signal.removeEventListener('abort', stop); await worker.terminate(); }
}
