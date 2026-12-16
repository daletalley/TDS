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

const FILE_LIMIT = 20 * 1024 * 1024;
const main = document.querySelector('#main');
const session = createSession();
const fresh = () => ({ pasting: false, problem: '', busy: false, answered: 0, picks: {}, unpicked: false, saved: '' });
const view = { step: 'add', seen: false, ...fresh() };
let wholeList = null;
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
    history[replace ? 'replaceState' : 'pushState']({ step, filter }, '');
    show(step, filter);
  },
  /** Back goes to the question before this one, and otherwise to the screen before. */
  back() {
    if (view.step !== 'ask' || !takeBack()) history.back();
  },
  stepHead: step => h('div', { class: 'step-head' },
    button('Back', app.back, { kind: 'text', icon: 'undo', key: 'back' }),
    step > 0 && h('span', { class: 'step-place' }, `Step ${step} of 3`),
    !session.list.own && h('span', { class: 'made-up' }, 'Made-up sample')),

  /** Everything still unsettled. Pass true to count what was skipped as well. */
  open: withSkipped => (withSkipped ? findOpen({ list: { ...session.list, skipped: new Set() }, result: session.result, pairs: session.pairs }) : open ??= findOpen(session)),
  questions: () => questions ??= findQuestions(app.open(), session.list.opened),
  countQuestions: () => countQuestions(app.open(), session.list.opened),
  answer(patch) {
    const before = app.countQuestions();
    Object.assign(view, { picks: {}, unpicked: false });
    session.change(patch);
    const settled = Math.max(0, before - app.countQuestions());
    answers.push(settled);
    view.answered += settled;
    if (app.questions().length) { draw(); focusTop(); } else app.go('done', { replace: true });
  },

  openText(input, name = 'My list', options) {
    try {
      session.open(input, name, options);
      view.seen = false;
      app.go('fixes');
    } catch (error) { app.set({ busy: false, problem: error.message }); }
  },
  /** Ask once before anything that would lose work, and only when there is work to lose. */
  leave(go) {
    if (!session.unsaved) { go(); return; }
    openDialog({
      label: 'Leave without downloading?',
      build: ({ close }) => [h('div', { class: 'ask-leave' }, h('h2', {}, 'You haven’t downloaded your list. Leave anyway?'),
        h('div', { class: 'buttons' }, button('Stay here', close, { kind: 'primary', key: 'stay', autofocus: true }), button('Leave', () => { close(); session.close(); go(); }, { key: 'leave-anyway' })))]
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
  draw();
  focusTop();
  return true;
}

function focusTop() {
  scrollTo(0, 0);
  main.querySelector('h1')?.focus({ preventScroll: true });
}
const SCREENS = { add: addScreen, fixes: fixesScreen, ask: askScreen, done: doneScreen };
function draw() {
  document.body.dataset.step = view.step;
  if (view.step === 'whole') {
    if (!main.contains(wholeList.root)) main.replaceChildren(wholeList.root);
    wholeList.update();
    return;
  }
  const key = main.contains(document.activeElement) && document.activeElement.dataset.key;
  main.replaceChildren(SCREENS[view.step](app));
  if (key) main.querySelector(`[data-key="${key}"]`)?.focus({ preventScroll: true });
}
function show(step, filter) {
  const next = !session.list ? 'add' : step === 'ask' && !app.questions().length ? 'fixes' : step;
  Object.assign(view, fresh(), { step: next });
  answers = [];
  if (next === 'whole') wholeList = createWholeList(app, filter);
  draw();
  focusTop();
}

session.subscribe(() => { open = questions = null; if (session.list && view.step !== 'ask') draw(); });
addEventListener('popstate', event => {
  const { step = 'add', filter } = event.state ?? {};
  if (step !== 'add' || !session.unsaved) { show(step, filter); return; }
  // The browser has already gone back, so step forward again while asking.
  history.pushState({ step: view.step }, '');
  app.leave(() => app.go('add', { replace: true }));
});
addEventListener('beforeunload', event => { if (session.unsaved) event.preventDefault(); });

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
document.addEventListener('dragover', event => { if (carriesFile(event)) { event.preventDefault(); document.body.classList.add('dragging'); } });
document.addEventListener('dragleave', event => { if (!event.relatedTarget) document.body.classList.remove('dragging'); });
document.addEventListener('drop', event => {
  if (!carriesFile(event)) return;
  event.preventDefault();
  document.body.classList.remove('dragging');
  app.openFile(event.dataTransfer.files[0]);
});

history.replaceState({ step: 'add' }, '');
draw();
