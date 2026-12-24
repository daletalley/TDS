/* Ambient: grain and cards that follow the pointer. Nothing here is needed to use the page. */
(() => {
  if (!document.querySelector('.amb-grain')) document.body.append(Object.assign(document.createElement('div'), { className: 'amb-grain', ariaHidden: 'true' }));

  const dark = '.plan__card, .faq__call, .about__card, .go-link a, .app';
  const light = '.plan__tile';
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

  // The list of what I make stays a still list of words (no moving ribbon).
})();
