/* Quiet extras: things rise into place, and ambient motion rests when it is out of view. */
(() => {
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const near = new IntersectionObserver(entries => entries.forEach(entry => entry.target.classList.toggle('is-near', entry.isIntersecting)));
  document.querySelectorAll('[data-near]').forEach(part => near.observe(part));

  const arrivals = new IntersectionObserver(entries => entries.forEach(entry => {
    if (!entry.isIntersecting) return;
    entry.target.classList.remove('is-waiting');
    arrivals.unobserve(entry.target);
  }), { rootMargin: '0px 0px -12% 0px' });
  if (!still.matches) document.querySelectorAll('.rise, .price-sum').forEach(part => {
    if (part.getBoundingClientRect().top < innerHeight) return;
    part.classList.add('is-waiting');
    arrivals.observe(part);
  });
  still.addEventListener('change', () => document.querySelectorAll('.is-waiting').forEach(part => part.classList.remove('is-waiting')));

  // The town leans a little toward the pointer.
  const town = document.querySelector('.town'), lean = document.querySelector('.town-lean');
  let frame = 0;
  town.addEventListener('pointermove', event => {
    if (event.pointerType !== 'mouse' || still.matches || frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      lean.style.transform = `rotateX(${(.5 - event.clientY / innerHeight) * 5}deg) rotateY(${(event.clientX / innerWidth - .5) * 6}deg)`;
    });
  });
  town.addEventListener('pointerleave', () => { cancelAnimationFrame(frame); frame = 0; lean.style.transform = ''; });
})();
