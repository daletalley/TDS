/**
 * The last few words typed before a page closes may not reach the main storage in time. They are kept here for
 * the next visit, in storage that finishes before the page goes.
 */
const PREFIX = 'spaces_v1:draft:';

export function keepDraft(tileId, draft) {
  try { localStorage.setItem(PREFIX + tileId, JSON.stringify(draft)); } catch { /* The normal save is still under way. */ }
}
export function dropDraft(tileId) {
  try { localStorage.removeItem(PREFIX + tileId); } catch { /* Nothing was kept. */ }
}
export function readDrafts() {
  try {
    return Object.keys(localStorage).filter(key => key.startsWith(PREFIX)).map(key => {
      let draft = {};
      try { draft = JSON.parse(localStorage.getItem(key)) ?? {}; } catch { /* Unreadable, so it is cleared with the rest. */ }
      return { tileId: key.slice(PREFIX.length), draft };
    });
  } catch { return []; }
}
/** Tell every open note and list field that the page may be going. */
export function listenForLeaving() {
  const leaving = () => document.querySelectorAll('.note, .list-add').forEach(field => field.dispatchEvent(new Event('leaving')));
  window.addEventListener('pagehide', leaving);
  document.addEventListener('visibilitychange', () => { if (document.hidden) leaving(); });
}
