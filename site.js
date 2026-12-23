/* The site's chrome: the bar, the menu, a stable screen height, one-time reveals. Every page works without it. */
(() => {
  const root = document.documentElement;
  root.classList.add('js');
  const css = getComputedStyle(root);
  const px = name => parseFloat(css.getPropertyValue(name)) || 0;
  // The one breakpoint set, read from site.css so styles and scripts never disagree.
  const bp = { medium: px('--bp-medium') || 600, large: px('--bp-large') || 1024, xlarge: px('--bp-xlarge') || 1366, short: px('--bp-short') || 500 };
  const mq = {
    phone: matchMedia(`(max-width: ${bp.medium - 1}px)`),
    menu: matchMedia(`(max-width: ${bp.large - 1}px)`),
    short: matchMedia(`(max-height: ${bp.short}px)`),
    still: matchMedia('(prefers-reduced-motion: reduce)')
  };
  window.TDS = { bp, mq };

  // A screen height that ignores Safari's address bar: it changes only when the width does or the height jumps a lot (rotation, split view).
  let lastW = innerWidth, lastH = innerHeight;
  // Big screens zoom the whole page (see site.css), so a pixel height is divided back down.
  const zoom = () => parseFloat(getComputedStyle(root).zoom) || 1;
  const setVh = () => root.style.setProperty('--svh', `${lastH / 100 / zoom()}px`);
  setVh();
  addEventListener('resize', () => {
    if (innerWidth === lastW && Math.abs(innerHeight - lastH) < 160) return;
    lastW = innerWidth; lastH = innerHeight; setVh();
  }, { passive: true });

  // ---------- menu ----------
  const bar = document.querySelector('[data-bar]');
  const menu = document.getElementById('menu');
  const nav = document.getElementById('nav');
  let shut = [];
  const setInert = on => {
    shut.forEach(node => { node.inert = false; });
    shut = on ? [...document.body.children].filter(node => node !== bar && !node.matches('script, style, template, dialog') && !node.inert) : [];
    shut.forEach(node => { node.inert = true; });
  };
  const isOpen = () => root.classList.contains('menu-open');
  const setMenu = (open, { focus = false } = {}) => {
    if (!menu) return;
    root.classList.toggle('menu-open', open);
    menu.setAttribute('aria-expanded', String(open));
    menu.textContent = open ? 'Close' : 'Menu';
    setInert(open && mq.menu.matches);
    if (open) showBar();
    if (open && focus) requestAnimationFrame(() => nav.querySelector('a')?.focus());
    if (!open && focus) menu.focus();
  };
  menu?.addEventListener('click', event => setMenu(!isOpen(), { focus: event.detail === 0 }));
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && isOpen()) { setMenu(false, { focus: true }); return; }
    if (event.key !== 'Tab' || !isOpen() || !mq.menu.matches) return;
    const order = [menu, ...nav.querySelectorAll('a[href]')];
    const at = order.indexOf(document.activeElement);
    if (at < 0) return;
    event.preventDefault();
    order[(at + (event.shiftKey ? -1 : 1) + order.length) % order.length].focus();
  });
  document.addEventListener('click', event => { if (isOpen() && !event.target.closest('[data-bar]')) setMenu(false); });
  mq.menu.addEventListener('change', () => setMenu(false));
  // A link to a place on this page closes the menu and leaves keyboard focus there.
  document.addEventListener('click', event => {
    const link = event.target.closest('a[href*="#"]');
    if (!link || event.defaultPrevented) return;
    const url = new URL(link.href);
    if (url.origin !== location.origin || url.pathname !== location.pathname || !url.hash) return;
    const target = document.getElementById(decodeURIComponent(url.hash.slice(1)));
    if (isOpen()) setMenu(false);
    if (!target) return;
    if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
    requestAnimationFrame(() => target.focus({ preventScroll: true }));
  });

  // ---------- the bar slides away on the way down, back on the way up ----------
  // Reads scrollY once per frame and toggles one class. Nothing else.
  let lastY = Math.max(0, scrollY), travel = 0, frame = 0;
  function showBar() { bar?.classList.remove('is-away'); travel = 0; }
  const onFrame = () => {
    frame = 0;
    const y = Math.max(0, scrollY), delta = y - lastY;
    lastY = y;
    if (y < 96 || isOpen() || bar.matches(':focus-within')) { showBar(); return; }
    if (!delta) return;
    if (Math.sign(delta) !== Math.sign(travel)) travel = 0;
    travel += delta;
    if (travel > 24) bar.classList.add('is-away');
    else if (travel < -10) showBar();
  };
  if (bar) {
    addEventListener('scroll', () => { if (!frame) frame = requestAnimationFrame(onFrame); }, { passive: true });
    bar.addEventListener('focusin', showBar);
    bar.addEventListener('pointerenter', showBar);
    addEventListener('pageshow', () => { lastY = Math.max(0, scrollY); showBar(); });
  }

  // ---------- one-time reveals: 24px up and in, 480ms, once ----------
  const reveals = [...document.querySelectorAll('.reveal, .section-heading, .services-grid, .process, .contact-intro')];
  if (!mq.still.matches && 'IntersectionObserver' in window && reveals.length) {
    const io = new IntersectionObserver(entries => entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      entry.target.classList.remove('is-waiting');
      io.unobserve(entry.target);
    }), { rootMargin: '0px 0px -8% 0px' });
    const fold = innerHeight;
    // Only what starts below the fold waits; nothing on the first screen is ever held back.
    reveals.forEach(node => {
      if (node.getBoundingClientRect().top < fold) return;
      node.classList.add('reveal', 'is-waiting');
      io.observe(node);
    });
    document.addEventListener('focusin', event => event.target.closest?.('.is-waiting')?.classList.remove('is-waiting'));
    mq.still.addEventListener('change', () => document.querySelectorAll('.is-waiting').forEach(node => node.classList.remove('is-waiting')));
  }

  // ---------- small things ----------
  // ?interest=website (from the subpages) is passed along with the message.
  const interest = new URLSearchParams(location.search).get('interest');
  const choose = value => document.querySelectorAll('[name="interest"]').forEach(field => {
    if (field.type === 'radio') { if (field.value === value) { field.checked = true; field.dispatchEvent(new Event('change', { bubbles: true })); } return; }
    if (field.tagName === 'SELECT' ? [...field.options].some(option => option.value === value) : /^[a-z]+$/.test(value || '')) field.value = value;
  });
  // Picking what it's for tells you what's worth writing in the message box.
  document.querySelectorAll('[data-needs]').forEach(set => set.addEventListener('change', event => {
    const box = set.closest('form')?.querySelector('textarea');
    if (box && event.target.dataset.hint) box.placeholder = event.target.dataset.hint;
    const note = set.closest('form')?.querySelector('[data-need-note]');
    if (note && event.target.dataset.note) note.textContent = event.target.dataset.note;
  }));
  if (interest) choose(interest);
  document.querySelectorAll('a[data-interest]').forEach(link => link.addEventListener('click', () => choose(link.dataset.interest)));
  if (location.hash === '#offer') location.replace(`${location.pathname}${location.search}#services`);
  // The big price on the subpages shrinks rather than overflowing if someone widens letter spacing to read it.
  document.querySelectorAll('.price-sum').forEach(sum => {
    const figure = sum.firstElementChild;
    if (!figure || !window.ResizeObserver) return;
    new ResizeObserver(() => {
      sum.style.removeProperty('font-size');
      const room = sum.clientWidth, wide = figure.getBoundingClientRect().width;
      if (wide > room) sum.style.setProperty('font-size', `${Math.floor(parseFloat(getComputedStyle(sum).fontSize) * room / wide)}px`, 'important');
    }).observe(figure);
  });
})();
