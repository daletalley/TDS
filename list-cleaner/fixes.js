/** Step 2: what was fixed, each with an example and a switch. */
import { h, button } from '../app-kit/ui.js';
import { countFixes, describeFixes } from './summary.js';

/** Anything unusual about how the list was read, with one button to change it. */
function readingNotes({ session }) {
  const { source } = session.list;
  return [
    source.sheet?.others > 0 && [`This is the first sheet, “${source.sheet.name}”. The other ${source.sheet.others === 1 ? 'one isn’t' : `${source.sheet.others} aren’t`} included.`],
    source.titles > 0 && [`We skipped “${source.title}” above your headings.`, 'Don’t skip it', { titles: 0 }],
    !source.header && ['Your list didn’t seem to have headings.', 'My first row is headings', { header: true }]
  ].filter(Boolean).map(([text, label, choices]) => h('p', { class: 'reading-note' }, text, ' ', label && button(label, () => session.readAgain(choices), { kind: 'text', key: 'read-again' })));
}

export function fixesScreen(app) {
  const { session } = app;
  const { list, result } = session;
  const fixed = countFixes(result);
  const rows = `${list.source.rows.length.toLocaleString()} ${list.source.rows.length === 1 ? 'row' : 'rows'}`;
  const questions = app.countQuestions();
  const line = ({ name, on, text, before, after }, turn) => h('li', { style: { '--turn': turn } },
    h('div', { class: `fix${on ? '' : ' off'}` },
      h('button', { type: 'button', class: 'fix-open', 'data-key': `open-${name}`, title: 'See these in the list', onclick: () => app.go('whole', { filter: name }) },
        h('span', { class: 'fix-text' }, text),
        h('span', { class: 'example' }, h('del', {}, before), h('span', { class: 'arrow', 'aria-label': 'became' }, '→'), h('ins', {}, after))),
      h('label', { class: 'switch-box' }, h('input', { type: 'checkbox', role: 'switch', class: 'switch', key: `fix-${name}`, 'aria-label': `Fix: ${text}`, checked: on, onchange: event => session.change({ fixes: { ...list.fixes, [name]: event.target.checked } }) }))));
  const screen = h('div', { class: 'page' },
    app.stepHead(2),
    h('h1', { tabindex: -1 }, fixed ? `We fixed ${fixed.toLocaleString()} ${fixed === 1 ? 'thing' : 'things'} in ${rows}` : `Nothing needed fixing in ${rows}`),
    h('p', {}, button('See the whole list', () => app.go('whole'), { kind: 'text', key: 'whole' })),
    readingNotes(app),
    h('ul', { class: `fixes${app.view.seen ? '' : ' fresh'}` }, describeFixes(session).map(line)),
    h('div', { class: 'next' },
      questions > 0 && h('p', {}, `We weren’t sure about ${questions === 1 ? 'one thing' : 'a few things'}, so we left ${questions === 1 ? 'it' : 'them'} alone.`),
      questions > 0 && button('Skip to download', () => app.go('done'), { kind: 'text', key: 'skip-questions' }),
      button(questions ? `Answer ${questions} ${questions === 1 ? 'question' : 'questions'}` : 'Looks good', () => app.go(questions ? 'ask' : 'done'), { kind: 'primary large', key: 'next' })));
  // The examples turn from messy to clean the first time only.
  app.view.seen = true;
  return screen;
}
