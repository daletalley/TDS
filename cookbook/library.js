/**
 * The recipe library: recipes from the Wikibooks Cookbook, kept beside the app. A small index comes the first time
 * someone searches, and each recipe arrives in a shard of about 120 only when it is opened.
 */
import { fits, makeIndex, search } from './search.js';

const HOME = new URL('library/', import.meta.url);
const SOURCE = 'https://en.wikibooks.org/wiki/';
export const LICENSE = 'https://creativecommons.org/licenses/by-sa/4.0/';
export const isLibrary = id => String(id ?? '').startsWith('wb-');

let index = null;
let loading = null;
const shards = new Map();
const opened = new Map();
const failed = new Set();

const read = async url => { const response = await fetch(url); if (!response.ok) throw new Error(`The recipe library didn’t load (${response.status}).`); return response.json(); };
const fileFor = shard => new URL(`${shard}.json`, HOME).href;

/** The index, once it is here. Null until then, so a screen can draw without waiting for it. */
export const library = () => index;
export function loadLibrary() {
  loading ??= read(new URL('index.json', HOME)).then(({ shard, kinds, recipes }) => {
    const entries = recipes.map(([id, title, category, foods, time, servings], position) => ({ id: `wb-${id}`, title, category, ingredients: foods ? foods.split('|') : [], time, servings, shard: Math.floor(position / shard) }));
    index = { kinds, entries, shards: Math.ceil(entries.length / shard), byId: new Map(entries.map(entry => [entry.id, entry])), words: makeIndex(entries) };
    keepOffline();
    return index;
  }).catch(error => { loading = null; throw error; });
  return loading;
}

export const findInLibrary = query => (index ? search(index.words, query) : []);
export const ofKind = kind => (index ? index.entries.filter(entry => entry.category === kind) : []);
export const usingWhatYouHave = have => (index ? fits(index.entries, have) : []);

/** A library recipe already opened this visit, or null. */
export const libraryRecipe = id => opened.get(id) ?? null;
export const couldNotOpen = id => failed.has(id);
/** Fetch a whole recipe, in the shape a saved one has, with where it came from. */
export async function openLibrary(id) {
  if (opened.has(id)) return opened.get(id);
  failed.delete(id);
  try {
    const { byId } = await loadLibrary();
    const entry = byId.get(id);
    if (!entry) throw new Error('That recipe isn’t in the library.');
    if (!shards.has(entry.shard)) shards.set(entry.shard, read(fileFor(entry.shard)).catch(error => { shards.delete(entry.shard); throw error; }));
    const [, path, recipe] = (await shards.get(entry.shard)).find(([key]) => `wb-${key}` === id);
    const whole = { ...recipe, id, source: SOURCE + path };
    opened.set(id, whole);
    return whole;
  } catch (error) { failed.add(id); throw error; }
}

/** Where a recipe came from, as the credit its license asks for. Null for the cook's own. */
export function creditFor(recipe) {
  const source = String(recipe.source ?? '');
  return source.startsWith(SOURCE) ? { source, title: recipe.title } : null;
}

/**
 * Once someone has used the library, keep all of it for when there is no internet. Only then: a visit that never
 * searches or opens a library recipe downloads none of it. It waits until the device is idle, and skips it on a
 * slow or metered connection, when the browser asks to save data, or when there is little room left.
 */
let keeping = false;
function keepOffline() {
  const sw = navigator.serviceWorker;
  if (keeping || !sw || !index) return;
  const { saveData, effectiveType, type } = navigator.connection ?? {};
  if (saveData || type === 'cellular' || (effectiveType && effectiveType !== '4g')) return;
  // On the very first visit the worker takes over a moment later; keep the library then.
  if (!sw.controller) { sw.addEventListener('controllerchange', keepOffline, { once: true }); return; }
  keeping = true;
  const idle = window.requestIdleCallback ?? (run => setTimeout(run, 3000));
  idle(async () => {
    try {
      const { quota = 0, usage = 0 } = await navigator.storage?.estimate?.() ?? {};
      if (quota && quota - usage < 60e6) return;
      sw.controller?.postMessage({ keep: [new URL('index.json', HOME).href, ...Array.from({ length: index.shards }, (_, shard) => fileFor(shard))] });
    } catch { /* Offline or refused. The library still opens online. */ }
  }, { timeout: 30000 });
}
