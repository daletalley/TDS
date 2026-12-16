/** Zip files, which is what an Excel workbook is, with the browser's own compression. */
const TOO_BIG = 200 * 1024 * 1024;
export const UNREADABLE = 'That Excel file can’t be read. Open it in Excel, copy the rows, and paste them here.';

/** The files inside a zip, by name: { method, start, size }. */
export function listFiles(buffer) {
  const view = new DataView(buffer);
  let end = buffer.byteLength - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end -= 1;
  if (end < 0) throw new Error(UNREADABLE);
  const files = new Map();
  let at = view.getUint32(end + 16, true);
  for (let left = view.getUint16(end + 10, true); left > 0; left -= 1) {
    const nameLength = view.getUint16(at + 28, true);
    const name = new TextDecoder().decode(new Uint8Array(buffer, at + 46, nameLength));
    const local = view.getUint32(at + 42, true);
    files.set(name, { method: view.getUint16(at + 10, true), size: view.getUint32(at + 20, true), start: local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true) });
    at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
  }
  return files;
}

export async function unzip(buffer, { method, start, size }) {
  const packed = new Uint8Array(buffer, start, size);
  if (method === 0) return new TextDecoder().decode(packed);
  if (method !== 8) throw new Error(UNREADABLE);
  const reader = new Blob([packed]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  const decoder = new TextDecoder();
  let text = '';
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    total += value.length;
    if (total > TOO_BIG) { reader.cancel(); throw new Error('That file is too big to open here. Split it into smaller lists and try again.'); }
    text += decoder.decode(value, { stream: true });
  }
}

const CRC = Uint32Array.from({ length: 256 }, (_, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit += 1) value = value & 1 ? (value >>> 1) ^ 0xedb88320 : value >>> 1;
  return value;
});
function checksum(bytes) {
  let value = 0xffffffff;
  for (const byte of bytes) value = CRC[(value ^ byte) & 255] ^ (value >>> 8);
  return (value ^ 0xffffffff) >>> 0;
}

/** @param files { name: text } @returns the zip as bytes */
export async function zip(files) {
  const parts = [];
  const directory = [];
  let offset = 0;
  for (const [path, text] of Object.entries(files)) {
    const name = new TextEncoder().encode(path);
    const data = new TextEncoder().encode(text);
    const packed = new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer());
    // Version 2.0, UTF-8 names, deflate, and a fixed date of January 1, 1980.
    const shared = [[20, 2], [0x800, 2], [8, 2], [0, 2], [33, 2], [checksum(data), 4], [packed.length, 4], [data.length, 4], [name.length, 2], [0, 2]];
    const local = fields([[0x04034b50, 4], ...shared]);
    parts.push(local, name, packed);
    directory.push(fields([[0x02014b50, 4], [20, 2], ...shared, [0, 2], [0, 2], [0, 2], [0, 4], [offset, 4]]), name);
    offset += local.length + name.length + packed.length;
  }
  const size = directory.reduce((sum, part) => sum + part.length, 0);
  const count = Object.keys(files).length;
  return join([...parts, ...directory, fields([[0x06054b50, 4], [0, 2], [0, 2], [count, 2], [count, 2], [size, 4], [offset, 4], [0, 2]])]);
}
function fields(list) {
  const bytes = new Uint8Array(list.reduce((sum, [, size]) => sum + size, 0));
  const view = new DataView(bytes.buffer);
  let at = 0;
  for (const [value, size] of list) { if (size === 2) view.setUint16(at, value, true); else view.setUint32(at, value, true); at += size; }
  return bytes;
}
function join(parts) {
  const bytes = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) { bytes.set(part, at); at += part.length; }
  return bytes;
}
