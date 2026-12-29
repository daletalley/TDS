/** TDS List Cleaner: add a list, check the fixes, download. One screen at a time, and everything stays in this tab. */
import { h, button, openDialog, toast } from '../app-kit/ui.js';
import { decodeFile, isZip } from './engine.js';
import { createSession } from './session.js';
import { countQuestions, findOpen, findQuestions } from './questions.js';
import { addScreen } from './add.js';
import { fixesScreen } from './fixes.js';
import { askScreen } from './ask.js';
import { doneScreen } from './done.js';
import { createWholeList } from './whole.js';
import { demoName, demoText } from './demo.js';
import { swallowFile, turnPage } from './motion.js';
import { glyph, withGlyph } from './art.js';
import './ambient.js';

const STEP_NAMES = ['', 'Add', 'Review', 'Download'];

const FILE_LIMIT = 20 * 1024 * 1024;
const main = document.querySelector('#main');
const session = createSession();
const fresh = () => ({ pasting: false, problem: '', busy: false, answered: 0, picks: {}, unpicked: false, saved: '' });
/** `shown` holds the big numbers already seen, so they are only counted up once. */
const view = { step: 'add', shown: {}, ...fresh() };
/** The screen on the page: { root, update }. Its parts stay put while it changes, so focus, scrolling and switches carry on. */
let screen = null;
/** Where this screen is in the browser's history, to know whether someone went back or forward. */
let at = 0;
let open = null;
let questions = null;

const app = {
  session, view,
  /** Change something small on this screen, and move focus if it is named. */
  set(patch, focusKey) {
    Object.assign(view, patch);
    draw();
    if (focusKey) main.querySelector(`[data-key="${focusKey}"]`)?.focus();
  },
  go(step, { replace = false, filter = null } = {}) {
    if (step === 'whole') app.from = view.step === 'done' ? 3 : 2;
    if (!replace) at += 1;
    history[replace ? 'replaceState' : 'pushState']({ step, filter, at }, '');
    show(step, filter, step === 'add' ? -1 : 1);
  },
  /** Back goes to the question before this one, and otherwise to the screen before. */
  back() {
    if (view.step !== 'ask' || !takeBack()) history.back();
  },
  /**
   * The same head on every screen after the first: Back, and the sample note in the same place on the first line;
   * where you are in the three steps on the second, as a small track and in words. `more` goes after the step, like the question number.
   */
  stepHead: (step, more = null) => h('div', { class: 'step-head' },
    h('div', { class: 'step-top' },
      withGlyph(button('Back', app.back, { kind: 'back', key: 'back' }), 'back'),
      !session.list.own && h('span', { class: 'made-up' }, glyph('sample'), 'Made-up sample')),
    h('div', { class: 'steps' },
      h('span', { class: 'track', 'aria-hidden': 'true' }, [1, 2, 3].map(place => h('i', { class: place < step ? 'done' : place === step ? 'now' : '' }))),
      h('span', { class: 'step-words' }, h('span', { class: 'step-place' }, `Step ${step} of 3`), more ? [' — ', more] : h('span', { class: 'step-name' }, ` · ${STEP_NAMES[step]}`)))),
  /** The step the whole list was opened from, so its head says where it belongs. */
  from: 2,

  /** Everything still unsettled. Pass true to count what was skipped as well. */
  open: withSkipped => (withSkipped ? findOpen({ list: { ...session.list, skipped: new Set() }, result: session.result, pairs: session.pairs }) : open ??= findOpen(session)),
  questions: () => questions ??= findQuestions(app.open(), session.list.opened),
  countQuestions: () => countQuestions(app.open(), session.list.opened),
  /** `how` is only for the way the answered card leaves. */
  answer(patch, how) {
    const before = app.countQuestions();
    Object.assign(view, { picks: {}, unpicked: false });
    session.change(patch);
    const settled = Math.max(0, before - app.countQuestions());
    answers.push(settled);
    view.answered += settled;
    if (app.questions().length) { screen.update({ how }); focusTop(); } else app.go('done', { replace: true });
  },

  openText(input, name = 'My list', options) {
    try {
      session.open(input, name, options);
      view.shown = {};
      app.go('fixes');
    } catch (error) { app.set({ busy: false, problem: error.message }); }
  },
  /** Ask once before anything that would lose work, and only when there is work to lose. */
  leave(go) {
    if (!session.unsaved) { go(); return; }
    openDialog({
      label: 'Leave without downloading?',
      build: ({ close }) => [h('div', { class: 'ask-leave' }, h('h2', {}, 'You haven’t downloaded your list. Leave anyway?'),
        button('', close, { kind: 'quiet square', icon: 'close', 'aria-label': 'Close', key: 'dialog-close' }),
        h('div', { class: 'buttons' }, button('Leave', () => { close(); session.close(); go(); }, { key: 'leave-anyway' }), button('Stay here', close, { kind: 'primary', key: 'stay', autofocus: true })))]
    });
  },
  openFile(file) { if (file) app.leave(() => readFile(file)); },
  openSample: () => app.openText(demoText, demoName, { own: false })
};
async function readFile(file) {
  if (view.step !== 'add') app.go('add');
  if (file.size > FILE_LIMIT) return app.set({ problem: 'That file is over 20 MB. Split it into smaller lists and try again.' });
  app.set({ busy: true, problem: '' });
  try {
    const buffer = await file.arrayBuffer();
    // A big list takes a moment to check, so let “Reading your list” appear first. The timer is for a tab in the background.
    await new Promise(resolve => { requestAnimationFrame(() => setTimeout(resolve)); setTimeout(resolve, 100); });
    app.openText(isZip(buffer) ? await (await import('./xlsx.js')).readWorkbook(buffer) : decodeFile(buffer), file.name);
  } catch (error) { app.set({ busy: false, problem: error instanceof RangeError || error instanceof TypeError ? 'That file seems to be damaged, so it can’t be opened.' : error.message }); }
}

