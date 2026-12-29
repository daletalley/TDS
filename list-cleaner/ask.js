/** Step 2, continued: one question at a time. Every answer is a change to the list, so it can be taken back. */
import { h, button } from '../app-kit/ui.js';
import { longDate, markDifferences, pickedValue, rowNumber, settle } from './engine.js';
import { EMAIL, emailTypos } from './patterns.js';
import { combine, compareRows, leaveAsTyped } from './questions.js';
import { withEdits } from './session.js';
import { FALL, MOVE, appear, glide, leave, play, roll, stretch, tally } from './motion.js';

/** Long enough to recognize a value. A cell can hold a whole letter, and the question would be pages long. */
const SHOWN = 140;
const clip = text => (text.length > SHOWN ? `${text.slice(0, SHOWN - 1).trimEnd()}…` : text);
/** Marks what differs, up to the same length. */
function spell(runs) {
  let room = SHOWN;
  const parts = [];
  for (const { text, same } of runs) {
    if (room <= 0) break;
    const part = text.length > room ? `${text.slice(0, room - 1).trimEnd()}…` : text;
    room -= text.length;
    parts.push(same ? part : h('mark', {}, part));
  }
  return parts;
}
const inWords = value => (/^\d{4}-\d\d-\d\d$/.test(value) ? longDate(value) : value);

/** How the last card goes, depending on the answer. Its two rows fold into one, move apart, or keep what was typed. */
const EXITS = {
  combine(card) {
    card.querySelectorAll('.pick').forEach(option => {
      const { offsetLeft, offsetWidth, offsetParent } = option;
      const toMiddle = (offsetParent.offsetWidth - offsetWidth) / 2 - offsetLeft;
      play(option, { transform: `translateX(${toMiddle / 3}px)`, opacity: option.querySelector(':checked') ? 1 : 0 }, { duration: 220, fill: 'both' });
    });
  },
  apart(card) {
    card.querySelectorAll('.compare-row').forEach(row => [...row.children].slice(1).forEach((option, side) => play(option, { transform: `translateX(${side ? 18 : -18}px)` }, { duration: 260, fill: 'both' })));
  },
  save(card) {
    card.querySelectorAll('input, textarea').forEach(box => play(box, { backgroundColor: '#c3f5ad' }, { duration: 120, fill: 'both' }));
  }
};

export function askScreen(app) {
  const { session, view } = app;
  const place = h('span', { class: 'place', role: 'status' });
  const head = app.stepHead(2, place);
  const deck = h('div', { class: 'deck' });
  const aside = h('p', { class: 'aside' }, button('Skip the questions', () => app.answer({ skipped: new Set([...session.list.skipped, ...app.open().map(item => item.id)]) }), { kind: 'text', key: 'skip-questions' }));
  let shown = null;
  let card = null;

  function drawPlace(question) {
    const now = [view.answered + 1, view.answered + app.countQuestions()];
    const like = app.questions().filter(({ group }) => group === question.group).length;
    const numbers = now.map(tally);
    place.replaceChildren('Question ', numbers[0], ' of ', numbers[1], session.list.opened.has(question.group) ? `, ${like.toLocaleString()} left like this` : '');
    // The step's own mark on the track fills as the questions are answered.
    head.style.setProperty('--done', (now[0] - 1) / Math.max(1, now[1]));
    if (shown) numbers.forEach((number, index) => roll(number, shown[index]));
    shown = now;
  }
  /** `turn` says which way the questions are going, and how the last one was answered. */
  function update({ direction = 1, how = '' } = {}) {
    const question = app.questions()[0];
    const old = card;
    const draw = { pair: pairCard, order: orderCard, group: groupCard, cell: cellCard }[question.kind];
    drawPlace(question);
    card = h('section', { class: 'card question', 'aria-label': 'Question' }, draw(app, question, app.answer));
    if (!old) { deck.append(card); return; }
    // Answered again before the last card was gone: skip to the new one, so cards never pile up.
    if (deck.children.length > 1) {
      aside.getAnimations().forEach(animation => animation.cancel());
      deck.replaceChildren(card);
      play(card, { opacity: [.4, 1], transform: [`translateX(${24 * direction}px)`, 'none'] }, { duration: 220 });
      return;
    }
    glide([aside], () => {
      EXITS[how]?.(old);
      leave(old, { transform: `translateX(${-36 * direction}px)` }, { duration: 120, easing: FALL, delay: EXITS[how] ? 110 : 0 });
      deck.prepend(card);
    });
    play(card, { opacity: [0, 1], transform: [`translateX(${52 * direction}px)`, 'none'] }, { duration: 360, delay: EXITS[how] ? 190 : 80 });
  }
  return { root: h('div', { class: 'page ask-page' }, head, deck, aside), update };
}

