/**
 * Moves between color worlds. Every space in view has one number, `away`: 0 is open, 1 is a screen to the right,
 * -1 a screen to the left. Going somewhere sends that space to 0 and all others to their own side, however many
 * are on their way, so any move can be caught or turned around and spaces in between are passed over.
 */
import { reducedMotion } from './springs.js';

const STIFFNESS = 17; // Reaches 95% in a little over a quarter of a second.
const CLOSE = .0004; // Less than a pixel on any screen.

/** A critically damped spring, solved exactly so it behaves the same at any frame rate. */
function approach(value, speed, goal, step) {
  const offset = value - goal;
  const force = speed + STIFFNESS * offset;
  const fade = Math.exp(-STIFFNESS * step);
  return [goal + (offset + force * step) * fade, (speed - STIFFNESS * force * step) * fade];
}

export function createWorld({ stage, draw }) {
  let ids = [];
  let target = null; // The id of the open space, or the one being opened.
  let held = null;
  let frame = 0;
  let before = 0;
  const places = new Map(); // id → its place in the row. A deleted space keeps a place until it has left.
  const views = new Map(); // id → { away, speed } for every space in view.
  // Where the line under the names is, in spaces. `tail` follows `at`, so the line stretches as it goes.
  const names = { at: 0, speed: 0, tail: 0 };

  const index = () => Math.max(0, ids.indexOf(target));
  const clampIndex = value => Math.min(Math.max(0, ids.length - 1), Math.max(0, value));
  const placeOf = id => places.get(id) ?? 0;

  /** A space comes from its own side, unless its color would show before a sheet above it has moved off. */
  function enter(id) {
    if (views.has(id)) return;
    const covered = [...views].some(([other, view]) => placeOf(other) > placeOf(id) && view.away < .06);
    views.set(id, { away: covered ? -1 : 1, speed: 0 });
  }
  function leave(id) { views.delete(id); if (!ids.includes(id)) places.delete(id); }

  function tick(now) {
    const step = Math.min(.032, Math.max(0, now - before) / 1000);
    before = now;
    if (held) names.at += (held.at - names.at) * (1 - Math.exp(-40 * step));
    else {
      [names.at, names.speed] = approach(names.at, names.speed, index(), step);
      for (const [id, view] of views) {
        const side = id === target ? 0 : Math.sign(placeOf(id) - placeOf(target));
        [view.away, view.speed] = approach(view.away, view.speed, side, step);
      }
      const here = views.get(target);
      if (!here || (Math.abs(here.away) < CLOSE && Math.abs(here.speed) < .01 && Math.abs(names.at - names.tail) < .002 && Math.abs(names.at - index()) < .002)) { finish(); return; }
      for (const [id, { away }] of [...views]) if (id !== target && away > .9985) leave(id);
    }
    names.tail += (names.at - names.tail) * (1 - Math.exp(-22 * step));
    draw();
    frame = requestAnimationFrame(tick);
  }
  function finish() {
    cancelAnimationFrame(frame);
    frame = 0;
    for (const id of [...views.keys()]) if (id !== target) leave(id);
    if (target !== null) views.set(target, { away: 0, speed: 0 });
    Object.assign(names, { at: index(), tail: index(), speed: 0 });
    draw();
  }
  function wake() { if (!frame) { before = performance.now(); frame = requestAnimationFrame(tick); } }

  /** The space a pull in one direction leads to: one already in view, or the one beside this. */
  function beside(direction) {
    const inView = held.start.filter(([id]) => Math.sign(placeOf(id) - placeOf(target)) === direction && ids.includes(id)).map(([id]) => id);
    inView.sort((one, two) => (placeOf(one) - placeOf(two)) * direction);
    return inView[0] ?? ids[index() + direction] ?? null;
  }

  const world = {
    names,
    get id() { return target; },
    get target() { return index(); },
    get moving() { return Boolean(held) || Math.abs(views.get(target)?.away ?? 0) > .012; },
    /** Every space in view with its place in the row, from the left. */
    get views() { return [...views].map(([id, { away }]) => ({ id, away, place: placeOf(id) })).sort((one, two) => one.place - two.place); },
    away: id => views.get(id)?.away ?? null,
    /** Take the spaces as they are now. One that was deleted while in view is on its way out. */
    sync(next) {
      const gone = [...views.keys()].filter(id => !next.includes(id)).map(id => [id, ids.includes(id) ? placeOf(id) - .5 : placeOf(id)]);
      const was = index();
      ids = next;
      places.clear();
      ids.forEach((id, place) => places.set(id, place));
      gone.forEach(([id, place]) => places.set(id, place));
      if (ids.includes(target)) { const shift = index() - was; names.at += shift; names.tail += shift; }
    },
    go(goal, { instant = false } = {}) {
      held = null;
      target = ids[clampIndex(goal)] ?? null;
      if (target !== null) enter(target);
      if (instant || target === null || reducedMotion.matches) finish(); else wake();
      return index();
    },
    /** Take hold of whatever is in view, at rest or on its way. */
    hold() { held = { start: [...views].map(([id, { away }]) => [id, away]), at: names.at }; wake(); },
    /** Follow a finger, in screens. Past the first and last space it resists. */
    moveBy(distance) {
      if (!held) return; // A key or a name took over.
      const start = held.start.find(([id]) => id === target)?.[1] ?? 0;
      const direction = start - distance < 0 ? 1 : -1;
      const next = beside(direction);
      const shift = next === null ? start + (distance - start) * .28 : distance;
      for (const [id, away] of held.start) if (views.has(id)) views.get(id).away = Math.max(-1, Math.min(1, away - shift));
      const here = start - shift;
      for (const side of [-1, 1]) {
        const id = beside(side);
        if (id === null || held.start.some(([known]) => known === id)) continue;
        views.set(id, { away: Math.max(-1, Math.min(1, here + side)), speed: 0 });
      }
      held.here = here;
      held.at = index() - here * (next === null ? 1 : Math.abs(ids.indexOf(next) - index()));
    },
    /** Let go at a speed, in screens a second. A flick moves on; a nudge springs back. */
    release(speed, wanted) {
      if (!held) return index();
      const here = held.here ?? 0;
      const direction = wanted ?? (Math.abs(speed) > .7 ? Math.sign(speed) : Math.abs(here) > .5 ? -Math.sign(here) : 0);
      const next = direction ? beside(direction) : null;
      for (const view of views.values()) if (Math.abs(view.away) < 1) view.speed = -speed;
      names.speed = speed;
      return world.go(next === null ? index() : ids.indexOf(next));
    }
  };
  listenForSwipes(stage, world);
  listenForTrackpad(stage, world);
  return world;
}

