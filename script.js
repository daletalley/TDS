(() => {
  const menu = document.getElementById('menu');
  const nav = document.getElementById('nav');
  const mobile = window.matchMedia('(max-width: 760px)');
  // Drop-downs in the bar (Apps, Automation). One is open at a time.
  const groups = [...document.querySelectorAll('.nav-group')];
  const showApps = (open, only) => groups.forEach(group => { const on = open && group === only; group.classList.toggle('is-open', on); group.querySelector('.nav-more').setAttribute('aria-expanded', String(on)); });
  groups.forEach(group => { const button = group.querySelector('.nav-more'); button.addEventListener('click', () => showApps(button.getAttribute('aria-expanded') !== 'true', group)); });
  const closeMenu = (restoreFocus = false) => {
    showApps(false);
    const wasOpen = document.body.classList.contains('menu-open');
    document.body.classList.remove('menu-open');
    menu?.setAttribute('aria-expanded', 'false');
    if (menu) menu.textContent = 'Menu';
    if (restoreFocus && wasOpen) menu?.focus();
  };
  // The open phone menu is its own small world for the keyboard: focus goes to its first link, and Tab goes round
  // the links and the Close button until it is closed. The button sits after the links in the page, so this keeps the order.
  const inMenu = () => [menu, ...[...nav.querySelectorAll('a[href], button')].filter(node => node.getClientRects().length)];
  menu?.addEventListener('click', event => {
    const open = document.body.classList.toggle('menu-open');
    menu.setAttribute('aria-expanded', String(open));
    menu.textContent = open ? 'Close' : 'Menu';
    // A tap leaves focus alone; a keyboard press (no pointer position) moves it into the menu.
    if (open && event.detail === 0) requestAnimationFrame(() => inMenu()[1]?.focus());
  });
  document.addEventListener('keydown', event => {
    if (event.key !== 'Tab' || !document.body.classList.contains('menu-open') || !mobile.matches || !menu || !nav) return;
    const order = inMenu(), at = order.indexOf(document.activeElement);
    if (at < 0) return;
    event.preventDefault();
    order[(at + (event.shiftKey ? -1 : 1) + order.length) % order.length].focus();
  });
  nav?.addEventListener('click', event => {
    const link = event.target.closest('a');
    if (!link) return;
    const destination = new URL(link.href);
    const target = destination.origin === location.origin && destination.pathname === location.pathname && destination.hash
      ? document.getElementById(decodeURIComponent(destination.hash.slice(1))) : null;
    closeMenu();
    // The moving apps take the visitor there themselves, and move focus once they arrive.
    if (target && !event.defaultPrevented) {
      // Keep keyboard navigation at the destination after its menu link is hidden.
      target.setAttribute('tabindex', '-1');
      target.focus({ preventScroll: true });
    }
  });
  document.addEventListener('keydown', event => {
    const more = document.querySelector('.nav-more[aria-expanded=true]');
    if (event.key === 'Escape' && more && !document.body.classList.contains('menu-open')) { showApps(false); more.focus(); return; }
    if (event.key === 'Escape') closeMenu(true);
  });
  document.addEventListener('click', event => {
    if (!event.target.closest('.topbar')) closeMenu(nav?.contains(document.activeElement));
    else if (!event.target.closest('.nav-group')) showApps(false);
  });
  document.querySelector('.topbar')?.addEventListener('focusout', event => {
    if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) closeMenu();
  });
  mobile.addEventListener('change', () => closeMenu());
  if (menu && nav) document.body.classList.add('nav-ready');
  const interest = new URLSearchParams(location.search).get('interest');
  const select = document.querySelector('select[name="interest"]');
  const choose = value => { if (select && [...select.options].some(option => option.value === value)) select.value = value; };
  choose(interest);
  document.querySelectorAll('a[data-interest]').forEach(link => link.addEventListener('click', () => choose(link.dataset.interest)));
  // Preserve the old homepage Offer anchor without keeping obsolete markup.
  if (location.hash === '#offer') location.replace(`${location.pathname}${location.search}#services`);
})();
