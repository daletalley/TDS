/**
 * Moves between color worlds. Position is one number: 0 is the first space, 1.5 is halfway from the second to
 * the third. Keys, tabs, swipes and the trackpad all act on that number, so any move can be caught mid-way.
 */
const STIFFNESS = 24; // Reaches 95% in about a fifth of a second.
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

export function createWorld({ stage, count, draw }) {
  let position = 0;
  let target = 0;
  let velocity = 0;
  let held = false;
  let frame = 0;
  let before = 0;

  const last = () => Math.max(0, count() - 1);
  const clampIndex = index => Math.min(last(), Math.max(0, index));

  function tick(now) {
    const step = Math.min(.032, (now - before) / 1000);
    before = now;
    if (!held) {
      // Critically damped spring, solved exactly so it behaves the same at any frame rate.
      const offset = position - target;
      const pull = velocity + STIFFNESS * offset;
      const fade = Math.exp(-STIFFNESS * step);
      position = target + (offset + pull * step) * fade;
      velocity = (velocity - STIFFNESS * pull * step) * fade;
      if (Math.abs(position - target) < .001 && Math.abs(velocity) < .03) { finish(); return; }
    }
    draw(position, target);
    frame = requestAnimationFrame(tick);
  }
  function finish() {
    frame = 0; velocity = 0; position = target;
    draw(position, target);
  }
  function wake() { if (!frame) { before = performance.now(); frame = requestAnimationFrame(tick); } }

  const world = {
    get target() { return target; },
    get position() { return position; },
    get moving() { return Boolean(frame); },
    go(index, { instant = false } = {}) {
      target = clampIndex(index);
      held = false;
      if (instant || reducedMotion.matches) { cancelAnimationFrame(frame); finish(); } else wake();
      return target;
    },
    hold() { held = true; wake(); },
    /** Follow a finger. Past the first and last space it resists. */
    moveTo(value) {
      const end = last();
      position = value < 0 ? value * .28 : value > end ? end + (value - end) * .28 : value;
    },
    release(speed, origin) {
      velocity = speed;
      const goal = Math.abs(speed) > .7 ? origin + Math.sign(speed) : Math.round(position);
      return world.go(goal);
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
    const { active, origin, speed } = touch;
    touch = null;
    if (active) stage.dispatchEvent(new CustomEvent('travel', { detail: world.release(cancelled ? 0 : speed, origin) }));
  };
  stage.addEventListener('pointerdown', event => {
    if (event.pointerType === 'mouse' || !event.isPrimary || event.target.closest('textarea:focus, input:focus')) return;
    touch = { id: event.pointerId, x: event.clientX, y: event.clientY, at: event.timeStamp, latest: event.clientX, speed: 0, active: false, start: world.position, origin: world.target };
  });
  window.addEventListener('pointermove', event => {
    if (!touch || event.pointerId !== touch.id) return;
    if (stage.dataset.carrying !== undefined) { touch = null; return; }
    const dx = event.clientX - touch.x;
    if (!touch.active) {
      if (Math.abs(dx) < 10 || Math.abs(dx) < Math.abs(event.clientY - touch.y) * 1.2) return;
      touch.active = true; touch.x = event.clientX; touch.start = world.position;
      world.hold();
    }
    const width = stage.clientWidth;
    const elapsed = Math.max(1, event.timeStamp - touch.at);
    touch.speed = touch.speed * .6 - ((event.clientX - touch.latest) / width / elapsed) * 1000 * .4;
    touch.latest = event.clientX; touch.at = event.timeStamp;
    world.moveTo(touch.start - (event.clientX - touch.x) / width);
  });
  window.addEventListener('pointerup', event => touch?.id === event.pointerId && end(false));
  window.addEventListener('pointercancel', event => touch?.id === event.pointerId && end(true));
}

function listenForTrackpad(stage, world) {
  let pull = null;
  stage.addEventListener('wheel', event => {
    if (event.ctrlKey || Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return;
    event.preventDefault();
    if (!pull) { pull = { start: world.position, origin: world.target, sum: 0 }; world.hold(); }
    // One push moves one space, however hard the trackpad is flicked.
    pull.sum = Math.max(-1, Math.min(1, pull.sum + event.deltaX / (stage.clientWidth * .55)));
    world.moveTo(pull.start + pull.sum);
    clearTimeout(pull.timer);
    pull.timer = setTimeout(() => {
      const { sum, origin } = pull;
      pull = null;
      stage.dispatchEvent(new CustomEvent('travel', { detail: world.go(Math.abs(sum) > .25 ? origin + Math.sign(sum) : origin) }));
    }, 70);
  }, { passive: false });
}