function listenForSwipes(stage, world) {
  let touch = null;
  const end = cancelled => {
    if (!touch) return;
    const { active, speed } = touch;
    touch = null;
    if (active) stage.dispatchEvent(new CustomEvent('travel', { detail: world.release(cancelled ? 0 : speed) }));
  };
  stage.addEventListener('pointerdown', event => {
    if (event.pointerType === 'mouse' || !event.isPrimary || event.target.closest('textarea:focus, input:focus')) return;
    touch = { id: event.pointerId, x: event.clientX, y: event.clientY, at: event.timeStamp, latest: event.clientX, speed: 0, active: false };
  });
  window.addEventListener('pointermove', event => {
    if (!touch || event.pointerId !== touch.id) return;
    if (stage.dataset.carrying !== undefined) { touch = null; return; }
    const dx = event.clientX - touch.x;
    if (!touch.active) {
      if (Math.abs(dx) < 10 || Math.abs(dx) < Math.abs(event.clientY - touch.y) * 1.2) return;
      touch.active = true; touch.x = event.clientX;
      world.hold();
    }
    const width = stage.clientWidth;
    const elapsed = Math.max(1, event.timeStamp - touch.at);
    touch.speed = touch.speed * .6 - ((event.clientX - touch.latest) / width / elapsed) * 1000 * .4;
    touch.latest = event.clientX; touch.at = event.timeStamp;
    world.moveBy((touch.x - event.clientX) / width);
  });
  window.addEventListener('pointerup', event => touch?.id === event.pointerId && end(false));
  window.addEventListener('pointercancel', event => touch?.id === event.pointerId && end(true));
}

function listenForTrackpad(stage, world) {
  let pull = null;
  let tail = -Infinity; // When the last push's events, momentum included, came in.
  let moved = false; // Whether that push changed the space.
  stage.addEventListener('wheel', event => {
    if (event.ctrlKey || Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return;
    event.preventDefault();
    // What is left of a push that has already moved, even when a busy page let a gap open in it, moves nothing more.
    // A push that paused before it was far enough to move keeps going instead.
    const settling = !pull && moved && event.timeStamp - tail < 240;
    tail = event.timeStamp;
    if (settling) return;
    if (!pull) { pull = { sum: 0 }; world.hold(); }
    // One push moves one space, however hard the trackpad is flicked.
    pull.sum = Math.max(-1, Math.min(1, pull.sum + event.deltaX / (stage.clientWidth * .55)));
    world.moveBy(pull.sum);
    clearTimeout(pull.timer);
    pull.timer = setTimeout(() => {
      const { sum } = pull;
      pull = null;
      moved = Math.abs(sum) > .25;
      stage.dispatchEvent(new CustomEvent('travel', { detail: world.release(0, moved ? Math.sign(sum) : 0) }));
    }, Math.abs(pull.sum) > .25 ? 70 : 240); // A slow push that pauses short of moving can still carry on.
  }, { passive: false });
}
