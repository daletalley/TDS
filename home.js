/* The paper moment in #apps: scraps drift in, sit around the question, fold, and land as the five app tiles.
   Every frame is a pure function of scroll position. Nothing moves on its own, nothing is rate-limited,
   and Safari's address bar showing or hiding changes nothing (all lengths come from the stable --svh).
   Browsers with scroll-driven animations run it on the compositor; others get one rAF per scroll that
   reads scrollY once and sets the same CSS animations' time. Short screens and Reduce Motion get the still picture. */
(() => {
  const scene = document.querySelector('[data-scene]');
  if (!scene) return;
  const root = document.documentElement;
  const mq = window.TDS?.mq || { still: matchMedia('(prefers-reduced-motion: reduce)'), short: matchMedia('(max-height: 500px)') };
  const wide = matchMedia(`(min-width: ${window.TDS?.bp.large || 1024}px)`);
  const pin = scene.querySelector('.scene__pin');
  const items = [...scene.querySelectorAll('.tiles li')];
  const native = CSS.supports('animation-timeline: scroll()') && CSS.supports('animation-range: 0px 10px');
  const PIN_SCREENS = 0.9;
  const LEAD_SCREENS = 0.6; // the scraps start moving while the section is still scrolling up, so no screen is just the question

  // Where each scrap rests in the pile: [x as a fraction of the stage, y, degrees].
  // Narrow screens stack the question over the icons, so the pile sits in the band under the question,
  // over the still-hidden icons (y is a fraction of that band) and every scrap comes up from below: none ever crosses the question.
  // Wide screens pile up on the right (y is a fraction of the stage), and on the way to their icons the
  // scraps drop to the icons' row clear of the question's right edge, then slide along under it.
  const PILE = {
    narrow: { maria: [.19, .08, -10], receipt: [.51, 0, 5], open: [.83, .12, 10], sheet: [.17, .9, -6], invoice: [.5, 1, 4], pie: [.84, .86, 12] },
    wide: { receipt: [.89, .22, 12], maria: [.77, .3, -8], open: [.93, .52, 9], sheet: [.79, .6, -5], pie: [.9, .81, -12], invoice: [.75, .84, 6] }
  };
  const kind = node => node.className.match(/scrap--(\w+)/)[1];

  let live = false, top = 0, length = 1, lead = 0, frame = 0, last = -1, animations = [];

  function measure() {
    if (!live) return;
    const height = pin.clientHeight, width = pin.clientWidth;
    length = Math.round(height * PIN_SCREENS);
    scene.style.setProperty('--pin', `${length}px`);
    const box = pin.getBoundingClientRect();
    top = Math.round(scene.getBoundingClientRect().top + scrollY);
    lead = Math.round(height * LEAD_SCREENS);
    scene.style.setProperty('--from', `${top - lead}px`);
    scene.style.setProperty('--to', `${top + length}px`);
    const isWide = wide.matches, pile = isWide ? PILE.wide : PILE.narrow;
    const tile = items[0].getBoundingClientRect().width;
    const grow = Math.min(1.9, Math.max(1.3, (isWide ? 210 : 116) / tile));
    const half = tile * grow * .62; // half a scrap, with room for its lean
    const head = document.createRange();
    head.selectNodeContents(scene.querySelector('.scene__head'));
    const lines = [...head.getClientRects()];
    const headRight = Math.max(...lines.map(line => line.right)) - box.left;
    const headTop = Math.min(...lines.map(line => line.top)) - box.top, headBottom = Math.max(...lines.map(line => line.bottom)) - box.top;
    const bandTop = Math.max(...lines.map(line => line.bottom)) - box.top + 14 + half;
    const bandBottom = height - 12 - half;
    items.forEach((item, index) => {
      const rect = item.getBoundingClientRect();
      const cx = rect.left - box.left + rect.width / 2, cy = rect.top - box.top + rect.width / 2;
      item.querySelectorAll('.scrap').forEach(scrap => {
        const [px, py, deg] = pile[kind(scrap)];
        // Wide: a scrap resting level with the question keeps clear of its right edge, whatever the width.
        const level = isWide && py * height + half > headTop && py * height - half < headBottom;
        const x1 = (level ? Math.max(px * width, headRight + half) : px * width) - cx;
        const y1 = (isWide ? py * height : bandTop + py * Math.max(0, bandBottom - bandTop)) - cy;
        const x2 = level ? Math.max(x1 * .88, headRight + half - cx) : x1 * .88, y2 = y1 * .9;
        // They drift in from beyond the nearest side edge and from below, and lean further while they travel.
        const x0 = x1 + Math.sign(px - .5 || 1) * width * .55, y0 = y1 + height * .32;
        // The turn on the way home: wide, down to the icons' row right of the question, fanned out in icon order; narrow, halfway.
        const x3 = isWide ? Math.min(x2, Math.max(x2 * .5, headRight + half + index * tile * .5 - cx)) : x2 * .5, y3 = isWide ? 0 : y2 * .5;
        const set = (name, value) => scrap.style.setProperty(name, value);
        set('--x0', `${x0.toFixed(1)}px`); set('--y0', `${y0.toFixed(1)}px`); set('--r0', `${deg * 2.6}deg`);
        set('--x1', `${x1.toFixed(1)}px`); set('--y1', `${y1.toFixed(1)}px`); set('--r1', `${deg}deg`);
        set('--x2', `${x2.toFixed(1)}px`); set('--y2', `${y2.toFixed(1)}px`); set('--r2', `${deg * .8}deg`);
        set('--x3', `${x3.toFixed(1)}px`); set('--y3', `${y3.toFixed(1)}px`); set('--r3', `${deg * .35}deg`);
        set('--s0', grow.toFixed(3)); set('--s3', (1 + (grow - 1) * .45).toFixed(3));
      });
    });
    last = -1;
    if (!native) draw();
  }

  // Fallback: read scrollY once, write animation time only. No layout reads in the frame.
  function draw() {
    frame = 0;
    const p = Math.min(1, Math.max(0, (scrollY - top + lead) / (length + lead)));
    if (p === last) return;
    last = p;
    const time = p * 1000;
    for (const animation of animations) animation.currentTime = time;
  }
  const onScroll = () => { if (!frame) frame = requestAnimationFrame(draw); };

  function setLive(on) {
    if (on === live) return;
    live = on;
    scene.classList.toggle('is-live', on);
    scene.classList.toggle('is-native', on && native);
    if (!on) {
      ['--pin', '--from', '--to'].forEach(name => scene.style.removeProperty(name));
      removeEventListener('scroll', onScroll);
      animations = [];
      return;
    }
    measure();
    if (!native) {
      animations = scene.getAnimations({ subtree: true });
      addEventListener('scroll', onScroll, { passive: true });
      draw();
    }
  }
  const decide = () => setLive(!mq.still.matches && !mq.short.matches);

  // Re-measure only when the layout really changes: width, rotation, fonts. Never for the address bar.
  let seenW = innerWidth, seenH = innerHeight;
  addEventListener('resize', () => {
    if (innerWidth === seenW && Math.abs(innerHeight - seenH) < 160) return;
    seenW = innerWidth; seenH = innerHeight;
    requestAnimationFrame(() => { decide(); measure(); });
  }, { passive: true });
  mq.still.addEventListener('change', decide);
  mq.short.addEventListener('change', decide);
  wide.addEventListener('change', measure);
  decide();
  document.fonts?.ready.then(measure);
  addEventListener('load', measure);
  root.classList.add('scene-ready');
})();

