/**
 * Drawings for tile marks, on a 96 by 96 grid. `a` is the main color, `b` the second, `f` the tile's own face
 * (used to cut holes). Flat shapes only, built from circles, quarters and rounded blocks.
 */
export const DRAWINGS = {
  mail: ['Mail', /\b(e?-?mail|gmail|inbox|outlook|proton|fastmail)\b|mailto/, '<rect class="a" x="4" y="18" width="88" height="62" rx="14"/><path class="b" d="M4 32a14 14 0 0 1 14-14h60a14 14 0 0 1 14 14L55 57a13 13 0 0 1-14 0Z"/>'],
  calendar: ['Calendar', /\b(calendar|calendly|schedule|booking|appointments?)\b/, '<rect class="a" x="8" y="12" width="80" height="76" rx="16"/><path class="b" d="M8 28a16 16 0 0 1 16-16h48a16 16 0 0 1 16 16v8H8Z"/><circle class="f" cx="29" cy="52" r="6"/><circle class="f" cx="48" cy="52" r="6"/><circle class="f" cx="67" cy="52" r="6"/><circle class="f" cx="29" cy="71" r="6"/><circle class="b" cx="48" cy="71" r="6"/>'],
  files: ['Files', /\b(drive|dropbox|box|files?|docs?|documents?|notion|storage|icloud|onedrive)\b/, '<rect class="b" x="24" y="8" width="60" height="52" rx="12"/><path class="a" d="M6 38a12 12 0 0 1 12-12h16a12 12 0 0 1 9 4l5 6h30a12 12 0 0 1 12 12v28a12 12 0 0 1-12 12H18A12 12 0 0 1 6 76Z"/>'],
  money: ['Money', /\b(invoices?|quickbooks|intuit|bank|banking|pay|paypal|stripe|billing|budget|payroll|tax|finance|venmo|credit)\b/, '<path class="a" d="M14 20A12 12 0 0 1 26 8h44a12 12 0 0 1 12 12v68l-11.300-8-11.300 8-11.400-8-11.300 8-11.400-8L14 88Z"/><rect class="f" x="28" y="24" width="24" height="8" rx="4"/><rect class="f" x="28" y="40" width="40" height="8" rx="4"/><circle class="b" cx="62" cy="62" r="9"/>'],
  design: ['Design', /\b(figma|design|sketch|canva|dribbble|behance|fonts?|colou?rs?|adobe)\b/, '<rect class="a" x="6" y="34" width="56" height="56" rx="14"/><circle class="b" cx="62" cy="34" r="28"/><path class="f" d="M34 34h14a14 14 0 0 1 14 14v14a28 28 0 0 1-28-28Z"/>'],
  weather: ['Weather', /\b(weather|forecast|radar|noaa|climate)\b/, '<circle class="b" cx="61" cy="34" r="26"/><path class="a" d="M24 86a20 20 0 0 1-3-39.800 26 26 0 0 1 49.500 5.800A17.200 17.200 0 0 1 72 86Z"/>'],
  music: ['Music', /\b(spotify|music|soundcloud|radio|podcasts?|bandcamp|audio|tidal)\b/, '<rect class="a" x="8" y="36" width="14" height="34" rx="7"/><rect class="b" x="27" y="16" width="14" height="66" rx="7"/><rect class="a" x="46" y="6" width="14" height="84" rx="7"/><rect class="b" x="65" y="28" width="14" height="44" rx="7"/><circle class="a" cx="89" cy="49" r="6"/>'],
  books: ['Books', /\b(library|books?|worldcat|goodreads|kindle|reading|read|gutenberg|libby|overdrive)\b/, '<rect class="a" x="8" y="12" width="20" height="76" rx="6"/><rect class="b" x="32" y="26" width="16" height="62" rx="6"/><rect class="a" x="56" y="17" width="19" height="72" rx="6" transform="rotate(-15 65 53)"/>'],
  learning: ['Learning', /\b(academy|learn|learning|course|courses|school|class|university|coursera|edu|lessons?)\b/, '<path class="b" d="M22 48h52v20a26 18 0 0 1-52 0Z"/><path class="a" d="M43.500 16.500a10 10 0 0 1 9 0l37 18a4.500 4.500 0 0 1 0 8l-37 18a10 10 0 0 1-9 0l-37-18a4.500 4.500 0 0 1 0-8Z"/>'],
  code: ['Code', /\b(mdn|developers?|github|gitlab|code|codepen|stackoverflow|npm|api|terminal)\b/, '<rect class="a" x="4" y="12" width="88" height="72" rx="18"/><path d="m36 34-14 14 14 14" class="f line"/><rect class="b" x="46" y="54" width="30" height="11" rx="5.500"/>'],
  sheet: ['Spreadsheet', /\b(sheets?|excel|cellwise|airtable|spreadsheets?|csv)\b/, '<rect class="a" x="8" y="8" width="36" height="22" rx="8"/><rect class="a" x="50" y="8" width="38" height="22" rx="8"/><rect class="a" x="8" y="36" width="36" height="22" rx="8"/><rect class="b" x="50" y="36" width="38" height="22" rx="8"/><rect class="a" x="8" y="64" width="36" height="24" rx="8"/><rect class="a" x="50" y="64" width="38" height="24" rx="8"/>'],
  map: ['Map', /\b(maps?|directions|travel|waze|mapquest|places|osm|openstreetmap)\b/, '<ellipse class="b" cx="48" cy="78" rx="34" ry="13"/><path class="a" d="M48 80C30 62 18 50 18 35a30 30 0 0 1 60 0c0 15-12 27-30 45Z"/><circle class="f" cx="48" cy="35" r="11"/>'],
  video: ['Video', /\b(youtube|video|vimeo|netflix|tv|movies?|film|films|hulu|twitch|pbs|watch|imdb|fandango)\b/, '<rect class="a" x="4" y="16" width="88" height="64" rx="20"/><path class="b" d="M38 37.500a5 5 0 0 1 7.500-4.300l18 10.500a5 5 0 0 1 0 8.600l-18 10.500a5 5 0 0 1-7.500-4.300Z"/>'],
  news: ['News', /\b(news|times|post|journal|daily|npr|bbc|reuters|ap|magazine|blog)\b/, '<rect class="a" x="6" y="10" width="84" height="76" rx="14"/><rect class="b" x="18" y="24" width="26" height="30" rx="6"/><rect class="f" x="52" y="24" width="26" height="8" rx="4"/><rect class="f" x="52" y="40" width="26" height="8" rx="4"/><rect class="f" x="18" y="64" width="60" height="8" rx="4"/>'],
  shop: ['Shopping', /\b(shop|store|amazon|etsy|ebay|target|walmart|market|orders?|grocery|groceries|hardware|home ?depot|lowe'?s)\b/, '<path d="M33 40V25a15 15 0 0 1 30 0v15" class="b line"/><path class="a" d="M12 43a10 10 0 0 1 10-9h52a10 10 0 0 1 10 9l4 36a10 10 0 0 1-10 11H18A10 10 0 0 1 8 79Z"/>'],
  chat: ['Chat', /\b(chat|slack|messages?|discord|teams|whatsapp|messenger|signal|telegram|meet|zoom|call)\b/, '<path class="b" d="M62 30h12a18 18 0 0 1 18 18v10a18 18 0 0 1-7 14v15L70 76h-8a18 18 0 0 1-18-18V48a18 18 0 0 1 18-18Z"/><path class="a" d="M26 10h26a22 22 0 0 1 0 44H35L16 70V51A22 22 0 0 1 26 10Z"/>'],
  photos: ['Photos', /\b(photos?|pictures?|images?|camera|flickr|instagram|unsplash|gallery)\b/, '<rect class="a" x="6" y="12" width="84" height="72" rx="18"/><circle class="b" cx="66" cy="34" r="10"/><path class="f" d="M16 74 35 46a6 6 0 0 1 10 0l10 14 5-6a6 6 0 0 1 9 0l12 16a14 14 0 0 1-7 4Z"/>'],
  food: ['Food', /\b(recipes?|cook|cookbook|food|kitchen|restaurant|menu|baking|seriouseats|dinner)\b/, '<path class="a" d="M6 46h84a42 42 0 0 1-24 38v2a4 4 0 0 1-4 4H34a4 4 0 0 1-4-4v-2A42 42 0 0 1 6 46Z"/><circle class="b" cx="35" cy="26" r="13"/><path class="b" d="M54 39V22a17 17 0 0 1 17-17h1v17a17 17 0 0 1-17 17Z"/>'],
  health: ['Health', /\b(health|doctor|clinic|fitness|fit|workout|gym|run|running|strava|medical|pharmacy)\b/, '<path class="a" d="M48 86 14 52a22 22 0 0 1 34-28 22 22 0 0 1 34 28Z"/><path class="b" d="M42 34h12v12h12v12H54v12H42V58H30V46h12Z"/>'],
  home: ['Home', /\b(home|house|rent|mortgage|zillow|utilities|electric|water|insurance)\b/, '<path class="a" d="M41 9a11 11 0 0 1 14 0l29 24a12 12 0 0 1 4 9v34a12 12 0 0 1-12 12H20A12 12 0 0 1 8 76V42a12 12 0 0 1 4-9Z"/><path class="b" d="M34 88V62a14 14 0 0 1 28 0v26Z"/>'],
  outdoors: ['Outdoors', /\b(parks?|nps|trails?|hiking|hike|camping|camp|alltrails|outdoors|recreation|mountain)\b/, '<circle class="b" cx="70" cy="25" r="15"/><path class="a" d="M4 78 33 27a9 9 0 0 1 16 0l14 25 4-6a8 8 0 0 1 13 0l14 32a6 6 0 0 1-6 10H10A6 6 0 0 1 4 78Z"/>'],
  garden: ['Garden', /\b(garden|gardening|plants?|seeds?|farm|nursery|extension|flowers?)\b/, '<rect class="b" x="43" y="42" width="10" height="48" rx="5"/><path class="a" d="M48 62A36 36 0 0 1 12 26V14h6a34 34 0 0 1 30 34Z"/><path class="a" d="M50 76a32 32 0 0 1 32-32h8v4a30 30 0 0 1-30 30H50Z"/>'],
  tickets: ['Events', /\b(tickets?|events?|eventbrite|concerts?|theat(er|re)|sports?|games?|espn)\b/, '<path class="a" d="M4 32a12 12 0 0 1 12-12h64a12 12 0 0 1 12 12v5a11 11 0 0 0 0 22v5a12 12 0 0 1-12 12H16A12 12 0 0 1 4 64v-5a11 11 0 0 0 0-22Z"/><circle class="b" cx="40" cy="48" r="13"/><rect class="f" x="64" y="30" width="6" height="10" rx="3"/><rect class="f" x="64" y="43" width="6" height="10" rx="3"/><rect class="f" x="64" y="56" width="6" height="10" rx="3"/>'],
  tasks: ['Tasks', /\b(tasks?|todo|todoist|trello|asana|projects|jira|linear|basecamp|monday)\b/, '<rect class="a" x="8" y="8" width="80" height="80" rx="24"/><path d="m30 50 13 13 24-28" class="b line"/>'],
  search: ['Search', /\b(google|search|duckduckgo|bing|wikipedia|wiki|encyclopedia)\b/, '<path d="m62 62 22 22" class="b line thick"/><circle class="a" cx="41" cy="41" r="35"/><circle class="f" cx="41" cy="41" r="17"/>'],
  chart: ['Charts', /\b(analytics|stats|statistics|reports?|dashboard|metrics|ads|seo|insights)\b/, '<rect class="a" x="8" y="48" width="22" height="40" rx="9"/><rect class="b" x="37" y="28" width="22" height="60" rx="9"/><rect class="a" x="66" y="8" width="22" height="80" rx="9"/>']
};

const quarter = (x, y, size, turn, tone) => `<path class="${tone}" transform="translate(${x} ${y}) rotate(${turn * 90} ${size / 2} ${size / 2})" d="M0 0h${size}a${size} ${size} 0 0 1-${size} ${size}Z"/>`;
const tones = ['a', 'b'];

/** Marks for sites we have no drawing for. `pick(n)` returns the next number below n, fixed by the site's name. */
export const PATTERNS = [
  function quarters(pick) {
    const accent = pick(4);
    return [0, 1, 2, 3].map(cell => quarter(6 + (cell % 2) * 43, 6 + (cell >> 1) * 43, 41, pick(4), tones[Number(cell === accent)])).join('');
  },
  function petals(pick) {
    const count = [4, 6, 8][pick(3)];
    const width = { 4: 15, 6: 12, 8: 9 }[count];
    return Array.from({ length: count }, (_, index) => `<ellipse class="${count > 4 && index % 2 ? 'b' : 'a'}" cx="48" cy="25" rx="${width}" ry="21" transform="rotate(${(360 / count) * index + (count === 4 ? 45 : 0)} 48 48)"/>`).join('') + `<circle class="${count > 4 ? 'f' : 'b'}" cx="48" cy="48" r="${count > 4 ? 8 : 12}"/>`;
  },
  function arches(pick) {
    const turn = pick(4) * 90;
    return `<g transform="rotate(${turn} 48 48)"><path class="a" d="M6 84V48a42 42 0 0 1 84 0v36a5 5 0 0 1-5 5H11a5 5 0 0 1-5-5Z"/><path class="f" d="M22 89V48a26 26 0 0 1 52 0v41Z"/><path class="b" d="M34 89V49a14 14 0 0 1 28 0v40Z"/></g>`;
  },
  function dots(pick) {
    const bars = [pick(3), pick(3), pick(3)];
    return [0, 1, 2].map(row => [0, 1, 2].map(column => {
      if (bars[row] === column && column < 2) return `<rect class="b" x="${7 + column * 29}" y="${7 + row * 29}" width="53" height="24" rx="12"/>`;
      return bars[row] < 2 && bars[row] + 1 === column ? '' : `<circle class="a" cx="${19 + column * 29}" cy="${19 + row * 29}" r="12"/>`;
    }).join('')).join('');
  },
  function overlap(pick) {
    const upright = pick(2) * 90;
    return `<g transform="rotate(${upright} 48 48)"><circle class="a" cx="34" cy="48" r="29"/><circle class="b" cx="62" cy="48" r="29"/><path class="f" d="M48 22.600a29 29 0 0 1 0 50.800 29 29 0 0 1 0-50.800Z"/></g>`;
  },
  function halves(pick) {
    const flip = [pick(2), pick(2), pick(2)];
    return flip.map((side, row) => `<path class="${tones[Number(row === 1)]}" transform="translate(6 ${6 + row * 29}) rotate(${side * 180} 42 13)" d="M0 0h71a13 13 0 0 1 0 26H26A26 26 0 0 1 0 0Z"/>`).join('');
  },
  function pinwheel(pick) {
    const turn = pick(2) ? 'translate(96 0) scale(-1 1)' : '';
    return `<g transform="${turn}">${[0, 1, 2, 3].map(index => `<path class="${tones[index % 2]}" transform="rotate(${index * 90} 48 48)" d="M48 48V6h4a38 38 0 0 1 38 38v4Z"/>`).join('')}</g>`;
  }
];
