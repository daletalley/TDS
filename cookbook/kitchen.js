import { addMinute, isDone, normalizeTimers, pauseOrResume, startTimer } from './timers.js';

/** Everything about cooking right now: your place in a recipe, the size you are making, the running timers, and the units you read in. */
const KEY = 'tds:cookbook:kitchen:v1';
let state = { units: '', sizes: {}, cooking: null, timers: [] };
let ticking = 0;
let audio;
let warned = false;
const announced = new Set();
const listeners = new Set();
const handlers = { tick: () => {}, done: () => {}, unsaved: () => {} };

async function keep() {
  if (await window.TDSStorage.set(KEY, state).catch(() => false) === true || warned) return;
  warned = true;
  handlers.unsaved();
}
function set(next) {
  state = { ...state, ...next };
  keep();
  watchClock();
  listeners.forEach(listener => listener());
}

/** Three short notes, then quiet. The finished timer stays on screen until it is cleared. */
function ring() {
  if (!audio) return;
  [0, .28, .56, 1.6, 1.88, 2.16].forEach(delay => {
    const note = audio.createOscillator();
    const volume = audio.createGain();
    const start = audio.currentTime + delay;
    note.frequency.value = 880;
    volume.gain.setValueAtTime(.0001, start);
    volume.gain.exponentialRampToValueAtTime(.3, start + .02);
    volume.gain.exponentialRampToValueAtTime(.0001, start + .22);
    note.connect(volume).connect(audio.destination);
    note.start(start);
    note.stop(start + .24);
  });
  navigator.vibrate?.([200, 100, 200, 100, 200]);
}
function tick() {
  for (const timer of state.timers) {
    if (!isDone(timer, Date.now()) || announced.has(timer.id)) continue;
    announced.add(timer.id);
    ring();
    handlers.done(timer);
  }
  handlers.tick(state.timers, Date.now());
}
function watchClock() {
  const running = state.timers.some(timer => timer.endsAt && !announced.has(timer.id));
  if (running && !ticking) ticking = setInterval(() => { tick(); watchClock(); }, 250);
  if (!running && ticking) { clearInterval(ticking); ticking = 0; }
}
function withSize(recipeId, factor) {
  const { [recipeId]: _, ...others } = state.sizes;
  return factor === 1 ? others : { ...others, [recipeId]: factor };
}
/** Sizes used to be kept only for the recipe being cooked. */
function sizesFrom({ sizes, cooking }) {
  const entries = Object.entries(sizes ?? (cooking?.recipeId ? { [cooking.recipeId]: cooking.factor } : {}));
  return Object.fromEntries(entries.filter(([, factor]) => Number.isFinite(factor) && factor > 0));
}
const replace = (id, update) => {
  announced.delete(id);
  set({ timers: state.timers.map(timer => (timer.id === id ? update(timer, Date.now()) : timer)) });
};

export const kitchen = {
  get units() { return state.units; },
  get cooking() { return state.cooking; },
  get timers() { return state.timers; },
  subscribe: listener => listeners.add(listener),
  redraw: () => listeners.forEach(listener => listener()),
  on: more => Object.assign(handlers, more),
  async load() {
    const saved = await window.TDSStorage.get(KEY);
    if (saved && typeof saved === 'object') state = { sizes: sizesFrom(saved), units: saved.units === 'us' || saved.units === 'metric' ? saved.units : '', cooking: saved.cooking?.recipeId ? saved.cooking : null, timers: normalizeTimers(saved.timers) };
    // A timer that ran out while the page was closed shows as done, without ringing late.
    for (const timer of state.timers) if (isDone(timer, Date.now())) announced.add(timer.id);
    watchClock();
  },
  sizeOf: recipeId => state.sizes[recipeId] ?? 1,
  setSize: (recipeId, factor) => set({ sizes: withSize(recipeId, factor) }),
  setUnits: units => set({ units }),
  cookAt: (recipeId, step, factor = kitchen.sizeOf(recipeId)) => set({ cooking: { recipeId, step }, sizes: withSize(recipeId, factor) }),
  stopCooking: () => set({ cooking: null }),
  start(details) {
    // Sound has to be unlocked by a tap, and this is one.
    audio ??= window.AudioContext && new AudioContext();
    audio?.resume();
    set({ timers: [...state.timers, startTimer(details, Date.now())] });
  },
  toggle: id => replace(id, pauseOrResume),
  addMinute: id => replace(id, addMinute),
  remove: id => set({ timers: state.timers.filter(timer => timer.id !== id) })
};
