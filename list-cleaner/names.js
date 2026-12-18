/** Fixes names typed in one case. Initials, abbreviations and spellings that could go two ways are left alone. */
import { STATE_CODES } from './states.js';

const set = text => new Set(text.split(' '));
/** Always in capitals. */
const ABBREVIATIONS = set('LLC LLP PLLC HVAC USA NYC KCMO KCK KC DDS DVM CPA CEO CFO MBA BBQ ATM IBM KPMG UPS USPS YMCA YWCA AAA ABC NBC CBS NBA NFL BMW GMC KFC CVS ATT NASA FBI IRS VFW UMKC HOA DBA VIP TV RV II III');
/** In capitals only at the end, where they are a title or a type of business. */
const ENDINGS = set('MD RN PA PC LP NP PT IV');
const LONE = set('LA SF DC');
const FIXED = { PHD: 'PhD', ESQ: 'Esq', JR: 'Jr', SR: 'Sr', INC: 'Inc', CO: 'Co', LTD: 'Ltd', CORP: 'Corp', ST: 'St', MR: 'Mr', MRS: 'Mrs', MS: 'Ms', DR: 'Dr', MT: 'Mt', FT: 'Ft', NG: 'Ng' };
const SHORT_NAMES = set('ANN ANA ADA AMY AVA BEN BOB DAN DON EVA EVE GUS IAN IDA IVY JAN JAY JIM JOE JON KAY KEN KIM LEE LEO LIZ MAX MEG MIA PAM PAT RAY RON ROY SAM SUE TED TIM TOM ZOE ALAN ALEX ANNA ANNE BETH BILL CARL CARA CHAD COLE CORA DALE DANA DAVE DAWN DEAN DREW EMMA ERIC ERIN EVAN FRED GARY GINA GREG HUGO JACK JAKE JANE JEAN JEFF JILL JOAN JOEL JOHN JOSE JOSH JUAN JUDY KARL KATE KATY KURT KYLE LARA LEAH LENA LISA LOIS LORI LUCY LUIS LUKE LYNN MARC MARK MARY MATT MIKE NEIL NICK NINA NOAH NORA OMAR OWEN PAUL PETE PHIL ROSA ROSE ROSS RUTH RYAN SARA SEAN TARA TESS THEO TINA TODD TONY TROY VERA WADE WILL ZACH');
/** Real two-letter names and particles. Any other pair of letters is probably initials. */
const TWO_LETTERS = set('AL BO CY DE DI DO DU ED EL HO HU JO LA LE LI LO LU MA MO OF OZ TY VI VU WU XU YU');
const THREE_LETTERS = set('ACE AIR ALL AND ART BAR BAY BIG BOX CAB CAR CAT CUT DAY DEN DOG DRY EYE FAR FIT FIX FLY FOR FOX FUN GAS GEM GYM HOT ICE INN JAW JET JOB JOY KEY LAW LOT LOW MAN MED MOM MOW NEW OAK OIL OLD ONE OUR OUT PAY PET PIE PRO RED RUG SEA SIX SKY SPA SUN TAN TAP TAX TEA TEN THE TOP TOY TWO VAN WAX WAY WEB YOU ZEN');
const BUSINESS = set('LLC LLP PLLC INC CO CORP LTD COMPANY SERVICES SERVICE PLUMBING HEATING COOLING HVAC ELECTRIC ELECTRICAL CONSTRUCTION ROOFING PAINTING LANDSCAPING CLEANING MASONRY FLOORING FLOORS GROUP PARTNERS ASSOCIATES ADVISORS CONSULTING SOLUTIONS BANK STORE SHOP MARKET SUPPLY AUTO REPAIR MOTORS DENTAL CLINIC BAKERY CAFE GRILL RESTAURANT SALON STUDIO REALTY PROPERTIES INSURANCE FARMS INDUSTRIES');
const PARTICLES = set('VAN VON DER DEN DE LA LAS LOS DEL DELLA DI DA DOS DAS DU LE TER TEN BIN AL EL Y');
const JOINERS = set('AND OF THE FOR');
/** Spelled more than one way, like Macdonald and MacDonald. The typed capitals have hidden which. */
const SPELLINGS = set('MACDONALD MACGREGOR MACLEOD MACARTHUR MACINTYRE MACKENZIE MACDOUGALL MACMILLAN MACNEIL MACPHERSON OBRIEN OCONNOR OCONNELL ONEAL ONEIL ONEILL OREILLY OHARA ODONNELL OMALLEY OKEEFE OLEARY OFALLON OSULLIVAN OGRADY OROURKE OTOOLE DEANDRE DESHAWN DEMARCUS LEBRON');

