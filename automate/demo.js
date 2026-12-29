/* The run: a message becomes a ball, and the ball sets off four steps on its way down. Nothing typed here is kept or sent. */
(() => {
  'use strict';
  const scene = document.getElementById('workflow-demo');
  if (!scene) return;

  const SAMPLES = {
    consultation: {
      message: 'Hi, it’s Morgan. The storm took down my back fence. Could someone come look this week?',
      category: 'New job',
      reply: 'Thanks, we got your message. Someone will look it over and write back about next steps.',
      action: 'Look it over and reply.'
    },
    appointment: {
      message: 'Hello, I’m Riley. Do you have anything open Thursday afternoon?',
      category: 'Appointment request',
      reply: 'Thanks for asking. We’ll check the calendar and write back. Your appointment is not confirmed yet.',
      action: 'Check the calendar and reply.'
    },
    order: {
      message: 'Hi, I’m Alex. Any word on my order, #1042?',
      category: 'Order question',
      reply: 'Thanks, we got your question. Someone will check your order and write back.',
      action: 'Check the order and reply.'
    }
  };

  const form = document.getElementById('example-form');
  const scenario = document.getElementById('demo-scenario');
  const inquiry = document.getElementById('demo-inquiry');
  const runButton = document.getElementById('demo-run');
  const cancelButton = document.getElementById('demo-reset');
  const error = document.getElementById('demo-inquiry-error');
  const status = document.getElementById('demo-status');
  const rails = scene.querySelector('.run-rails');
  const ball = scene.querySelector('.run-ball');
  const marble = ball.querySelector('svg');
  const steps = [...scene.querySelectorAll('[data-step]')];
  const boxes = steps.map(step => step.querySelector('.run-box'));
  const marks = [...boxes, scene.querySelector('.run-end')];
  const inView = new Set();
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const PAUSE = .3;

  let state = 'idle';
  let track;
  let at = 0, speed = 0, wait = 0, held = null, settle = 0, swing = 0;
  let frame = 0, last = 0, timer = 0, quiet = false, touched = false;

  // ---- The track, drawn to fit wherever the layout puts the boxes
  function plan() {
    const frameBox = scene.getBoundingClientRect();
    const rect = node => {
      const box = node.getBoundingClientRect();
      return { left: box.left - frameBox.left, right: box.right - frameBox.left, top: box.top - frameBox.top, bottom: box.bottom - frameBox.top };
    };
    const wide = getComputedStyle(scene).getPropertyValue('--wide').trim() === '1';
    const r = ball.offsetWidth / 2, width = frameBox.width, edge = width - r - 8;
    const note = rect(form), end = rect(scene.querySelector('.run-end')), b = boxes.map(rect), y = b.map(box => box.bottom - r);
    const parts = [];
    // side: which side of the ball the rail is on, seen from the ball's direction of travel. 0 means it's in the air.
    // from: where the rail starts above the ball's first touch, so it stands there ready to catch.
    const part = (side, d, from) => parts.push({ side, d, from });
    if (wide) {
      const x = note.right + 30, top = y[0] - 128, bend = (b[0].left - x) / 2, gap = b[1].left - b[0].right, loop = gap / 2 - r - 17, middle = b[0].right + gap / 2;
      part(1, `M${note.right - 24} ${top - 5} Q${x - 16} ${top} ${x} ${top} a${bend} ${bend} 0 0 1 ${bend} ${bend} V${y[0] - bend} a${bend} ${bend} 0 0 0 ${bend} ${bend} L${middle} ${y[0]} a${loop} ${loop} 0 0 0 0 ${-2 * loop} a${loop} ${loop} 0 0 0 0 ${2 * loop} L${b[1].right + 12} ${y[1]}`);
      part(0, `M${b[1].right + 12} ${y[1]} C${b[1].right + 56} ${y[1]} ${edge} ${y[1] + 12} ${edge} ${y[1] + 84}`);
      part(-1, `M${edge} ${y[1] + 84} C${edge} ${y[2] - 14} ${edge - 34} ${y[2]} ${b[2].right} ${y[2]} L${b[2].left} ${y[2]} q-20 0 -34 -11`, y[1] - 46);
      const from = b[2].left - 34, to = b[3].right + 34;
      part(0, `M${from} ${y[2] - 11} Q${(from + to) / 2} ${y[2] - 11 - (from - to) * .4} ${to} ${y[3] - 11}`);
      part(-1, `M${to} ${y[3] - 11} q-14 11 -34 11 L${b[3].left} ${y[3]} C${b[3].left - 70} ${y[3]} ${end.left + 190} ${y[3] + 30} ${end.left + 96} ${y[3] + 30} q-58 0 -64 -44`);
    } else {
      const top = note.bottom + r + 26, near = r + 8;
      part(-1, `M${width * .66} ${note.bottom - 12} C${width * .66} ${top - 6} ${width * .58} ${top} ${width * .46} ${top} Q${width * .3} ${top} ${width * .2} ${top + 6}`);
      part(0, `M${width * .2} ${top + 6} C${width * .1} ${top + 13} ${near} ${top + 20} ${near} ${top + 62}`);
      part(1, `M${near} ${top + 62} C${near} ${y[0] - 8} ${near + 8} ${y[0]} ${b[0].left} ${y[0]}`, note.bottom - 12);
      y.forEach((level, i) => {
        const right = i % 2 === 0, side = right ? 1 : -1, wall = right ? edge : near;
        const enter = right ? b[i].left : b[i].right, leave = (right ? b[i].right : b[i].left) + side * 4;
        part(side, `M${enter} ${level} L${leave} ${level}`);
        part(0, `M${leave} ${level} C${leave + side * 16} ${level} ${wall} ${level + 8} ${wall} ${level + 46}`);
        if (i < 3) part(-side, `M${wall} ${level + 46} C${wall} ${y[i + 1] - 10} ${wall - side * 8} ${y[i + 1]} ${right ? b[i + 1].right : b[i + 1].left} ${y[i + 1]}`, level - 34);
        else part(1, `M${wall} ${level + 46} C${wall} ${end.bottom - r - 34} ${wall + 14} ${end.bottom - r - 10} ${wall + 50} ${end.bottom - r - 10} q34 0 40 -24`, level - 34);
      });
    }

    const ruler = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    const points = [];
    let line = '', side = 0, length = 0;
    for (const { side: next, d, from } of parts) {
      ruler.setAttribute('d', d);
      const size = ruler.getTotalLength(), count = Math.ceil(size / 2);
      for (let i = 0; i <= count; i++) {
        const point = ruler.getPointAtLength(size * i / count);
        const before = ruler.getPointAtLength(Math.max(0, size * i / count - .6)), after = ruler.getPointAtLength(Math.min(size, size * i / count + .6));
        const span = Math.hypot(after.x - before.x, after.y - before.y) || 1, tx = (after.x - before.x) / span, ty = (after.y - before.y) / span;
        if (next) {
          const off = (r + 5) * next;
          if (from !== undefined && i === 0) line += `M${(point.x - ty * off).toFixed(1)} ${from.toFixed(1)}L`;
          line += `${from !== undefined && i === 0 ? '' : next !== side && i === 0 ? 'M' : 'L'}${(point.x - ty * off).toFixed(1)} ${(point.y + tx * off).toFixed(1)}`;
        }
        if (i || !points.length) points.push({ x: point.x, y: point.y, s: length + size * i / count, fall: ty, side: next || side });
      }
      side = next;
      length += size;
    }
    const nearest = (x, level) => points.reduce((best, point) => Math.hypot(point.x - x, point.y - level) < Math.hypot(best.x - x, best.y - level) ? point : best);
    const low = points.slice(-60).reduce((best, point) => point.y > best.y ? point : best);
    const start = wide ? nearest(note.right + 30, y[0] - 128) : nearest(width * .46, note.bottom + r + 26);
    const old = track;
    track = { r, points, length, start: start.s, end: low.s, stops: b.map((box, i) => nearest((box.left + box.right) / 2, y[i]).s) };
    rails.setAttribute('viewBox', `0 0 ${frameBox.width} ${frameBox.height}`);
    let path = rails.firstElementChild;
    if (!path) {
      path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('pathLength', '1');
      rails.append(path);
    }
    path.setAttribute('d', line);
    at = old ? keepPlace(old) : track.start;
    place();
  }
  /** The same spot between the same two boxes after the layout changes. */
  function keepPlace(old) {
    const places = ({ start, stops, end, length }) => [0, start, ...stops, end, length];
    const a = places(old), b = places(track), i = Math.max(0, a.findLastIndex((mark, n) => mark <= at && n < a.length - 1));
    return b[i] + (b[i + 1] - b[i]) * Math.min(1, (at - a[i]) / (a[i + 1] - a[i] || 1));
  }
  const pointAt = s => track.points[Math.max(0, Math.min(track.points.length - 1, Math.round(s / track.length * (track.points.length - 1))))];
  function place() {
    const { points, r } = track;
    let i = Math.max(0, Math.min(points.length - 2, Math.floor(at / track.length * (points.length - 1))));
    while (i > 0 && points[i].s > at) i--;
    while (i < points.length - 2 && points[i + 1].s < at) i++;
    const a = points[i], b = points[i + 1], mix = Math.max(0, Math.min(1, (at - a.s) / (b.s - a.s || 1)));
    ball.style.transform = `translate3d(${a.x + (b.x - a.x) * mix - r}px,${a.y + (b.y - a.y) * mix - r}px,0)`;
    // Rolling backwards unwinds it, and it turns the other way when the rail is on its other side.
    marble.style.transform = `rotate(${(turnAt(i) + (at - a.s) * a.side) / r}rad)`;
  }
  function turnAt(index) {
    if (!track.turns) {
      let turn = 0;
      track.turns = track.points.map((point, i) => { if (i) turn += (point.s - track.points[i - 1].s) * track.points[i - 1].side; return turn; });
    }
    return track.turns[index];
  }

  // ---- Rolling
  function tick(now) {
    const time = Math.min(.034, (now - last) / 1000 || .016);
    last = now;
    frame = 0;
    const before = at;
    if (held) {
      const step = (held.target - at) * (1 - Math.exp(-time * 22));
      at += step;
      speed = step / time;
    } else if (settle) {
      settle += time;
      at = track.end + swing * Math.exp(-settle * 3.2) * Math.sin(settle * 8.5);
      if (settle > 1.7) { settle = 0; at = track.end; }
    } else if (wait > 0) {
      wait -= time;
      if (wait <= 0) speed = 520 * scale();
    } else if (unseen()) {
      mark();
      return;
    } else {
      const pull = pointAt(at).fall;
      speed += (1500 * pull - .7 * speed) * time;
      speed = Math.max(300 * scale(), Math.min(1250 * scale(), speed));
      at += speed * time;
      const stop = track.stops.find(mark => before < mark && at >= mark);
      if (stop !== undefined) { at = stop; wait = PAUSE; }
      if (at >= track.end) {
        at = track.end;
        swing = Math.min(track.length - track.end - 4, speed * .05);
        settle = .0001;
        complete();
      }
    }
    place();
    mark();
    if (held || settle || state === 'running') roll();
  }
  /** When it runs by itself, it stops inside a box until the next thing it will do is on screen. */
  const unseen = () => quiet && track.stops.includes(at) && !inView.has(marks[track.stops.indexOf(at) + 1]);
  const scale = () => track.r / 19;
  function roll() { if (!frame) frame = requestAnimationFrame(tick); }
  function begin() { last = performance.now(); roll(); }

  /** Where the ball is decides what has happened. */
  function mark() {
    if (state === 'idle') return;
    steps.forEach((step, i) => {
      const stop = track.stops[i], inside = boxes[i].offsetWidth / 2;
      const working = !held && wait > 0 && Math.abs(at - stop) < 1;
      const next = at >= stop && !working ? 'done' : at > stop - inside ? 'running' : 'pending';
      if (step.dataset.state !== next) {
        step.dataset.state = next;
        // On a phone the steps run down past the screen: follow the one that just started, unless someone is pushing the ball.
        if (next === 'running' && !held) follow(step);
      }
    });
  }
  function follow(step) {
    const box = step.getBoundingClientRect();
    if (box.bottom <= innerHeight - 24 && box.top >= 0) return;
    step.scrollIntoView({ block: 'center', behavior: still.matches ? 'auto' : 'smooth' });
  }

  // ---- What the visitor sees and hears
  function setState(next) {
    const focused = document.activeElement;
    state = scene.dataset.state = next;
    const running = next === 'running';
    runButton.hidden = runButton.disabled = running;
    cancelButton.hidden = cancelButton.disabled = !running;
    scenario.disabled = inquiry.disabled = running;
    runButton.textContent = next === 'completed' ? 'Send it again' : 'Send it in';
    if (running && focused === runButton) cancelButton.focus({ preventScroll: true });
    if (!running && focused === cancelButton) runButton.focus({ preventScroll: true });
  }
  function say(text) {
    status.setAttribute('aria-live', quiet ? 'off' : 'polite');
    status.textContent = text;
  }
  function clearError() {
    error.hidden = true;
    error.textContent = '';
    inquiry.removeAttribute('aria-invalid');
  }
  function fill() {
    const facts = { ...SAMPLES[scenario.value], message: inquiry.value.trim() };
    scene.querySelectorAll('[data-fill]').forEach(node => { if (node.textContent !== facts[node.dataset.fill]) node.textContent = facts[node.dataset.fill]; });
  }
  function reset(text = 'Drag the ball along the track to run the steps.') {
    cancelAnimationFrame(frame);
    frame = speed = wait = settle = 0;
    held = null;
    setState('idle');
    clearError();
    steps.forEach(step => { step.dataset.state = 'pending'; });
    hop();
    say(text);
  }
  /** Back to the top: the ball is gone from one place and there in the other. */
  function hop() {
    const away = Math.abs(at - track.start) > 4;
    const from = ball.style.transform;
    at = track.start;
    place();
    if (!away || still.matches) return;
    const { r } = track, skin = ball.firstElementChild;
    skin.getAnimations().forEach(animation => { if (!(animation instanceof CSSAnimation)) animation.cancel(); });
    const ghost = skin.cloneNode(true), holder = ball.cloneNode(false);
    holder.style.transform = from;
    holder.append(ghost);
    ball.before(holder);
    ghost.animate([{ scale: 1 }, { scale: 0 }], { duration: 180, easing: 'ease-in', fill: 'forwards' }).finished.then(() => holder.remove());
    skin.animate([{ scale: 0, translate: `0 ${-r}px` }, { scale: 1, translate: '0 0' }], { duration: 420, delay: 90, easing: 'cubic-bezier(.2,1.4,.4,1)', fill: 'backwards' });
  }
  function complete() {
    setState('completed');
    mark();
    say('The routine part is handled. The real answer is still yours.');
  }
  function start(byHand) {
    clearError();
    if (!inquiry.value.trim()) {
      error.textContent = 'Write a pretend message first.';
      error.hidden = false;
      inquiry.setAttribute('aria-invalid', 'true');
      inquiry.focus();
      return false;
    }
    fill();
    if (!byHand) {
      const again = at > track.start + 4;
      steps.forEach(step => { step.dataset.state = 'pending'; });
      settle = speed = 0;
      hop();
      wait = again ? .45 : .12;
    }
    setState('running');
    say('On its way. Nothing is really being sent.');
    if (still.matches) {
      at = track.end;
      wait = 0;
      place();
      complete();
    } else begin();
    return true;
  }

  // ---- Pushing the ball by hand
  function reach(event) {
    const box = scene.getBoundingClientRect(), x = event.clientX - box.left - held.x, y = event.clientY - box.top - held.y;
    let best, close = Infinity;
    // Only nearby track counts, so it follows the rail round the bends and never skips between rows.
    for (const point of track.points) {
      if (Math.abs(point.s - held.target) > 260 || point.s < track.start || point.s > track.end) continue;
      const away = Math.hypot(point.x - x, point.y - y);
      if (away < close) { close = away; best = point; }
    }
    if (best) held.target = best.s;
  }
  function grab(event) {
    if (event.button || held || still.matches) return;
    if (state !== 'running' && !start(true)) return;
    event.preventDefault();
    const box = scene.getBoundingClientRect(), point = pointAt(at);
    held = { id: event.pointerId, target: at, x: event.clientX - box.left - point.x, y: event.clientY - box.top - point.y };
    wait = settle = 0;
    ball.setPointerCapture(event.pointerId);
    ball.classList.add('is-held');
    begin();
  }
  function drop() {
    if (!held) return;
    held = null;
    ball.classList.remove('is-held');
    speed = Math.max(0, speed);
    begin();
  }

  function takeOver() {
    touched = true;
    clearTimeout(timer);
    if (!quiet) return;
    quiet = false;
    if (state === 'running') begin();
  }

  form.addEventListener('submit', event => { event.preventDefault(); takeOver(); if (state !== 'running') start(); });
  cancelButton.addEventListener('click', () => { takeOver(); if (state === 'running') reset('Stopped. Your message is still here.'); });
  scenario.addEventListener('change', () => { inquiry.value = SAMPLES[scenario.value].message; fill(); reset(); });
  inquiry.addEventListener('input', () => { clearError(); if (state === 'completed') reset(); });
  ball.addEventListener('pointerdown', grab);
  ball.addEventListener('pointermove', event => { if (held?.id === event.pointerId) reach(event); });
  ball.addEventListener('lostpointercapture', drop);
  scene.addEventListener('pointerdown', takeOver);
  scene.addEventListener('focusin', takeOver);
  still.addEventListener('change', () => { if (still.matches && state === 'running') { cancelAnimationFrame(frame); frame = 0; held = null; at = track.end; place(); complete(); } });
  window.addEventListener('pagehide', () => { clearTimeout(timer); if (state === 'running') reset(); });

  ball.hidden = false;
  plan();
  reset();
  new ResizeObserver(plan).observe(scene);

  // Ambient details rest while nobody can see them.
  new IntersectionObserver(([entry]) => scene.classList.toggle('is-away', !entry.isIntersecting)).observe(scene);
  // The first time the first box is in view, the run shows itself once, at the pace of whoever is scrolling.
  const audience = new IntersectionObserver(entries => {
    entries.forEach(entry => inView[entry.intersectionRatio >= .8 ? 'add' : 'delete'](entry.target));
    if (quiet && state === 'running') begin();
    clearTimeout(timer);
    if (touched || still.matches || !inView.has(boxes[0])) return;
    timer = setTimeout(() => { if (!document.hidden) { touched = quiet = true; start(); } }, 1500);
  }, { threshold: .8 });
  marks.forEach(node => audience.observe(node));
})();
