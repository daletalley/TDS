(() => {
  const menu = document.getElementById('menu');
  const nav = document.getElementById('nav');
  const mobile = window.matchMedia('(max-width: 760px)');
  const group = document.querySelector('.nav-group'), more = group?.querySelector('.nav-more');
  const showApps = open => { group?.classList.toggle('is-open', open); more?.setAttribute('aria-expanded', String(open)); };
  more?.addEventListener('click', () => showApps(more.getAttribute('aria-expanded') !== 'true'));
  const closeMenu = (restoreFocus = false) => {
    showApps(false);
    const wasOpen = document.body.classList.contains('menu-open');
    document.body.classList.remove('menu-open');
    menu?.setAttribute('aria-expanded', 'false');
    if (menu) menu.textContent = 'Menu';
    if (restoreFocus && wasOpen) menu?.focus();
  };
  menu?.addEventListener('click', () => {
    const open = document.body.classList.toggle('menu-open');
    menu.setAttribute('aria-expanded', String(open));
    menu.textContent = open ? 'Close' : 'Menu';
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
    if (event.key === 'Escape' && more?.getAttribute('aria-expanded') === 'true' && !document.body.classList.contains('menu-open')) { showApps(false); more.focus(); return; }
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
