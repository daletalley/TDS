/** Recipes that were typed but not saved, by recipe id, or "new". Cancel keeps them here until they are saved or cleared. */
const KEY = 'tds:cookbook:drafts:v1';
let drafts = {};

const write = next => { drafts = next; return window.TDSStorage.set(KEY, next).then(saved => saved === true, () => false); };
export async function loadDrafts() {
  const saved = await window.TDSStorage.get(KEY).catch(() => null);
  if (saved && typeof saved === 'object' && !Array.isArray(saved)) drafts = saved;
}
export const draftOf = id => drafts[id];
export const keepDraft = (id, values) => write({ ...drafts, [id]: values });
export function dropDraft(id) {
  if (!drafts[id]) return;
  const { [id]: _, ...others } = drafts;
  write(others);
}
