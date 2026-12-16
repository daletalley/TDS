/* The rest of the page: a crossed-off chore starts the note, and background motion rests out of view. */
(() => {
  const message = document.getElementById('workflow-message');
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  let written = '';
  document.querySelectorAll('[data-chore]').forEach(link => link.addEventListener('click', event => {
    if (event.metaKey || event.ctrlKey || event.shiftKey) return;
    // Only ever replaces words this put there, never the visitor's own.
    if (message.value.trim() !== written) return;
    written = message.value = link.dataset.chore;
    message.dispatchEvent(new Event('input', { bubbles: true }));
    if (!still.matches) message.animate([{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0 0 0)' }], { duration: 900, delay: 350, easing: 'cubic-bezier(.6,0,.2,1)', fill: 'backwards' });
  }));
  const watch = new IntersectionObserver(entries => entries.forEach(entry => entry.target.classList.toggle('is-away', !entry.isIntersecting)));
  document.querySelectorAll('.ask-sheet').forEach(node => watch.observe(node));
})();
