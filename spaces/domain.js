/**
 * TDS Spaces rules. Pure functions over { version, settings, activeFolderId, folders: [{ id, name, emoji, links }] }.
 * The shape matches earlier versions, so saved spaces and old backups keep working.
 */
const id = () => crypto.randomUUID();
const text = (value, limit) => (typeof value === 'string' ? value.trim().slice(0, limit) : '');

/** Only web and email addresses. Anything else, such as javascript:, is refused. */
export function safeUrl(input) {
  const value = text(input, 4000);
  if (!value) return null;
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:(?!\d)/i.test(value) ? value : `https://${value}`);
    if (url.protocol === 'mailto:') return url.href;
    return ['http:', 'https:'].includes(url.protocol) && (url.hostname.includes('.') || url.hostname === 'localhost') ? url.href : null;
  } catch { return null; }
}
export const domainOf = url => { const parsed = new URL(url); return parsed.protocol === 'mailto:' ? parsed.pathname : parsed.hostname.replace(/^www\./, ''); };

function normalizeLink(link) {
  const url = safeUrl(link?.url);
  return url && { id: text(link.id, 80) || id(), title: text(link.title, 120) || domainOf(url), url, notes: text(link.notes, 320), pinned: Boolean(link.pinned), createdAt: Number(link.createdAt) || Date.now(), lastOpened: Number(link.lastOpened) || 0 };
}

export function normalize(saved) {
  if (!Array.isArray(saved?.folders)) return null;
  const seen = new Set();
  const own = entry => { if (seen.has(entry.id)) entry.id = id(); seen.add(entry.id); return entry; };
  const byOrder = (a, b) => (a?.order ?? 0) - (b?.order ?? 0);
  const folders = [...saved.folders].filter(Boolean).sort(byOrder).map(folder => own({
    id: text(folder.id, 80) || id(), name: text(folder.name, 60) || 'Untitled', emoji: text(folder.emoji, 16), createdAt: Number(folder.createdAt) || Date.now(),
    links: [...(Array.isArray(folder.links) ? folder.links : [])].sort(byOrder).map(normalizeLink).filter(Boolean).map(own)
  }));
  return { version: 1, settings: saved.settings ?? {}, activeFolderId: folders.find(folder => folder.id === saved.activeFolderId)?.id ?? folders[0]?.id ?? null, folders: withOrder(folders) };
}
/** Earlier versions read position from `order`, so keep it in step with the list. */
const withOrder = list => list.map((entry, order) => ({ ...entry, order, ...(entry.links && { links: withOrder(entry.links) }) }));

const updateFolder = (data, folderId, change) => ({ ...data, folders: withOrder(data.folders.map(folder => (folder.id === folderId ? { ...folder, ...change(folder) } : folder))) });
const without = linkId => folder => ({ links: folder.links.filter(link => link.id !== linkId) });

export const activeFolder = data => data.folders.find(folder => folder.id === data.activeFolderId) ?? data.folders[0] ?? null;
export const selectFolder = (data, folderId) => ({ ...data, activeFolderId: folderId });

export function saveFolder(data, name, folderId) {
  const clean = text(name, 60);
  if (!clean) throw new Error('Give the space a name.');
  if (folderId) return updateFolder(data, folderId, () => ({ name: clean }));
  const folder = { id: id(), name: clean, emoji: '', createdAt: Date.now(), links: [] };
  return { ...data, activeFolderId: folder.id, folders: withOrder([...data.folders, folder]) };
}
export function removeFolder(data, folderId) {
  const folders = withOrder(data.folders.filter(folder => folder.id !== folderId));
  return { ...data, folders, activeFolderId: folders.some(folder => folder.id === data.activeFolderId) ? data.activeFolderId : folders[0]?.id ?? null };
}
export function moveFolder(data, folderId, step) {
  const folders = [...data.folders];
  const from = folders.findIndex(folder => folder.id === folderId);
  const to = from + step;
  if (to < 0 || to >= folders.length) return data;
  folders.splice(to, 0, ...folders.splice(from, 1));
  return { ...data, folders: withOrder(folders) };
}