const leaveIt = (app, items, answer, label = 'Leave it as it is') => button(label, () => answer(leaveAsTyped(app.session.list, items)), { key: 'leave' });
const heading = text => h('h1', { tabindex: -1 }, text);

function groupCard({ session }, { group, items }, answer) {
  const pairs = items[0].kind === 'pair';
  return [
    heading(pairs ? `${items.length.toLocaleString()} pairs of rows might be the same person` : `${items.length.toLocaleString()} ${items[0].problem.many}`),
    h('p', { class: 'for-example' }, 'For example:'),
    h('ul', { class: 'examples' }, items.slice(0, 3).map(item => h('li', {}, pairs ? compareRows(session, item).filter(field => !field.same).slice(0, 1).map(field => `${clip(field.a) || '(empty)'} / ${clip(field.b) || '(empty)'}`) : clip(item.value)))),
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
    h('div', { class: 'buttons choices' },
      button(problem.readings?.month ?? 'Month first', choose('month'), { kind: 'choice', key: 'month-first' }), button(problem.readings?.day ?? 'Day first', choose('day'), { kind: 'choice', key: 'day-first' })),
    h('div', { class: 'buttons' }, leaveIt(app, [question], answer, 'Leave them as they are'))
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
  const row = side => `Row ${rowNumber(session.list.source, pair[side])}`;
  const trouble = h('p', { class: 'trouble', role: 'alert' });
  const buttons = h('div', { class: 'buttons' }, button('Yes, combine them', combineThem, { kind: 'primary', key: 'combine' }), button('No, keep both', () => answer(leaveAsTyped(session.list, [pair]), 'apart'), { key: 'keep-both' }));
  const lines = new Map(shown.map(field => [field, line(field)]));
  const compare = h('div', { class: 'compare' }, h('div', { class: 'compare-row rows' }, h('span', { class: 'field' }), h('strong', {}, row('a')), h('strong', {}, row('b'))), [...lines.values()]);

  /** Point out what still needs a pick, and stop as soon as it has one. Returns the first. */
  function checkPicks() {
    const missing = shown.filter(field => pickOf(field) === null);
    const card = buttons.parentElement;
    const moving = [...compare.children, ...[...card.children].slice([...card.children].indexOf(compare) + 1), ...document.querySelectorAll('.aside')];
    glide(moving, () => stretch(card, ['::before'], () => {
      for (const [field, element] of lines) {
        element.classList.toggle('needed', missing.includes(field));
        element.querySelector('.pick-one')?.toggleAttribute('hidden', !missing.includes(field));
      }
      if (!missing.length) { trouble.remove(); return; }
      trouble.textContent = `First, pick which ${missing[0].name} to keep.`;
      // Said inside the line that needs the pick, right above its two choices, not down by the buttons.
      const label = lines.get(missing[0]).querySelector('.field');
      if (label.nextElementSibling !== trouble) { label.after(trouble); appear(trouble); }
    }));
    return missing[0];
  }
  function combineThem() {
    view.unpicked = true;
    const missing = checkPicks();
    if (!missing) { answer(combine(session, pair, fields.map(field => pickedValue(field.a, field.b, pickOf(field)))), 'combine'); return; }
    const needed = lines.get(missing);
    play(needed, { transform: ['none', 'translateX(-5px)', 'translateX(4px)', 'translateX(-2px)', 'none'] }, { easing: MOVE });
    needed.querySelector('input').focus();
  }
  function option(field, side, content) {
    return h('label', { class: 'pick' },
      h('input', { type: 'radio', name: `pick-${field.column}`, key: `pick-${field.column}-${side}`, checked: pickOf(field) === side, 'aria-label': `${field.name}: ${side === 'both' ? 'use both' : clip(field[side]) || 'empty'}`, onchange: event => { view.picks[field.column] = side; if (view.unpicked) checkPicks(); else event.currentTarget.closest('.compare-row')?.querySelector('.pick-one')?.setAttribute('hidden', ''); } }),
      h('span', { class: side === 'both' ? 'both-words' : 'data' }, side !== 'both' && h('span', { class: 'side-row' }, row(side)), content));
  }
  function line(field) {
    if (field.same) return h('div', { class: 'compare-row' }, h('span', { class: 'field' }, field.name), h('span', { class: 'data shared' }, clip(pickedValue(field.a, field.b, field.pick))));
    const [left, right] = markDifferences(field.a, field.b);
    return h('div', { class: 'compare-row', role: 'radiogroup', 'aria-label': `${field.name} to keep` },
      h('span', { class: 'field' }, field.name, h('strong', { class: 'pick-one', hidden: pickOf(field) !== null }, ' Pick one')),
      option(field, 'a', field.a ? spell(left) : h('i', {}, 'empty')), option(field, 'b', field.b ? spell(right) : h('i', {}, 'empty')),
      field.pick === 'both' && h('div', { class: 'keep-both' }, option(field, 'both', 'Use both')));
  }
  return [
    heading('Is this the same person?'),
    shown.some(field => !field.same) && h('p', {}, shown.some(field => !field.same && pickOf(field) === null) ? 'If so, tap the one to keep on each line marked “Pick one”, then choose Yes.' : 'If so, the checked ones are kept. Tap to change.'),
    compare,
    both.length > 0 && h('p', { class: 'both' }, 'The same in both: ', h('span', { class: 'data' }, both.map(field => clip(pickedValue(field.a, field.b, field.pick))).join(', '))),
    buttons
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
    return answer(patch, 'save');
  };
  const about = result.all[cells[0].row].cells.map((cell, index) => [list.source.columns[index], cell, index]).filter(([, cell, index]) => cell.trim() && index !== column).slice(0, 3);
  // The right keyboard on a phone: @ and . for an email, the number pad for a phone, and no capital letter slipped in at the start.
  const kind = result.rules[column]?.type;
  const keys = kind === 'email' ? { inputmode: 'email', autocapitalize: 'off', autocorrect: 'off' } : kind === 'phone' ? { inputmode: 'tel', autocorrect: 'off' } : {};
  const input = h(value.includes('\n') ? 'textarea' : 'input', { key: 'answer', id: 'answer', autocomplete: 'off', spellcheck: 'false', ...keys, value: problem.choices[0] ?? value });
  const shown = input.value;
  const same = h('p', { class: 'same-note', id: 'same-note', role: 'status' });
  input.setAttribute('aria-describedby', 'same-note');
  // One confident guess is offered as a one-tap answer, already in the box. Editing the box turns the button back into Save.
  const guess = problem.choices.length === 1 ? problem.choices[0] : null;
  const useWords = guess === null ? '' : `Use ${clip(inWords(guess))}`;
  const submit = h('button', { type: 'submit', class: `button primary${guess === null ? '' : ' use-guess'}`, 'data-key': 'save' }, guess !== null && input.value === guess ? useWords : 'Save');
  input.addEventListener('input', () => {
    if (same.textContent) { same.textContent = ''; input.removeAttribute('aria-invalid'); }
    if (guess !== null) submit.textContent = input.value === guess ? useWords : 'Save';
  });
  return [
    heading(problem.text),
    h('p', { class: 'typed' }, 'Your list says ', h('b', { class: 'data' }, clip(value))),
    whyWrong(kind, value) && h('p', { class: 'why-wrong' }, whyWrong(kind, value)),
    problem.choices.length > 1
      ? [h('div', { class: 'buttons choices' }, problem.choices.map((choice, index) => button(inWords(choice), () => save(choice), { kind: 'choice', key: `choice-${index}` }))), h('div', { class: 'buttons' }, leaveIt(app, [question], answer))]
      : h('form', { onsubmit: event => {
        event.preventDefault();
        // Saving it unchanged would look like a fix while the same value goes into the download.
        if (!problem.choices.length && input.value.trim() === value.trim()) {
          same.textContent = 'That’s still what your list says. Change it, or choose “Leave it as it is”.';
          input.setAttribute('aria-invalid', 'true');
          // Keep the question in sight above the note, not scrolled away.
          input.focus({ preventScroll: true });
          same.scrollIntoView({ block: 'nearest' });
          return;
        }
        // An email or a phone number is checked the same way again, so a slip doesn't go into the list as an answer.
        const still = stillWrong(kind, input.value, result.rules[column]);
        if (still) {
          same.textContent = still;
          input.setAttribute('aria-invalid', 'true');
          input.focus({ preventScroll: true });
          same.scrollIntoView({ block: 'nearest' });
          return;
        }
        save(input.value === shown && !problem.choices.length ? value : input.value);
      } },
        h('label', { for: 'answer' }, guess !== null ? `${name}, with our best guess. Change it if it’s not right.` : name), input, same,
        h('div', { class: 'buttons' }, submit, leaveIt(app, [question], answer))),
    cells.length === 1 ? h('dl', { class: 'about' }, h('div', {}, h('dt', {}, 'Row'), h('dd', {}, rowNumber(list.source, cells[0].row).toLocaleString())), about.map(([label, cell]) => h('div', {}, h('dt', {}, label), h('dd', {}, clip(cell)))))
      : h('p', {}, `It’s in ${cells.length.toLocaleString()} rows. Your answer changes all of them.`)
  ];
}

/** Why a typed email or phone number still can't be used, or nothing when it can. An empty answer is allowed: it clears the cell. */
function stillWrong(kind, typed, rule) {
  const text = typed.trim();
  if (!text || (kind !== 'email' && kind !== 'phone')) return '';
  if (kind === 'email') return EMAIL.test(text) ? '' : `That still doesn’t look like an email. ${whyWrong(kind, text) || 'It needs an @ and an ending like .com.'}`;
  return settle(text, rule).question ? `That still doesn’t look like a phone number. ${whyWrong(kind, text) || 'US numbers have 10 digits, like (913) 555-0142.'}` : '';
}

/** In plain words, what is off about an email or a phone number, so the fix is obvious. */
function whyWrong(kind, value) {
  const text = value.trim();
  if (kind === 'email') {
    // Say what is actually wrong: a comma where the dot goes is not a missing ending.
    const { why } = emailTypos(text);
    if (why.length) return why.join(' ');
    if (!/@[^@]+\.[a-z]{2,}$/i.test(text)) return 'It’s missing the ending, like .com or .net.';
    return '';
  }
  if (kind === 'phone') {
    const count = text.replace(/\D/g, '').length;
    if (count === 7) return 'Add the 3-digit area code in front, like (913).';
    if (count < 10) return `It has ${count} digits. US numbers have 10.`;
    if (count > 11) return `It has ${count} digits. US numbers have 10.`;
  }
  return '';
}
