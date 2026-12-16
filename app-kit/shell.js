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
    [data-install][hidden] { display: none !important; }
    button[data-install] { min-height: 44px; padding: 0; border: 0; background: none; color: inherit; font: inherit; text-decoration: underline; text-underline-offset: 4px; cursor: pointer; }
    .shell-note { box-sizing: border-box; position: fixed; z-index: 2147483647; inset: auto 16px 16px; width: fit-content; max-width: min(520px, calc(100vw - 32px)); margin: 0 auto; padding: 14px 18px; border: 1px solid #fff4; border-radius: 10px; background: #16181d; color: #fff; font: 16px/1.45 system-ui, sans-serif; box-shadow: 0 12px 36px #0006; }
    .shell-note p { margin: 0 0 8px; } .shell-note button { min-height: 44px; margin-right: 8px; padding: 0 16px; border: 1px solid #fff6; border-radius: 8px; background: none; color: #fff; font: 600 16px system-ui, sans-serif; cursor: pointer; } .shell-note button:first-of-type { background: #fff; color: #16181d; }
    .shell-note button:focus-visible { outline: 3px solid #8ab4ff; outline-offset: 2px; }` }));

  /** The top layer, so it is never behind an open window in the app. */
  let note = null;
  function say(words, ...actions) {
    note?.remove();
    note = make('div', { className: 'shell-note' }, make('p', { textContent: words }));
    note.setAttribute('role', 'alert');
    for (const [label, run] of [...actions, ['Close', () => note.remove()]]) note.append(make('button', { type: 'button', textContent: label, onclick: run }));
    (document.querySelector('dialog[open]') ?? document.body ?? document.documentElement).append(note);
    if (note.showPopover) { note.popover = 'manual'; note.showPopover(); }
  }

  // ---- When something breaks
  const harmless = /ResizeObserver loop|AbortError|Transition was (?:skipped|aborted)/i;
  const broke = reason => {
    if (harmless.test(`${reason?.name} ${reason?.message ?? reason}`) || note?.isConnected) return;
    const show = () => say(`Something went wrong in ${name}. ${kept}`, ['Reload', () => location.reload()]);
    if (document.body) show(); else addEventListener('DOMContentLoaded', show, { once: true });
  };
  addEventListener('error', event => {
    if (event.target instanceof HTMLScriptElement) broke('A file did not load');
    else if (event.error) broke(event.error);
  }, true);
  addEventListener('unhandledrejection', event => broke(event.reason));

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
