// Quiet background motion. Nothing here holds data or blocks input.
const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
const root = document.documentElement;
// The things whose glow or glass moves on its own.
const LIT = '.well, .figure.low, .figure.out, .big-count > strong:first-child, .empty';

/* One loop for everything script moves. It runs only while a job still has somewhere to go. */
const jobs = new Set();
let frame = 0;
let last = 0;
function tick(now) {
  const step = Math.min(64, now - (last || now));
  last = now;
  for (const job of jobs) if (!job(step)) jobs.delete(job);
  frame = jobs.size ? requestAnimationFrame(tick) : 0;
  if (!frame) last = 0;
}
const wake = job => {
  if (calm.matches || document.hidden) return;
  jobs.add(job);
  frame ||= requestAnimationFrame(tick);
};
const rest = () => { cancelAnimationFrame(frame); frame = 0; last = 0; jobs.clear(); };

/* A soft pool of light trails the mouse. */
const light = document.createElement('div');
light.className = 'amb-light';
light.setAttribute('aria-hidden', 'true');
document.body.append(light);
const at = { x: 0, y: 0 };
const to = { x: 0, y: 0 };
const place = () => { light.style.translate = `${at.x}px ${at.y}px`; };
const follow = step => {
  const ease = 1 - Math.exp(-step / 160);
  at.x += (to.x - at.x) * ease;
  at.y += (to.y - at.y) * ease;
  place();
  return Math.abs(to.x - at.x) + Math.abs(to.y - at.y) > 0.5;
};
window.addEventListener('pointermove', event => {
  if (event.pointerType !== 'mouse' || calm.matches) return;
  to.x = event.clientX;
  to.y = event.clientY;
  if (!light.classList.contains('on')) { Object.assign(at, to); place(); light.classList.add('on'); }
  wake(follow);
}, { passive: true });
document.addEventListener('mouseout', event => { if (!event.relatedTarget) light.classList.remove('on'); });

/* Loops run on the page clock, so one that stops out of sight comes back in step with the rest. */
const inStep = animations => animations.filter(animation => animation.animationName?.startsWith('amb-')).forEach(animation => { animation.startTime = 0; });

// Out of sight, nothing runs.
const sight = new IntersectionObserver(entries => {
  for (const { target, isIntersecting } of entries) {
    target.toggleAttribute('data-amb-off', !isIntersecting);
    if (isIntersecting) inStep(target.getAnimations({ subtree: true }));
  }
}, { rootMargin: '64px' });
const within = node => (node.nodeType === 1 ? [...(node.matches(LIT) ? [node] : []), ...node.querySelectorAll(LIT)] : []);
new MutationObserver(records => {
  for (const { removedNodes, addedNodes } of records) {
    for (const node of removedNodes) within(node).forEach(lit => sight.unobserve(lit));
    for (const node of addedNodes) within(node).forEach(lit => sight.observe(lit));
  }
}).observe(document.body, { childList: true, subtree: true });
within(document.body).forEach(lit => sight.observe(lit));

function settle() {
  const asleep = document.hidden || calm.matches;
  if (asleep) { rest(); light.classList.remove('on'); root.dataset.ambient = 'asleep'; }
  else if (root.dataset.ambient) { delete root.dataset.ambient; inStep(document.getAnimations()); }
}
document.addEventListener('visibilitychange', settle);
calm.addEventListener('change', settle);
settle();
