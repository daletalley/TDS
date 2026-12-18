/* Shared, restrained motion. Content and navigation work without this enhancement. */
(() => {
  const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
  const navigation = document.querySelector('header.topbar, .tool-nav');
  let previousY = Math.max(0, window.scrollY);
  let direction = 0;
  let distance = 0;
  let scrollFrame = 0;

  function showNavigation() {
    navigation?.classList.remove('is-nav-hidden');
    distance = 0;
  }

  function updateNavigation() {
    scrollFrame = 0;
    const maxY = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    const y = Math.min(maxY, Math.max(0, window.scrollY));
    const delta = y - previousY;
    previousY = y;
    navigation.classList.toggle('is-nav-raised', y > 24);
    if (y < 96 || document.body.classList.contains('menu-open') || (navigation.contains(document.activeElement) && document.activeElement.matches(':focus-visible'))) {
      showNavigation();
      return;
    }
    // While the client sites fill the screen, the bar stays out of the way so it never sits on a sample site's own header.
    const pinned = document.querySelector('.work.is-live');
    if (pinned) { const box = pinned.getBoundingClientRect(); if (box.top <= 1 && box.bottom >= window.innerHeight - 1) { navigation.classList.add('is-nav-hidden'); distance = 0; return; } }
    if (Math.abs(delta) < 1) return;
    const nextDirection = Math.sign(delta);
    if (nextDirection !== direction) distance = 0;
    direction = nextDirection;
    distance += Math.abs(delta);
    if (direction > 0 && distance >= 24) navigation.classList.add('is-nav-hidden');
    if (direction < 0 && distance >= 10) showNavigation();
  }

  // A pause in scrolling brings the bar back, so the menu is never more than a moment away in a long stretch like the apps story.
  // Not over the client sites, whose own headers it would cover.
  let stillTimer = 0;
  function showWhenStill() {
    clearTimeout(stillTimer);
    stillTimer = setTimeout(() => {
      const pinned = document.querySelector('.work.is-live'), box = pinned?.getBoundingClientRect();
      if (box && box.top <= 1 && box.bottom >= window.innerHeight - 1) return;
      showNavigation();
    }, 1400);
  }

  if (navigation) {
    navigation.classList.add('scroll-nav');
    window.addEventListener('scroll', () => {
      if (!scrollFrame) scrollFrame = requestAnimationFrame(updateNavigation);
      showWhenStill();
    }, { passive: true });
    navigation.addEventListener('focusin', showNavigation);
    navigation.addEventListener('pointerenter', showNavigation);
    // Arriving on a link straight into the client sites keeps the bar off them from the first frame.
    window.addEventListener('pageshow', () => { previousY = Math.max(0, window.scrollY); showNavigation(); requestAnimationFrame(updateNavigation); });
    window.addEventListener('resize', () => { previousY = Math.max(0, window.scrollY); showNavigation(); }, { passive: true });
    window.addEventListener('pagehide', () => { cancelAnimationFrame(scrollFrame); scrollFrame = 0; });
  }

  const reveals = document.querySelectorAll(
    '.section-heading, .services-grid, .process, .about-section > div, ' +
    '.contact-intro, .contact-form, .site-footer'
  );
  let observer;
  function reveal(element) {
    element.classList.remove('motion-pending');
    element.classList.add('motion-visible');
    observer?.unobserve(element);
  }
  if (!preference.matches && 'IntersectionObserver' in window) {
    observer = new IntersectionObserver(entries => {
      entries.forEach(entry => { if (entry.isIntersecting) reveal(entry.target); });
    }, { threshold: 0, rootMargin: '0px 0px -24px 0px' });
    reveals.forEach(element => {
      // Only stage content below the viewport; initial content is never held back.
      if (element.getBoundingClientRect().top >= window.innerHeight) {
        element.classList.add('motion-reveal', 'motion-pending');
        observer.observe(element);
      }
    });
    document.querySelectorAll('.hero > .eyebrow, .hero > h1, .hero > .hero-copy, .hero > .hero-actions, .app-shell > .topbar, .app-shell > .workspace, .app-shell > .content').forEach((element, index) => {
      element.style.setProperty('--tds-enter-delay', `${Math.min(index, 3) * 35}ms`);
      element.classList.add('motion-entry');
    });
  }
  document.addEventListener('focusin', event => {
    const pending = event.target.closest('.motion-pending');
    if (pending) reveal(pending);
    event.target.querySelectorAll?.('.motion-pending').forEach(reveal);
  });
  preference.addEventListener('change', event => {
    if (!event.matches) return;
    observer?.disconnect();
    document.querySelectorAll('.motion-pending').forEach(reveal);
    document.querySelectorAll('.motion-entry').forEach(element => element.classList.remove('motion-entry'));
  });
})();
