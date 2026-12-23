/* Ambient: grain, cards that follow the pointer, and the ribbon of chips. Nothing here is needed to use the page. */
(() => {
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  if (!document.querySelector('.amb-grain')) document.body.append(Object.assign(document.createElement('div'), { className: 'amb-grain', ariaHidden: 'true' }));

  const dark = '.plan__card, .faq__call, .about__card, .step--one, .step--two, .go-link a, .app';
  const light = '.plan__tile, .step--three';
  document.querySelectorAll(dark).forEach(card => card.classList.add('amb-card'));
  document.querySelectorAll(light).forEach(card => card.classList.add('amb-card', 'amb-card--light'));

  // The light follows a mouse or a finger across a card, one frame at a time.
  let frame = 0, last;
  const follow = event => {
    const card = event.target.closest?.('.amb-card');
    if (!card) return;
    last = [card, event.clientX, event.clientY];
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      const [el, x, y] = last, box = el.getBoundingClientRect();
      el.style.setProperty('--mx', `${x - box.left}px`);
      el.style.setProperty('--my', `${y - box.top}px`);
      el.classList.add('is-lit');
    });
  };
  document.addEventListener('pointermove', follow, { passive: true });
  document.addEventListener('pointerdown', follow, { passive: true });
  document.addEventListener('pointerout', event => {
    const card = event.target.closest?.('.amb-card');
    if (card && !card.contains(event.relatedTarget)) card.classList.remove('is-lit');
  }, { passive: true });

  // The chips become a slow ribbon, with a hidden copy so the loop has no seam.
  const ribbon = () => document.querySelectorAll('.chips').forEach(list => {
    if (still.matches || list.closest('.amb-ribbon')) return;
    const wrap = document.createElement('div'); wrap.className = 'amb-ribbon';
    const track = document.createElement('div'); track.className = 'amb-ribbon__track';
    track.style.setProperty('--ribbon', `${Math.max(30, list.children.length * 4.5)}s`);
    list.before(wrap); wrap.append(track);
    const copy = list.cloneNode(true); copy.setAttribute('aria-hidden', 'true'); copy.removeAttribute('aria-label');
    track.append(list, copy);
  });
  ribbon();
})();
