(() => {
  "use strict";

  const LS_KEY = "spaces_v1";
  const BACKUP_KEY = "spaces_import_backup_v1";
  const LEGACY_KEYS = ["workspace_switcher_v1"];
  const SORT_MODES = new Set(["manual", "pinned", "alpha", "recent", "domain"]);
  const now = () => Date.now();

  const defaultSettings = {
    openMode: "tabs",
    confirmOpenAll: true,
    maxOpenAll: 24,
    openDelayMs: 80,
    sortMode: "manual"
  };

  const el = {
    folderList: document.getElementById("folderList"),
    folderCount: document.getElementById("folderCount"),
    spaceSelect: document.getElementById("spaceSelect"),
    spaceManager: document.getElementById("spaceManager"),
    activeFolderName: document.getElementById("activeFolderName"),
    activeFolderLinks: document.getElementById("activeFolderLinks"),
    itemsGrid: document.getElementById("itemsGrid"),
    emptyState: document.getElementById("emptyState"),
    searchInput: document.getElementById("searchInput"),
    btnNewFolder: document.getElementById("btnNewFolder"),
    btnPalette: document.getElementById("btnPalette"),
    btnAddTabs: document.getElementById("btnAddTabs"),
    btnCapture: document.getElementById("btnCapture"),
    btnBulkAdd: document.getElementById("btnBulkAdd"),
    btnNewLink: document.getElementById("btnNewLink"),
    btnIO: document.getElementById("btnIO"),
    btnSettings: document.getElementById("btnSettings"),
    btnOpenAll: document.getElementById("btnOpenAll"),
    btnClearSearch: document.getElementById("btnClearSearch"),
    sortMode: document.getElementById("sortMode"),
    toast: document.getElementById("toast"),
    openQueue: document.getElementById("openQueue"),
    paletteBg: document.getElementById("paletteBg"),
    paletteInput: document.getElementById("paletteInput"),
    paletteResults: document.getElementById("paletteResults"),

    modalBg: document.getElementById("modalBg"),
    modalTitle: document.getElementById("modalTitle"),
    modalBody: document.getElementById("modalBody"),
    modalFoot: document.getElementById("modalFoot"),
    modalClose: document.getElementById("modalClose")
  };

  let state = seedData();
  let capturedLinkId = null;
  let paletteActiveIndex = 0;
  let savePending = false;
  let pendingStorageUpdate = null;
  let modalReturnTarget = null;
  let lastActivatedControl = null;
  document.addEventListener("click", (event) => {
    lastActivatedControl = event.target.closest("button, summary");
  }, true);
  document.addEventListener("keydown", () => { lastActivatedControl = null; }, true);

  const compactLayout = window.matchMedia("(max-width: 860px)");
  function updateSpaceNavigation() {
    el.spaceManager.open = !compactLayout.matches;
    el.spaceManager.querySelector("summary > span").textContent = compactLayout.matches ? "Manage spaces" : "Your spaces";
  }
  compactLayout.addEventListener("change", updateSpaceNavigation);
  updateSpaceNavigation();

  function focusLocation(node) {
    const card = node?.closest?.(".card[data-link-id]");
    const folder = node?.closest?.(".folder[data-folder-id]");
    if (!card && !folder) return null;
    return {
      kind: card ? "card" : "folder",
      id: card ? card.dataset.linkId : folder.dataset.folderId,
      action: node.dataset?.act || (node.matches("summary") ? "summary" : "select")
    };
  }

  function restoreFocus(location, { summary = false } = {}) {
    if (!location) return;
    const root = location.kind === "card" ? el.itemsGrid : el.folderList;
    const attribute = location.kind === "card" ? "data-link-id" : "data-folder-id";
    const node = root.querySelector(`[${attribute}="${CSS.escape(location.id)}"]`);
    const selector = summary ? "summary" : location.action === "summary" ? "summary" : location.action === "select" ? ".folderLeft" : `[data-act="${location.action}"]`;
    const target = node?.querySelector(selector);
    if (target && target.getClientRects().length) target.focus({ preventScroll: true });
    else if (summary) {
      const fallback = el.btnNewLink.disabled ? el.spaceManager.querySelector("summary") : el.btnNewLink;
      fallback.focus({ preventScroll: true });
    }
  }


  function createId() {
    return crypto.randomUUID ? crypto.randomUUID() : (Math.random().toString(16).slice(2) + "-" + now());
  }

  function seedData() {
    const id = createId;
    const work = id();
    const life = id();
    const learn = id();

    return {
      version: 1,
      settings: { ...defaultSettings },
      activeFolderId: work,
      folders: [
        {
          id: work,
          name: "Work",
          emoji: "🧠",
          createdAt: now(),
          order: 0,
          links: [
            { id: id(), title: "Email", url: "https://mail.google.com/", notes: "Inbox and daily replies.", pinned: true, createdAt: now(), order: 0 },
            { id: id(), title: "Calendar", url: "https://calendar.google.com/", notes: "", pinned: false, createdAt: now(), order: 1 },
            { id: id(), title: "GitHub", url: "https://github.com/", notes: "Repos, issues, and pull requests.", pinned: false, createdAt: now(), order: 2 }
          ]
        },
        {
          id: life,
          name: "Life",
          emoji: "✨",
          createdAt: now(),
          order: 1,
          links: [
            { id: id(), title: "YouTube", url: "https://www.youtube.com/", notes: "", pinned: false, createdAt: now(), order: 0 },
            { id: id(), title: "Spotify", url: "https://open.spotify.com/", notes: "", pinned: false, createdAt: now(), order: 1 }
          ]
        },
        {
          id: learn,
          name: "Learn",
          emoji: "📚",
          createdAt: now(),
          order: 2,
          links: [
            { id: id(), title: "MDN", url: "https://developer.mozilla.org/", notes: "Web platform reference.", pinned: true, createdAt: now(), order: 0 },
            { id: id(), title: "Stack Overflow", url: "https://stackoverflow.com/", notes: "", pinned: false, createdAt: now(), order: 1 }
          ]
        }
      ]
    };
  }

  function loadLegacyState() {
    try {
      const raw = localStorage.getItem(LS_KEY);
      if (raw) {
        const data = JSON.parse(raw);
        return normalizeState(data);
      }

      for (const key of LEGACY_KEYS) {
        const legacyRaw = localStorage.getItem(key);
        if (!legacyRaw) continue;
        const legacyData = JSON.parse(legacyRaw);
        return normalizeState(legacyData);
      }

      return seedData();
    } catch (err) {
      return seedData();
    }
  }

  async function loadState() {
    try {
      const data = await window.TDSStorage?.get(LS_KEY, loadLegacyState()) ?? loadLegacyState();
      return normalizeState(data);
    } catch (err) {
      return loadLegacyState();
    }
  }

  async function saveState({ value = state, silent = false } = {}) {
    let saved = false;
    try {
      if (window.TDSStorage) {
        saved = await window.TDSStorage.set(LS_KEY, value);
      } else {
        localStorage.setItem(LS_KEY, JSON.stringify(value));
        saved = true;
      }
    } catch (err) {
      saved = false;
    }
    if (saved === false && !silent) {
      notify("Unable to save changes on this device.");
    }
    return saved;
  }

  async function commitState(update, { button = null, close = false, success = "", beforeSave = null } = {}) {
    if (savePending) {
      notify("A save is still in progress. Try again in a moment.");
      return false;
    }
    savePending = true;
    const controls = button && el.modalFoot.contains(button)
      ? [...el.modalBody.querySelectorAll("input, select, textarea, button"), ...el.modalFoot.querySelectorAll("button")]
      : button ? [button] : [];
    const disabledStates = controls.map((control) => [control, control.disabled]);
    controls.forEach((control) => { control.disabled = true; });
    if (button) {
      button.setAttribute("aria-busy", "true");
    }
    let saved = false;
    try {
      const next = structuredClone(state);
      if (update(next) === false) return false;
      normalizeOrders(next);
      if (beforeSave && !(await beforeSave())) return false;
      saved = await saveState({ value: next });
      if (!saved) return false;
      state = next;
      render();
      if (close && button && el.modalFoot.contains(button)) closeModal();
      const message = typeof success === "function" ? success() : success;
      if (message) notify(message);
      return true;
    } catch (err) {
      notify("Unable to save changes on this device.");
      return false;
    } finally {
      savePending = false;
      disabledStates.forEach(([control, disabled]) => { control.disabled = disabled; });
      if (button) {
        button.removeAttribute("aria-busy");
      }
      if (pendingStorageUpdate) {
        // A failed local write must not discard a completed save from another tab.
        if (!saved) {
          state = pendingStorageUpdate;
          render();
        }
        pendingStorageUpdate = null;
      }
    }
  }

  window.addEventListener("storage", (event) => {
    if (event.key !== LS_KEY || !event.newValue) return;
    try {
      const incoming = normalizeState(JSON.parse(event.newValue));
      if (savePending) {
        pendingStorageUpdate = incoming;
        return;
      }
      state = incoming;
      render();
      notify("Spaces updated from another tab.");
    } catch (err) {
      notify("Could not read updated spaces data.");
    }
  });

  function normalizeState(data) {
    if (!data || typeof data !== "object") {
      return seedData();
    }

    const settings = normalizeSettings(data.settings || {});
    const rawFolders = Array.isArray(data.folders) ? data.folders : [];
    const folders = rawFolders.map((folder, index) => normalizeFolder(folder, index)).filter(Boolean);

    ensureUniqueFolderIds(folders);
    folders.forEach((folder) => ensureUniqueLinkIds(folder));

    const activeFolderId = folders.find((f) => f.id === data.activeFolderId)?.id || (folders[0]?.id ?? null);

    const normalized = {
      version: 1,
      settings,
      activeFolderId,
      folders
    };

    normalizeOrders(normalized);
    return normalized;
  }

  function normalizeSettings(raw) {
    const openMode = raw.openMode === "window" ? "window" : "tabs";
    const confirmOpenAll = raw.confirmOpenAll === undefined ? defaultSettings.confirmOpenAll : Boolean(raw.confirmOpenAll);
    const maxOpenAll = clampInt(raw.maxOpenAll, 1, 100, defaultSettings.maxOpenAll);
    const openDelayMs = clampInt(raw.openDelayMs, 0, 2000, defaultSettings.openDelayMs);
    const sortMode = SORT_MODES.has(raw.sortMode) ? raw.sortMode : defaultSettings.sortMode;
    return { openMode, confirmOpenAll, maxOpenAll, openDelayMs, sortMode };
  }

  function normalizeFolder(raw, fallbackOrder) {
    if (!raw || typeof raw !== "object") {
      return null;
    }
    const id = typeof raw.id === "string" && raw.id ? raw.id : createId();
    const name = typeof raw.name === "string" && raw.name.trim() ? raw.name.trim() : "Untitled";
    const emoji = clipGraphemes(typeof raw.emoji === "string" ? raw.emoji.trim() : "📁", 4) || "📁";
    const createdAt = typeof raw.createdAt === "number" ? raw.createdAt : now();
    const order = typeof raw.order === "number" ? raw.order : fallbackOrder;
    const linksRaw = Array.isArray(raw.links) ? raw.links : [];
    const links = linksRaw.map((link, index) => normalizeLink(link, index)).filter(Boolean);

    return { id, name, emoji, createdAt, order, links };
  }

  function normalizeLink(raw, fallbackOrder) {
    if (!raw || typeof raw !== "object") {
      return null;
    }
    const id = typeof raw.id === "string" && raw.id ? raw.id : createId();
    const url = typeof raw.url === "string" ? safeUrl(raw.url.trim()) : null;
    if (!url) {
      return null;
    }
    const titleRaw = typeof raw.title === "string" ? raw.title.trim() : "";
    const title = titleRaw || domainOf(url) || "Untitled";
    const notes = typeof raw.notes === "string" ? raw.notes.trim().slice(0, 320) : "";
    const pinned = Boolean(raw.pinned);
    const createdAt = typeof raw.createdAt === "number" ? raw.createdAt : now();
    const lastOpened = typeof raw.lastOpened === "number" ? raw.lastOpened : 0;
    const order = typeof raw.order === "number" ? raw.order : fallbackOrder;

    return { id, title, url, notes, pinned, createdAt, lastOpened, order };
  }

  function ensureUniqueFolderIds(folders) {
    const seen = new Set();
    folders.forEach((folder) => {
      if (seen.has(folder.id)) {
        folder.id = createId();
      }
      seen.add(folder.id);
    });
  }

  function ensureUniqueLinkIds(folder) {
    const seen = new Set();
    folder.links.forEach((link) => {
      if (seen.has(link.id)) {
        link.id = createId();
      }
      seen.add(link.id);
    });
  }

  function byOrder(a, b) {
    return (a.order ?? 0) - (b.order ?? 0);
  }

  function sortLinksForView(links) {
    const mode = normalizeSettings(state.settings || {}).sortMode;
    const list = [...(links || [])].sort(byOrder);
    const pinnedFirst = (a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned));

    if (mode === "pinned") {
      return list.sort((a, b) => pinnedFirst(a, b) || byOrder(a, b));
    }

    if (mode === "alpha") {
      return list.sort((a, b) => a.title.localeCompare(b.title) || byOrder(a, b));
    }

    if (mode === "recent") {
      return list.sort((a, b) => (b.lastOpened || 0) - (a.lastOpened || 0) || byOrder(a, b));
    }

    if (mode === "domain") {
      return list.sort((a, b) => domainOf(a.url).localeCompare(domainOf(b.url)) || a.title.localeCompare(b.title) || byOrder(a, b));
    }

    return list;
  }

  function canDragLinks() {
    return normalizeSettings(state.settings || {}).sortMode === "manual";
  }

  function normalizeOrders(target = state) {
    const folders = [...target.folders].sort(byOrder);
    folders.forEach((folder, index) => {
      folder.order = index;
      const links = [...(folder.links || [])].sort(byOrder);
      links.forEach((link, linkIndex) => {
        link.order = linkIndex;
      });
      folder.links = links;
    });
    target.folders = folders;
  }

  function activeFolder() {
    const match = state.folders.find((f) => f.id === state.activeFolderId);
    if (match) return match;
    return state.folders[0] || null;
  }

  async function setActiveFolder(folderId) {
    if (!state.folders.some((folder) => folder.id === folderId)) return;
    return commitState((next) => { next.activeFolderId = folderId; });
  }

  function safeUrl(input) {
    if (!input) return null;
    const trimmed = input.trim();
    const hasScheme = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed);
    const candidate = hasScheme ? trimmed : `https://${trimmed}`;
    try {
      const url = new URL(candidate);
      const allowed = ["http:", "https:", "mailto:"];
      if (!allowed.includes(url.protocol)) return null;
      return url.toString();
    } catch (err) {
      return null;
    }
  }

  function domainOf(url) {
    try {
      const parsed = new URL(url);
      if (parsed.protocol === "mailto:") return "email";
      return parsed.hostname.replace(/^www\./, "");
    } catch (err) {
      return "";
    }
  }

  function formatLastOpened(value) {
    if (!value) return "Never opened";
    const diff = now() - value;
    const minute = 60 * 1000;
    const day = 24 * 60 * 60 * 1000;
    if (diff < minute) return "Opened just now";
    if (diff < day) return "Opened today";
    if (diff < day * 7) return `Opened ${Math.max(1, Math.floor(diff / day))}d ago`;
    return `Opened ${Math.max(1, Math.floor(diff / (day * 7)))}w ago`;
  }

  function spaceHealth(folder) {
    const links = folder.links || [];
    const count = links.length;
    const pinned = links.filter((link) => link.pinned).length;
    const lastOpened = links.reduce((latest, link) => Math.max(latest, link.lastOpened || 0), 0);
    const hint = count ? formatLastOpened(lastOpened) : "ready for links";
    const pinHint = pinned ? ` · ${pinned} pinned` : "";
    return `${count} link${count === 1 ? "" : "s"}${pinHint} · ${hint}`;
  }

  function tabsApi() {
    if (globalThis.browser?.tabs?.query) {
      return {
        query: (queryInfo) => globalThis.browser.tabs.query(queryInfo)
      };
    }

    if (globalThis.chrome?.tabs?.query) {
      return {
        query: (queryInfo) => new Promise((resolve, reject) => {
          globalThis.chrome.tabs.query(queryInfo, (tabs) => {
            const err = globalThis.chrome.runtime?.lastError;
            if (err) {
              reject(new Error(err.message));
              return;
            }
            resolve(tabs || []);
          });
        })
      };
    }

    return null;
  }

  async function currentWindowTabs() {
    const api = tabsApi();
    if (!api) return [];

    try {
      const tabs = await api.query({ currentWindow: true });
      return tabs
        .map((tab) => ({
          id: tab.id,
          title: typeof tab.title === "string" ? tab.title.trim() : "",
          url: safeUrl(typeof tab.url === "string" ? tab.url : "")
        }))
        .filter((tab) => tab.url);
    } catch (err) {
      return [];
    }
  }

  function tabOptionLabel(tab) {
    const title = tab.title || domainOf(tab.url) || "Untitled";
    const domain = domainOf(tab.url);
    return domain ? `${title} - ${domain}` : title;
  }

  function addLinkToFolder(folder, link) {
    const title = (link.title || "").trim() || domainOf(link.url) || "Untitled";
    const url = safeUrl(link.url);
    if (!folder || !url) return null;
    const notes = typeof link.notes === "string" ? link.notes.trim().slice(0, 320) : "";
    const pinned = Boolean(link.pinned);

    const existing = (folder.links || []).find((item) => item.url === url);
    if (existing) {
      existing.title = existing.title || title;
      if (notes && !existing.notes) existing.notes = notes;
      if (pinned) existing.pinned = true;
      return { link: existing, added: false };
    }

    const maxOrder = Math.max(-1, ...(folder.links || []).map((item) => item.order ?? 0));
    const saved = {
      id: createId(),
      title,
      url,
      notes,
      pinned,
      createdAt: now(),
      lastOpened: 0,
      order: maxOrder + 1
    };
    folder.links.push(saved);
    return { link: saved, added: true };
  }

  function folderOptions(selectedId) {
    return [...state.folders].sort(byOrder).map((folder) => (
      `<option value="${escapeHtml(folder.id)}"${folder.id === selectedId ? " selected" : ""}>${escapeHtml(folder.name)}</option>`
    )).join("");
  }

  function bookmarkletCode(folderId = "") {
    const target = `${window.location.origin}${window.location.pathname}`;
    const folderPart = folderId ? `+'&space=${encodeURIComponent(folderId)}'` : "";
    return `javascript:(()=>{const s=${JSON.stringify(target)};const u=encodeURIComponent(location.href);const t=encodeURIComponent(document.title||location.hostname||location.href);location.href=s+'?capture=1&addUrl='+u+'&addTitle='+t${folderPart};})()`;
  }

  function showCaptureSetup() {
    const folder = activeFolder();
    const code = () => bookmarkletCode(wrap.querySelector("#capture_space")?.value || folder?.id || "");
    const wrap = document.createElement("div");
    wrap.innerHTML = `
      <div class="form">
        <div class="full">
          <label>Save captured pages to</label>
          <select id="capture_space">
            ${folderOptions(folder?.id || state.folders[0]?.id || "")}
          </select>
        </div>
        <div class="full">
          <ol class="captureSteps">
            <li>Click <b>Copy bookmarklet</b>.</li>
            <li>Create a bookmark named <b>Add to Spaces</b>.</li>
            <li>Paste it as the bookmark URL for one-click capture into the selected space.</li>
          </ol>
        </div>
      </div>
    `;

    const btnCopy = mkButton("Copy bookmarklet", {
      cls: "primary",
      onClick: async () => {
        try {
          await navigator.clipboard.writeText(code());
          notify("Bookmarklet copied.");
        } catch (err) {
          notify("Copy blocked by the browser.");
        }
      }
    });

    openModal({ title: "Capture pages", body: wrap, footer: [btnCopy] });
  }

  function clipGraphemes(value, limit) {
    return Array.from(value).slice(0, limit).join("");
  }

  function escapeHtml(str) {
    return String(str)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;");
  }

  function notify(message) {
    if (!el.toast) return;
    el.toast.textContent = message;
    el.toast.dataset.show = "true";
    window.clearTimeout(notify._timer);
    notify._timer = window.setTimeout(() => {
      el.toast.dataset.show = "false";
    }, 2200);
  }

  function isTextInput(target) {
    if (!target) return false;
    const tag = target.tagName ? target.tagName.toLowerCase() : "";
    return tag === "input" || tag === "textarea" || tag === "select" || target.isContentEditable;
  }

  function openModal({ title, body, footer }) {
    modalReturnTarget = focusLocation(lastActivatedControl || document.activeElement);
    el.modalTitle.textContent = title;
    el.modalBody.innerHTML = "";
    el.modalFoot.innerHTML = "";
    el.modalBody.appendChild(body);
    (footer || []).forEach((btn) => el.modalFoot.appendChild(btn));
    el.modalBg.dataset.open = "true";
    el.modalBody.querySelectorAll('label').forEach((label) => {
      if (label.htmlFor || label.querySelector('input, textarea, select')) return;
      const field = label.nextElementSibling;
      if (field?.matches('input, textarea, select') && field.id) label.htmlFor = field.id;
    });
    window.TDSModal.open(el.modalBg, { onClose: closeModal });
  }

  function closeModal() {
    window.TDSModal.close(el.modalBg);
    el.modalBg.dataset.open = "false";
    el.modalBody.innerHTML = "";
    el.modalFoot.innerHTML = "";
    restoreFocus(modalReturnTarget, { summary: true });
    modalReturnTarget = null;
  }

  function mkButton(label, { cls = "", onClick }) {
    const button = document.createElement("button");
    button.textContent = label;
    button.className = cls;
    button.type = "button";
    button.addEventListener("click", onClick);
    return button;
  }

  el.modalClose.addEventListener("click", closeModal);
  document.getElementById("paletteClose").addEventListener("click", closePalette);
  el.modalBg.addEventListener("click", (event) => {
    if (event.target === el.modalBg) closeModal();
  });
  el.paletteBg.addEventListener("click", (event) => {
    if (event.target === el.paletteBg) closePalette();
  });
  el.paletteInput.addEventListener("input", () => {
    paletteActiveIndex = 0;
    renderPalette();
  });
  el.paletteInput.addEventListener("keydown", (event) => {
    const items = [...el.paletteResults.querySelectorAll(".paletteItem")];
    if (!items.length) return;

    if (event.key === "ArrowDown") {
      event.preventDefault();
      setPaletteActive(paletteActiveIndex + 1);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setPaletteActive(paletteActiveIndex - 1);
    } else if (event.key === "Home") {
      event.preventDefault();
      setPaletteActive(0);
    } else if (event.key === "End") {
      event.preventDefault();
      setPaletteActive(items.length - 1);
    } else if (event.key === "Enter") {
      event.preventDefault();
      items[paletteActiveIndex]?.click();
    }
  });
  document.addEventListener("click", (event) => {
    document.querySelectorAll(".more-menu[open]").forEach((menu) => {
      if (!menu.contains(event.target)) menu.open = false;
    });
  });
  document.addEventListener("toggle", (event) => {
    if (!event.target.matches?.(".more-menu[open]")) return;
    document.querySelectorAll(".more-menu[open]").forEach((menu) => {
      if (menu !== event.target) menu.open = false;
    });
  }, true);
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      const menu = document.activeElement?.closest(".more-menu[open]");
      if (menu) {
        event.preventDefault();
        menu.open = false;
        menu.querySelector("summary").focus();
        return;
      }
    }
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
      event.preventDefault();
      if (el.modalBg.dataset.open !== "true") openPalette();
      return;
    }
    if (event.key === "Escape" && el.modalBg.dataset.open === "true") {
      closeModal();
    }
    if (event.key === "Escape" && el.paletteBg.dataset.open === "true") {
      closePalette();
    }
    if (event.key === "Escape" && document.activeElement === el.searchInput && el.searchInput.value) {
      el.searchInput.value = "";
      render();
    }
    if (event.key === "/" && el.modalBg.dataset.open !== "true" && el.paletteBg.dataset.open !== "true" && !isTextInput(document.activeElement)) {
      event.preventDefault();
      el.searchInput.focus();
    }
  });

  function paletteItems() {
    const items = [];
    [...state.folders].sort(byOrder).forEach((folder) => {
      items.push({
        type: "space",
        folder,
        title: folder.name,
        meta: spaceHealth(folder)
      });
      [...(folder.links || [])].sort(byOrder).forEach((link) => {
        items.push({
          type: "link",
          folder,
          link,
          title: link.title,
          meta: `${folder.name} · ${domainOf(link.url) || "link"}${link.pinned ? " · pinned" : ""}${link.notes ? ` · ${link.notes}` : ""}`
        });
      });
    });
    return items;
  }

  function openPalette() {
    el.paletteBg.dataset.open = "true";
    el.paletteInput.value = "";
    paletteActiveIndex = 0;
    renderPalette();
    window.TDSModal.open(el.paletteBg, { focus: el.paletteInput, onClose: closePalette });
  }

  function closePalette() {
    window.TDSModal.close(el.paletteBg);
    el.paletteBg.dataset.open = "false";
    el.paletteResults.innerHTML = "";
  }

  function setPaletteActive(index) {
    const buttons = [...el.paletteResults.querySelectorAll(".paletteItem")];
    if (!buttons.length) {
      paletteActiveIndex = 0;
      return;
    }

    paletteActiveIndex = (index + buttons.length) % buttons.length;
    buttons.forEach((button, buttonIndex) => {
      const active = buttonIndex === paletteActiveIndex;
      button.dataset.active = String(active);
      button.setAttribute("aria-selected", String(active));
      if (active) {
        button.scrollIntoView({ block: "nearest" });
      }
    });
  }

  function renderPalette() {
    const query = (el.paletteInput.value || "").trim().toLowerCase();
    const results = paletteItems().filter((item) => {
      if (!query) return true;
      const hay = `${item.type} ${item.title} ${item.meta} ${item.link?.url || ""}`.toLowerCase();
      return hay.includes(query);
    }).slice(0, 18);

    el.paletteResults.innerHTML = "";
    if (!results.length) {
      el.paletteResults.innerHTML = `<div class="empty">No spaces or links match <span class="kbd">${escapeHtml(query)}</span>.</div>`;
      return;
    }

    results.forEach((item) => {
      const button = document.createElement("button");
      button.className = "paletteItem";
      button.type = "button";
      button.setAttribute("role", "option");
      button.innerHTML = `
        <span>${item.type}</span>
        <strong>${escapeHtml(item.title)}</strong>
        <em>${escapeHtml(item.meta)}</em>
      `;
      button.addEventListener("click", () => {
        if (item.type === "space") {
          setActiveFolder(item.folder.id);
        } else {
          openOne(item.link.url, item.link, item.folder.id);
        }
        closePalette();
      });
      el.paletteResults.appendChild(button);
    });
    setPaletteActive(Math.min(paletteActiveIndex, results.length - 1));
  }

  function showFolderModal(folder) {
    const isEdit = Boolean(folder);
    const draft = folder ? { ...folder } : { id: createId(), name: "", emoji: "📁" };

    const wrap = document.createElement("div");
    wrap.innerHTML = `
      <div class="form">
        <div>
          <label>Space name</label>
          <input id="f_name" placeholder="e.g., Work, School, Morning" value="${escapeHtml(draft.name || "")}">
        </div>
        <div>
          <label>Emoji</label>
          <input id="f_emoji" placeholder="e.g., 🧠" value="${escapeHtml(draft.emoji || "📁")}">
        </div>
        <div class="full tiny">
          Tip: keep spaces simple so “Open all” stays quick and predictable.
        </div>
      </div>
    `;

    const btnSave = mkButton(isEdit ? "Save changes" : "Create space", {
      cls: "primary",
      onClick: async () => {
        const nameInput = wrap.querySelector("#f_name");
        const emojiInput = wrap.querySelector("#f_emoji");
        const name = nameInput.value.trim();
        const emoji = clipGraphemes(emojiInput.value.trim() || "📁", 4) || "📁";

        if (!name) {
          alert("Space name is required.");
          nameInput.focus();
          return;
        }

        await commitState((next) => {
          if (isEdit) {
            const target = next.folders.find((item) => item.id === folder.id);
            if (!target) return false;
            target.name = name;
            target.emoji = emoji;
          } else {
            const maxOrder = Math.max(-1, ...next.folders.map((item) => item.order ?? 0));
            next.folders.push({ id: draft.id, name, emoji, createdAt: now(), order: maxOrder + 1, links: [] });
            next.activeFolderId = draft.id;
          }
        }, { button: btnSave, close: true });
      }
    });

    openModal({ title: isEdit ? "Edit space" : "New space", body: wrap, footer: [btnSave] });
    setTimeout(() => wrap.querySelector("#f_name").focus(), 30);
  }

  async function showTabsModal() {
    const folder = activeFolder();
    if (!folder || !tabsApi()) return;

    const wrap = document.createElement("div");
    wrap.innerHTML = `
      <div class="tabImport">
        <div class="tabImportHead">
          <div>
            <label for="tab_import_select">Current window tabs</label>
            <p class="tabImportCopy">Choose a tab to add to ${escapeHtml(folder.name)}.</p>
          </div>
          <button id="tab_import_refresh" class="ghost" type="button">Refresh</button>
        </div>
        <select id="tab_import_select" aria-label="Current window tabs" disabled>
          <option value="">Loading tabs...</option>
        </select>
      </div>
    `;

    const select = wrap.querySelector("#tab_import_select");
    const refresh = wrap.querySelector("#tab_import_refresh");
    const btnAdd = mkButton("Add tab", {
      cls: "primary",
      onClick: async () => {
        const tab = select._tabs?.[Number(select.value)];
        if (!tab) return;
        let result;
        await commitState((next) => {
          const target = next.folders.find((item) => item.id === folder.id);
          result = addLinkToFolder(target, tab);
          return Boolean(result);
        }, {
          button: btnAdd,
          close: true,
          success: () => result.added ? "Tab added." : "That tab is already in this space."
        });
      }
    });
    btnAdd.disabled = true;

    const loadTabs = async () => {
      select.disabled = true;
      refresh.disabled = true;
      btnAdd.disabled = true;
      select.innerHTML = `<option value="">Loading tabs...</option>`;

      const tabs = await currentWindowTabs();
      if (!wrap.isConnected) return;

      refresh.disabled = false;
      select._tabs = tabs;

      if (!tabs.length) {
        select.innerHTML = `<option value="">No selectable tabs in this window</option>`;
        return;
      }

      select.disabled = false;
      select.innerHTML = [
        `<option value="">Choose a tab...</option>`,
        ...tabs.map((tab, index) => (
          `<option value="${index}">${escapeHtml(tabOptionLabel(tab))}</option>`
        ))
      ].join("");
    };

    select.addEventListener("change", () => {
      btnAdd.disabled = select.value === "";
    });
    refresh.addEventListener("click", loadTabs);

    openModal({ title: `Add from tabs -> ${folder.name}`, body: wrap, footer: [btnAdd] });
    await loadTabs();
  }

  function parseBulkLine(line) {
    const trimmed = line.trim();
    if (!trimmed) return null;

    const markdown = trimmed.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    if (markdown) {
      return { title: markdown[1].trim(), url: markdown[2].trim() };
    }

    const pipeIndex = trimmed.lastIndexOf("|");
    if (pipeIndex > 0) {
      return {
        title: trimmed.slice(0, pipeIndex).trim(),
        url: trimmed.slice(pipeIndex + 1).trim()
      };
    }

    const urlMatch = trimmed.match(/((?:https?:\/\/|mailto:|www\.|[a-z0-9][a-z0-9.-]*\.[a-z]{2,})(?:[^\s]*)?)/i);
    if (!urlMatch) {
      return { title: trimmed, url: "" };
    }

    const url = urlMatch[1];
    const title = trimmed
      .replace(url, "")
      .replace(/^[\s\-:|]+|[\s\-:|]+$/g, "")
      .trim();

    return { title, url };
  }

  function showBulkAddModal() {
    const folder = activeFolder();
    if (!folder) {
      alert("Create a space first.");
      return;
    }

    const wrap = document.createElement("div");
    wrap.innerHTML = `
      <div class="form">
        <div class="full">
          <label>Links</label>
          <textarea id="bulk_links" placeholder="Gmail | https://mail.google.com/&#10;https://github.com/&#10;[MDN](https://developer.mozilla.org/)"></textarea>
        </div>
        <label class="checkboxLine full">
          <input id="bulk_pinned" type="checkbox">
          Pin imported links
        </label>
        <div class="full tiny">
          One link per line. Use URL only, Title | URL, or Markdown link format.
        </div>
      </div>
    `;

    const btnAdd = mkButton("Add links", {
      cls: "primary",
      onClick: async () => {
        const area = wrap.querySelector("#bulk_links");
        const pinned = wrap.querySelector("#bulk_pinned").checked;
        const lines = area.value.split(/\r?\n/);
        let added = 0;
        let duplicates = 0;
        let invalid = 0;
        const links = [];

        lines.forEach((line) => {
          const parsed = parseBulkLine(line);
          if (!parsed) return;
          const url = safeUrl(parsed.url);
          if (!url) {
            invalid += 1;
            return;
          }
          links.push({
            title: parsed.title || domainOf(url) || "Untitled",
            url,
            pinned
          });
        });

        if (!links.length) {
          alert("Paste at least one valid URL.");
          area.focus();
          return;
        }

        const saved = await commitState((next) => {
          const target = next.folders.find((item) => item.id === folder.id);
          if (!target) return false;
          links.forEach((link) => {
            const result = addLinkToFolder(target, link);
            if (result?.added) added += 1;
            else duplicates += 1;
          });
        }, { button: btnAdd, close: true });
        if (!saved) return;

        const skipped = [
          duplicates ? `${duplicates} duplicate${duplicates === 1 ? "" : "s"}` : "",
          invalid ? `${invalid} invalid` : ""
        ].filter(Boolean).join(", ");
        notify(`Added ${added} link${added === 1 ? "" : "s"}${skipped ? `; skipped ${skipped}.` : "."}`);
      }
    });

    openModal({ title: `Add list -> ${folder.name}`, body: wrap, footer: [btnAdd] });
    setTimeout(() => wrap.querySelector("#bulk_links").focus(), 30);
  }

  async function copyLink(link) {
    try {
      await navigator.clipboard.writeText(link.url);
      notify("Link copied.");
    } catch (err) {
      notify("Copy blocked by the browser.");
    }
  }

  async function togglePinned(linkId, button) {
    let pinned;
    await commitState((next) => {
      const folder = next.folders.find((item) => item.id === next.activeFolderId);
      const link = folder?.links?.find((item) => item.id === linkId);
      if (!link) return false;
      link.pinned = !link.pinned;
      pinned = link.pinned;
    }, { button, success: () => pinned ? "Link pinned." : "Link unpinned." });
  }

  function deleteFolder(folderId) {
    const folder = state.folders.find((item) => item.id === folderId);
    if (!folder) return;

    const wrap = document.createElement("div");
    wrap.innerHTML = `
      <div class="tiny">
        Delete <b>${escapeHtml(folder.name)}</b> and its <b>${(folder.links || []).length}</b> link(s)?
        <div class="hr"></div>
        This cannot be undone (unless you export first).
      </div>
    `;

    const btnDelete = mkButton("Delete", {
      cls: "danger",
      onClick: async () => {
        await commitState((next) => {
          next.folders = next.folders.filter((item) => item.id !== folderId);
          if (next.activeFolderId === folderId) next.activeFolderId = next.folders[0]?.id ?? null;
        }, { button: btnDelete, close: true });
      }
    });

    openModal({ title: "Delete space", body: wrap, footer: [btnDelete] });
  }

  function showLinkModal(link, prefill = null) {
    const folder = state.folders.find((item) => item.id === prefill?.folderId) || activeFolder();
    if (!folder) {
      alert("Create a space first.");
      return;
    }

    const isEdit = Boolean(link);
    const draft = link ? { ...link } : {
      id: createId(),
      title: prefill?.title || "",
      url: prefill?.url || "",
      notes: "",
      pinned: false
    };

    const wrap = document.createElement("div");
    wrap.innerHTML = `
      <div class="form">
        <div class="full">
          <label>Title</label>
          <input id="l_title" placeholder="e.g., Gmail, Jira, Canvas" value="${escapeHtml(draft.title || "")}">
        </div>
        <div class="full">
          <label>URL</label>
          <input id="l_url" placeholder="https://…" value="${escapeHtml(draft.url || "")}">
        </div>
        <div class="full">
          <label>Notes</label>
          <textarea id="l_notes" placeholder="Optional context for this link">${escapeHtml(draft.notes || "")}</textarea>
        </div>
        <div class="full">
          <label>Space</label>
          <select id="l_folder">
            ${folderOptions(folder.id)}
          </select>
        </div>
        <label class="checkboxLine full">
          <input id="l_pinned" type="checkbox"${draft.pinned ? " checked" : ""}>
          Pin this link
        </label>
        <div class="full tiny">
          Tip: you can paste “google.com” and spaces will fix it to https://google.com
        </div>
      </div>
    `;

    const btnSave = mkButton(isEdit ? "Save changes" : "Add link", {
      cls: "primary",
      onClick: async () => {
        const titleInput = wrap.querySelector("#l_title");
        const urlInput = wrap.querySelector("#l_url");
        const notesInput = wrap.querySelector("#l_notes");
        const pinnedInput = wrap.querySelector("#l_pinned");
        const folderInput = wrap.querySelector("#l_folder");

        const title = titleInput.value.trim();
        const urlRaw = urlInput.value.trim();
        const url = safeUrl(urlRaw);
        const notes = notesInput.value.trim().slice(0, 320);
        const pinned = pinnedInput.checked;
        const sourceFolder = state.folders.find((item) => item.id === folder.id);
        const targetFolder = state.folders.find((item) => item.id === folderInput.value) || sourceFolder;
        if (!sourceFolder || !targetFolder) {
          notify("This space is no longer available. Choose another space and try again.");
          return;
        }

        if (!title) {
          alert("Title is required.");
          titleInput.focus();
          return;
        }
        if (!url) {
          alert("Enter a valid URL (http, https, or mailto).");
          urlInput.focus();
          return;
        }

        if (isEdit && targetFolder.links.some((item) => item.id !== link.id && item.url === url)) {
          alert("That URL already exists in the selected space.");
          urlInput.focus();
          return;
        }
        let duplicate = false;
        await commitState((next) => {
          const source = next.folders.find((item) => item.id === sourceFolder.id);
          const destination = next.folders.find((item) => item.id === targetFolder.id);
          if (!source || !destination) return false;
          if (isEdit) {
            const target = source.links.find((item) => item.id === link.id);
            if (!target) return false;
            Object.assign(target, { title, url, notes, pinned });
            if (destination.id !== source.id) {
              source.links = source.links.filter((item) => item.id !== link.id);
              target.order = Math.max(-1, ...destination.links.map((item) => item.order ?? 0)) + 1;
              destination.links.push(target);
              next.activeFolderId = destination.id;
            }
          } else {
            const result = addLinkToFolder(destination, { title, url, notes, pinned });
            if (!result) return false;
            next.activeFolderId = destination.id;
            duplicate = !result.added;
          }
        }, { button: btnSave, close: true, success: () => duplicate ? "That link is already in this space." : "" });
      }
    });

    openModal({ title: isEdit ? "Edit link" : `New link → ${folder.name}`, body: wrap, footer: [btnSave] });
    setTimeout(() => wrap.querySelector("#l_title").focus(), 30);
  }

  async function handleIncomingCapture() {
    const params = new URLSearchParams(window.location.search);
    const capturedUrl = safeUrl(params.get("addUrl") || "");
    if (!capturedUrl) return;

    const captured = new URL(capturedUrl);
    const here = new URL(window.location.href);
    if (captured.origin === here.origin && captured.pathname === here.pathname) {
      const cleanSelfUrl = `${window.location.origin}${window.location.pathname}${window.location.hash}`;
      window.history.replaceState(null, "", cleanSelfUrl);
      notify("Open another page, then click the Add to Spaces bookmark.");
      return;
    }

    const title = (params.get("addTitle") || domainOf(capturedUrl) || "Untitled").trim();
    const cleanUrl = `${window.location.origin}${window.location.pathname}${window.location.hash}`;
    window.history.replaceState(null, "", cleanUrl);

    const targetFolder = state.folders.find((item) => item.id === params.get("space")) || activeFolder();
    if (!targetFolder) {
      showLinkModal(null, { title, url: capturedUrl });
      return;
    }

    let result;
    const didSave = await commitState((next) => {
      const destination = next.folders.find((item) => item.id === targetFolder.id);
      result = addLinkToFolder(destination, { title, url: capturedUrl });
      if (!result) return false;
      next.activeFolderId = destination.id;
    });
    if (!didSave) {
      showLinkModal(null, { title, url: capturedUrl, folderId: targetFolder.id });
      return;
    }
    const saved = result.link;
    capturedLinkId = saved.id;
    el.searchInput.value = "";
    render();
    notify(result.added ? `Captured to ${targetFolder.name}.` : `Already saved in ${targetFolder.name}.`);

    window.setTimeout(() => {
      const card = el.itemsGrid.querySelector(`[data-link-id="${CSS.escape(saved.id)}"]`);
      card?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }, 80);
  }

  function deleteLink(linkId) {
    const folder = activeFolder();
    if (!folder) return;
    const link = (folder.links || []).find((item) => item.id === linkId);
    if (!link) return;

    const wrap = document.createElement("div");
    wrap.innerHTML = `
      <div class="tiny">
        Delete <b>${escapeHtml(link.title)}</b> from <b>${escapeHtml(folder.name)}</b>?
        <div class="hr"></div>
        This removes the saved link only. It cannot be undone unless you exported first.
      </div>
    `;

    const btnDelete = mkButton("Delete", {
      cls: "danger",
      onClick: async () => {
        await commitState((next) => {
          const target = next.folders.find((item) => item.id === folder.id);
          if (!target) return false;
          target.links = target.links.filter((item) => item.id !== linkId);
        }, { button: btnDelete, close: true });
      }
    });

    openModal({ title: "Delete link", body: wrap, footer: [btnDelete] });
  }

  async function openAllInFolder() {
    const folder = activeFolder();
    if (!folder) return;

    const links = sortLinksForView(folder.links || []).filter((link) => safeUrl(link.url));
    if (!links.length) {
      alert("No valid links in this space.");
      return;
    }

    const settings = normalizeSettings(state.settings || {});
    const cap = Math.max(1, settings.maxOpenAll || 24);
    const toOpen = links.slice(0, cap);

    if (settings.confirmOpenAll) {
      const targetName = settings.openMode === "window" ? "windows" : "tabs";
      const ok = confirm(`Open ${toOpen.length}${links.length > cap ? " (capped)" : ""} ${targetName} from "${folder.name}"?`);
      if (!ok) return;
    }

    showQueue(folder, toOpen);
    const openedIds = [];

    if (settings.openMode === "window") {
      let opened = 0;
      for (let index = 0; index < toOpen.length; index++) {
        const item = toOpen[index];
        const win = openWindow(item.url, index);
        if (!win && opened === 0) {
          setQueueState(item.id, "blocked");
          alert("Popup blocked. Allow popups or switch to tabs mode in Settings.");
          return;
        }
        if (win) {
          opened += 1;
          openedIds.push(item.id);
          setQueueState(item.id, "open");
        } else {
          setQueueState(item.id, "blocked");
        }
        await sleep(settings.openDelayMs ?? defaultSettings.openDelayMs);
      }
      finishQueue();
      await saveOpenedLinks(folder.id, openedIds);
      return;
    }

    let opened = 0;
    for (const item of toOpen) {
      const win = window.open(item.url, "_blank", "noopener,noreferrer");
      try {
        if (win) win.opener = null;
      } catch (err) {
        // Some cross-origin windows may not allow opener cleanup.
      }
      if (!win && opened === 0) {
        setQueueState(item.id, "blocked");
        alert("Popup blocked. Allow popups or reduce open settings.");
        return;
      }
      if (win) {
        opened += 1;
        openedIds.push(item.id);
        setQueueState(item.id, "open");
      } else {
        setQueueState(item.id, "blocked");
      }
      await sleep(settings.openDelayMs ?? defaultSettings.openDelayMs);
    }
    finishQueue();
    await saveOpenedLinks(folder.id, openedIds);
  }

  function openWindow(url, index) {
    const width = Math.min(1240, Math.max(760, Math.round(window.screen.availWidth * 0.72)));
    const height = Math.min(920, Math.max(560, Math.round(window.screen.availHeight * 0.78)));
    const offset = index * 28;
    const left = Math.max(0, Math.round((window.screen.availWidth - width) / 2) + offset);
    const top = Math.max(0, Math.round((window.screen.availHeight - height) / 2) + offset);
    const features = [
      "popup=yes",
      `width=${width}`,
      `height=${height}`,
      `left=${left}`,
      `top=${top}`
    ].join(",");

    const opened = window.open(url, `spaces_window_${Date.now()}_${index}`, features);
    try {
      if (opened) opened.opener = null;
    } catch (err) {
      // Some cross-origin windows may not allow opener cleanup.
    }
    return opened;
  }

  async function openOne(url, link = null, folderId = state.activeFolderId) {
    const safe = safeUrl(url);
    if (!safe) {
      notify("That link is not valid anymore.");
      return;
    }
    const win = window.open(safe, "_blank", "noopener,noreferrer");
    try {
      if (win) win.opener = null;
    } catch (err) {
      // Some cross-origin windows may not allow opener cleanup.
    }
    if (!win) {
      notify("Popup blocked. Allow popups for Spaces.");
      return;
    }
    if (link) {
      await saveOpenedLinks(folderId, [link.id], true);
    }
  }

  async function saveOpenedLinks(folderId, linkIds, selectFolder = false) {
    if (!linkIds.length) return;
    return commitState((next) => {
      const folder = next.folders.find((item) => item.id === folderId);
      if (!folder) return false;
      folder.links.forEach((link) => {
        if (linkIds.includes(link.id)) link.lastOpened = now();
      });
      if (selectFolder) next.activeFolderId = folderId;
    });
  }

  function showQueue(folder, links) {
    el.openQueue.dataset.open = "true";
    el.openQueue.innerHTML = `
      <strong>Opening ${escapeHtml(folder.name)}</strong>
      ${links.map((link) => `
        <div class="queueItem" data-link-id="${escapeHtml(link.id)}" data-state="queued">
          <span class="queueDot" aria-hidden="true"></span>
          <span>${escapeHtml(link.title)}</span>
        </div>
      `).join("")}
    `;
  }

  function setQueueState(linkId, stateName) {
    const item = el.openQueue.querySelector(`[data-link-id="${CSS.escape(linkId)}"]`);
    if (item) item.dataset.state = stateName;
  }

  function finishQueue() {
    window.clearTimeout(finishQueue._timer);
    finishQueue._timer = window.setTimeout(() => {
      el.openQueue.dataset.open = "false";
    }, 1800);
  }

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  async function writeImportBackup() {
    const backup = {
      version: 1,
      createdAt: now(),
      state: normalizeState(JSON.parse(JSON.stringify(state)))
    };

    try {
      if (window.TDSStorage) return await window.TDSStorage.set(BACKUP_KEY, backup);
      localStorage.setItem(BACKUP_KEY, JSON.stringify(backup));
      return true;
    } catch (err) {
      return false;
    }
  }

  async function readImportBackup() {
    try {
      const fallbackRaw = localStorage.getItem(BACKUP_KEY);
      const fallback = fallbackRaw ? JSON.parse(fallbackRaw) : null;
      return await window.TDSStorage?.get(BACKUP_KEY, fallback) ?? fallback;
    } catch (err) {
      return null;
    }
  }

  function downloadJson(filename, value) {
    const blob = new Blob([JSON.stringify(value, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  }

  async function showImportExport() {
    const wrap = document.createElement("div");
    const backup = await readImportBackup();
    const data = JSON.stringify(state, null, 2);

    wrap.innerHTML = `
      <div class="tiny">
        Saved on this device. Clearing browser site data can remove it, so export a backup for anything important. Import replaces your current data.
      </div>
      <div class="hr"></div>
      <label>Export (copy this)</label>
      <textarea id="io_area">${escapeHtml(data)}</textarea>
      <div class="hr"></div>
      <label>Import file</label>
      <input id="io_file" type="file" accept="application/json,.json">
      <div class="hr"></div>
      <div class="tiny">
        Import: paste JSON above or choose a backup file, then click “Import”. The current data is saved as a restore point first.
      </div>
    `;

    const fileInput = wrap.querySelector("#io_file");
    fileInput.addEventListener("change", async () => {
      const file = fileInput.files?.[0];
      if (!file) return;
      try {
        wrap.querySelector("#io_area").value = await file.text();
        notify("Backup file loaded.");
      } catch (err) {
        notify("Could not read that file.");
      }
    });

    const btnCopy = mkButton("Copy export", {
      cls: "",
      onClick: async () => {
        const area = wrap.querySelector("#io_area");
        area.select();
        try {
          await navigator.clipboard.writeText(area.value);
          notify("Export copied to clipboard.");
        } catch (err) {
          const copied = document.execCommand("copy");
          notify(copied ? "Export copied." : "Copy blocked. Select and copy the export text manually.");
        }
      }
    });
    const btnDownload = mkButton("Download backup", {
      cls: "",
      onClick: () => {
        const stamp = new Date().toISOString().slice(0, 10);
        downloadJson(`spaces-backup-${stamp}.json`, state);
        notify("Backup downloaded.");
      }
    });
    const btnImport = mkButton("Import (replace)", {
      cls: "primary",
      onClick: async () => {
        const txt = wrap.querySelector("#io_area").value.trim();
        let imported;
        try {
          const obj = JSON.parse(txt);
          if (!obj || typeof obj !== "object" || !Array.isArray(obj.folders)) throw new Error("Invalid backup");
          imported = normalizeState(obj);
        } catch (err) {
          alert("Import failed. Paste valid JSON from an export.");
          return;
        }
        await commitState((next) => { Object.assign(next, imported); }, {
          button: btnImport,
          close: true,
          success: "Import complete.",
          beforeSave: async () => {
            const saved = await writeImportBackup();
            if (!saved) notify("Unable to save a restore point. Your current data has not changed.");
            return saved;
          }
        });
      }
    });
    const btnRestore = mkButton("Restore last", {
      cls: "warning",
      onClick: async () => {
        if (!backup?.state) return;
        const ok = confirm("Restore the data that was saved before your last import?");
        if (!ok) return;
        await commitState((next) => { Object.assign(next, normalizeState(backup.state)); }, {
          button: btnRestore, close: true, success: "Restore complete."
        });
      }
    });
    btnRestore.disabled = !backup?.state;

    openModal({ title: "Import / export", body: wrap, footer: [btnCopy, btnDownload, btnRestore, btnImport] });
    setTimeout(() => wrap.querySelector("#io_area").focus(), 30);
  }

  async function showSettings() {
    const settings = normalizeSettings(state.settings || {});
    const [persistedResult, estimateResult] = await Promise.allSettled([
      window.TDSStorage?.persisted?.(), window.TDSStorage?.estimate?.()
    ]);
    const persisted = persistedResult.status === "fulfilled" && persistedResult.value;
    const estimate = estimateResult.status === "fulfilled" ? estimateResult.value : null;
    const usage = estimate?.usage ? `${Math.ceil(estimate.usage / 1024)} KB used` : "Storage usage unavailable";

    const wrap = document.createElement("div");
    wrap.innerHTML = `
      <div class="form">
        <div>
          <label>Open mode</label>
          <select id="s_mode">
            <option value="tabs">New tabs</option>
            <option value="window">Separate windows</option>
          </select>
        </div>
        <div>
          <label>Safety cap (max tabs)</label>
          <input id="s_cap" type="number" min="1" max="100" value="${settings.maxOpenAll}">
        </div>
        <div>
          <label>Open delay (ms)</label>
          <input id="s_delay" type="number" min="0" max="2000" value="${settings.openDelayMs}">
        </div>
        <label class="checkboxLine full">
          <input id="s_confirm" type="checkbox"${settings.confirmOpenAll ? " checked" : ""}>
          Confirm before opening a whole space
        </label>
        <div class="storageStatus full">
          ${persisted ? "Persistent storage is granted for this browser." : "This browser may clear local data if storage pressure is high."}
          ${escapeHtml(usage)}.
        </div>
        <div class="full tiny">
          Note: browsers may block popups if you open many links too fast or without a click.
        </div>
      </div>
    `;

    wrap.querySelector("#s_mode").value = settings.openMode;

    const btnSave = mkButton("Save settings", {
      cls: "primary",
      onClick: async () => {
        const openMode = wrap.querySelector("#s_mode").value;
        const confirmOpenAll = wrap.querySelector("#s_confirm").checked;
        const maxOpenAll = clampInt(wrap.querySelector("#s_cap").value, 1, 100, defaultSettings.maxOpenAll);
        const openDelayMs = clampInt(wrap.querySelector("#s_delay").value, 0, 2000, defaultSettings.openDelayMs);

        await commitState((next) => {
          next.settings = { ...normalizeSettings(next.settings || {}), openMode, confirmOpenAll, maxOpenAll, openDelayMs };
        }, { button: btnSave, close: true, success: "Settings saved." });
      }
    });
    const btnPersist = mkButton("Keep data", {
      cls: "ghost",
      onClick: async () => {
        try {
          const ok = await window.TDSStorage?.persist?.();
          notify(ok ? "Persistent storage enabled." : "Persistent storage was not granted.");
        } catch (err) {
          notify("Persistent storage was not granted.");
        }
      }
    });

    openModal({ title: "Settings", body: wrap, footer: [btnPersist, btnSave] });
  }

  function clampInt(value, min, max, fallback) {
    const number = parseInt(value, 10);
    if (Number.isNaN(number)) return fallback;
    return Math.min(max, Math.max(min, number));
  }

  let drag = { type: null, folderId: null, linkId: null };

  function onFolderDragStart(event, folderId) {
    drag = { type: "folder", folderId, linkId: null };
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", folderId);
  }

  async function onFolderDrop(event, targetFolderId) {
    event.preventDefault();
    if (drag.type !== "folder" || drag.folderId === targetFolderId) return;

    await commitState((next) => {
      const list = [...next.folders].sort(byOrder);
      const from = list.findIndex((folder) => folder.id === drag.folderId);
      const to = list.findIndex((folder) => folder.id === targetFolderId);
      if (from < 0 || to < 0) return false;
      const [moved] = list.splice(from, 1);
      list.splice(to, 0, moved);
      list.forEach((folder, index) => { folder.order = index; });
      next.folders = list;
    });
  }

  function onLinkDragStart(event, linkId) {
    const folder = activeFolder();
    if (!folder) return;
    drag = { type: "link", folderId: folder.id, linkId };
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", linkId);
  }

  async function onLinkDrop(event, targetLinkId) {
    event.preventDefault();
    if (drag.type !== "link" || drag.linkId === targetLinkId) return;

    await commitState((next) => {
      const folder = next.folders.find((item) => item.id === next.activeFolderId);
      if (!folder || folder.id !== drag.folderId) return false;
      const list = [...folder.links].sort(byOrder);
      const from = list.findIndex((link) => link.id === drag.linkId);
      const to = list.findIndex((link) => link.id === targetLinkId);
      if (from < 0 || to < 0) return false;
      const [moved] = list.splice(from, 1);
      list.splice(to, 0, moved);
      list.forEach((link, index) => { link.order = index; });
      folder.links = list;
    });
  }

  function setDropTarget(event, active) {
    if (event.currentTarget) {
      event.currentTarget.dataset.dropTarget = String(active);
    }
  }

  function renderEmptyState({ title, copy, actions = [] }) {
    el.emptyState.hidden = false;
    el.emptyState.innerHTML = `
      <p class="emptyTitle">${escapeHtml(title)}</p>
      <p class="emptyCopy">${copy}</p>
    `;

    if (actions.length) {
      const row = document.createElement("div");
      row.className = "emptyActions";
      actions.forEach((button) => row.appendChild(button));
      el.emptyState.appendChild(row);
    }
  }

  function render() {
    const focusedLocation = focusLocation(document.activeElement);
    const openCardMenu = el.itemsGrid.querySelector(".more-menu[open]")?.closest(".card")?.dataset.linkId;
    const openFolderMenu = el.folderList.querySelector(".more-menu[open]")?.closest(".folder")?.dataset.folderId;
    normalizeOrders();
    state.settings = normalizeSettings(state.settings || {});
    const settings = state.settings;

    const folders = [...state.folders].sort(byOrder);
    el.folderCount.textContent = String(folders.length);
    el.folderList.innerHTML = "";
    el.spaceSelect.replaceChildren(...folders.map((folder) => {
      const option = document.createElement("option");
      option.value = folder.id;
      option.textContent = `${folder.emoji || "📁"} ${folder.name}`;
      return option;
    }));
    el.spaceSelect.disabled = !folders.length;
    if (!folders.length) {
      const option = document.createElement("option");
      option.value = "";
      option.textContent = "No spaces yet";
      el.spaceSelect.appendChild(option);
    }
    el.spaceSelect.value = state.activeFolderId || "";
    el.sortMode.value = settings.sortMode;
    el.btnClearSearch.hidden = !el.searchInput.value;

    folders.forEach((folder) => {
      const node = document.createElement("div");
      node.className = "folder";
      node.draggable = true;
      node.dataset.active = String(folder.id === state.activeFolderId);
      node.dataset.folderId = folder.id;
      node.setAttribute("role", "listitem");
      if (folder.id === state.activeFolderId) {
        node.setAttribute("aria-current", "true");
      }
      node.addEventListener("dragstart", (event) => onFolderDragStart(event, folder.id));
      node.addEventListener("dragenter", (event) => {
        event.preventDefault();
        if (drag.type === "folder") setDropTarget(event, true);
      });
      node.addEventListener("dragleave", (event) => setDropTarget(event, false));
      node.addEventListener("dragover", (event) => event.preventDefault());
      node.addEventListener("drop", (event) => {
        setDropTarget(event, false);
        onFolderDrop(event, folder.id);
      });
      node.addEventListener("dragend", () => {
        drag = { type: null, folderId: null, linkId: null };
        node.dataset.dropTarget = "false";
      });

      const left = document.createElement("button");
      left.type = "button";
      left.className = "folderLeft";
      left.setAttribute("aria-label", `Open ${folder.name}`);
      left.setAttribute("aria-pressed", String(folder.id === state.activeFolderId));
      left.addEventListener("click", () => setActiveFolder(folder.id));
      left.innerHTML = `
        <div class="emoji">${escapeHtml(folder.emoji || "📁")}</div>
        <div class="folderText">
          <p class="folderName">${escapeHtml(folder.name || "Untitled")}</p>
          <div class="folderMeta">${(folder.links || []).length} ${(folder.links || []).length === 1 ? 'link' : 'links'}</div>
        </div>
      `;

      const actions = document.createElement("details");
      actions.className = "folderActions more-menu";
      actions.open = folder.id === openFolderMenu;
      actions.addEventListener("click", (event) => event.stopPropagation());
      const summary = document.createElement("summary");
      summary.textContent = "⋯";
      summary.setAttribute("aria-label", `More actions for ${folder.name}`);
      const menuSurface = document.createElement("div");
      menuSurface.className = "menu-surface";
      actions.appendChild(summary);
      actions.appendChild(menuSurface);

      const editBtn = document.createElement("button");
      editBtn.className = "iconBtn";
      editBtn.textContent = "Edit space";
      editBtn.dataset.act = "edit";
      editBtn.setAttribute("aria-label", `Edit ${folder.name}`);
      editBtn.addEventListener("click", (event) => {
        event.stopPropagation();
        showFolderModal(folder);
      });

      const deleteBtn = document.createElement("button");
      deleteBtn.className = "iconBtn danger";
      deleteBtn.textContent = "Delete space";
      deleteBtn.dataset.act = "del";
      deleteBtn.setAttribute("aria-label", `Delete ${folder.name}`);
      deleteBtn.addEventListener("click", (event) => {
        event.stopPropagation();
        deleteFolder(folder.id);
      });

      menuSurface.appendChild(editBtn);
      menuSurface.appendChild(deleteBtn);

      node.appendChild(left);
      node.appendChild(actions);
      el.folderList.appendChild(node);
    });

    if (!folders.length) {
      const emptyFolders = document.createElement("div");
      emptyFolders.className = "empty";
      emptyFolders.innerHTML = `
        <p class="emptyTitle">No spaces</p>
        <p class="emptyCopy">Create a space to start organizing links.</p>
      `;
      const actions = document.createElement("div");
      actions.className = "emptyActions";
      actions.appendChild(mkButton("New space", { cls: "success", onClick: () => showFolderModal(null) }));
      emptyFolders.appendChild(actions);
      el.folderList.appendChild(emptyFolders);
    }

    const active = activeFolder();
    el.activeFolderName.textContent = active ? active.name : "Your links";
    el.activeFolderLinks.textContent = String(active ? (active.links || []).length : 0);

    el.btnOpenAll.disabled = !active || !(active.links || []).length;
    el.btnNewLink.disabled = !active;
    el.btnBulkAdd.disabled = !active;
    el.sortMode.disabled = !active || !(active.links || []).length;
    el.btnAddTabs.hidden = !tabsApi();
    el.btnAddTabs.disabled = !active;
    restoreFocus(focusedLocation);

    el.itemsGrid.innerHTML = "";
    const query = (el.searchInput.value || "").trim().toLowerCase();

    if (!active) {
      renderEmptyState({
        title: "No spaces yet",
        copy: "Create one space, then add the links that belong there.",
        actions: [
          mkButton("New space", { cls: "success", onClick: () => showFolderModal(null) })
        ]
      });
      return;
    }

    const links = sortLinksForView(active.links || []);
    const filtered = links.filter((link) => {
      if (!query) return true;
      const hay = `${link.title} ${link.url} ${link.notes || ""} ${domainOf(link.url)}`.toLowerCase();
      return hay.includes(query);
    });

    if (!filtered.length) {
      renderEmptyState(query ? {
        title: "No matching links",
        copy: `No results for <span class="kbd">${escapeHtml(query)}</span> in <strong>${escapeHtml(active.name)}</strong>.`,
        actions: [
          mkButton("Clear search", {
            cls: "ghost",
            onClick: () => {
              el.searchInput.value = "";
              render();
              el.searchInput.focus();
            }
          })
        ]
      } : {
        title: "No links yet",
        copy: `<strong>${escapeHtml(active.name)}</strong> is ready for links.`,
        actions: [
          mkButton("New link", { cls: "success", onClick: () => showLinkModal(null) }),
          mkButton("Add list", { cls: "ghost", onClick: showBulkAddModal }),
          mkButton("Capture", { cls: "ghost", onClick: showCaptureSetup })
        ]
      });
    } else {
      el.emptyState.hidden = true;
    }

    filtered.forEach((link) => {
      const card = document.createElement("div");
      card.className = "card";
      card.dataset.linkId = link.id;
      card.dataset.captured = String(link.id === capturedLinkId);
      card.dataset.pinned = String(Boolean(link.pinned));
      card.draggable = canDragLinks();
      if (!card.draggable) {
        card.title = "Switch to Custom order to drag links.";
      }

      card.addEventListener("dragstart", (event) => onLinkDragStart(event, link.id));
      card.addEventListener("dragenter", (event) => {
        event.preventDefault();
        if (drag.type === "link" && canDragLinks()) setDropTarget(event, true);
      });
      card.addEventListener("dragleave", (event) => setDropTarget(event, false));
      card.addEventListener("dragover", (event) => {
        if (canDragLinks()) event.preventDefault();
      });
      card.addEventListener("drop", (event) => {
        setDropTarget(event, false);
        onLinkDrop(event, link.id);
      });
      card.addEventListener("dragend", () => {
        drag = { type: null, folderId: null, linkId: null };
        card.dataset.dropTarget = "false";
      });

      const note = link.notes ? `<p class="note">${escapeHtml(link.notes)}</p>` : "";

      card.innerHTML = `
        <div class="cardTop">
          <div class="cardTitle">
            <div class="titleRow">
              <h3 class="title">${escapeHtml(link.title)}</h3>
              <span class="pinMark" ${link.pinned ? "" : "hidden"}>Pinned</span>
            </div>
            <p class="url">${escapeHtml(link.url)}</p>
          </div>
        </div>
        ${note}
        <div class="cardMeta">
          <span>${escapeHtml(formatLastOpened(link.lastOpened))}</span>
        </div>
        <div class="cardActions">
          <button class="openAction" data-act="open" type="button" aria-label="Open ${escapeHtml(link.title)}">Open <span aria-hidden="true">↗</span></button>
          <details class="more-menu" ${link.id === openCardMenu ? "open" : ""}>
            <summary aria-label="More actions for ${escapeHtml(link.title)}">More <span aria-hidden="true">⌄</span></summary>
            <div class="menu-surface">
              <button data-act="copy" type="button">Copy link</button>
              <button data-act="pin" type="button">${link.pinned ? "Unpin" : "Pin"} link</button>
              <button data-act="edit" type="button">Edit link</button>
              <button class="danger" data-act="del" type="button">Delete link</button>
            </div>
          </details>
        </div>
      `;

      card.querySelector('[data-act="open"]').addEventListener("click", () => openOne(link.url, link));
      card.querySelector('[data-act="copy"]').addEventListener("click", () => copyLink(link));
      card.querySelector('[data-act="pin"]').addEventListener("click", (event) => togglePinned(link.id, event.currentTarget));
      card.querySelector('[data-act="edit"]').addEventListener("click", () => showLinkModal(link));
      card.querySelector('[data-act="del"]').addEventListener("click", () => deleteLink(link.id));

      el.itemsGrid.appendChild(card);
    });
    restoreFocus(focusedLocation);
  }

  el.spaceSelect.addEventListener("change", async () => {
    const saved = await setActiveFolder(el.spaceSelect.value);
    if (!saved) el.spaceSelect.value = state.activeFolderId || "";
  });

  el.btnNewFolder.addEventListener("click", () => showFolderModal(null));
  el.btnPalette.addEventListener("click", openPalette);
  el.btnAddTabs.addEventListener("click", showTabsModal);
  el.btnCapture.addEventListener("click", showCaptureSetup);
  el.btnBulkAdd.addEventListener("click", showBulkAddModal);
  el.btnNewLink.addEventListener("click", () => showLinkModal(null));
  el.btnIO.addEventListener("click", showImportExport);
  el.btnSettings.addEventListener("click", showSettings);

  el.btnOpenAll.addEventListener("click", openAllInFolder);

  el.searchInput.addEventListener("input", render);
  el.btnClearSearch.addEventListener("click", () => {
    el.searchInput.value = "";
    render();
    el.searchInput.focus();
  });
  el.sortMode.addEventListener("change", async () => {
    const sortMode = SORT_MODES.has(el.sortMode.value) ? el.sortMode.value : defaultSettings.sortMode;
    const saved = await commitState((next) => {
      next.settings = { ...normalizeSettings(next.settings || {}), sortMode };
    });
    if (!saved) el.sortMode.value = state.settings.sortMode;
  });

  async function init() {
    savePending = true;
    try {
      await window.TDSStorage?.persist?.();
    } catch (err) {
      // Storage permission is optional; loading and editing still work.
    }
    state = await loadState();
    await saveState({ silent: true });
    savePending = false;
    render();
    await handleIncomingCapture();
  }

  init();
})();
