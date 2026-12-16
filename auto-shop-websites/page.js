/* Scrolling past a question lifts its answer off the phone. Ambient motion rests when it is out of view. */
(() => {
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const near = new IntersectionObserver(entries => entries.forEach(entry => entry.target.classList.toggle('is-near', entry.isIntersecting)));
  document.querySelectorAll('[data-near]').forEach(part => near.observe(part));

  const shop = document.querySelector('.shop');
  const asking = new IntersectionObserver(entries => entries.forEach(entry => {
    if (entry.isIntersecting) shop.dataset.ask = entry.target.dataset.answer || '0';
  }), { rootMargin: '-50% 0px -49% 0px' });
  document.querySelectorAll('.shop-step').forEach(step => asking.observe(step));

  const arrivals = new IntersectionObserver(entries => entries.forEach(entry => {
    if (!entry.isIntersecting) return;
    entry.target.classList.remove('is-waiting');
    arrivals.unobserve(entry.target);
  }), { rootMargin: '0px 0px -12% 0px' });
  if (!still.matches) document.querySelectorAll('.rise, .price-sum, .shop-steps .piece').forEach(part => {
    if (part.getBoundingClientRect().top < innerHeight) return;
    part.classList.add('is-waiting');
    arrivals.observe(part);
  });
  still.addEventListener('change', () => document.querySelectorAll('.is-waiting').forEach(part => part.classList.remove('is-waiting')));
})();
