/** Step 2: what was fixed, each with an example and a switch. */
import { h, button } from '../app-kit/ui.js';
import { followNumber, glide, roll, tally } from './motion.js';
import { countFixes, describeFixes } from './summary.js';
import { glyph, withGlyph } from './art.js';

/** Anything unusual about how the list was read, with one button to change it. */
function readingNotes({ session }) {
  const { source } = session.list;
  return [
    source.sheet?.others > 0 && [`This is the first sheet, “${source.sheet.name}”. The other ${source.sheet.others === 1 ? 'one isn’t' : `${source.sheet.others} aren’t`} included.`],
    source.titles > 0 && [`We skipped “${source.title}” above your headings.`, 'Don’t skip it', { titles: 0 }],
    !source.header && ['Your list didn’t seem to have headings.', 'My first row is headings', { header: true }]
  ].filter(Boolean).map(([text, label, choices]) => h('p', { class: 'reading-note' }, glyph('info'), text, ' ', label && button(label, () => session.readAgain(choices), { kind: 'text', key: 'read-again' })));
}

/** The fixes switched off, in words: "phone numbers", "names and dates". */
const OFF_NAMES = { spaces: 'extra spaces', names: 'capitals', emails: 'emails', phones: 'phone numbers', dates: 'dates', states: 'states', duplicates: 'exact copies' };
function offNames(fixes) {
  const off = Object.keys(OFF_NAMES).filter(name => fixes[name] === false).map(name => OFF_NAMES[name]);
  return off.length > 1 ? `${off.slice(0, -1).join(', ')} and ${off.at(-1)}` : off[0];
}

/** An example only needs to be recognized. A cell can hold a whole letter. */
const clip = text => (text.length > 80 ? `${text.slice(0, 79)}…` : text);

/** Spaces that will go are drawn, so a fix that only removes spaces still shows what changed. */
function showSpaces(text) {
  if (!/^\s|\s$|\s{2,}/.test(text)) return text;
  return text.split(/(^\s+|\s+$|\s{2,})/).filter(Boolean).map(part => (/^\s+$/.test(part) && (part.length > 1 || text.startsWith(part) || text.endsWith(part)) ? h('span', { class: 'gone-space', 'aria-hidden': 'true' }, '␣'.repeat(Math.min(part.length, 3))) : part));
}

/** One line for each kind of fix. It stays on the page while its switch changes it, so it can un-fix its own example and fix it again. */
function fixLine(app, { name, before, after }, turn) {
  const { session } = app;
  const words = h('span');
  const state = h('span', { class: 'switch-word', 'aria-hidden': 'true' });
  const toggle = h('input', { type: 'checkbox', role: 'switch', class: 'switch', key: `fix-${name}`, onchange: () => session.change({ fixes: { ...session.list.fixes, [name]: toggle.checked } }) });
  const fix = h('div', { class: 'fix' },
    h('span', { class: `fix-art ${name}` }, glyph(name)),
    h('button', { type: 'button', class: 'fix-open', 'data-key': `open-${name}`, title: 'See these in the list', onclick: () => app.go('whole', { filter: name }) },
      h('span', { class: 'fix-text' }, words, h('span', { class: 'unfixed' }, ' (not fixed)')), h('span', { class: 'see-these' }, 'See them in your list', glyph('next')),
      h('span', { class: 'example' }, h('del', {}, h('span', { class: 'strike' }, showSpaces(clip(before)))), h('span', { class: 'arrow', 'aria-label': 'became' }, glyph('next')), h('ins', {}, clip(after)), before !== after && before.replace(/\s+/g, ' ').trim() === after.replace(/\s+/g, ' ').trim() && h('span', { class: 'sr-only' }, ' (extra spaces removed)')), h('span', { class: 'sr-only' }, '. See these in the list')),
    h('label', { class: 'switch-box' }, toggle, state));
  return {
    fix, root: h('li', { style: { '--turn': turn } }, fix),
    update({ on, text }) {
      fix.classList.toggle('off', !on);
      words.textContent = text;
      toggle.checked = on;
      state.textContent = on ? 'Fixed' : 'Left as is';
      toggle.setAttribute('aria-label', `Fix: ${text}`);
    }
  };
}