const isOneCase = value => value.length > 1 && (value === value.toUpperCase()) !== (value === value.toLowerCase());
const lettersOf = word => word.replace(/[^\p{L}]/gu, '').toUpperCase();
const capitalize = word => word.toLowerCase()
  .replace(/(^|['’.\-/&(])(\p{L})/gu, (_, before, letter) => before + letter.toUpperCase())
  .replace(/(['’])S\b/g, '$1s')
  .replace(/\bMc(\p{L})/u, (_, letter) => `Mc${letter.toUpperCase()}`);

/** One word of a longer name. Returns null when its capitals can't be settled. */
function fixWord(word, { kind, business, position, last, lower }) {
  const letters = lettersOf(word);
  if (kind === 'name' && !business && position > 0 && !last && PARTICLES.has(letters)) return lower.has(letters) ? word.toLowerCase() : null;
  if (letters.length < 2) return word.toUpperCase();
  if (/\d/.test(word)) return word === word.toUpperCase() ? word : null;
  if (kind === 'city' && last && position > 0 && STATE_CODES.has(letters)) return word.toUpperCase();
  if (FIXED[letters]) return word.replace(/\p{L}+/u, FIXED[letters]);
  if (ABBREVIATIONS.has(letters) || (last && position > 0 && ENDINGS.has(letters))) return word.toUpperCase();
  if (business && position > 0 && JOINERS.has(letters)) return word.toLowerCase();
  if (word.includes('-') || /['’.]/.test(word)) return capitalize(word);
  if (letters.length === 2 && !TWO_LETTERS.has(letters)) return null;
  if (!/[AEIOUYÀ-Þ]/.test(letters)) return null;
  if (business && letters.length === 3 && !THREE_LETTERS.has(letters)) return null;
  return capitalize(word);
}

const oneCase = word => /^\p{L}$/u.test(word) ? word === word.toLowerCase() : isOneCase(word);
/**
 * A person's name typed partly in one case, like "john SMITH": each word typed all in one case is fixed on its own,
 * and words already written with care (Smith, McDonald, DeShawn, Mary-Kate) are kept exactly as typed.
 */
function mixedName(value, lower, typed) {
  // "jOHN" is Caps Lock left on: one small letter, then capitals. Turn it round, then read the name as usual.
  const unlocked = value.replace(/(?<!\S)\p{Ll}\p{Lu}{2,}(?!\S)/gu, word => word[0].toUpperCase() + word.slice(1).toLowerCase());
  if (unlocked !== value) return mixedName(unlocked, lower, typed);
  const words = value.split(/(\s+)/);
  const real = words.filter(word => word.trim());
  if (!real.some(oneCase)) return /\p{Ll}\p{Lu}{2}/u.test(value) ? typed : { value };
  // A word that starts small and then shouts, like "jOHN", has no telling which part was meant.
  if (real.some(word => !oneCase(word) && /^\P{Lu}*\p{Ll}/u.test(word))) return typed;
  let position = -1;
  const fixed = words.map(word => {
    if (!word.trim()) return word;
    position += 1;
    return oneCase(word) ? fixWord(word, { kind: 'name', business: false, position, last: position === real.length - 1, lower }) : word;
  });
  return fixed.includes(null) ? typed : { value: fixed.join('') };
}

/** The particles this list writes in lowercase, as in "Anna van der Berg". Without an example there is no telling. */
export function findParticles(values) {
  const found = new Set();
  for (const value of values) if (!isOneCase(value)) value.trim().split(/\s+/).slice(1, -1).forEach(word => { if (word === word.toLowerCase() && PARTICLES.has(lettersOf(word))) found.add(lettersOf(word)); });
  return found;
}

/**
 * Names that can't be settled stay as typed. They are marked in the full list, but not worth stopping someone for.
 * @param kind   'name', 'business' or 'city'
 * @param lower  from findParticles
 * @returns { value, question }: the value is unchanged when there is a question
 */
export function fixCapitals(value, kind, lower = new Set()) {
  const typed = { value, question: { text: 'These capitals may be wrong.', quiet: true } };
  if (!isOneCase(value)) return kind === 'name' ? mixedName(value, lower, typed) : { value };
  const words = value.split(/(\s+)/);
  const real = words.filter(word => word.trim());
  const spelled = real.find(word => SPELLINGS.has(lettersOf(word)) && !/['’]/.test(word));
  if (lettersOf(value) === 'LEESSUMMIT' && /['’]/.test(value)) return { value: "Lee's Summit" };
  if (spelled || lettersOf(value) === 'LEESSUMMIT') return typed;
  const lone = lettersOf(value);
  if (real.length === 1 && lone.length <= 4 && lone.length > 1 && !/[-'’.]/.test(value)) {
    if (ABBREVIATIONS.has(lone) || LONE.has(lone)) return { value: value.toUpperCase() };
    if (kind === 'name' && (SHORT_NAMES.has(lone) || TWO_LETTERS.has(lone))) return { value: capitalize(value) };
    if (value === value.toUpperCase() || kind === 'business' || lone.length === 2 || !/[AEIOUY]/.test(lone)) return typed;
  }
  const business = kind === 'business' || real.some(word => BUSINESS.has(lettersOf(word)));
  let position = -1;
  const fixed = words.map(word => {
    if (!word.trim()) return word;
    position += 1;
    return fixWord(word, { kind, business, position, last: position === real.length - 1, lower });
  });
  return fixed.includes(null) ? typed : { value: fixed.join('') };
}