/** Add or edit a link, moving it when its space changed. The same address is only kept once per space. */
export function saveLink(data, input, linkId) {
  const url = safeUrl(input.url);
  if (!url) throw new Error('Enter a full web address, like example.com.');
  const folder = data.folders.find(entry => entry.id === input.folderId);
  if (!folder) throw new Error('Choose a space.');
  if (folder.links.some(link => link.url === url && link.id !== linkId)) throw new Error(`${domainOf(url)} is already saved in ${folder.name}.`);
  const from = data.folders.find(entry => entry.links.some(link => link.id === linkId));
  const existing = from?.links.find(link => link.id === linkId);
  const link = normalizeLink({ ...existing, title: input.title, notes: input.notes ?? existing?.notes, url });
  if (from?.id === folder.id) return updateFolder(data, folder.id, entry => ({ links: entry.links.map(item => (item.id === linkId ? link : item)) }));
  return updateFolder(from ? updateFolder(data, from.id, without(linkId)) : data, folder.id, entry => ({ links: [...entry.links, link] }));
}
export const removeLink = (data, folderId, linkId) => updateFolder(data, folderId, without(linkId));
const patchLinks = (data, linkIds, change) => ({ ...data, folders: data.folders.map(folder => ({ ...folder, links: folder.links.map(link => (linkIds.includes(link.id) ? { ...link, ...change(link) } : link)) })) });
export const togglePin = (data, linkId) => patchLinks(data, [linkId], link => ({ pinned: !link.pinned }));
export const markOpened = (data, linkIds) => patchLinks(data, linkIds, () => ({ lastOpened: Date.now() }));

/** One link per line: a bare address, "Title | address", "Title address", or a Markdown link. */
export function parseLines(source) {
  return source.split(/\r?\n/).map(line => line.trim()).filter(Boolean).map(line => {
    const markdown = line.match(/^(?:[-*]\s+)?\[([^\]]+)\]\((.+)\)$/);
    if (markdown) return { title: markdown[1], url: safeUrl(markdown[2]), line };
    const address = line.match(/(?:https?:\/\/|www\.|mailto:)\S+|[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}(?:[/?#:]\S*)?/i)?.[0];
    return { title: address ? line.replace(address, '').replace(/^[\s|:–-]+|[\s|:–-]+$/g, '') : line, url: address ? safeUrl(address) : null, line };
  });
}
export function addLines(data, folderId, source) {
  let added = 0;
  const skipped = [];
  for (const entry of parseLines(source)) {
    try { data = saveLink(data, { ...entry, folderId }); added += 1; } catch { skipped.push(entry.line); }
  }
  return { data, added, skipped };
}

const matches = (link, query) => query.toLowerCase().split(/\s+/).filter(Boolean).every(word => `${link.title} ${link.url} ${link.notes}`.toLowerCase().includes(word));
export const search = (data, query) => data.folders.flatMap(folder => folder.links.filter(link => matches(link, query)).map(link => ({ link, folder })));

const SORTS = { manual: () => 0, alpha: (a, b) => a.title.localeCompare(b.title), recent: (a, b) => b.lastOpened - a.lastOpened };
export const sortMode = data => (SORTS[data.settings.sortMode] ? data.settings.sortMode : 'manual');
export const setSort = (data, mode) => ({ ...data, settings: { ...data.settings, sortMode: mode } });
export const sortedLinks = (data, folder) => [...folder.links].sort((a, b) => b.pinned - a.pinned || SORTS[sortMode(data)](a, b));

export function starter() {
  const folder = (name, links) => ({ name, links: links.map(([title, url, notes, pinned]) => ({ title, url, notes, pinned })) });
  return normalize({ folders: [
    folder('Work', [['Email', 'https://mail.google.com/', 'Inbox and daily replies', true], ['Calendar', 'https://calendar.google.com/', '', true], ['Drive', 'https://drive.google.com/', 'Shared documents'], ['Invoices', 'https://quickbooks.intuit.com/', 'Send and track payments'], ['Figma', 'https://www.figma.com/', 'Design files']]),
    folder('Home', [['Weather', 'https://www.weather.gov/', ''], ['Spotify', 'https://open.spotify.com/', ''], ['Library', 'https://www.worldcat.org/', 'Find a book nearby']]),
    folder('Learning', [['MDN', 'https://developer.mozilla.org/', 'Web reference', true], ['Cellwise', 'https://cellwise.app/', 'Five-minute Excel lessons'], ['Khan Academy', 'https://www.khanacademy.org/', '']])
  ] });
}