export function fixesScreen(app) {
  const { session, view } = app;
  const title = h('h1', { class: 'result', tabindex: -1 });
  const whole = h('p', { class: 'title-links' }, withGlyph(button('See the whole list', () => app.go('whole'), { kind: 'text', key: 'whole' }), 'table'));
  const list = h('ul', { class: 'fixes' });
  const unsure = h('span', { class: 'unsure' });
  // Turning a fix off can change what is left to ask about, so the bar says why the number of questions moved.
  const why = h('span', { class: 'why-more' });
  const context = h('p', { class: 'next-words', role: 'status' }, unsure, why);
  const skip = button('Skip the questions', () => app.go('done'), { kind: 'text', key: 'skip-questions' });
  // Phones have no room beside the main button, so there the skip waits under the list, as it does under a question.
  const skipBelow = h('p', { class: 'aside skip-below' }, button('Skip the questions', () => app.go('done'), { kind: 'text', key: 'skip-questions-below' }));
  const onward = h('span');
  const next = h('div', { class: 'next' }, h('div', { class: 'next-in' }, context, skip,
    h('button', { type: 'button', class: 'button primary large', 'data-key': 'next', onclick: () => app.go(app.countQuestions() ? 'ask' : 'done') }, onward, glyph('next'))));
  const root = h('div', { class: 'page fixes-page' }, app.stepHead(2), title, whole, list, skipBelow, next);
  let source = null;
  let notes = [];
  let lines = [];

  function drawTitle(fixed) {
    const count = session.list.source.rows.length;
    const rows = `${count.toLocaleString()} ${count === 1 ? 'row' : 'rows'}`;
    const number = tally(fixed);
    followNumber(title.querySelector('.words'), () => {
      const words = h('span', { class: 'words' }, fixed ? `${fixed === 1 ? 'thing' : 'things'} in ${rows}` : `Nothing needed fixing in ${rows}`);
      title.replaceChildren(...(fixed ? ['We fixed ', number, ' ', words] : [words]));
      return words;
    });
    const before = view.shown.fixed;
    view.shown.fixed = fixed;
    if (before === undefined) roll(number, 0, { turns: 1, duration: 480, delay: 60 }); else roll(number, before);
  }
  /** The examples turn from messy to clean when a list is first shown, and not when someone comes back to it. */
  function drawLines(fixes) {
    lines = fixes.map((fix, turn) => fixLine(app, fix, turn));
    list.replaceChildren(...lines.map(line => line.root));
    if (view.shown.fixed !== undefined && !source) return;
    list.classList.add('arriving');
    lines.forEach(({ fix }) => fix.classList.add('messy'));
    void list.offsetHeight;
    lines.forEach(({ fix }) => fix.classList.remove('messy'));
    void list.offsetHeight;
    list.classList.remove('arriving');
  }
  function change() {
    const fixes = describeFixes(session);
    const fixed = countFixes(session.result);
    const questions = app.countQuestions();
    if (session.list.source !== source) {
      const asked = notes.some(note => note.contains(document.activeElement));
      notes.forEach(note => note.remove());
      notes = readingNotes(app);
      whole.after(...notes);
      drawLines(fixes);
      if (asked) title.focus({ preventScroll: true });
      if (source) view.shown.fixed = undefined;
      source = session.list.source;
    }
    if (fixed !== view.shown.fixed || !title.hasChildNodes()) drawTitle(fixed);
    fixes.forEach((fix, index) => lines[index].update(fix));
    // The number to compare with is the one with every fix on.
    const allOn = Object.values(session.list.fixes).every(Boolean);
    if (allOn || view.shown.questions === undefined) view.shown.questions = questions;
    const moved = allOn ? 0 : questions - view.shown.questions;
    // Phones keep the bar pinned to the bottom short, so the reason after the comma is only shown where there is room.
    if (questions) unsure.replaceChildren(glyph('question'), `${questions.toLocaleString()} ${questions === 1 ? 'thing' : 'things'} we weren’t sure of`, h('span', { class: 'because' }, `, so we left ${questions === 1 ? 'it' : 'them'} alone`), '.');
    else unsure.replaceChildren(...(moved ? [glyph('question'), 'Nothing left to ask about.'] : []));
    // Said as cause and effect, so a first visit sees why the number of questions changed.
    const many = `${Math.abs(moved).toLocaleString()} ${Math.abs(moved) === 1 ? 'question' : 'questions'}`;
    why.textContent = moved ? `Turning off ${offNames(session.list.fixes)} ${moved > 0 ? `adds ${many}` : `means ${many.replace(/ /, ' fewer ')}`}.` : '';
    context.hidden = !questions && !moved;
    skip.hidden = skipBelow.hidden = !questions;
    onward.textContent = questions ? `Answer ${questions} ${questions === 1 ? 'question' : 'questions'}` : 'Looks good';
  }
  return { root, update: ({ arriving = false } = {}) => (arriving ? change() : glide([whole, ...notes, ...lines.map(line => line.root), skipBelow, next], change)) };
}
