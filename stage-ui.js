/* One control language for both pinned stages (the client sites and the apps): a rail that says where you are,
   a Next pill that says what comes next, a quiet hint when someone stops, and an honest way out.
   Nothing here ever moves the page unless the visitor asks: the hint only glows, it never scrolls. */
(() => {
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  // The last time the visitor did anything at all. The idle hint waits for a real pause.
  let input = performance.now();
  const touched = () => { input = performance.now(); controllers.forEach(c => c.poke()); };
  const controllers = new Set();
  for (const type of ['scroll', 'wheel', 'touchstart', 'pointerdown', 'pointermove', 'keydown']) addEventListener(type, touched, { passive: true, capture: true });

  // A smooth scroll the visitor can always take back: a finger, the wheel or a key stops it where it is.
  let gliding = null;
  function glide(top, done) {
    gliding?.stop(false);
    const stopKeys = ['touchstart', 'wheel', 'keydown', 'pointerdown'];
    let timer = 0, last = scrollY, quiet = 0, poll = 0;
    const finish = (arrived) => {
      if (!gliding || gliding.top !== top) return;
      stopKeys.forEach(type => removeEventListener(type, interrupt, true)); removeEventListener('scrollend', ended);
      clearTimeout(timer); clearInterval(poll); gliding = null;
      if (arrived) done?.();
    };
    const interrupt = event => { if (event.type === 'keydown' && ['Shift', 'Tab'].includes(event.key)) return; scrollTo({ top: scrollY, behavior: 'instant' }); finish(false); };
    const ended = () => finish(Math.abs(scrollY - top) < 4 || scrollY >= document.documentElement.scrollHeight - innerHeight - 2);
    gliding = { top, stop: finish };
    stopKeys.forEach(type => addEventListener(type, interrupt, { capture: true, passive: true }));
    if ('onscrollend' in window) addEventListener('scrollend', ended);
    // Without scrollend, a settled position for a few checks counts as arrived.
    poll = setInterval(() => { if (Math.abs(scrollY - last) < 1) { if (++quiet > 3) ended(); } else quiet = 0; last = scrollY; }, 60);
    timer = setTimeout(() => finish(true), 4000);
    scrollTo({ top, behavior: still.matches ? 'instant' : 'smooth' });
  }

  /**
   * Wire up one stage.
   * rail: the <nav class="chapter-rail"> already in the page; pill: the hidden <button class="next-pill">.
   * label(i): what comes after chapter i, as { long, short, aria, last }. go(i): take the visitor to chapter i's plateau.
   * hint(i): an extra idle gesture for chapter i (the apps raise the next frame a little).
   */
  function stage({ section, rail, pill, skip, label, go, finish, hint, says }) {
    const links = [...rail.querySelectorAll('a')], fills = links.map(link => link.querySelector('.chapter-seg b')), now = rail.querySelector('.chapter-now');
    const state = { index: -2, progress: -1, resting: false, shown: true, text: '', label: '' };
    const hinted = new Set();
    let timer = 0;
    pill.hidden = false;
    pill.innerHTML = '<span class="np-long"></span><span class="np-short">Next</span> <i aria-hidden="true">↓</i>';
    const long = pill.querySelector('.np-long'), arrow = pill.querySelector('i');
    const fit = () => { pill.classList.remove('is-short'); if (pill.scrollWidth > Math.min(innerWidth - 32, 460) || pill.scrollWidth > pill.clientWidth + 1) pill.classList.add('is-short'); };
    function setLabel(index) {
      const next = label(index), key = next.long + next.aria;
      if (key === state.label) return; state.label = key;
      long.textContent = next.long; arrow.textContent = next.arrow || '↓';
      pill.setAttribute('aria-label', next.aria);
      pill.classList.toggle('is-last', Boolean(next.last));
      requestAnimationFrame(fit);
    }
    pill.addEventListener('click', () => { const next = label(state.index); if (next.last) finish(); else go(state.index + 1, true); });
    pill.addEventListener('keydown', event => { if (event.key === 'ArrowRight' || event.key === 'ArrowDown') { event.preventDefault(); pill.click(); } });
    links.forEach((link, index) => link.addEventListener('click', event => { event.preventDefault(); go(index, false); }));
    addEventListener('resize', () => requestAnimationFrame(fit), { passive: true });
    if (window.ResizeObserver) new ResizeObserver(() => requestAnimationFrame(fit)).observe(document.body);

    function pulse() {
      timer = 0;
      if (still.matches || !state.resting || !state.shown || hinted.has(state.index) || performance.now() - input < 2400 || pill.classList.contains('is-quiet')) return;
      hinted.add(state.index);
      pill.classList.remove('is-pulsing'); void pill.offsetWidth; pill.classList.add('is-pulsing');
      hint?.(state.index);
    }
    const controller = {
      /** index: the chapter on show (-1 before the first); progress: 0 to 1 within it; resting: on a plateau, nothing moving. */
      update({ index, progress = 0, resting = false, shown = true, skippable = false }) {
        if (index !== state.index) { setLabel(index); links.forEach((link, i) => { if (i === index) link.setAttribute('aria-current', 'step'); else link.removeAttribute('aria-current'); }); }
        if (index !== state.index || Math.abs(progress - state.progress) > .004) fills.forEach((fill, i) => fill?.style.setProperty('--fill', i < index ? 1 : i === index ? Math.max(0, Math.min(1, progress)).toFixed(3) : 0));
        const text = says(index);
        if (text !== state.text) { state.text = text; if (now) now.textContent = text; }
        if (shown !== state.shown) { rail.classList.toggle('is-hidden', !shown); pill.classList.toggle('is-quiet', !shown); }
        skip && section.classList.toggle('is-skippable', skippable);
        const settle = resting && (!state.resting || index !== state.index);
        Object.assign(state, { index, progress, resting, shown });
        if (settle) controller.poke();
      },
      poke() { clearTimeout(timer); timer = state.resting && !still.matches ? setTimeout(pulse, 2600) : 0; },
      destroy() { controllers.delete(controller); clearTimeout(timer); pill.hidden = true; pill.classList.remove('is-pulsing', 'is-quiet', 'is-last'); rail.classList.remove('is-hidden'); section.classList.remove('is-skippable'); links.forEach(link => link.removeAttribute('aria-current')); }
    };
    pill.addEventListener('animationend', () => pill.classList.remove('is-pulsing'));
    controllers.add(controller);
    return controller;
  }

  /** The last step: down to the letter, then the cursor waits in its first blank. */
  function toLetter() {
    const contact = document.querySelector('#contact'), name = document.querySelector('#contact-name');
    if (!contact) return;
    const top = contact.getBoundingClientRect().top + scrollY + (parseFloat(getComputedStyle(contact).scrollMarginTop) ? 0 : 0);
    glide(Math.min(top, document.documentElement.scrollHeight - innerHeight), () => name?.focus({ preventScroll: true }));
  }

  window.TDSStage = { stage, glide, toLetter };
})();
