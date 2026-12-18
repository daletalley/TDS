/* The sample website in the hero, drawn for whatever name is typed. */
(() => {
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const coarse = matchMedia('(pointer: coarse)');
  const EASE = 'cubic-bezier(.22,1,.36,1)';
  const el = (tag, className, text) => { const node = document.createElement(tag); if (className) node.className = className; if (text) node.textContent = text; return node; };

  // ---- A sample website for whatever name is typed. The artwork is in layers, so each part can move by itself.
  const layer = (name, inside, box) => `<svg class="${name}" viewBox="${box}" preserveAspectRatio="xMidYMid slice">${inside}</svg>`;
  const strands = Array.from({ length: 30 }, (_, i) => {
    const t = i / 29, hue = [[74, 22, 52], [163, 52, 74], [232, 130, 88]], at = t * 1.999, a = hue[Math.floor(at)], b = hue[Math.floor(at) + 1], mix = a.map((v, n) => Math.round(v + (b[n] - v) * (at % 1)));
    return `<path pathLength="1" style="--i:${i}" d="M${430 + i * 19} -40 C${120 + i * 34} 240 ${760 + i * 6} 430 ${250 + i * 25} 960" stroke="rgb(${mix})"/>`;
  });
  const lock = first => `<svg class="strands" viewBox="0 0 1000 900" preserveAspectRatio="xMidYMid slice" fill="none" stroke-width="15" stroke-linecap="round">${strands.filter((_, i) => i % 3 === first).join('')}</svg>`;
  const wheel = '<svg class="wheel" viewBox="0 0 132 132"><circle cx="66" cy="66" r="66" fill="#1c1413"/><circle cx="66" cy="66" r="36" fill="#fff3e0"/><circle cx="66" cy="66" r="13" fill="#e23d22"/><g fill="#1c1413"><circle cx="66" cy="42" r="4.5"/><circle cx="89" cy="58.5" r="4.5"/><circle cx="80" cy="86" r="4.5"/><circle cx="52" cy="86" r="4.5"/><circle cx="43" cy="58.5" r="4.5"/></g></svg>';
  const TILES = [
    ['#ff6b4a', '<circle cx="150" cy="150" r="150" fill="#ffe9d6"/>'], ['none', '<path d="M0 300V0a300 300 0 0 1 300 300Z" fill="#ffc53d"/>'], ['#bfe8d4', '<path d="M0 300a150 150 0 0 1 300 0Z" fill="#2b22a8"/>'],
    ['none', '<path d="M0 0h300L0 300Z" fill="#bfe8d4"/>'], ['#ffe9d6', '<circle cx="150" cy="150" r="92" fill="#ff6b4a"/>'], ['none', '<path d="M300 0v300H0A300 300 0 0 1 300 0Z" fill="#ff9fc0"/>'],
    ['none', '<path d="M0 300A300 300 0 0 1 300 0v300Z" fill="#ffc53d"/>'], ['#2b22a8', '<path d="M0 0h150v300H0Z" fill="#ff9fc0"/>'], ['none', '<circle cx="150" cy="150" r="150" fill="#ff6b4a"/><path d="M150 0a150 150 0 0 1 0 300Z" fill="#ffe9d6"/>']
  ].map(([back, shape], i) => `<i style="--i:${i};background:${back}"><svg viewBox="0 0 300 300">${shape}</svg></i>`).join('');
  const HOUSE = '0 0 800 700', CAR = '0 0 900 420';
  const LOOKS = {
    food: { line: 'Breakfast all day. Pie until it’s gone.', act: 'See the menu', also: 'Call', links: ['Menu', 'Hours', 'Find us'], art: '<img src="assets/sample-bread.svg?v=20261216a" width="1600" height="900" alt="">' + '<svg class="steam" viewBox="0 0 60 200"><path d="M30 190C2 150 58 120 30 82S48 26 28 10" fill="none" stroke="#fff" stroke-width="13" stroke-linecap="round"/></svg>'.repeat(3) },
    auto: { line: 'Straight answers. Straight fenders.', act: 'Call the shop', also: 'Directions', links: ['Repairs', 'Hours', 'Find us'], art: layer('shade', '<ellipse cx="455" cy="376" rx="440" ry="12" fill="#a82412"/>', CAR) + '<i class="puff"></i><i class="puff"></i>' + layer('car', '<path d="M34 300c0-52 26-70 94-82l120-20c54-66 124-94 226-94 104 0 168 36 226 98l106 20c48 10 64 34 64 78 0 14-6 22-20 22H56c-14 0-22-8-22-22Z" fill="#fff3e0"/><path d="M34 300c0-16 2-28 8-38h820c6 10 8 22 8 38 0 14-6 22-20 22H56c-14 0-22-8-22-22Z" fill="#1c1413"/><path d="M290 196c44-44 92-62 152-64v66Z M464 132c88 0 138 24 186 68l-186-2Z" fill="#1c1413"/><path d="M318 190c34-30 64-42 98-46l-38 48Z M500 134l60 10-44 54h-36Z" fill="#fff" opacity=".2"/><rect x="480" y="222" width="46" height="9" rx="4.5" fill="#1c1413"/><path d="M846 232h-34c-8 0-12 8-8 16h62c-2-8-8-14-20-16Z" fill="#ffc53d"/><path d="M52 240h22v18H44c0-8 2-14 8-18Z" fill="#ff8a5c"/>', CAR) + wheel + wheel },
    salon: { line: 'Cut, color, and a good hour to yourself.', act: 'Book a chair', also: 'Call', links: ['Services', 'Stylists', 'Find us'], art: lock(0) + lock(1) + lock(2) },
    home: { line: 'Leaks, wires, and the thing in the attic.', act: 'Get someone out', also: 'Call', links: ['Services', 'Areas', 'Reviews'], art: '<i class="sun"></i>' + layer('land', '<ellipse cx="400" cy="650" rx="520" ry="90" fill="#08383d"/><g fill="#0a4a4f"><circle cx="90" cy="470" r="92"/><circle cx="160" cy="530" r="74"/><rect x="92" y="500" width="22" height="130"/></g>', HOUSE) + '<i class="smoke"></i><i class="smoke"></i><i class="smoke"></i>' + layer('house', '<rect x="520" y="130" width="54" height="130" fill="#d9583b"/><path d="M190 320h420v310H190Z" fill="#f6ead2"/><path d="M610 320h60v310h-60Z" fill="#dccba8"/><path d="M400 120 144 340h60L400 176l196 164h92Z" fill="#e66a45"/><path d="M400 176 218 328h364Z" fill="#f6ead2"/><g fill="#b98a3c"><circle cx="400" cy="262" r="32"/><rect x="236" y="380" width="104" height="104"/><rect x="460" y="380" width="104" height="104"/></g><path d="M360 630V500c0-24 18-40 40-40s40 16 40 40v130Z" fill="#0a4a4f"/><circle cx="424" cy="556" r="6" fill="#ffc94d"/><path d="M372 630h56l44 60H328Z" fill="#dccba8"/>', HOUSE) + '<i class="lamp"></i><i class="lamp"></i><i class="lamp"></i>' + layer('panes', '<path d="M288 380v104M236 432h104M512 380v104M460 432h104M400 230v64M368 262h64" stroke="#f6ead2" stroke-width="8"/>', HOUSE) },
    other: { line: 'Good work, close to home.', act: 'Get in touch', also: 'Call', links: ['About', 'Work', 'Find us'], art: `<div class="tiles">${TILES}</div>` }
  };
  // Below the first screen each sample is a whole small site. Nav links go to these sections in order.
  const WEEK = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const MORE = {
    food: { act: 'go:0', also: 'call', sections: [
      { type: 'rows', title: 'On the menu', note: 'Pie of the day: cherry', rows: [['Two eggs, any way', 'Toast and hash browns', '$8'], ['Biscuits & gravy', 'Sausage gravy, made here', '$9'], ['Patty melt', 'Rye, grilled onions, Swiss', '$11'], ['Slice of pie', 'Until it’s gone', '$5'], ['Coffee', 'Bottomless', '$3']] },
      { type: 'hours', title: 'Hours', rows: [['Monday – Saturday', '6 AM – 2 PM'], ['Sunday', '7 AM – 1 PM']], open: [[7, 13], [6, 14], [6, 14], [6, 14], [6, 14], [6, 14], [6, 14]] },
      { type: 'map', title: 'Find us', address: '1208 Main Street', note: 'Free parking out back' }] },
    auto: { act: 'call', also: 'go:2', sections: [
      { type: 'rows', title: 'Repairs', rows: [['Collision repair', 'We work with every insurer', 'Free estimate'], ['Paint & refinish', 'Matched to the factory color', ''], ['Frame straightening', 'Measured, not eyeballed', ''], ['Dents & dings', 'Most done the same day', '']] },
      { type: 'hours', title: 'Hours', rows: [['Monday – Friday', '8 AM – 5:30 PM'], ['Saturday', '9 AM – noon'], ['Sunday', 'Closed']], open: [null, [8, 17.5], [8, 17.5], [8, 17.5], [8, 17.5], [8, 17.5], [9, 12]] },
      { type: 'map', title: 'Find us', address: '4410 State Avenue', note: 'Pull into the left bay' }] },
    salon: { act: 'book', also: 'call', sections: [
      { type: 'rows', title: 'Services', rows: [['Haircut', 'Wash, cut and style', '$65'], ['Short cut', 'Clippers and scissors', '$35'], ['Color', 'Root touch-up to all over', 'from $120'], ['Blowout', 'An hour, start to finish', '$45']] },
      { type: 'people', title: 'Stylists', people: [['Ava', 'Color', '#e9a7b8'], ['Mateo', 'Short cuts', '#46132f'], ['June', 'Curls', '#d9b26f']] },
      { type: 'map', title: 'Find us', address: '310 West 39th Street', note: 'Upstairs, above the bakery' }] },
    home: { act: 'request', also: 'call', sections: [
      { type: 'rows', title: 'What we fix', rows: [['Leaks & drains', 'Found fast, fixed right', ''], ['Water heaters', 'Repaired or replaced in a day', ''], ['Sump pumps', 'Before the next storm', ''], ['Remodels', 'Kitchens and baths', 'Free quote']] },
      { type: 'chips', title: 'Where we go', chips: ['Kansas City', 'Overland Park', 'Olathe', 'Lee’s Summit', 'Independence', 'Shawnee', 'Lenexa', 'Raytown'] },
      { type: 'quotes', title: 'Reviews', quotes: [['Came out at 9 PM on a Sunday and had it fixed in an hour.', 'Dana R.'], ['Fair price, and told me what could wait.', 'Marcus T.'], ['Left it cleaner than they found it.', 'Priya S.']] }] },
    other: { act: 'hello', also: 'call', sections: [
      { type: 'facts', title: 'About us', text: 'A small team that answers its own phone.', facts: [['12', 'years open'], ['400+', 'neighbors helped'], ['1', 'number to call']] },
      { type: 'tiles', title: 'Our work' },
      { type: 'map', title: 'Find us', address: '22 Market Square', note: 'Open weekdays, 9 to 5' }] }
  };
  const PHONE = '<svg viewBox="0 0 24 24"><path d="M6.6 3.5 9 3l2 4.6-2 1.4a11 11 0 0 0 6 6l1.4-2 4.6 2-.5 2.4c-.2 1-1 1.6-2 1.6C10 19 5 14 5 5.5c0-1 .6-1.8 1.6-2Z" fill="currentColor"/></svg>';
  const STREETS = '<svg class="s-streets" viewBox="0 0 400 220" preserveAspectRatio="xMidYMid slice"><path d="M-10 70H410M-10 150H410M90-10V230M250-10V230M330-10 180 230" fill="none" stroke="currentColor" stroke-width="14" opacity=".16"/><path d="M-10 110H410M170-10V230" fill="none" stroke="currentColor" stroke-width="6" opacity=".1"/><rect x="190" y="160" width="50" height="40" rx="6" fill="currentColor" opacity=".08"/><circle cx="60" cy="30" r="22" fill="currentColor" opacity=".08"/></svg>';
  const GUESS = [
    ['auto', /\b(auto|autos|car|cars|collision|tires?|garage|motors?|mechanics?|body shop|towing|detail(ing)?|transmission|muffler|brakes?)\b/i],
    ['food', /\b(diner|caf[eé]|coffee|grill|kitchen|pizz\w*|bbq|barbecue|bar|taco\w*|bakery|bakes?|restaurant|eats|deli|burgers?|bistro|catering|donuts?|pub|brew\w*)\b/i],
    ['salon', /\b(salon|hair|barbers?|beauty|nails?|spa|lash\w*|brows?|cuts|styl\w+|skin|tattoo)\b/i],
    ['home', /\b(plumb\w*|roof\w*|electric\w*|hvac|heating|cooling|construction|contract\w*|lawn|landscap\w*|paint\w*|clean\w*|home|homes|handyman|remodel\w*|fenc\w+|floor\w*|tree|pest|build\w*|concrete|window|windows)\b/i]
  ];
  const SHOW = [['Miller Collision', 'auto'], ['Luna Hair', 'salon'], ['Hart Plumbing', 'home'], ['Rosie’s Diner', 'food']];
  const ROOMS = { food: '#ffe7ae', auto: '#ffd3c6', salon: '#f8dbe3', home: '#c9e9e3', other: '#dcd9ff' };
  const NAMES = { food: 'Rosie’s Diner', auto: 'Miller Collision', salon: 'Luna Hair', home: 'Hart Plumbing', other: 'Your Business' };

  const input = document.querySelector('#try-name');
  const kinds = [...document.querySelectorAll('#try-kinds button')];
  const screens = [...document.querySelectorAll('[data-screen]')];
  const hero = document.querySelector('.try'), stage = document.querySelector('#try-stage');
  const business = document.querySelector('#contact-business');
  const caret = el('i', 'try-caret'), mark = el('i', 'try-mark');
  let look = '', picked = false, typed = false, turn = 0, showing = '';

  const said = className => el('span', `s-said${className ? ` ${className}` : ''}`);
  function hoursNow(open) {
    const now = new Date(), today = open[now.getDay()], hour = now.getHours() + now.getMinutes() / 60;
    const clock = h => `${h % 12 || 12}${h % 1 ? ':30' : ''} ${h < 12 ? 'AM' : 'PM'}`;
    if (today && hour >= today[0] && hour < today[1]) return [true, `Open now · until ${clock(today[1])}`];
    for (let ahead = today && hour < today[0] ? 0 : 1; ahead < 8; ahead++) {
      const day = open[(now.getDay() + ahead) % 7];
      if (day) return [false, `Closed · opens ${ahead === 0 ? 'today' : ahead === 1 ? 'tomorrow' : WEEK[(now.getDay() + ahead) % 7]} at ${clock(day[0])}`];
    }
    return [false, 'Closed'];
  }
  function section(part, index) {
    const box = el('section', `s-sec is-${part.type}`); box.dataset.part = index;
    box.append(el('h3', 's-h', part.title));
    if (part.note) box.append(el('p', 's-note', part.note));
    if (part.type === 'rows') { const list = el('div', 's-rows'); part.rows.forEach(([what, about, price]) => { const row = el('div', 's-row'); const name = el('div'); name.append(el('b', '', what), el('small', '', about)); row.append(name, el('i'), el('span', '', price)); list.append(row); }); box.append(list); }
    if (part.type === 'hours') { const [open, text] = hoursNow(part.open); box.querySelector('.s-h').after(el('p', `s-open${open ? ' is-open' : ''}`, text)); const list = el('div', 's-rows'); part.rows.forEach(([days, time]) => { const row = el('div', 's-row'); row.append(el('b', '', days), el('i'), el('span', '', time)); list.append(row); }); box.append(list); }
    if (part.type === 'map') { const map = el('div', 's-map'); map.innerHTML = STREETS + '<i class="s-pin"></i>'; const where = el('p', 's-where'); where.append(el('b', '', part.address), el('span', '', 'Kansas City')); const go = el('span', 's-btn', 'Get directions'); go.dataset.do = 'pin'; box.append(map, where, go); }
    if (part.type === 'people') { const list = el('div', 's-people'); part.people.forEach(([who, good, tint]) => { const card = el('div', 's-person'); const face = el('i', '', who[0]); face.style.background = tint; const book = el('span', 's-btn is-small', `Book ${who}`); book.dataset.do = `book:${who}`; card.append(face, el('b', '', who), el('small', '', good), book); list.append(card); }); box.append(list); }
    if (part.type === 'chips') { const list = el('div', 's-chips'); part.chips.forEach(text => list.append(el('span', '', text))); box.append(list, el('p', 's-note', 'Not on the list? Call. We probably still come out.')); }
    if (part.type === 'quotes') { const list = el('div', 's-quotes'); part.quotes.forEach(([words, who]) => { const card = el('figure'); card.append(el('i', '', '★★★★★'), el('blockquote', '', `“${words}”`), el('figcaption', '', who)); list.append(card); }); box.append(list); }
    if (part.type === 'facts') { box.append(el('p', 's-lede', part.text)); const list = el('div', 's-facts'); part.facts.forEach(([big, small]) => { const fact = el('div'); fact.append(el('b', '', big), el('small', '', small)); list.append(fact); }); box.append(list); }
    if (part.type === 'tiles') { const grid = el('div', 's-gallery'); grid.innerHTML = TILES; box.append(grid); }
    return box;
  }
  function page(kind, key) {
    const { line, act, also, links, art } = LOOKS[key], more = MORE[key];
    const root = el('div', `sample sample-${key}${kind === 'phone' ? ' is-phone' : ''}`);
    const bar = el('div', 's-bar');
    const nav = el('span', 's-links'); links.forEach((text, index) => { const link = el('span', '', text); link.dataset.do = `go:${index}`; nav.append(link); });
    const brand = el('b', 's-brand'); brand.dataset.do = 'top';
    const menu = el('span', 's-menu'); menu.dataset.do = 'menu';
    bar.append(brand, nav, menu);
    const copy = el('div', 's-copy'), actions = el('div', 's-acts');
    const first = el('span', 's-act', act), second = el('span', 's-also', also);
    first.dataset.do = more.act; second.dataset.do = more.also;
    actions.append(first, second);
    const title = el('div', 's-title'); title.append(el('div', 's-name'));
    copy.append(title, el('p', 's-line', line), actions);
    const picture = el('div', 's-art'); picture.innerHTML = art; // Fixed artwork from this file, never what was typed.
    const hero = el('div', 's-hero'); hero.append(picture, copy);
    const scroll = el('div', 's-scroll'); scroll.tabIndex = -1; scroll.append(hero, ...more.sections.map(section));
    const foot = el('footer', 's-foot'), again = el('span', 's-btn', act); again.dataset.do = more.act;
    foot.append(said('s-big'), el('p', '', line), again, el('small', '', 'A sample site by Talley Digital Studio'));
    scroll.append(foot);
    const drawer = el('div', 's-drawer'); links.forEach((text, index) => { const link = el('span', '', text); link.dataset.do = `go:${index}`; drawer.append(link); });
    const close = el('span', 's-x', '×'); close.dataset.do = 'menu'; drawer.prepend(close);
    root.append(scroll, bar, drawer);
    root.scroller = scroll;
    let ticking = 0;
    scroll.addEventListener('scroll', () => { ticking ||= requestAnimationFrame(() => { ticking = 0; settleBar(root); }); }, { passive: true });
    root.addEventListener('click', event => { const node = event.target.closest('[data-do]'); if (node && root.contains(node)) doIt(root, node.dataset.do, node); });
    return root;
  }
  /** The bar turns solid once the first screen moves, and the link for the section in view is marked. */
  function settleBar(root) {
    const scroll = root.scroller, top = scroll.scrollTop, bar = root.querySelector('.s-bar').offsetHeight;
    root.classList.toggle('is-down', top > 6);
    let here = -1; scroll.querySelectorAll('.s-sec').forEach((part, index) => { if (part.offsetTop - bar - 2 <= top) here = index; });
    root.querySelectorAll('.s-links [data-do]').forEach((link, index) => link.classList.toggle('is-here', index === here));
  }
  const glide = (scroll, top) => scroll.scrollTo({ top, behavior: still.matches ? 'auto' : 'smooth' });
  const nameIn = root => root.querySelector('.s-brand').textContent || 'Your business';
  function doIt(root, what, node) {
    const [verb, arg] = what.split(':');
    tried();
    if (verb === 'menu') { root.classList.toggle('is-menu'); return; }
    root.classList.remove('is-menu');
    if (verb === 'top') { glide(root.scroller, 0); return; }
    if (verb === 'go') { const part = root.querySelectorAll('.s-sec')[arg]; glide(root.scroller, part.offsetTop - root.querySelector('.s-bar').offsetHeight + 1); return; }
    if (verb === 'pin') { const map = node.closest('.s-sec') || root.querySelector('.s-map')?.closest('.s-sec'); if (!map) return; if (!node.closest('.s-sec')) glide(root.scroller, map.offsetTop - root.querySelector('.s-bar').offsetHeight + 1); const pin = map.querySelector('.s-pin'); pin.classList.remove('is-dropping'); pin.offsetWidth; pin.classList.add('is-dropping'); return; }
    openSheet(root, verb, arg);
  }
  const later = (days, hour) => { const day = new Date(); day.setDate(day.getDate() + days); return `${days === 1 ? 'Tomorrow' : WEEK[day.getDay()]} ${hour}`; };
  /** A sheet slides up inside the sample: calling, booking, asking. It's a sample, and it says so. */
  function openSheet(root, verb, who) {
    root.querySelector('.s-sheet')?.remove();
    const name = nameIn(root), card = el('div', 's-sheet'), body = el('div', 's-card'), shut = el('span', 's-x', '×');
    card.append(body); body.append(shut);
    const close = () => { card.classList.add('is-going'); setTimeout(() => card.remove(), still.matches ? 0 : 260); };
    shut.addEventListener('click', event => { event.stopPropagation(); close(); });
    card.addEventListener('click', event => { if (event.target === card) close(); });
    const real = el('span', 's-btn', 'Get the real one →');
    real.addEventListener('click', event => { event.stopPropagation(); close(); take(); document.querySelector('[data-real]')?.click(); });
    const sample = text => el('p', 's-fine', text);
    const done = (title, text) => { body.replaceChildren(shut, el('i', 's-check', '✓'), el('h4', '', title), el('p', '', text), sample('This is a sample, so nothing was sent. On your site it would be real.'), real); };
    const pick = (title, options, then) => {
      const list = el('div', 's-chips is-pick'); options.forEach(option => { const chip = el('span', '', option); chip.addEventListener('click', event => { event.stopPropagation(); then(option); }); list.append(chip); });
      body.append(el('h4', '', title), list);
    };
    if (verb === 'call') {
      const ring = el('i', 's-ring'); ring.innerHTML = PHONE;
      body.append(ring, el('h4', '', `Calling ${name}…`), el('p', 's-dim', '(913) 555-0142'));
      setTimeout(() => { if (!card.isConnected) return; body.replaceChildren(shut, ring, el('h4', '', 'Nobody’s home'), el('p', '', 'This is a sample site. On yours, this button rings your phone, straight from a customer’s pocket.'), real); ring.classList.add('is-quiet'); }, still.matches ? 0 : 1800);
    }
    if (verb === 'book') pick(who ? `A time with ${who}` : 'Pick a time', [later(1, '10:00'), later(1, '2:30'), later(2, '11:00'), later(3, '4:15')], time => done('You’re booked', `${time} ${who ? `with ${who}` : 'at ' + name}. A reminder goes out the day before.`));
    if (verb === 'request') pick('What’s going on?', ['A leak', 'No hot water', 'Something’s clogged', 'Something else'], problem => done('Help is on the way', `${name} will call you back within 15 minutes about: ${problem.toLowerCase()}.`));
    if (verb === 'hello') pick('What can we help with?', ['A quote', 'A question', 'Just saying hi'], why => done('Thanks!', `${name} will write back today about ${why === 'Just saying hi' ? 'your hello' : why.toLowerCase()}.`));
    root.append(card);
  }
  /** As big as it can be in two lines or so, whatever was typed. Grows or shrinks into its new size. */
  function fit(node) {
    const title = node.parentElement, box = title.parentElement.clientWidth, sample = node.closest('.sample');
    if (!box) return;
    const before = parseFloat(title.style.fontSize), shown = before * (parseFloat(getComputedStyle(title).scale) || 1);
    const high = sample.clientHeight * (sample.classList.contains('is-phone') ? .27 : .44);
    // Text grows in step with its size, so one measurement gives a close guess and a few checks finish it.
    // That keeps each typed letter to a handful of layouts, which matters on a phone.
    const most = sample.clientWidth * .24, fits = size => { title.style.fontSize = `${size}px`; return node.scrollWidth <= box + 1 && node.offsetHeight <= high; };
    const now = before || most / 2; title.style.fontSize = `${now}px`;
    const guess = Math.min(most, now * box / Math.max(1, node.scrollWidth), now * high / Math.max(1, node.offsetHeight));
    let low = Math.max(8, guess * .9), top = Math.min(most, guess * 1.1);
    if (!fits(low)) { top = low; low = 8; }
    else if (fits(top)) low = top;
    for (let i = 0; i < 5 && top - low > .25; i++) { const size = (low + top) / 2; if (fits(size)) low = size; else top = size; }
    title.style.fontSize = `${low}px`;
    if (before && !still.matches && Math.abs(shown / low - 1) > .01) { title.sizing?.cancel(); title.sizing = title.animate({ scale: [shown / low, 1] }, { duration: 420, easing: EASE }); }
  }

  // ---- Letters land in the sample one by one. The real text stays whole; a copy of the letter does the moving.
  const landing = window.Highlight && CSS.highlights && Range.prototype.getBoundingClientRect ? new Highlight() : null;
  if (landing) CSS.highlights.set('landing', landing);
  const inAir = new Set();
  function copyOf(range, title) {
    const box = title.getBoundingClientRect(), at = range.getBoundingClientRect(), zoom = box.width / title.offsetWidth || 1;
    return { left: `${(at.left - box.left) / zoom}px`, top: `${(at.top - box.top) / zoom}px` };
  }
  function letter(text, index) {
    const range = document.createRange(), title = text.parentElement.parentElement;
    range.setStart(text, index); range.setEnd(text, index + 1);
    const ghost = el('span', 's-letter', text.data[index]);
    return { range, title, ghost };
  }
  function write(node, words) {
    const text = node.firstChild;
    if (!text) { node.textContent = words; return; }
    const was = text.data; let same = 0;
    while (same < was.length && was[same] === words[same]) same++;
    if (same === was.length && same === words.length) return;
    const moves = landing && !still.matches && node.offsetWidth;
    if (moves && same === words.length && was.length - same === 1 && was[same].trim()) {
      const { range, title, ghost } = letter(text, same);
      Object.assign(ghost.style, copyOf(range, title)); title.append(ghost);
      ghost.animate({ translate: ['0 0', '0 -.35em'], rotate: ['0deg', '10deg'], opacity: [1, 0] }, { duration: 200, easing: 'ease-in', fill: 'forwards' }).onfinish = () => ghost.remove();
    }
    text.replaceData(same, was.length - same, words.slice(same));
    if (!moves || words.length - same !== 1 || !words[same].trim()) return;
    const one = letter(text, same), tilt = (same * 37 % 17) - 8;
    landing.add(one.range); one.title.append(one.ghost); inAir.add(one);
    one.ghost.animate([
      { translate: '0 -.62em', rotate: `${tilt}deg`, scale: 1.3, opacity: 0, easing: 'cubic-bezier(.3,0,.5,1)' },
      { translate: '0 .02em', rotate: `${tilt / -5}deg`, scale: '1.04 .95', opacity: 1, offset: .55, easing: 'ease-out' },
      { translate: '0 0', rotate: '0deg', scale: 1, opacity: 1 }
    ], { duration: 360 }).onfinish = () => { landing.delete(one.range); one.ghost.remove(); inAir.delete(one); };
  }
  /** Letters still in the air follow the text when it changes size or wraps. */
  function steer() { for (const { range, title, ghost } of inAir) Object.assign(ghost.style, copyOf(range, title)); }

  const measure = document.createElement('canvas').getContext('2d');
  function fitInput() {
    const style = getComputedStyle(input), full = parseFloat(getComputedStyle(document.querySelector('#try-title')).fontSize);
    measure.font = `${style.fontWeight} ${full}px ${style.fontFamily}`;
    const wide = measure.measureText(input.value || input.placeholder).width + (parseFloat(style.letterSpacing) / parseFloat(style.fontSize) || 0) * full * input.value.length;
    const size = Math.max(22, Math.min(full, full * (input.clientWidth - 8) / (wide * 1.02)));
    input.style.fontSize = `${size}px`;
    caret.style.fontSize = `${size}px`; caret.style.translate = `${input.value ? Math.min(wide * size / full, input.clientWidth - 6) : 0}px 0`;
  }
  function name(text) {
    const shown = text.trim() || 'Your business';
    // Only the newest page changes, so the one being covered keeps its own name.
    for (const node of document.querySelectorAll('.sample:last-child :is(.s-name, .s-brand, .s-said), [data-address]')) if (node.matches('.s-name')) write(node, shown); else node.textContent = shown;
    document.querySelectorAll('.sample:last-child .s-name').forEach(fit);
    steer();
    fitInput();
  }
  function point() {
    const button = kinds.find(node => node.dataset.look === look);
    if (!button) return;
    // A thumb slides behind the chosen kind; on a phone the row scrolls so the chosen one is in view.
    mark.style.translate = `${button.offsetLeft}px ${button.offsetTop}px`; mark.style.width = `${button.offsetWidth}px`; mark.style.height = `${button.offsetHeight}px`;
    const row = button.parentElement, over = button.offsetLeft + button.offsetWidth - row.clientWidth + 24, under = button.offsetLeft - 24;
    if (row.scrollWidth > row.clientWidth + 1) row.scrollTo({ left: Math.max(0, over > row.scrollLeft ? over : under < row.scrollLeft ? under : row.scrollLeft), behavior: still.matches ? 'auto' : 'smooth' });
  }
  /** The next look spreads from where it was chosen, through the room, the browser and then the phone. */
  function wear(key, from) {
    if (key === look) return;
    const first = !look;
    look = key;
    document.body.dataset.look = key;
    // The room colour is the page's paper from here down: the last app, the letter and the footer all read it.
    document.documentElement.style.setProperty('--room', ROOMS[key]);
    if (picked) try { sessionStorage.setItem('tds-room', key); } catch { /* Private mode: the colour just isn't remembered. */ }
    kinds.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.look === key)));
    if (first) mark.style.transition = 'none';
    point();
    if (first) { mark.offsetWidth; mark.style.transition = ''; }
    const room = hero.getBoundingClientRect(), start = (from || caret).getBoundingClientRect(), x = start.left + start.width / 2, y = start.top + start.height / 2;
    const reach = Math.hypot(Math.max(x - room.left, room.right - x), Math.max(y - room.top, room.bottom - y));
    const spread = (node, box, delay) => {
      const at = `${x - box.left}px ${y - box.top}px`;
      return node.animate({ clipPath: [`circle(0px at ${at})`, `circle(${reach}px at ${at})`] }, { duration: 1000, delay, easing: 'cubic-bezier(.5,0,.2,1)', fill: 'backwards' }).finished;
    };
    const boxes = screens.map(screen => screen.getBoundingClientRect());
    if (!first && !still.matches) {
      // A round of the new colour that grows from where it was chosen. Scaling a circle stays on the graphics chip, so it is smooth on phones too.
      const wash = el('i', 'try-wash'), disc = el('i'), box = hero.getBoundingClientRect();
      disc.style.cssText = `left:${x - box.left - reach}px;top:${y - box.top - reach + 400}px;width:${reach * 2}px;height:${reach * 2}px;background:${getComputedStyle(document.body).getPropertyValue('--room')}`;
      wash.append(disc); hero.append(wash);
      disc.animate({ transform: ['scale(0)', 'scale(1)'] }, { duration: 1000, easing: 'cubic-bezier(.5,0,.2,1)', fill: 'backwards' }).finished.then(() => { if (wash === [...hero.querySelectorAll('.try-wash')].at(-1)) hero.querySelectorAll('.try-wash').forEach(node => node.remove()); });
    }
    screens.forEach((screen, index) => {
      const old = [...screen.children], next = page(screen.dataset.screen, key);
      screen.append(next);
      // A screen that is not shown (the browser, on a phone) just swaps, with nothing to animate.
      if (still.matches || !boxes[index].width) { old.forEach(node => node.remove()); return; }
      next.classList.add('is-arriving');
      if (!first) {
        old.slice(1, -2).forEach(node => node.remove());
        old.at(-1)?.classList.add('is-leaving');
        // On touch screens the new page slides up over the old one, like a card, which the graphics chip does alone. A mouse gets the round reveal.
        const arrive = coarse.matches
          ? next.animate({ transform: ['translateY(100%)', 'none'] }, { duration: 950, delay: 60 + index * 70, easing: 'cubic-bezier(.32,.72,0,1)', fill: 'backwards' }).finished
          : spread(next, boxes[index], 50 + index * 70);
        arrive.then(() => old.forEach(node => node.remove()));
      }
      // Once it has arrived it never arrives again.
      setTimeout(() => next.classList.remove('is-arriving'), 2600);
    });
    name(input.value);
    offer();
  }

  const wait = time => new Promise(resolve => { setTimeout(resolve, time); });
  /** Shows what the box does, round and round, and stops for good as soon as someone takes over. */
  async function show() {
    const mine = ++turn, over = () => mine !== turn;
    showing = input.value;
    // The first thing anyone reads is a whole name, in a look that matches it: the demo waits a good while before it starts.
    await wait(4600);
    for (;;) for (const [words, key] of SHOW) {
      while (document.hidden || hero.classList.contains('is-away')) await wait(500);
      while (input.value) { if (over()) return; input.value = input.value.slice(0, -1); fitInput(); await wait(28); }
      if (over()) return;
      showing = words;
      for (const letter of words) { if (over()) return; input.value += letter; name(input.value); await wait(70); }
      // The look changes once, after the name is whole, so the chip, the box and both screens always agree.
      if (over()) return;
      wear(key);
      await wait(3000);
      if (over()) return;
    }
  }
  // While the demo plays, a small Pause sits after the hint. Anything the visitor does themselves stops the demo for good.
  // It is in the page from the start and only ever turns invisible, so its row never opens or closes under the visitor.
  const pause = document.querySelector('.try-pause') || el('button', 'try-pause', 'Pause demo'); pause.type = 'button';
  let playing = false;
  // Once the demo has stopped it never comes back, so its chip leaves the row altogether.
  const showPause = on => { playing = on; pause.style.visibility = on ? 'visible' : ''; pause.hidden = !on; };
  // Someone who picks or types an auto shop is pointed to the page written for auto shops.
  const forAuto = el('a', 'try-more', 'See websites made for auto shops'); forAuto.href = 'auto-shop-websites/'; forAuto.hidden = true;
  const offer = () => { forAuto.hidden = !(look === 'auto' && !playing); };
  // Stopped part way through a name, the demo finishes that name at once, so a half-typed word is never left behind.
  const take = () => { if (playing && showing && input.value !== showing) { input.value = showing; name(showing); } turn++; showPause(false); offer(); };
  pause.addEventListener('click', () => { take(); input.focus({ preventScroll: true }); });
  const tried = () => document.querySelector('#try-stage')?.classList.add('is-tried');
  if (input && screens.length) {
    document.querySelector('.try-head').append(caret); document.querySelector('#try-kinds').append(mark);
    // Someone may have started typing before this script arrived.
    const early = document.activeElement === input || input.value !== input.defaultValue;
    if (early && input.value === input.defaultValue) input.value = '';
    typed = Boolean(early && input.value);
    // Back in the same visit (from an app, or a reload), the kind picked before is still the page's colour.
    let kept = null; try { kept = sessionStorage.getItem('tds-room'); } catch { /* No storage: start fresh. */ }
    if (!ROOMS[kept]) kept = null;
    if (kept && !typed) { picked = true; input.value = NAMES[kept]; }
    wear(kept || (typed && GUESS.find(([, words]) => words.test(input.value))?.[0]) || 'food');
    if (typed && business) business.value = input.value.trim();
    // The hint follows along: what to do next, once a name is in.
    const hint = document.querySelector('#try-hint'), ask = hint?.textContent;
    const nudge = () => { if (hint) hint.textContent = !input.value.trim() ? ask : coarse.matches && document.activeElement === input ? 'Tap Done on the keyboard to see it ↓' : 'Now pick your kind of business ↓'; };
    // A fresh start wears the plain look, so a florist or a dentist is never shown as whatever the demo was playing.
    input.addEventListener('focus', () => { take(); if (!typed) { input.value = ''; name(''); if (!picked) wear('other'); } });
    input.addEventListener('blur', () => {
      if (!input.value.trim()) typed = false;
      nudge();
      // On a phone the keyboard hides the sample, so once it closes the sample comes up to meet the name.
      if (typed && coarse.matches && stage.getBoundingClientRect().top > innerHeight * .55) setTimeout(() => stage.scrollIntoView({ block: 'center', behavior: still.matches ? 'auto' : 'smooth' }), 350);
    });
    input.addEventListener('input', () => {
      typed = true;
      const guess = GUESS.find(([, words]) => words.test(input.value))?.[0];
      if (guess && !picked) wear(guess);
      name(input.value);
      nudge();
      if (business && business.dataset.own !== 'yes') business.value = input.value.trim();
    });
    input.addEventListener('keydown', event => { if (event.key === 'Enter') input.blur(); });
    business?.addEventListener('input', () => { business.dataset.own = 'yes'; });
    kinds.forEach(button => button.addEventListener('click', () => { take(); picked = true; wear(button.dataset.look, button); try { sessionStorage.setItem('tds-room', button.dataset.look); } catch { /* Not remembered. */ } if (!typed) { input.value = NAMES[button.dataset.look]; name(input.value); } }));
    // The kinds row scrolls sideways when it doesn't fit; a fade at the edge says so.
    const row = document.querySelector('#try-kinds'), edges = () => { const more = row.scrollWidth > row.clientWidth + 2; row.classList.toggle('is-more', more && row.scrollLeft + row.clientWidth < row.scrollWidth - 4); row.classList.toggle('is-past', more && row.scrollLeft > 4); };
    row.addEventListener('scroll', edges, { passive: true }); new ResizeObserver(edges).observe(row); edges();
    document.querySelector('[data-real]')?.addEventListener('click', take);
    new ResizeObserver(() => { name(input.value); point(); }).observe(stage);
    // A click or a tap turns the samples on; until then the wheel and the finger scroll the page itself past them.
    // One small cue, in the browser's bar on wide screens and under the phone on narrow ones. It never covers the sample.
    // With a mouse it just says what you can do. On touch it turns the sample on, then becomes Done to turn it off.
    const cue = () => { const node = el('span', 'try-cue'); node.append(el('span', 'is-off', coarse.matches ? 'Tap to try it' : 'Click to try it'), el('span', 'is-on', 'Done')); node.setAttribute('aria-hidden', 'true'); return node; };
    const cues = [cue(), cue()]; cues[1].classList.add('is-below');
    document.querySelector('.try-chrome').append(cues[0]); stage.append(cues[1]);
    cues.forEach(node => {
      node.addEventListener('pointerdown', event => event.stopPropagation());
      node.addEventListener('click', event => { event.stopPropagation(); if (!coarse.matches) return; take(); tried(); stage.classList.toggle('is-live'); });
    });
    // A mouse press takes over at once. A finger takes over only on a real tap, so swiping the page past keeps the show going.
    let press = null;
    stage.addEventListener('pointerdown', event => {
      if (event.pointerType === 'mouse') { take(); stage.classList.add('is-live'); tried(); return; }
      press = { x: event.clientX, y: event.clientY, at: event.timeStamp, top: scrollY };
    });
    stage.addEventListener('pointercancel', () => { press = null; });
    stage.addEventListener('pointerup', event => {
      const was = press; press = null;
      if (!was || event.pointerType === 'mouse') return;
      if (Math.hypot(event.clientX - was.x, event.clientY - was.y) > 10 || Math.abs(scrollY - was.top) > 4 || event.timeStamp - was.at > 600) return;
      take(); stage.classList.add('is-live'); tried();
    });
    // Until it is clicked or tapped, the wheel moves the page, not the sample, so the page never seems stuck under the pointer.
    stage.addEventListener('wheel', () => { if (stage.classList.contains('is-live')) { take(); tried(); } }, { passive: true });
    document.addEventListener('pointerdown', event => { if (!stage.contains(event.target)) stage.classList.remove('is-live'); });
    if (!pause.isConnected) document.querySelector('#try-hint')?.after(pause);
    document.querySelector('.try-bar .hero-actions')?.append(forAuto);
    // It plays with reduced motion too: the pages swap in place with nothing moving, and Pause is always there.
    if (!early && !kept) { showPause(true); show(); }
    // A keyboard visitor takes over as soon as they press anything, so nothing keeps changing under them.
    addEventListener('keydown', event => { if (!event.metaKey && !event.ctrlKey && event.key !== 'Shift') take(); }, { once: false, passive: true });
  }

  // ---- The browser and phone sit at different depths, and lean a little toward the pointer
  const lean = { x: 0, y: 0, toX: 0, toY: 0, frame: 0 };
  function settle() {
    lean.x += (lean.toX - lean.x) * .07; lean.y += (lean.toY - lean.y) * .07;
    const there = Math.abs(lean.toX - lean.x) + Math.abs(lean.toY - lean.y) < .002;
    stage.style.setProperty('--lean-x', lean.x.toFixed(4)); stage.style.setProperty('--lean-y', lean.y.toFixed(4));
    lean.frame = there ? 0 : requestAnimationFrame(settle);
  }
  const leanTo = (x, y) => { if (still.matches) return; lean.toX = x; lean.toY = y; lean.frame ||= requestAnimationFrame(settle); };
  hero.addEventListener('pointermove', event => { if (event.pointerType === 'mouse') leanTo(event.clientX / innerWidth * 2 - 1, event.clientY / innerHeight * 2 - 1); });
  hero.addEventListener('pointerleave', () => leanTo(0, 0));

  // ---- Background life rests while its section is out of sight
  const rest = new IntersectionObserver(entries => entries.forEach(entry => entry.target.classList.toggle('is-away', !entry.isIntersecting)));
  document.querySelectorAll('.try, .work-card, .write').forEach(node => rest.observe(node));

  // ---- Lines are ruled and words settle as they come into view. Everything is readable before that.
  if (!still.matches) {
    const arrive = new IntersectionObserver(entries => entries.forEach(entry => { if (entry.isIntersecting) { entry.target.classList.remove('is-coming'); arrive.unobserve(entry.target); } }), { rootMargin: '0px 0px -4% 0px' });
    document.querySelectorAll('.try-index li, .write h2, .write-plan, .letter, .letter-lines p, .letter-send, .write-else, .footer-inner, .footer-meta').forEach(node => {
      if (node.getBoundingClientRect().top < innerHeight) return;
      node.classList.add('is-coming'); arrive.observe(node);
    });
    still.addEventListener('change', () => document.querySelectorAll('.is-coming').forEach(node => node.classList.remove('is-coming')));
  }

  // ---- What you need, as chips over the letter's own select. The select stays the one true answer, and works without them.
  const need = document.querySelector('.write-chips'), select = document.querySelector('#contact-interest');
  if (need && select) {
    const chips = [...need.querySelectorAll('[data-pick]')];
    const mirror = () => chips.forEach(chip => chip.setAttribute('aria-pressed', String(chip.dataset.pick === select.value)));
    chips.forEach(chip => chip.addEventListener('click', () => {
      select.value = chip.dataset.pick;
      ['input', 'change'].forEach(type => select.dispatchEvent(new Event(type, { bubbles: true })));
    }));
    select.addEventListener('change', mirror); select.addEventListener('input', mirror);
    document.querySelectorAll('a[data-interest]').forEach(link => link.addEventListener('click', () => requestAnimationFrame(mirror)));
    need.hidden = false; mirror();
  }

  // ---- Links down the page change the view in one move instead of a jump
  document.addEventListener('click', event => {
    const link = event.target.closest('a[href^="#"]'), target = link && document.getElementById(link.hash.slice(1));
    if (!target || !document.startViewTransition || still.matches || event.defaultPrevented || !event.detail || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    const from = scrollY;
    // The browser takes its picture first. If the page has been scrolled meanwhile, that wins.
    const page = document.documentElement; page.classList.add('is-leaping');
    const leap = document.startViewTransition(() => { if (Math.abs(scrollY - from) > 2) return; if (location.hash === link.hash) target.scrollIntoView(); else location.hash = link.hash; });
    leap.finished.finally(() => page.classList.remove('is-leaping'));
  });

  // ---- The letter folds down to its answer when it is sent, and opens again for another
  const note = document.querySelector('.letter');
  let tall = note.offsetHeight, sent = false, folding = null;
  new ResizeObserver(() => { if (!folding) tall = note.offsetHeight; }).observe(note);
  new MutationObserver(() => {
    const now = note.classList.contains('is-sent');
    if (now === sent) return;
    sent = now;
    if (folding) { tall = note.offsetHeight; folding.cancel(); }
    if (still.matches) return;
    const move = note.animate({ height: [`${tall}px`, `${note.offsetHeight}px`], overflow: ['clip', 'clip'] }, { duration: 760, easing: EASE });
    folding = move;
    move.onfinish = () => { folding = null; tall = note.offsetHeight; };
    if (!now) note.querySelectorAll('.letter-lines p, .letter-send').forEach((node, index) => node.animate({ translate: ['0 34px', '0 0'], opacity: [0, 1] }, { duration: 560, delay: index * 45, easing: EASE, fill: 'backwards' }));
  }).observe(note, { attributeFilter: ['class'] });
})();

/* The strip behind the phone's clock (home-screen app, Android Chrome) takes the hero's colour. */
(() => {
  const meta = document.querySelector('meta[name="theme-color"]');
  if (!meta) return;
  const rooms = { food: '#ffe7ae', auto: '#ffd3c6', salon: '#f8dbe3', home: '#c9e9e3', other: '#dcd9ff' };
  const tint = () => { const room = rooms[document.body.dataset.look]; if (room) meta.content = room; };
  tint();
  new MutationObserver(tint).observe(document.body, { attributeFilter: ['data-look'] });
})();