/* The client sites: their scroll offsets, measured once per real layout change, let each site scroll a little inside its frame. */
(() => {
  const works = [...document.querySelectorAll('.work')];
  if (!works.length || !CSS.supports('animation-timeline: scroll()')) return;
  const measure = () => works.forEach(work => {
    const box = work.getBoundingClientRect();
    work.style.setProperty('--top', `${Math.round(box.top + scrollY)}px`);
    work.style.setProperty('--h', `${Math.round(box.height)}px`);
    work.classList.add('is-measured');
  });
  let seenW = innerWidth, seenH = innerHeight;
  addEventListener('resize', () => {
    if (innerWidth === seenW && Math.abs(innerHeight - seenH) < 160) return;
    seenW = innerWidth; seenH = innerHeight;
    requestAnimationFrame(measure);
  }, { passive: true });
  measure();
  document.fonts?.ready.then(measure);
  addEventListener('load', measure);
})();

/* With a mouse, the hero's devices lean a few degrees toward the pointer. They rest when the pointer leaves. */
(() => {
  const hero = document.querySelector('.hero'), tilt = document.querySelector('[data-tilt]');
  const fine = matchMedia('(hover: hover) and (pointer: fine)'), still = matchMedia('(prefers-reduced-motion: reduce)');
  if (!hero || !tilt) return;
  let frame = 0, x = 0, y = 0;
  hero.addEventListener('pointermove', event => {
    if (!fine.matches || still.matches) return;
    x = event.clientX / innerWidth - .5; y = event.clientY / innerHeight - .5;
    if (!frame) frame = requestAnimationFrame(() => { frame = 0; tilt.style.transform = `perspective(1600px) rotateX(${(-y * 4).toFixed(2)}deg) rotateY(${(x * 6).toFixed(2)}deg)`; });
  });
  hero.addEventListener('pointerleave', () => { cancelAnimationFrame(frame); frame = 0; tilt.style.transform = ''; });
})();

/* The light on an app card follows the mouse. One write per frame, only while hovering. */
(() => {
  if (!matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  let frame = 0, card = null, x = 0, y = 0, box = null;
  document.querySelectorAll('.app').forEach(node => {
    node.addEventListener('pointerenter', () => { card = node; box = node.getBoundingClientRect(); });
    node.addEventListener('pointermove', event => {
      if (card !== node) return;
      x = event.clientX - box.left; y = event.clientY - box.top;
      if (!frame) frame = requestAnimationFrame(() => { frame = 0; card?.style.setProperty('--mx', `${x}px`); card?.style.setProperty('--my', `${y}px`); });
    });
    node.addEventListener('pointerleave', () => { card = null; });
  });
})();
