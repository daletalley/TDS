// Quiet background motion. Nothing here holds data or blocks input.
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const root = document.documentElement;
const main = document.querySelector('#main');
const bar = document.querySelector('.bar');

// Scraps of a messy list at the far edges, each with its tidy version. Placeholders only, never real-looking data.
const SCRAPS = [
  ['  xXXX yYY ', 'Xxxx Yyy', 14, -6, -4], ['000.000.0000', '(000) 000-0000', -8, 5, 3], ['XX@XX.COM  ', 'xx@xx.com', 20, 3, -2.5], ['0/0/00', '0000-00-00', 6, -4, 5],
  ['0000 xxxx st.', '0000 Xxxx St', -16, -3, 3], ['  aa', 'AA', -10, 6, -5], ['XXXX  ', 'Xxxx', 12, 2, 2], ['00000-', '00000', -6, -5, -3]
];
const layer = document.createElement('div');
layer.className = 'lc-ambient';
layer.setAttribute('aria-hidden', 'true');
const paper = document.createElement('div');
paper.className = 'lc-paper';
layer.append(paper, ...[0, 1].map(side => {
  const column = document.createElement('div');
  column.className = `lc-scraps lc-${side ? 'right' : 'left'}`;
  column.append(...SCRAPS.slice(side * 4, side * 4 + 4).map(([messy, tidy, x, y, r], row) => {
    const scrap = document.createElement('i');
    scrap.className = 'lc-scrap';
    Object.assign(scrap.dataset, { messy, tidy });
    scrap.style.cssText = `--i:${row * 2 + side};--row:${row};--x:${x}px;--y:${y}px;--r:${r}deg`;
    return scrap;
  }));
  return column;
}));
document.body.append(layer);

// One loop, and only while the paper is still settling after the pointer moves.
const lean = { x: 0, y: 0, toX: 0, toY: 0 };
let frame = 0;
function settle() {
  lean.x += (lean.toX - lean.x) * .06;
  lean.y += (lean.toY - lean.y) * .06;
  layer.style.setProperty('--lean-x', lean.x.toFixed(3));
  layer.style.setProperty('--lean-y', lean.y.toFixed(3));
  frame = Math.abs(lean.toX - lean.x) + Math.abs(lean.toY - lean.y) > .002 ? requestAnimationFrame(settle) : 0;
}
addEventListener('pointermove', event => {
  if (event.pointerType !== 'mouse' || reduce.matches || document.hidden) return;
  lean.toX = event.clientX / innerWidth - .5;
  lean.toY = event.clientY / innerHeight - .5;
  frame ||= requestAnimationFrame(settle);
}, { passive: true });

// Anything offscreen holds still.
const seen = new IntersectionObserver(entries => entries.forEach(({ target, isIntersecting }) => target.classList.toggle('lc-still', !isIntersecting)));
let doneShown = false;
let fixesSince = 0;
function watch() {
  const { step } = document.body.dataset;
  seen.disconnect();
  if (bar) seen.observe(bar);
  main.querySelectorAll('.drop, .fixes, .changes').forEach(element => seen.observe(element));
  // The sheen keeps its place when a switch redraws the fixes, and first comes five seconds into the visit.
  if (step !== 'fixes') fixesSince = 0;
  else main.querySelector('.fixes')?.style.setProperty('--lc-at', `${Math.round((fixesSince ||= performance.now()) + 5000 - performance.now())}ms`);
  // The finish on the done screen plays once a visit, not again after a download.
  if (step !== 'done') doneShown = false;
  else if (doneShown) main.querySelector('.changes')?.classList.add('lc-seen');
  else doneShown = true;
}
const redraws = new MutationObserver(watch);

function start() {
  if (reduce.matches) {
    redraws.disconnect();
    seen.disconnect();
    cancelAnimationFrame(frame);
    frame = 0;
    return;
  }
  redraws.observe(main, { childList: true });
  watch();
}
reduce.addEventListener('change', start);
document.addEventListener('visibilitychange', () => {
  root.classList.toggle('lc-hidden', document.hidden);
  if (document.hidden) { cancelAnimationFrame(frame); frame = 0; }
});
start();
