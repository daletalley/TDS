/** Step 2, continued: one question at a time. Every answer is a change to the list, so it can be taken back. */
import { h, button } from '../app-kit/ui.js';
import { longDate, markDifferences, pickedValue, rowNumber, settle } from './engine.js';
import { combine, compareRows, leaveAsTyped } from './questions.js';
import { withEdits } from './session.js';

const spell = runs => runs.map(({ text, same }) => (same ? text : h('mark', {}, text)));
const inWords = value => (/^\d{4}-\d\d-\d\d$/.test(value) ? longDate(value) : value);

export function askScreen(app) {
  const { session, view } = app;
  const question = app.questions()[0];
  const total = view.answered + app.countQuestions();
  const like = app.questions().filter(({ group }) => group === question.group).length;
  const card = { pair: pairCard, order: orderCard, group: groupCard, cell: cellCard }[question.kind];
  return h('div', { class: 'page' },
    app.stepHead(2),
    h('p', { class: 'place', role: 'status' }, `Question ${view.answered + 1} of ${total}${session.list.opened.has(question.group) ? `, ${like.toLocaleString()} left like this` : ''}`),
    h('section', { class: 'card question', 'aria-label': 'Question' }, card(app, question, patch => app.answer(patch))),
    h('p', { class: 'aside' }, button('Skip the rest', () => app.answer({ skipped: new Set([...session.list.skipped, ...app.open().map(item => item.id)]) }), { kind: 'text', key: 'skip-rest' })));
}

const leave = (app, items, answer, label = 'Leave it as it is') => button(label, () => answer(leaveAsTyped(app.session.list, items)), { key: 'leave' });
const heading = text => h('h1', { tabindex: -1 }, text);

function groupCard({ session }, { group, items }, answer) {
  const pairs = items[0].kind === 'pair';
  return [
    heading(pairs ? `${items.length.toLocaleString()} pairs of rows might be the same person` : `${items.length.toLocaleString()} ${items[0].problem.many}`),
    h('p', {}, 'For example:'),
    h('ul', { class: 'examples' }, items.slice(0, 3).map(item => h('li', {}, pairs ? compareRows(session, item).filter(field => !field.same).slice(0, 1).map(field => `${field.a || '(empty)'} / ${field.b || '(empty)'}`) : item.value))),
    h('div', { class: 'buttons' },
      button('Leave them all as they are', () => answer(leaveAsTyped(session.list, items)), { kind: 'primary', key: 'leave-all' }),
      button('Go through them one by one', () => answer({ opened: new Set([...session.list.opened, group]) }), { key: 'one-by-one' }))
  ];
}

function orderCard(app, question, answer) {
  const { problem, column, cells } = question;
  const { list } = app.session;
  const choose = order => () => answer({ rules: list.rules.map((rule, index) => (index === column ? { ...rule, order, why: 'chosen' } : rule)) });
  return [
    heading(problem.text),
    h('p', {}, `Your answer goes for ${cells.length === 1 ? 'this date' : `all ${cells.length.toLocaleString()} dates like it`} in “${list.source.columns[column]}”.`),
    h('div', { class: 'buttons' },
      button(problem.readings?.month ?? 'Month first', choose('month'), { key: 'month-first' }), button(problem.readings?.day ?? 'Day first', choose('day'), { key: 'day-first' }),
      leave(app, [question], answer, 'Leave them as they are'))
  ];
}

// ---------- Two rows that might be one person ----------

