/* What makes a page an app: it installs, opens without internet, and says so when something breaks.
   A plain script, loaded before the app itself, so it still works when the app cannot start. */
(() => {
  const script = document.currentScript;
  const { name, kept = 'Anything you saved is still here.', also = '' } = script.dataset;
  const installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const applePhone = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  const make = (tag, props, ...children) => { const element = Object.assign(document.createElement(tag), props); element.append(...children); return element; };
  document.head.append(make('style', { textContent: `
    @media (display-mode: standalone) { .home-arrow { display: none !important; } }
    /* Until the app draws its first screen, its main area holds nothing but the noscript line. */
    /* It fills the screen, and what comes after it (the footer) waits out of sight, so nothing jumps when the first screen arrives. */
    :is(html:not([data-broke]) main:not(:has(> :not(noscript))), .shell-opening) { display: grid !important; grid-template: none !important; align-content: center !important; justify-items: center !important; gap: 16px !important; min-height: calc(100svh - 120px) !important; }
    html:not([data-broke]) main:not(:has(> :not(noscript))) ~ footer { visibility: hidden !important; }
    /* The spinner and its words are plain boxes in the middle, whatever the app itself does with main's ::before and ::after. */
    :is(html:not([data-broke]) main:not(:has(> :not(noscript))), .shell-opening)::before, :is(html:not([data-broke]) main:not(:has(> :not(noscript))), .shell-opening)::after { position: static !important; inset: auto !important; margin: 0 !important; padding: 0 !important; scale: none !important; translate: none !important; box-shadow: none !important; background: none !important; pointer-events: none; }
    :is(html:not([data-broke]) main:not(:has(> :not(noscript))), .shell-opening)::before { content: '' !important; width: 32px; height: 32px; border: 3px solid !important; border-right-color: transparent !important; border-radius: 50% !important; opacity: 0; animation: shell-turn .8s linear infinite, shell-show .2s .4s forwards !important; }
    :is(html:not([data-broke]) main:not(:has(> :not(noscript))), .shell-opening)::after { content: 'Opening ${name}…' !important; width: auto !important; height: auto !important; border: 0 !important; border-radius: 0 !important; font: 500 17px system-ui, sans-serif; opacity: 0; animation: shell-show .2s .4s forwards !important; }
    .shell-opening { position: fixed; z-index: 2147483646; min-height: 0 !important; pointer-events: none; }
    @keyframes shell-turn { to { transform: rotate(1turn); } } @keyframes shell-show { to { opacity: 1; } }
    @media (prefers-reduced-motion: no-preference) {
      .shell-note { animation: shell-arrive .26s cubic-bezier(.2, .8, .2, 1); }
      .shell-note.leaving { animation: shell-depart .18s ease-in forwards; pointer-events: none; }
    }
    @keyframes shell-arrive { from { opacity: 0; transform: translateY(12px); } } @keyframes shell-depart { to { opacity: 0; transform: translateY(12px); } }
    [data-install][hidden] { display: none !important; }
    button[data-install] { min-height: 44px; padding: 0; border: 0; background: none; color: inherit; font: inherit; text-decoration: underline; text-underline-offset: 4px; cursor: pointer; }
    .shell-note { box-sizing: border-box; position: fixed; z-index: 2147483647; inset: auto 16px 16px; width: fit-content; max-width: min(520px, calc(100vw - 32px)); margin: 0 auto; padding: 14px 18px; border: 1px solid #fff4; border-radius: 10px; background: #16181d; color: #fff; font: 16px/1.45 system-ui, sans-serif; box-shadow: 0 12px 36px #0006; }
    .shell-note p { margin: 0 0 8px; } .shell-note button { min-height: 44px; margin-right: 8px; padding: 0 16px; border: 1px solid #fff6; border-radius: 8px; background: none; color: #fff; font: 600 16px system-ui, sans-serif; cursor: pointer; } .shell-note button:first-of-type { background: #fff; color: #16181d; }
    .shell-note button:focus-visible { outline: 3px solid #8ab4ff; outline-offset: 2px; }` }));

  /** The top layer, so it is never behind an open window in the app. */
  let note = null;
  function say(words, ...actions) {
    const before = document.activeElement;
    note?.remove();
    const mine = note = make('div', { className: 'shell-note' }, make('p', { textContent: words }));
    note.setAttribute('role', 'alert');
    for (const [label, run] of [...actions, ['Close', () => {
      if (note === mine) note = null;
      before?.focus({ preventScroll: true });
      mine.classList.add('leaving');
      Promise.allSettled(mine.getAnimations().map(animation => animation.finished)).then(() => mine.remove());
    }]]) note.append(make('button', { type: 'button', textContent: label, onclick: run }));
    (document.querySelector('dialog[open]') ?? document.body ?? document.documentElement).append(note);
    if (note.showPopover) { note.popover = 'manual'; note.showPopover(); }
  }

  // ---- Opening: only a slow start is mentioned, and it fades away as the first screen fades in
  addEventListener('animationstart', ({ animationName, pseudoElement, target: main }) => {
    if (animationName !== 'shell-show' || pseudoElement !== '::after' || main.localName !== 'main') return;
    const since = performance.now();
    const { left, top, width, height } = main.getBoundingClientRect();
    const { color } = getComputedStyle(main);
    const turns = element => element.getAnimations({ subtree: true }).find(animation => animation.animationName === 'shell-turn');
    const began = turns(main)?.startTime;
    new MutationObserver((changes, observer) => {
      if (!main.querySelector(':scope > :not(noscript)')) return;
      observer.disconnect();
      if (matchMedia('(prefers-reduced-motion: reduce)').matches || 'broke' in document.documentElement.dataset) return;
      const last = make('div', { className: 'shell-opening', ariaHidden: 'true' });
      Object.assign(last.style, { left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px`, color });
      document.body.append(last);
      last.getAnimations({ subtree: true }).forEach(animation => { if (animation.animationName === 'shell-show') animation.finish(); });
      if (began != null) turns(last).startTime = began;
      last.animate([{ opacity: Math.min(1, (performance.now() - since) / 200) }, { opacity: 0 }], { duration: 180, easing: 'ease-out', fill: 'forwards' }).finished.then(() => last.remove());
      main.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 280, easing: 'ease-out' });
    }).observe(main, { childList: true });
  });

  // ---- When something breaks
  const harmless = /ResizeObserver loop|AbortError|Transition was (?:skipped|aborted)/i;
  const broke = reason => {
    if (harmless.test(`${reason?.name} ${reason?.message ?? reason}`) || note?.isConnected) return;
    document.documentElement.dataset.broke = '';
    const show = () => say(`Something went wrong in ${name}. ${kept}`, ['Reload', () => location.reload()]);
    if (document.body) show(); else addEventListener('DOMContentLoaded', show, { once: true });
  };
  addEventListener('error', event => {
    if (event.target instanceof HTMLScriptElement) broke('A file did not load');
    else if (event.error) broke(event.error);
  }, true);
  addEventListener('unhandledrejection', event => {
    if (harmless.test(`${event.reason?.name} ${event.reason?.message ?? event.reason}`)) event.preventDefault();
    broke(event.reason);
  });
  // A page-to-page transition the browser gives up on (quick back and forward) is not an error.
  const settle = event => event.viewTransition && ['ready', 'finished', 'updateCallbackDone'].forEach(step => event.viewTransition[step]?.catch(() => {}));
  addEventListener('pagereveal', settle);
  addEventListener('pageswap', settle);

  // ---- Installing
  let offer = null;
  const canInstall = () => !installed && Boolean(offer || applePhone);
  const refresh = () => { document.querySelectorAll('[data-install]').forEach(button => { button.hidden = !canInstall(); }); };
  async function install() {
    if (offer) { const asked = offer; offer = null; asked.prompt(); await asked.userChoice; refresh(); return; }
    say(`To add ${name} to your home screen, tap Share in your browser, then Add to Home Screen.`);
  }
  addEventListener('beforeinstallprompt', event => { event.preventDefault(); offer = event; refresh(); });
  addEventListener('appinstalled', () => { offer = null; refresh(); });
  document.addEventListener('click', event => { if (event.target.closest('[data-install]')) install(); });
  document.addEventListener('DOMContentLoaded', refresh);
  window.TDSShell = { canInstall, install };

  // ---- Opening without internet: every file this visit used is kept for the next one
  if ('serviceWorker' in navigator && isSecureContext) addEventListener('load', async () => {
    try {
      await navigator.serviceWorker.register('sw.js');
      const { active } = await navigator.serviceWorker.ready;
      const used = performance.getEntriesByType('resource').map(entry => entry.name);
      const linked = [...document.querySelectorAll('link[rel=icon],link[rel=manifest],link[rel=stylesheet],script[src]')].map(element => element.href || element.src);
      active.postMessage({ keep: [...new Set([location.href.split(/[?#]/)[0], ...used, ...linked, ...also.split(' ').filter(Boolean).map(file => new URL(file, location.href).href)])] });
    } catch { /* Private windows can refuse this. The app works the same, only not offline. */ }
  });
})();
