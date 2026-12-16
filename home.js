/* The sample website in the hero, drawn for whatever name is typed. */
(() => {
  const still = matchMedia('(prefers-reduced-motion: reduce)');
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
  const GUESS = [
    ['auto', /\b(auto|autos|car|cars|collision|tires?|garage|motors?|mechanics?|body shop|towing|detail(ing)?|transmission|muffler|brakes?)\b/i],
    ['food', /\b(diner|caf[eé]|coffee|grill|kitchen|pizz\w*|bbq|barbecue|bar|taco\w*|bakery|bakes?|restaurant|eats|deli|burgers?|bistro|catering|donuts?|pub|brew\w*)\b/i],
    ['salon', /\b(salon|hair|barbers?|beauty|nails?|spa|lash\w*|brows?|cuts|styl\w+|skin|tattoo)\b/i],
    ['home', /\b(plumb\w*|roof\w*|electric\w*|hvac|heating|cooling|construction|contract\w*|lawn|landscap\w*|paint\w*|clean\w*|home|homes|handyman|remodel\w*|fenc\w+|floor\w*|tree|pest|build\w*|concrete|window|windows)\b/i]
  ];
  const SHOW = [['Miller Collision', 'auto'], ['Luna Hair', 'salon'], ['Hart Plumbing', 'home'], ['Rosie’s Diner', 'food']];

  const input = document.querySelector('#try-name');
  const kinds = [...document.querySelectorAll('#try-kinds button')];
  const screens = [...document.querySelectorAll('[data-screen]')];
  const hero = document.querySelector('.try'), stage = document.querySelector('#try-stage');
  const business = document.querySelector('#contact-business');
  const caret = el('i', 'try-caret'), mark = el('i', 'try-mark');
  let look = '', picked = false, typed = false, turn = 0;

  function page(kind, key) {
    const { line, act, also, links, art } = LOOKS[key];
    const root = el('div', `sample sample-${key}${kind === 'phone' ? ' is-phone' : ''}`);
    const bar = el('div', 's-bar');
    const nav = el('span', 's-links'); links.forEach(text => nav.append(el('span', '', text)));
    bar.append(el('b', 's-brand'), nav, el('span', 's-menu'));
    const copy = el('div', 's-copy'), actions = el('div', 's-acts');
    actions.append(el('span', 's-act', act), el('span', 's-also', also));
    const title = el('div', 's-title'); title.append(el('div', 's-name'));
    copy.append(title, el('p', 's-line', line), actions);
    const picture = el('div', 's-art'); picture.innerHTML = art; // Fixed artwork from this file, never what was typed.
    root.append(bar, picture, copy);
    return root;
  }
  /** As big as it can be in two lines or so, whatever was typed. Grows or shrinks into its new size. */
  function fit(node) {
    const title = node.parentElement, box = title.parentElement.clientWidth, sample = node.closest('.sample');
    if (!box) return;
    const before = parseFloat(title.style.fontSize), shown = before * (parseFloat(getComputedStyle(title).scale) || 1);
    const high = sample.clientHeight * (sample.classList.contains('is-phone') ? .27 : .44);
    let low = 8, top = sample.clientWidth * .24;
    for (let i = 0; i < 9; i++) { const size = (low + top) / 2; title.style.fontSize = `${size}px`; if (node.scrollWidth <= box + 1 && node.offsetHeight <= high) low = size; else top = size; }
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
    for (const node of document.querySelectorAll('.sample:last-child :is(.s-name, .s-brand), [data-address]')) if (node.matches('.s-name')) write(node, shown); else node.textContent = shown;
    document.querySelectorAll('.sample:last-child .s-name').forEach(fit);
    steer();
    fitInput();
  }
  function point() {
    const button = kinds.find(node => node.dataset.look === look);
    if (button) { mark.style.translate = `${button.offsetLeft}px ${button.offsetTop + button.offsetHeight - 3}px`; mark.style.scale = `${button.offsetWidth / 100} 1`; }
  }
  /** The next look spreads from where it was chosen, through the room, the browser and then the phone. */
  function wear(key, from) {
    if (key === look) return;
    const first = !look;
    look = key;
    document.body.dataset.look = key;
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
      const wash = el('i', 'try-wash'); wash.style.background = getComputedStyle(document.body).getPropertyValue('--room');
      hero.append(wash);
      spread(wash, wash.getBoundingClientRect(), 0).then(() => { if (wash === [...hero.querySelectorAll('.try-wash')].at(-1)) hero.querySelectorAll('.try-wash').forEach(node => node.remove()); });
    }
    screens.forEach((screen, index) => {
      const old = [...screen.children], next = page(screen.dataset.screen, key);
      screen.append(next);
      if (still.matches) { old.forEach(node => node.remove()); return; }
      next.classList.add('is-arriving');
      if (!first) {
        old.slice(1, -2).forEach(node => node.remove());
        old.at(-1)?.classList.add('is-leaving');
        spread(next, boxes[index], 50 + index * 70).then(() => old.forEach(node => node.remove()));
      }
      // Once it has arrived it never arrives again.
      setTimeout(() => next.classList.remove('is-arriving'), 2600);
    });
    name(input.value);
  }

  const wait = time => new Promise(resolve => { setTimeout(resolve, time); });
  /** Shows what the box does, once through, and stops for good as soon as someone takes over. */
  async function show() {
    const mine = ++turn, over = () => mine !== turn;
    await wait(2200);
    for (const [words, key] of SHOW) {
      while (document.hidden || hero.classList.contains('is-away')) await wait(500);
      while (input.value) { if (over()) return; input.value = input.value.slice(0, -1); fitInput(); await wait(28); }
      if (over()) return;
      wear(key);
      for (const letter of words) { if (over()) return; input.value += letter; name(input.value); await wait(70); }
      await wait(2600);
      if (over()) return;
    }
  }
  const take = () => { turn++; };
  if (input && screens.length) {
    document.querySelector('.try-head').append(caret); document.querySelector('#try-kinds').append(mark);
    // Someone may have started typing before this script arrived.
    const early = document.activeElement === input || input.value !== input.defaultValue;
    if (early && input.value === input.defaultValue) input.value = '';
    typed = Boolean(early && input.value);
    wear((typed && GUESS.find(([, words]) => words.test(input.value))?.[0]) || 'food');
    if (typed && business) business.value = input.value.trim();
    input.addEventListener('focus', () => { take(); if (!typed) { input.value = ''; name(''); } });
    input.addEventListener('blur', () => { if (!input.value.trim()) { typed = false; } });
    input.addEventListener('input', () => {
      typed = true;
      const guess = GUESS.find(([, words]) => words.test(input.value))?.[0];
      if (guess && !picked) wear(guess);
      name(input.value);
      if (business && business.dataset.own !== 'yes') business.value = input.value.trim();
    });
    input.addEventListener('keydown', event => { if (event.key === 'Enter') input.blur(); });
    business?.addEventListener('input', () => { business.dataset.own = 'yes'; });
    kinds.forEach(button => button.addEventListener('click', () => { take(); picked = true; wear(button.dataset.look, button); if (!typed) { input.value = { food: 'Rosie’s Diner', auto: 'Miller Collision', salon: 'Luna Hair', home: 'Hart Plumbing', other: 'Your Business' }[button.dataset.look]; name(input.value); } }));
    document.querySelector('[data-real]')?.addEventListener('click', take);
    new ResizeObserver(() => { name(input.value); point(); }).observe(stage);
    if (!still.matches && !early) show();
    still.addEventListener('change', take);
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
  document.querySelectorAll('.try, .work-card, .does, .write').forEach(node => rest.observe(node));

  // ---- Lines are ruled and words settle as they come into view. Everything is readable before that.
  if (!still.matches) {
    const arrive = new IntersectionObserver(entries => entries.forEach(entry => { if (entry.isIntersecting) { entry.target.classList.remove('is-coming'); arrive.unobserve(entry.target); } }), { rootMargin: '0px 0px -4% 0px' });
    document.querySelectorAll('.does-list, .does-list li, .does-terms, .write h2, .letter, .letter-lines p, .letter-send, .write-else, .footer-inner, .footer-meta').forEach(node => {
      if (node.getBoundingClientRect().top < innerHeight) return;
      node.classList.add('is-coming'); arrive.observe(node);
    });
    still.addEventListener('change', () => document.querySelectorAll('.is-coming').forEach(node => node.classList.remove('is-coming')));
  }

  // ---- One sheet of color slides between the services
  const list = document.querySelector('.does-list'), sheet = el('li', 'does-sheet');
  sheet.setAttribute('role', 'presentation'); sheet.setAttribute('aria-hidden', 'true'); list.append(sheet);
  list.addEventListener('pointerover', event => {
    const row = event.target.closest('li:not(.does-sheet)');
    if (!row || event.pointerType !== 'mouse') return;
    const place = height => { sheet.style.translate = `0 ${row.offsetTop + (row.offsetHeight - height) / 2}px`; sheet.style.scale = `1 ${height / list.offsetHeight}`; };
    if (!list.classList.contains('is-over')) { sheet.style.transition = 'none'; place(0); sheet.offsetWidth; sheet.style.transition = ''; list.classList.add('is-over'); }
    place(row.offsetHeight);
  });
  list.addEventListener('pointerleave', () => list.classList.remove('is-over'));

  // ---- The header takes on the color of whatever is under it
  const header = document.querySelector('.topbar');
  let looking = 0;
  function blend() {
    looking = 0;
    const under = document.elementsFromPoint(innerWidth / 2, 50).find(node => !header.contains(node));
    const color = under && getComputedStyle(under.closest('.work-card, .flip') || document.body).getPropertyValue('--bg').trim();
    const [r, g, b] = (color?.match(/^#(..)(..)(..)$/)?.slice(1) || ['ff', 'ff', 'ff']).map(part => parseInt(part, 16));
    const dark = r * .3 + g * .59 + b * .11 < 130;
    header.classList.toggle('is-dark', dark);
    if (dark) header.style.setProperty('--tint', color);
  }
  const lookUnder = () => { looking ||= requestAnimationFrame(blend); };
  addEventListener('scroll', lookUnder, { passive: true }); addEventListener('resize', lookUnder);
  new MutationObserver(lookUnder).observe(document.querySelector('#tools'), { attributeFilter: ['data-step'] });
  blend();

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
