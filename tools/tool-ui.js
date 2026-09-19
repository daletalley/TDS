/* Modal accessibility shared by the local tools and Spaces. */
(() => {
  'use strict';
  // The visual viewport follows a mobile keyboard even when the layout viewport does not.
  const updateViewport = () => {
    const viewport = window.visualViewport;
    document.documentElement.style.setProperty('--tds-viewport-height', `${viewport?.height || window.innerHeight}px`);
    document.documentElement.style.setProperty('--tds-viewport-top', `${viewport?.offsetTop || 0}px`);
  };
  window.visualViewport?.addEventListener('resize', updateViewport);
  window.visualViewport?.addEventListener('scroll', updateViewport);
  window.addEventListener('resize', updateViewport, { passive: true });
  updateViewport();
  const menus = [...document.querySelectorAll('.action-menu')];
  document.addEventListener('click', event => {
    menus.forEach(menu => { if (!menu.contains(event.target)) menu.open = false; });
  });
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    const menu = menus.find(menu => menu.open && menu.contains(document.activeElement));
    if (menu) { menu.open = false; menu.querySelector('summary').focus(); event.preventDefault(); }
  });
  document.querySelectorAll('[data-filter-disclosure]').forEach(disclosure => {
    const count = disclosure.querySelector('.filter-count');
    const syncFilters = () => {
      const active = [...disclosure.querySelectorAll('select')].filter(select => select.value !== (select.dataset.default || '')).length;
      count.textContent = active;
      count.hidden = !active;
    };
    disclosure.addEventListener('change', syncFilters);
    document.addEventListener('click', () => queueMicrotask(syncFilters));
  });
  const stack = [];
  let activatedControl = null;
  // Safari does not focus clicked buttons; retain the actual modal opener.
  document.addEventListener('click', event => {
    activatedControl = event.target.closest('button, a[href], input, select, [tabindex]');
  }, true);
  document.addEventListener('keydown', () => { activatedControl = null; }, true);
  const previousInert = new Map();
  let previousOverflow = '';
  const focusable = root => [...root.querySelectorAll('button:not([disabled]), a[href], input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])')].filter(node => node.getClientRects().length && !node.closest('[inert]'));
  function sync() {
    const current = stack.at(-1);
    for (const child of document.body.children) {
      if (['SCRIPT', 'STYLE'].includes(child.tagName)) continue;
      if (!previousInert.has(child)) previousInert.set(child, child.inert);
      child.inert = current ? child !== current.root : previousInert.get(child);
    }
    if (!current) {
      document.body.style.overflow = previousOverflow;
      previousInert.clear();
    }
  }
  window.TDSModal = {
    open(root, { focus, onClose } = {}) {
      if (stack.some(entry => entry.root === root)) return;
      if (!stack.length) previousOverflow = document.body.style.overflow;
      stack.push({ root, opener: activatedControl || document.activeElement, onClose });
      activatedControl = null;
      root.setAttribute('aria-hidden', 'false');
      document.body.style.overflow = 'hidden';
      sync();
      (focus || focusable(root)[0] || root).focus();
    },
    close(root) {
      const index = stack.findIndex(entry => entry.root === root);
      if (index < 0) return;
      const [entry] = stack.splice(index, 1);
      sync();
      const opener = entry.opener?.getClientRects().length ? entry.opener : entry.opener?.closest('details')?.querySelector('summary');
      const target = opener?.isConnected && !opener.closest('[inert]') ? opener : focusable(stack.at(-1)?.root || document.querySelector('main') || document.body)[0];
      target?.focus();
      root.setAttribute('aria-hidden', 'true');
    }
  };
  document.addEventListener('keydown', event => {
    const current = stack.at(-1);
    if (!current) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopImmediatePropagation();
      current.onClose?.();
    }
    if (event.key !== 'Tab') return;
    const items = focusable(current.root);
    const first = items[0];
    const last = items.at(-1);
    if (!first) return event.preventDefault();
    if (event.shiftKey && (document.activeElement === first || !current.root.contains(document.activeElement))) {
      event.preventDefault(); last.focus();
    } else if (!event.shiftKey && (document.activeElement === last || !current.root.contains(document.activeElement))) {
      event.preventDefault(); first.focus();
    }
  }, true);
  document.addEventListener('focusin', event => {
    const current = stack.at(-1);
    if (current && !current.root.contains(event.target)) focusable(current.root)[0]?.focus();
  });
})();
