(() => {
  const menu = document.getElementById('menu');
  const nav = document.getElementById('nav');
  const mobile = window.matchMedia('(max-width: 760px)');
  const closeMenu = (restoreFocus = false) => {
    const wasOpen = document.body.classList.contains('menu-open');
    document.body.classList.remove('menu-open');
    menu?.setAttribute('aria-expanded', 'false');
    if (restoreFocus && wasOpen) menu?.focus();
  };
  menu?.addEventListener('click', () => {
    const open = document.body.classList.toggle('menu-open');
    menu.setAttribute('aria-expanded', String(open));
  });
  nav?.addEventListener('click', event => {
    if (event.target.closest('a')) closeMenu();
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') closeMenu(true);
  });
  document.addEventListener('click', event => {
    if (!event.target.closest('.topbar')) closeMenu();
  });
  mobile.addEventListener('change', () => closeMenu());
  document.querySelectorAll('[data-year]').forEach(node => { node.textContent = new Date().getFullYear(); });
  const interest = new URLSearchParams(location.search).get('interest');
  const select = document.querySelector('select[name="interest"]');
  if (select && [...select.options].some(option => option.value === interest)) select.value = interest;
  // Preserve the old homepage Offer anchor without keeping obsolete markup.
  if (location.hash === '#offer') location.replace(`${location.pathname}${location.search}#services`);
})();
