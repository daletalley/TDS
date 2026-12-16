/** Code 128 barcodes. Text uses set B; runs of digits switch to set C, which packs two digits per symbol. */
const PATTERNS = ('212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 123122 123221 223211 221132 '
  + '221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 212321 232121 111323 131123 131321 112313 132113 132311 211313 '
  + '231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 '
  + '314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 '
  + '111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 '
  + '114131 311141 411131 211412 211214 211232 2331112').split(' ');
const CODE_C = 99;
const CODE_B = 100;
const START_B = 104;
const START_C = 105;
const STOP = 106;

export const canEncode = text => /^[\x20-\x7e]+$/.test(text);

function symbols(text) {
  const values = [];
  let set = '';
  for (let index = 0; index < text.length;) {
    const digits = /^\d+/.exec(text.slice(index))?.[0].length ?? 0;
    const atEdge = index === 0 || index + digits === text.length;
    const packs = set === 'C' ? digits >= 2 : digits >= (atEdge ? 4 : 6);
    // An odd run starts in set B, so that the rest pairs up evenly.
    const wanted = packs && (set === 'C' || digits % 2 === 0) ? 'C' : 'B';
    if (wanted !== set) {
      values.push(set ? { B: CODE_B, C: CODE_C }[wanted] : { B: START_B, C: START_C }[wanted]);
      set = wanted;
    }
    if (set === 'C') { values.push(Number(text.slice(index, index + 2))); index += 2; }
    else { values.push(text.charCodeAt(index) - 32); index += 1; }
  }
  return values;
}

/** Alternating bar and space widths, starting with a bar. Quiet zones are up to the drawing. */
export function encodeCode128(text) {
  if (!canEncode(text)) throw new RangeError('Code 128 needs plain letters, numbers, and punctuation.');
  const values = symbols(text);
  const check = values.reduce((sum, value, index) => sum + value * Math.max(index, 1), 0) % 103;
  return [...values, check, STOP].flatMap(value => [...PATTERNS[value]].map(Number));
}