/** One entry per answer given since the questions were opened: how many questions it settled. */
let answers = [];
function takeBack() {
  if (!answers.length) return false;
  view.answered -= answers.pop();
  Object.assign(view, { picks: {}, unpicked: false });
  session.undo();
  screen.update({ direction: -1 });
  focusTop();
  return true;
}

function focusTop() {
  scrollTo(0, 0);
  main.querySelector('h1')?.focus({ preventScroll: true });
}
const SCREENS = { add: addScreen, fixes: fixesScreen, ask: askScreen, done: doneScreen, whole: createWholeList };
/** Screens on their way out. Kept apart, so nothing looking for a control ever finds an old one. */
const exits = h('div', { class: 'exits', 'aria-hidden': 'true', inert: true });
main.replaceChildren(exits);
const draw = () => screen.update();
function show(step, filter, direction = 0) {
  const next = !session.list ? 'add' : step === 'ask' && !app.questions().length ? 'fixes' : step;
  const from = screen?.root;
  const same = from && next === view.step;
  Object.assign(view, fresh(), { step: next });
  answers = [];
  screen = SCREENS[next](app, filter);
  document.body.dataset.step = next;
  // The first screen of a visit leaves focus at the top of the page, as every app does; later steps move it to their heading.
  turnPage({ main, exits, from, to: screen.root, direction: same ? 0 : direction, draw() { screen.update({ arriving: true }); if (from) focusTop(); } });
}

session.subscribe(() => { open = questions = null; if (session.list && view.step !== 'ask') draw(); });
addEventListener('popstate', event => {
  // A link within the page, such as “Skip to content”, is not a step.
  if (!event.state) { history.replaceState({ step: view.step, at }, ''); return; }
  const { step, filter, at: place } = event.state;
  if (step === view.step && place === at) return;
  if (step !== 'add' || !session.unsaved) {
    const direction = event.hasUAVisualTransition ? 0 : Math.sign(place - at);
    at = place;
    show(step, filter, direction);
    return;
  }
  // The browser has already gone back, so step forward again while asking.
  history.pushState({ step: view.step, at }, '');
  app.leave(() => app.go('add', { replace: true }));
});
addEventListener('beforeunload', event => { if (session.unsaved) event.preventDefault(); });
// iPhone Safari never shows the browser's leave warning, so a tap on a link that leaves the page asks here first.
document.addEventListener('click', event => {
  const link = event.target.closest?.('a[href]');
  if (!link || !session.unsaved || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  if (link.target === '_blank' || link.hasAttribute('download') || link.getAttribute('href').startsWith('#')) return;
  event.preventDefault();
  app.leave(() => { location.href = link.href; });
});

document.addEventListener('paste', event => {
  if (view.step !== 'add' || event.target.closest?.('input, textarea')) return;
  const text = event.clipboardData.getData('text/plain');
  if (text.trim()) { event.preventDefault(); app.openText(text); }
});
document.addEventListener('keydown', event => {
  if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== 'z' || event.target.closest('input:not([type=checkbox]), textarea') || view.step === 'add') return;
  event.preventDefault();
  if (view.step === 'ask') takeBack();
  else if (!(event.shiftKey ? session.redo() : session.undo())) toast(event.shiftKey ? 'There’s nothing to redo.' : 'There’s nothing to undo.');
});
const carriesFile = event => event.dataTransfer?.types.includes('Files');
let dragEnds = 0;
/** The drop zone fills from where the file is, and empties towards where it went. */
function reachFor(event) {
  const zone = main.querySelector('.drop');
  if (!zone) return;
  const box = zone.getBoundingClientRect();
  zone.style.setProperty('--x', `${event.clientX - box.left}px`);
  zone.style.setProperty('--y', `${event.clientY - box.top}px`);
}
document.addEventListener('dragover', event => {
  if (!carriesFile(event)) return;
  event.preventDefault();
  clearTimeout(dragEnds);
  if (!document.body.classList.contains('dragging')) { reachFor(event); void main.offsetHeight; }
  document.body.classList.add('dragging');
});
// Safari reports leaving on the way from one element to the next, so wait a moment to be sure.
document.addEventListener('dragleave', event => {
  if (event.relatedTarget) return;
  clearTimeout(dragEnds);
  dragEnds = setTimeout(() => { reachFor(event); document.body.classList.remove('dragging'); }, 90);
});
document.addEventListener('drop', event => {
  if (!carriesFile(event)) return;
  event.preventDefault();
  clearTimeout(dragEnds);
  document.body.classList.remove('dragging');
  if (view.step === 'add') swallowFile(event.clientX, event.clientY, main.querySelector('.drop'));
  app.openFile(event.dataTransfer.files[0]);
});

history.replaceState({ step: 'add', at }, '');
show('add');
