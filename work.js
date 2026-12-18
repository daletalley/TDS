/* One continuous shot through three client websites. Each site is rebuilt from its real pieces;
   scrolling lifts them apart, flies between them, and lands on the next site. CSS 3D, no libraries.
   Without this script, or with reduced motion, the same sites are still rooms. */
(() => {
  const section = document.querySelector('#work');
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  if (!section) return;
  // The still rooms' pictures wait in <noscript>, so the moving version never downloads them.
  const rooms = on => section.querySelectorAll('noscript').forEach(tag => {
    const shown = tag.nextElementSibling?.matches('.work-shot');
    if (on && !shown) tag.insertAdjacentHTML('afterend', tag.textContent);
    if (!on && shown) tag.nextElementSibling.remove();
  });
  if (!window.IntersectionObserver || !CSS.supports('translate', '1px')) return rooms(true);

  // Real captures of each home page. size: the captured page; focus: the rows that must show at rest;
  // pieces: where each cut-out sits in the page; layers: what flies, back to front, with how far forward it floats.
  // A layer naming several pieces is a cut of the page itself (x, y, width, height, corner), carrying its words with it.
  const SITES = {
    dale: { room: '#0f2740', press: 'call', pulse: 'badge',
      d: { size: [1440, 900], focus: [0, 705],
        pieces: { eyebrow: [160, 121.8, 405, 11.4], title: [162.4, 159, 510.6, 147], lede: [161.2, 343.4, 330.6, 41.4], badge: [160, 411.6, 246, 45], photo: [736.2, 194.4, 579, 443.4], directions: [159.8, 579.8, 416.4, 56.4], header: [0, 0, 1440, 61.2], call: [160, 512, 415.8, 56.4] },
        layers: [['badge', .5], ['photo', .6], [['eyebrow', 'title', 'lede'], .7, [136, 100, 610, 304, 18]], ['directions', .78], ['header', .88], ['call', 1]] },
      p: { size: [390, 844],
        pieces: { eyebrow: [16, 94, 310, 29.5], title: [17.5, 145.5, 292, 84], lede: [17.5, 261.5, 330, 41.5], badge: [16, 330, 246, 44], directions: [16, 521, 358, 56], header: [0, 0, 390, 61], call: [16, 453, 358, 56] },
        layers: [['badge', .5], [['eyebrow', 'title', 'lede'], .7, [4, 80, 382, 236, 16]], ['directions', .78], ['header', .88], ['call', 1]], need: 512 } },
    cms: { room: '#0675be', press: 'cta',
      d: { size: [1440, 900], focus: [150, 812],
        pieces: { bar: [0, 0, 1440, 53.4], logo: [57.6, 80.2, 220.2, 65.4], nav: [351, 102.6, 357.6, 16.2], cta: [1182.6, 83, 199.8, 58.2], title: [60, 267.2, 587.4, 116.4], text: [54.6, 434.6, 663, 228.6], more: [57.6, 708, 193.8, 58.2], photo: [775, 257.6, 607.2, 550.8] },
        layers: [['photo', .56], [['logo', 'nav'], .62, [36, 66, 696, 94, 14]], [['title', 'text'], .72, [34, 240, 708, 448, 18]], ['cta', .82], ['bar', .9], ['more', 1]] },
      p: { size: [390, 844],
        pieces: { bar: [0, 0, 390, 75], logo: [23, 100.5, 224, 65.5], burger: [326, 120.5, 35, 24], photo: [0, 190, 390, 288], title: [23.5, 508, 329.5, 127] },
        layers: [['photo', .55], [['logo', 'burger'], .62, [0, 75, 390, 113, 0]], [['title'], .8, [8, 494, 374, 154, 14]], ['bar', .9]], need: 652 } },
    nicole: { room: '#a31f3b', press: 'start',
      d: { size: [1440, 900], focus: [36, 792],
        pieces: { logo: [82.2, 43.8, 312.6, 63], nav: [877.8, 67.2, 325.2, 24], first: [249.8, 283.4, 942, 144], second: [249.8, 471.4, 940.8, 182.4], start: [631, 716, 178.2, 67.2] },
        layers: [['nav', .4, null, true], [['first', 'second'], .55, [181, 211, 1078, 611, 50]], [['logo'], .7, [62, 26, 352, 100, 16]], ['start', 1]] },
      p: { size: [390, 844], need: 509,
        pieces: { logo: [80.5, 37, 229, 45], burger: [326, 49.5, 35, 21], first: [48, 171, 294, 316] },
        layers: [[['logo', 'burger'], .6, [0, 14, 390, 90, 0]], [['first'], .8, [23, 121, 344, 384, 40]]] } }
  };
  // Small paragraphs ride on their piece of page only at rest; in flight just the strong shapes stay.
  const QUIET = ['lede', 'text', 'first', 'second'];
  const V = '?v=20261216j';
  // Where each moment sits, in screen heights scrolled into the section. The title has the ink to itself while the sheet rises,
  // then each site holds still for half a screen (a plateau), the flights between are short, and after the last site the room
  // turns to ink and paper starts to fall: the apps below begin on the same ink.
  const RESTS = [[0, .5], [.75, 1.25], [1.5, 2]];
  const OUTRO = 2.25;
  const KEYS = [[-1, -1], [-.26, -1], [0, 0], [.5, 0], [.75, 1], [1.25, 1], [1.5, 2], [2, 2], [OUTRO, 3], [OUTRO + 1, 3]];
  const INK = getComputedStyle(document.documentElement).getPropertyValue('--stage').trim() || '#15171d';
  const DOMAINS = ['daleskc.com', 'cmskansas.com', 'nicolemeeker.com'];

  const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
  const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
  // The site's one curve, var(--tds-move): cubic-bezier(.6,0,.1,1), sampled once.
  const CURVE = (() => {
    const at = (a, b, t) => 3 * (1 - t) * (1 - t) * t * a + 3 * (1 - t) * t * t * b + t * t * t, table = new Float32Array(257);
    let t = 0;
    for (let i = 0; i <= 256; i++) { const x = i / 256; while (t < 1 && at(.6, .1, t) < x) t += 1 / 4096; table[i] = at(0, 1, t); }
    return table;
  })();
  const ease = v => { const x = clamp(v) * 256, i = Math.floor(x); return i >= 256 ? 1 : CURVE[i] + (CURVE[i + 1] - CURVE[i]) * (x - i); };
  const hex = color => color.match(/\w\w/g).map(part => parseInt(part, 16));
  // Rooms blend through Oklab, so blue to crimson stays vivid instead of passing through grey.
  const linear = v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4;
  const byte = v => Math.round(255 * clamp(v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055)).toString(16).padStart(2, '0');
  const lms = color => { const [r, g, b] = hex(color).map(linear); return [.4122214708 * r + .5363325363 * g + .0514459929 * b, .2119034982 * r + .6806995451 * g + .1073969566 * b, .0883024619 * r + .2817188376 * g + .6299787005 * b].map(Math.cbrt); };
  const mix = (a, b, t) => {
    if (t <= 0 || t >= 1) return t <= 0 ? a : b;
    const from = lms(a), to = lms(b), [l, m, s] = from.map((v, i) => (v + (to[i] - v) * t) ** 3);
    return '#' + [4.0767416621 * l - 3.3077115913 * m + .2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - .3413193965 * s, -.0041960863 * l - .7034186147 * m + 1.707614701 * s].map(byte).join('');
  };

  const stage = section.querySelector('.work-stage');
  const cards = [...section.querySelectorAll('.work-card')];
  const sites = cards.map(card => ({ card, say: card.querySelector('.work-say'), info: SITES[card.dataset.site], layers: [] }));
  let live = false, form = '', near = false, frame = 0, painted = '', light, stop;
  const mouse = { x: 0, y: 0, toX: 0, toY: 0 };
  const size = { w: 0, h: 0, p: 1000, dpr: 1 };
  const snap = v => Math.round(v * size.dpr) / size.dpr;

  function build() {
    form = innerWidth < 700 ? 'p' : 'd';
    sites.forEach(site => {
      site.scene?.remove();
      const { pieces, layers, size: [cw] } = site.info[form], name = site.card.dataset.site, file = part => `assets/work/${name}-${form}-${part}.webp${V}`;
      const scene = site.scene = document.createElement('div');
      scene.className = 'work-scene'; scene.setAttribute('role', 'img'); scene.setAttribute('aria-label', site.card.querySelector('noscript').textContent.match(/alt="([^"]*)"/)[1]);
      const box = (className, parent = scene) => { const el = document.createElement('div'); el.className = className; parent.append(el); return el; };
      const picture = (parent, part) => { const img = new Image(); img.alt = ''; img.decoding = 'async'; img.dataset.src = file(part); parent.append(img); return img; };
      const plate = box('work-layer work-plate');
      picture(plate, 'plate');
      site.layers = [{ el: plate, plate: true, s: 0 }];
      layers.forEach(([parts, s, cut, fade], index) => {
        let layer;
        if (Array.isArray(parts)) {
          // A piece of the page itself: the plate shows through as its paper, its words ride on top, and its shadow is a layer of its own.
          const shade = box('work-layer work-shade'), el = box('work-layer work-cut');
          el.dataset.bg = file('plate');
          const [x, y, w, h, corner] = cut;
          shade.style.borderRadius = el.style.borderRadius = corner + 'px';
          layer = { el, shade, s, x, y, w, h, words: parts.map(part => ({ img: picture(el, part), at: pieces[part], quiet: QUIET.includes(part) })) };
        } else {
          const el = box('work-layer' + (parts === site.info.press ? ' work-press' : ''));
          picture(el, parts);
          if (parts === site.info.pulse) box('work-pulse', el).style.cssText = 'left:8.5%;top:49%';
          const [x, y, w, h] = pieces[parts];
          layer = { el, s, x, y, w, h, fade };
        }
        site.layers.push(Object.assign(layer, { index, at: index * 1.7, wide: layer.w > cw * .9 }));
      });
      site.card.append(scene);
    });
  }
  // Pictures arrive only as each site comes close: the first when the section nears, the others one site ahead of the camera.
  const load = site => {
    site.scene.querySelectorAll('img[data-src]').forEach(img => { img.src = img.dataset.src; img.removeAttribute('data-src'); });
    site.scene.querySelectorAll('[data-bg]').forEach(el => { el.style.backgroundImage = `url("${el.dataset.bg}")`; el.removeAttribute('data-bg'); });
  };

  function layout() {
    if ((innerWidth < 700 ? 'p' : 'd') !== form) build();
    const W = stage.clientWidth, H = stage.clientHeight;
    Object.assign(size, { w: W, h: H, p: Math.max(W, H) * .9, dpr: devicePixelRatio || 1 });
    sites.forEach(site => {
      // Where the words rest, read from layout rather than from the screen: draw() slides them while a site arrives,
      // and Safari often runs this before it has jumped to #work, so a screen reading caught them mid-slide.
      const { size: [cw, ch], focus } = site.info[form], edge = site.card.offsetLeft + site.say.offsetLeft;
      const floor = site.card.offsetTop + site.say.offsetTop - clamp(H * .035, 16, 32);
      let k, left, top, crop = ch, fade;
      if (form === 'd') {
        // The site fills the room: most of the width, running off the right edge, its key rows ending just above the words.
        const [from, to] = focus;
        // A tall screen lets the page run further off the right edge, and centres it in the room above the words.
        k = clamp((floor - 72) / (to - from), W * .82 / cw, W * (W < H ? 1.12 : .92) / cw);
        left = Math.max(edge, W - cw * k * .95); top = floor - to * k - (W < H ? Math.max(0, floor - 72 - (to - from) * k) / 2 : 0); fade = to * k;
      } else {
        // On a phone the page runs edge to edge and is cut where nothing is, never through a piece.
        // A phone page shrinks just enough to show its important rows, and sits centred like a phone held up.
        // It is never cut through a piece: the cut moves up to just above it, so the page has no empty holes.
        top = 76; const room = Math.max(H * .3, floor - top), need = site.info.p.need || ch;
        // Phones wider than the 390px capture must not scale it up past the room, or its last important rows get cut off.
        k = clamp(room / need, .62 * W / cw, W / cw);
        // If the cut would have to climb above most of the important rows, the page shrinks a little instead.
        for (let tries = 0; ; tries++) {
          crop = Math.min(ch, need, room / k);
          for (let again = true; again;) { again = false; for (const layer of site.layers) if (!layer.plate && layer.y < crop - 1 && layer.y + layer.h > crop + 1) { crop = layer.y - 4; again = true; } }
          if (crop >= need * .7 || tries > 20 || k < .4 * W / cw) break;
          k *= .97;
        }
        left = (W - cw * k) / 2; top += Math.max(0, (room - crop * k) / 2);
        fade = crop * k;
      }
      const fw = cw * k, fh = crop * k;
      site.vx = left + fw / 2; site.vy = (Math.max(top, 0) + Math.min(top + fh, floor)) / 2;
      site.layers.forEach(layer => {
        const r = layer.plate ? { x: left, y: top, w: fw, h: fh } : { x: left + layer.x * k, y: top + layer.y * k, w: layer.w * k, h: layer.h * k };
        layer.cut = !layer.plate && layer.y + layer.h > crop + 1;
        layer.ox = r.x + r.w / 2; layer.oy = r.y + r.h / 2;
        layer.dir = Math.abs(layer.ox - site.vx) > r.w * .2 ? Math.sign(layer.ox - site.vx) : (layer.index % 2 ? 1 : -1);
        layer.up = Math.sign(layer.oy - site.vy) || -1;
        const place = { left: snap(r.x) + 'px', top: snap(r.y) + 'px', width: r.w + 'px', height: r.h + 'px' };
        Object.assign(layer.el.style, place);
        if (layer.shade) Object.assign(layer.shade.style, place);
        if (layer.words) {
          layer.el.style.backgroundSize = `${fw}px ${ch * k}px`;
          layer.el.style.backgroundPosition = `${-layer.x * k}px ${-layer.y * k}px`;
          for (const { img, at: [x, y, w, h] } of layer.words) Object.assign(img.style, { left: (x - layer.x) * k + 'px', top: (y - layer.y) * k + 'px', width: w * k + 'px', height: h * k + 'px' });
        }
        // The page fades out below its key rows, so the words below sit on calm color, never on the site's own text.
        if (layer.plate) layer.el.style.webkitMaskImage = layer.el.style.maskImage = fade < fh - 1 ? `linear-gradient(#000 ${fade - 40}px,transparent ${fade + 12}px)` : '';
        layer.last = '';
      });
    });
    draw(performance.now());
  }

  // Screen heights scrolled into the section, and the camera position: 0 at the first site, 1 at the second, the last site stays as the section scrolls away.
  const scrolled = () => -section.getBoundingClientRect().top / innerHeight;
  function camera(y) {
    const end = Math.max(OUTRO + .01, section.offsetHeight / innerHeight), keys = KEYS.map(([at, c], i) => [i === KEYS.length - 1 ? end : at, c]);
    if (y <= keys[0][0]) return -1;
    for (let i = 1; i < keys.length; i++) if (y <= keys[i][0]) { const [a, ca] = keys[i - 1], [b, cb] = keys[i]; return ca + (cb - ca) * (y - a) / (b - a); }
    return 3;
  }
  // How far a site is from its resting moment: -1 still ahead, 0 at rest, 1 passed. The scroll sets the pace, so this is a plain S-curve.
  // The camera follows the scroll closely, but eases, and never moves faster than about one site a second.
  // Wheel steps, flicks and the glide between sites all become one smooth flight.
  const FASTEST = 1.1;
  let cam = NaN, pace = 0, before = 0;
  // Scrolling that stops part way between two sites: the camera, not the page, carries on to the nearer one, the way the
  // visitor was going. The page itself never moves on its own.
  let heading = 0, lastY = scrollY, movedAt = -1e4;
  const notice = () => { const y = scrollY; if (Math.abs(y - lastY) > 1) { heading = Math.sign(y - lastY); movedAt = performance.now(); } lastY = y; };
  const snapped = goal => {
    if (goal <= 0 || goal >= 3 || performance.now() - movedAt < 200) return goal;
    const k = Math.floor(goal), part = goal - k;
    if (part < .002 || part > .998) return goal;
    return heading > 0 ? (part > .2 ? k + 1 : k) : heading < 0 ? (part < .8 ? k : k + 1) : Math.round(goal);
  };
  function follow(now) {
    const passed = Math.min(50, now - before || 16), goal = snapped(camera(scrolled()));
    before = now;
    if (!near || Number.isNaN(cam) || goal <= -1 || goal >= 3) { cam = goal; pace = 0; return cam; }
    // Near the end of the pinned stretch the camera catches up, so the last site is always fully there as the section leaves.
    const room = clamp((section.getBoundingClientRect().bottom - innerHeight) / innerHeight, 0, 1), fastest = FASTEST * (1 + (1 - room) * 5);
    const want = clamp((goal - cam) / .14, -fastest, fastest);
    pace += (want - pace) * (1 - Math.exp(-passed / 90));
    const step = pace * passed / 1000;
    if (Math.abs(goal - cam) < .0005 || Math.sign(goal - cam) !== Math.sign(goal - cam - step)) { cam = goal; pace = 0; } else cam += step;
    return cam;
  }
  const away = (c, i) => c <= i - 1 ? -1 : c < i ? smooth(i - 1, i, c) - 1 : c <= i ? 0 : c < i + 1 ? smooth(i, i + 1, c) : 1;

  function draw(now) {
    const lag = 1 - Math.exp(-Math.min(50, now - (mouse.at || now - 16)) / 260); mouse.at = now;
    const c = follow(now), { w: W, h: H, p: P } = size, t = now / 1000;
    mouse.x += (mouse.toX - mouse.x) * lag; mouse.y += (mouse.toY - mouse.y) * lag;
    mark(c);
    // Each client's colour washes in from the ink and back out to it.
    const room = c < 0 ? mix(INK, SITES.dale.room, smooth(-.75, -.1, c)) : c < 1 ? mix(SITES.dale.room, SITES.cms.room, smooth(.25, .75, c)) : c < 2 ? mix(SITES.cms.room, SITES.nicole.room, smooth(1.25, 1.75, c)) : mix(SITES.nicole.room, INK, smooth(2.08, 2.5, c));
    outro(c, now);
    if (room !== painted) { painted = room; section.style.setProperty('--now', room); cards.forEach(card => card.style.setProperty('--bg', room)); }
    // One soft light in the room: it waits high on the left at rest and sweeps across as the pieces pass.
    const flight = Math.sin(Math.PI * clamp(c - Math.floor(c))) * (c < 2.4 ? 1 : 0);
    light.style.transform = `translate(${(W * (.22 + .5 * flight) + mouse.x * 30).toFixed(1)}px,${(H * (.2 + .22 * flight) + mouse.y * 20).toFixed(1)}px)`;
    light.style.opacity = ((1 - smooth(2.05, 2.35, c)) * smooth(-.9, -.3, c) * (.55 + .45 * flight)).toFixed(3);
    sites.forEach((site, i) => {
      const [cw, ch] = site.info[form].size;
      if (near && c > i - 1.5) load(site);
      const d = away(c, i), shown = Math.abs(d) < 1;
      site.card.classList.toggle('is-on', Math.abs(d) < .12);
      site.card.classList.toggle('is-rest', d === 0);
      site.card.style.zIndex = 3 - i;
      site.say.style.opacity = (1 - smooth(.05, .22, Math.abs(d))).toFixed(3);
      site.say.style.transform = d === 0 ? '' : `translate3d(0,${(-d * H * .12).toFixed(1)}px,0)`;
      site.scene.style.visibility = shown ? '' : 'hidden';
      if (!shown) return;
      const lift = smooth(0, .2, Math.abs(d));
      for (const layer of site.layers) {
        let z = 0, ex = 0, ey = 0, rx = 0, ry = 0, alpha = 1;
        const s = layer.s;
        if (d > 0) {
          // Leaving: the page dissolves into the room and its pieces come forward at their own speeds, passing on either side.
          if (layer.plate) { z = d * P * .5; alpha = 1 - smooth(.01, .1, d); }
          else { z = d * P * (.5 + .6 * s); ex = layer.dir * d * W * .26 * (.6 + s); ey = layer.up * d * H * .12; ry = -layer.dir * d * 16 * s; rx = layer.up * d * 9 * s; }
          if (layer.fade) alpha *= 1 - smooth(.03, .18, d);
          // A large piece of page would fill the whole screen as it passes, so it melts away first.
          if (layer.words && layer.w * layer.h > cw * ch * .2) alpha *= 1 - smooth(.1, .32, d);
          // After the last site the page turns white for what comes next, so nothing may still be flying then.
          if (i === sites.length - 1) alpha *= 1 - smooth(.06, .28, d);
          // Every piece is gone before it grows large enough to read as a stray, magnified bit of page.
          alpha *= 1 - smooth(.22, .42, d);
        } else if (d < 0) {
          // Arriving: already large behind the last pieces, settling as it comes into focus.
          z = d * P * (layer.plate ? 1.1 : 1.1 - .3 * s);
          if (!layer.plate) { ex = -layer.dir * d * W * .06 * s; ry = -layer.dir * d * 10 * s; }
          alpha = 1 - smooth(.72, .97, -d);
          if (layer.fade) alpha *= 1 - smooth(.03, .25, -d);
        }
        // Pieces drift with the pointer and breathe a little; bars that span the page stay square to its edges.
        if (!layer.plate && !layer.wide) {
          ex += mouse.x * 11 * s + Math.cos(t * (.45 + .2 * s) + layer.at) * .8 * s;
          ey += mouse.y * 8 * s + Math.sin(t * (.6 + .25 * s) + layer.at) * 1.3 * s;
        }
        alpha *= 1 - smooth(.55 * P, .9 * P, z);
        const hidden = layer.cut || alpha < .003;
        const transform = hidden ? 'none' : !z && !rx && !ry ? `translate(${snap(ex)}px,${snap(ey)}px)`
          : `translate(${(site.vx - layer.ox).toFixed(1)}px,${(site.vy - layer.oy).toFixed(1)}px) perspective(${P.toFixed(0)}px) translate3d(${(layer.ox - site.vx + ex).toFixed(1)}px,${(layer.oy - site.vy + ey).toFixed(1)}px,${z.toFixed(1)}px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg)`;
        const key = transform + (hidden ? 0 : alpha.toFixed(3)) + lift.toFixed(3);
        if (key === layer.last) continue;
        layer.last = key;
        layer.el.style.visibility = hidden ? 'hidden' : '';
        layer.el.style.transform = transform;
        layer.el.style.opacity = alpha.toFixed(3);
        if (layer.words) for (const word of layer.words) if (word.quiet) word.img.style.opacity = (1 - smooth(.02, .16, d)).toFixed(3);
        if (layer.shade) {
          layer.shade.style.visibility = hidden || !lift ? 'hidden' : '';
          layer.shade.style.transform = transform;
          layer.shade.style.opacity = (alpha * lift).toFixed(3);
        }
      }
    });
  }
  // The opener over ink, and the outro: the room turns to ink, two lines, and paper drifting up from the bottom edge.
  const title = section.querySelector('.work-title'), next = section.querySelector('.work-next'), scraps = [...section.querySelectorAll('.work-scraps i')];
  const PLACES = [[.12, .2, -14], [.84, .16, 11], [.08, .74, 8], [.88, .7, -9], [.3, .9, 16], [.72, .92, -6]];
  let outroKey = '', started = false;
  function outro(c, now) {
    const y = scrolled(), lift = smooth(-.52, -.28, y);
    title.style.opacity = (1 - lift).toFixed(3); title.style.transform = lift ? `translate3d(0,${(-lift * 48).toFixed(1)}px,0)` : '';
    const show = smooth(2.4, 2.85, c), rise = smooth(2.15, 2.95, c), key = show.toFixed(3) + rise.toFixed(3) + (rise > 0 && rise < 1 ? (now / 60 | 0) : '');
    if (rise > 0 && !started) { started = true; dispatchEvent(new CustomEvent('tds:outro')); }
    if (key === outroKey) return; outroKey = key;
    next.style.opacity = show.toFixed(3);
    next.querySelectorAll('p').forEach((line, i) => { line.style.transform = show < 1 ? `translate3d(0,${((1 - show) * (28 + i * 14)).toFixed(1)}px,0)` : ''; });
    const { w: W, h: H } = size;
    scraps.forEach((scrap, i) => {
      const [x, top, turn] = PLACES[i], late = clamp(rise * 1.35 - i * .06), e = 1 - (1 - late) ** 3;
      scrap.style.opacity = rise ? Math.min(1, late * 3).toFixed(3) : '0';
      scrap.style.transform = `translate3d(${(x * W).toFixed(1)}px,${(top * H + (1 - e) * H * (.75 - top * .3)).toFixed(1)}px,0) rotate(${(turn + (1 - e) * turn * 2.2).toFixed(2)}deg)`;
    });
  }
  // Where you are, and what comes next: the rail and the Next pill shared with the apps.
  let controls = null;
  const plateau = i => sectionTop() + (i < 3 ? RESTS[i][0] + .04 : OUTRO + 1) * innerHeight;
  const sectionTop = () => section.getBoundingClientRect().top + scrollY;
  function mark(c) {
    if (!controls) return;
    const y = scrolled(), at = c < -.5 ? -1 : clamp(Math.round(c), 0, 3);
    const span = at < 0 || at > 2 ? 1 : at < 2 ? RESTS[at + 1][0] - RESTS[at][0] : OUTRO - RESTS[2][0];
    const progress = at < 0 ? 0 : at > 2 ? 1 : clamp((y - RESTS[at][0]) / span);
    controls.update({ index: at > 2 ? 3 : at, progress, resting: at >= 0 && at <= 2 && cam === at && pace === 0, shown: c > -.6 && c < 2.55 });
    next.classList.toggle('is-on', c > 2.5);
  }
  // The loop runs only while the section is really on screen and something is moving: the scroll, the pointer, or the
  // first few seconds of drift after they stop. Scrolling or the pointer wakes it again.
  let lastCam = NaN, busy = 0;
  const loop = now => {
    draw(now);
    const box = section.getBoundingClientRect(), seen = box.bottom > 0 && box.top < innerHeight;
    if (cam !== lastCam || Math.abs(mouse.toX - mouse.x) + Math.abs(mouse.toY - mouse.y) > .002) busy = now; lastCam = cam;
    frame = near && seen && !document.hidden && now - busy < 4000 ? requestAnimationFrame(loop) : 0;
  };
  const wake = () => { if (live && near && !frame) frame = requestAnimationFrame(loop); };

  function start() {
    if (live || still.matches) return;
    live = true;
    rooms(false);
    const signal = (stop = new AbortController()).signal;
    section.classList.add('is-live');
    light = document.createElement('div'); light.className = 'work-light'; stage.prepend(light);
    const names = sites.map(site => site.card.querySelector('h3 a').firstChild.textContent.trim());
    controls = window.TDSStage?.stage({
      section, rail: section.querySelector('.chapter-rail'), pill: section.querySelector('.next-pill'),
      label: i => i < 0 ? { long: `Next: ${names[0]}`, aria: `Next site: ${names[0]}` } : i < 2 ? { long: 'Next site', aria: `Next site: ${names[i + 1]}` } : { long: i > 2 ? 'Next: the apps' : 'Next: the paper', aria: 'Next: the apps' },
      says: i => i < 0 ? '01 · Websites' : i > 2 ? '01 · Websites' : `${i + 1} of 3 · ${DOMAINS[i]}`,
      go: i => window.TDSStage.glide(plateau(i)),
      finish: () => {}
    }) || null;
    build(); layout();
    new IntersectionObserver((entries, watcher) => {
      if (!live) return watcher.disconnect();
      near = entries[entries.length - 1].isIntersecting; section.classList.toggle('is-near', near);
      if (near) { load(sites[0]); wake(); }
    }, { rootMargin: '25% 0px' }).observe(section);
    addEventListener('scroll', () => { wake(); notice(); }, { passive: true, signal });
    addEventListener('resize', layout, { signal });
    // Safari settles the stage's height (svh, toolbars) and the words' wrapping after this first measure without
    // always firing a resize, which left each site sized for a screen that never was. Measure again whenever they change.
    let again = 0;
    const relayout = () => { if (!again) again = requestAnimationFrame(() => { again = 0; if (live) layout(); }); };
    if (window.ResizeObserver) { const watch = new ResizeObserver(relayout); watch.observe(stage); sites.forEach(site => watch.observe(site.say)); signal.addEventListener('abort', () => { watch.disconnect(); cancelAnimationFrame(again); }); }
    document.fonts?.ready.then(relayout);
    addEventListener('load', relayout, { once: true, signal });
    addEventListener('pageshow', relayout, { signal });
    document.addEventListener('visibilitychange', wake, { signal });
    stage.addEventListener('pointermove', event => { if (event.pointerType !== 'mouse') return; const box = stage.getBoundingClientRect(); mouse.toX = (event.clientX - box.left) / box.width * 2 - 1; mouse.toY = (event.clientY - box.top) / box.height * 2 - 1; wake(); }, { signal });
    stage.addEventListener('pointerleave', () => { mouse.toX = mouse.toY = 0; wake(); }, { signal });
    // A keyboard visit to a client's link brings that client to rest.
    section.addEventListener('focusin', event => {
      const i = cards.indexOf(event.target.closest('.work-card')), y = scrolled();
      // The keyboard goes straight there, with no flight, so the focused link is never hidden behind the last site.
      if (i < 0) return;
      if (y < RESTS[i][0] || y > RESTS[i][1]) scrollTo({ top: sectionTop() + (RESTS[i][0] + RESTS[i][1]) / 2 * innerHeight, behavior: 'instant' });
      cam = camera(scrolled()); pace = 0; draw(performance.now()); wake();
    }, { signal });
  }
  function end() {
    if (!live) return;
    live = near = false; stop.abort(); cancelAnimationFrame(frame); frame = 0;
    section.classList.remove('is-live', 'is-near'); section.removeAttribute('style'); painted = '';
    light.remove(); controls?.destroy(); controls = null; cam = NaN; outroKey = '';
    [title, next, ...scraps, ...next.querySelectorAll('p')].forEach(node => node.removeAttribute('style'));
    sites.forEach(site => { site.scene?.remove(); site.scene = null; site.say.removeAttribute('style'); site.card.removeAttribute('style'); site.card.classList.remove('is-on', 'is-rest'); });
    form = '';
    rooms(true);
  }
  still.addEventListener('change', () => still.matches ? end() : start());
  if (still.matches) rooms(true); else start();
  // A link straight to one client (#work-cms) lands on that site at rest.
  const asked = cards.findIndex(card => location.hash === '#' + card.id);
  // The same, from a link on this page.
  addEventListener('hashchange', () => { const index = cards.findIndex(card => location.hash === '#' + card.id); if (index >= 0 && live) { scrollTo({ top: plateau(index), behavior: 'instant' }); cam = NaN; } });
  if (asked >= 0 && live) { const go = () => requestAnimationFrame(() => { scrollTo({ top: plateau(asked), behavior: 'instant' }); cam = NaN; }); if (document.readyState === 'complete') go(); else addEventListener('load', go, { once: true }); }
})();