/** Both rows side by side. Where they differ, the value to keep is picked right here. */
function pairCard(app, pair, answer) {
  const { session, view } = app;
  const fields = compareRows(session, pair);
  // Enough to recognize the person, then only what differs. The rest is one line.
  const filled = fields.filter(field => field.a || field.b);
  const shown = filled.filter((field, index) => index === 0 || !field.same);
  const both = filled.filter(field => !shown.includes(field));
  const pickOf = field => view.picks[field.column] ?? field.pick;
  const missing = shown.filter(field => pickOf(field) === null);
  const row = side => `Row ${rowNumber(session.list.source, pair[side])}`;
  const combineThem = () => {
    if (missing.length) { app.set({ unpicked: true }, `pick-${missing[0].column}-a`); return; }
    answer(combine(session, pair, fields.map(field => pickedValue(field.a, field.b, pickOf(field)))));
  };
  const option = (field, side, content) => h('label', { class: 'pick' },
    h('input', { type: 'radio', name: `pick-${field.column}`, key: `pick-${field.column}-${side}`, checked: pickOf(field) === side, 'aria-label': `${field.name}: ${side === 'both' ? 'use both' : field[side] || 'empty'}`, onchange: () => app.set({ picks: { ...view.picks, [field.column]: side } }) }),
    h('span', { class: 'data' }, content));
  const line = field => {
    if (field.same) return h('div', { class: 'compare-row' }, h('span', { class: 'field' }, field.name), h('span', { class: 'data shared' }, pickedValue(field.a, field.b, field.pick)));
    const [left, right] = markDifferences(field.a, field.b);
    const needed = view.unpicked && pickOf(field) === null;
    return h('div', { class: `compare-row${needed ? ' needed' : ''}`, role: 'radiogroup', 'aria-label': `${field.name} to keep` },
      h('span', { class: 'field' }, field.name, needed && h('strong', {}, ' Pick one')),
      option(field, 'a', field.a ? spell(left) : h('i', {}, 'empty')), option(field, 'b', field.b ? spell(right) : h('i', {}, 'empty')),
      field.pick === 'both' && h('div', { class: 'keep-both' }, option(field, 'both', 'Use both')));
  };
  return [
    heading('Is this the same person?'),
    shown.some(field => !field.same) && h('p', {}, 'If so, pick what to keep.'),
    h('div', { class: 'compare' }, h('div', { class: 'compare-row rows' }, h('span', { class: 'field' }), h('strong', {}, row('a')), h('strong', {}, row('b'))), shown.map(line)),
    both.length > 0 && h('p', { class: 'both' }, 'The same in both: ', h('span', { class: 'data' }, both.map(field => pickedValue(field.a, field.b, field.pick)).join(', '))),
    view.unpicked && missing.length > 0 && h('p', { class: 'trouble', role: 'alert' }, `First, pick which ${missing[0].name} to keep.`),
    h('div', { class: 'buttons' }, button('Yes, combine them', combineThem, { kind: 'primary', key: 'combine' }), button('No, keep both', () => answer(leaveAsTyped(session.list, [pair])), { key: 'keep-both' }))
  ];
}

// ---------- One value ----------

function cellCard(app, question, answer) {
  const { list, result } = app.session;
  const { column, value, problem, cells } = question;
  const name = list.source.columns[column];
  const save = typed => {
    if (typed === value) return answer(leaveAsTyped(list, [question]));
    const settled = settle(typed, result.rules[column]);
    const patch = withEdits(list, result, cells.map(place => ({ ...place, value: settled.value })));
    // Someone has looked at it now, so whatever they typed is the answer.
    if (settled.question) cells.forEach(place => patch.accepted.add(`${place.row}:${place.column}`));
    return answer(patch);
  };
  const about = result.all[cells[0].row].cells.map((cell, index) => [list.source.columns[index], cell, index]).filter(([, cell, index]) => cell.trim() && index !== column).slice(0, 3);
  const input = h(value.includes('\n') ? 'textarea' : 'input', { key: 'answer', id: 'answer', autocomplete: 'off', spellcheck: 'false', value: problem.choices[0] ?? value });
  const shown = input.value;
  return [
    heading(problem.text),
    h('p', { class: 'typed' }, 'Your list says ', h('b', { class: 'data' }, value)),
    cells.length === 1 ? h('dl', { class: 'about' }, h('div', {}, h('dt', {}, 'Row'), h('dd', {}, rowNumber(list.source, cells[0].row).toLocaleString())), about.map(([label, cell]) => h('div', {}, h('dt', {}, label), h('dd', {}, cell))))
      : h('p', {}, `It’s in ${cells.length.toLocaleString()} rows. Your answer changes all of them.`),
    problem.choices.length > 1
      ? h('div', { class: 'buttons' }, problem.choices.map((choice, index) => button(inWords(choice), () => save(choice), { key: `choice-${index}` })), leave(app, [question], answer))
      : h('form', { onsubmit: event => { event.preventDefault(); save(input.value === shown && !problem.choices.length ? value : input.value); } },
        h('label', { for: 'answer' }, problem.choices.length ? `${name}, with our best guess` : name), input,
        h('div', { class: 'buttons' }, h('button', { type: 'submit', class: 'button primary', 'data-key': 'save' }, 'Save'), leave(app, [question], answer)))
  ];
}
