/* TDS List Cleaner's rules, without a browser: node --test tests/apps/list-cleaner-domain.mjs */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as tidy from '../../list-cleaner/engine.js';
import { createSession, withEdits, withMerge } from '../../list-cleaner/session.js';
import { combine, compareRows, countQuestions, findOpen, findQuestions, leaveAsTyped } from '../../list-cleaner/questions.js';
import { typedRows, writeWorkbook } from '../../list-cleaner/workbook.js';
import { showStored } from '../../list-cleaner/formats.js';
import { countFixes, describeDecisions, describeFixes, describeGuarded } from '../../list-cleaner/summary.js';
import { demoText } from '../../list-cleaner/demo.js';
import { askEmail, emailTypos } from '../../list-cleaner/patterns.js';
import browserTests from './list-cleaner.cjs';

const { longList } = browserTests;

const clean = (text, edits, options) => { const source = tidy.readTable(text); return { source, ...tidy.cleanTable(source, tidy.allFixes(), edits, options) }; };
const pairsOf = text => { const result = clean(text); return tidy.findLookalikes(result.rows, result.types); };

test('cleans the sample, and leaves the source alone', () => {
  const source = tidy.readTable(demoText);
  const copy = structuredClone(source);
  const result = tidy.cleanTable(source, tidy.allFixes());
  assert.deepEqual(source, copy);
  assert.deepEqual(result.types, ['name', 'email', 'phone', 'city', 'state', 'date', 'text']);
  assert.deepEqual([...new Set(result.rows.map(row => row.cells[4]))].sort(), ['KS', 'MO'], 'Every state reads the same way');
  assert.deepEqual(result.rows[0].cells.slice(0, 6), ['Maria Delgado', 'maria.delgado@example.com', '(913) 555-0142', 'Overland Park', 'KS', '3/9/2026']);
  assert.deepEqual([source.rows.length, result.rows.length, result.removed.length, result.problems], [48, 44, 4, 2]);
});
test('samples never use a real phone number or email', () => {
  for (const text of [demoText, longList(400)]) for (const [, email, phone] of tidy.readTable(text).rows) {
    assert.match(email, /@[^,]*example(\.com)?$/i);
    if (phone) assert.match(phone.replace(/\D/g, ''), /55501\d\d$/);
  }
});
test('fixes can be turned off, and edits win', () => {
  const source = tidy.readTable(demoText);
  const none = tidy.cleanTable(source, {});
  assert.deepEqual(none.rows.map(row => row.cells), source.rows);
  assert.equal(none.changes, 0);
  assert.equal(tidy.cleanTable(source, tidy.allFixes(), new Map([['3:1', 'jordan@example.com']])).problems, 1);
});
test('names keep their shape', () => {
  const { rows } = clean("Name\nTHEO MCALLISTER\nGRACE O'CONNELL\nhenry ford iii\nDeShawn McDonald\nmary-jane st. clair");
  assert.deepEqual(rows.map(row => row.cells[0]), ['Theo McAllister', "Grace O'Connell", 'Henry Ford III', 'DeShawn McDonald', 'Mary-Jane St. Clair']);
});
test('a repeat that was edited is no longer a repeat', () => {
  const text = 'Name,Email,Note\nAnn Lee,a@b.com,table 4\nAnn Lee,a@b.com,table 4\nBo,b@b.com,x';
  assert.equal(clean(text).rows.length, 2);
  assert.equal(clean(text, new Map([['1:2', 'table 9']])).rows.length, 3);
  assert.equal(clean(text, undefined, { kept: new Set([1]) }).rows.length, 3, 'Keep this row');
});
test('correcting a row corrects its removed copies too', () => {
  const list = { edits: new Map(), accepted: new Set() };
  const before = clean('Name,Email\nAnn Bee,ann@x.com\nAnn Bee,ann@x.com');
  const result = tidy.cleanTable(before.source, tidy.allFixes(), withEdits(list, before, [{ row: 0, column: 0, value: 'Anna Bee' }]).edits);
  assert.deepEqual([result.rows.length, result.changes], [1, 2]);
});
test('merging takes the exact copies along', () => {
  const list = { edits: new Map(), accepted: new Set(), merged: new Map() };
  const before = clean('Name,Email\nAnn Bee,ann@x.com\nAnne Bee,ann@x.com\nAnne Bee,ann@x.com\nAnn Bee,ann@x.com');
  const { edits, merged } = withMerge(list, before, 1, 0, [{ row: 0, column: 0, value: 'Annie Bee' }]);
  const { rows } = tidy.cleanTable(before.source, tidy.allFixes(), edits, { merged });
  assert.deepEqual(rows.map(row => row.cells[0]), ['Annie Bee']);
});

test('possible duplicates are found and explained', () => {
  const [pair] = pairsOf('Name,Email,Phone\nStephen Marsh,s@x.com,9135550100\nSteven Marsh,s@x.com,9135550100\nAnn Bee,a@x.com,9135550111');
  assert.deepEqual([pair.a, pair.b], [0, 1]);
  assert.deepEqual(pair.reasons, ['Same email', 'Same phone number', 'Names differ by two letters']);
  assert.match(pairsOf('Name,Email,Phone\nLuis Vega,l@x.com,9135550109\nLuis Vega,l@x.com,9135550190')[0].reasons.join(), /two digits swapped/);
});
test('different people are not suggested', () => {
  assert.equal(pairsOf('Name,Email,Phone\nJohn Smith,js1@x.com,9135550100\nJohn Smith,js2@x.com,8165550177').length, 0, 'same name only');
  assert.equal(pairsOf('Name,Email,Phone\nAnn Bee,ann@x.com,9135550100\nCarl Voss,carl@y.com,9135550100').length, 0, 'a shared phone with different names');
  const pair = pairsOf('Name,Email,Phone\nAnn Bee,ann@x.com,9135550100\nAnne Bee,ann@x.com,9135550100')[0];
  assert.equal(tidy.findLookalikes([], ['name']).length, 0);
  assert(pair);
});
test('merge suggestions prefer the better value', () => {
  const pick = (a, b, type) => tidy.suggestValue(a, b, { type });
  assert.deepEqual(pick('', 'x', 'text'), { pick: 'b' });
  assert.equal(pick('a@b', 'a@b.com', 'email').pick, 'b');
  assert.equal(pick('2026-01-02', '2026-04-20', 'date').pick, 'b');
  assert.equal(pick('JON BAKER', 'Jon Baker', 'name').pick, 'b', 'only the capitals differ');
  assert.equal(pick('Stephen Marsh', 'Steven Marsh', 'name').pick, null, 'no guess');
  assert.equal(pick('Gate code', 'Dog outside', 'text').pick, 'both');
  assert.equal(tidy.pickedValue('Gate code', 'Dog outside', 'both'), 'Gate code; Dog outside');
});
test('differing characters are marked, and nothing is lost', () => {
  const [left, right] = tidy.markDifferences('Jon Baker', 'John Baker');
  assert.deepEqual(right.filter(run => !run.same).map(run => run.text), ['h']);
  assert.equal(left.map(run => run.text).join(''), 'Jon Baker');
  assert.equal(right.map(run => run.text).join(''), 'John Baker');
  assert.equal(tidy.distance('abcd', 'abdc'), 1, 'a swap counts once');
});

test('reads every format it writes', () => {
  const source = { columns: ['Name', 'Note'], rows: [['Ann', 'a | b'], ['Bo', 'x, "y"']] };
  const { rows } = tidy.cleanTable(source, {});
  const columns = [{ index: 0, name: 'Name' }, { index: 1, name: 'Note' }];
  for (const format of Object.keys(tidy.FORMATS)) assert.deepEqual(tidy.readTable(tidy.writeTable(rows, columns)), source, format);
});
test('spreadsheet pastes: missing header, empty first cell, quoted line break', () => {
  assert.deepEqual(tidy.readTable('Ann\tann@x.com\t913-555-0100\nBo\tbo@x.com\t816-555-0100'), { columns: ['Column 1', 'Email', 'Phone'], rows: [['Ann', 'ann@x.com', '913-555-0100'], ['Bo', 'bo@x.com', '816-555-0100']] });
  assert.deepEqual(tidy.readTable('\tName\n1\tAnn').columns, ['Column 1', 'Name']);
  assert.deepEqual(tidy.readTable('Name\tNote\nAnn\t"two\nlines"').rows, [['Ann', 'two\nlines']]);
  assert.throws(() => tidy.readTable('Name,Email'), /at least one row/);
});
test('files from Excel: older encodings are read, workbooks are explained', () => {
  assert.equal(tidy.decodeFile(new TextEncoder().encode('Renée').buffer), 'Renée');
  assert.equal(tidy.decodeFile(Uint8Array.from([0x52, 0x65, 0x6e, 0xe9, 0x65]).buffer), 'Renée');
  assert.equal(tidy.decodeFile(Uint8Array.from([0xff, 0xfe, 0x41, 0, 0x42, 0]).buffer), 'AB');
  assert.throws(() => tidy.decodeFile(Uint8Array.from([0xd0, 0xcf, 0x11, 0xe0]).buffer), /older type/);
});
test('formulas are made safe however they hide, in a CSV', () => {
  const attacks = ['=1+1', '@SUM(A1)', '+cmd|x', '-cmd|x', ' =1+1', ' =1+1', '​@x', '＝1+1', ' ＋x'];
  const source = { columns: ['=Head', 'Note'], rows: attacks.map(value => ['x', value]) };
  const result = tidy.cleanTable(source, {});
  const columns = [{ index: 0, name: '=Head' }, { index: 1, name: 'Note' }];
  const lines = tidy.writeTable(result.rows, columns).split('\r\n');
  assert(lines[0].startsWith("'=Head"));
  lines.slice(1).forEach((line, index) => assert(line.slice(2).startsWith("'"), attacks[index]));
  for (const plain of ['-5', '+1 913 555 0100', ' -5', 'a=b']) assert.equal(tidy.safeCell(plain), plain);
});
test('the change list covers fixes, changes by hand, combined rows and removed ones', () => {
  const session = opened('Name,Phone,Email\n ANN BEE,9135550100,a@x.com\nCy Dee,(913) 555-0111,c@x.com\nCy Dee,(913) 555-0111,c@x.com\nANNE BEE,(913) 555-0100,a@x.com');
  session.change(combine(session, session.pairs[0], ['Anne Bee', '(913) 555-0100', 'a@x.com']));
  session.change(withEdits(session.list, session.result, [{ row: 1, column: 0, value: 'Cyd Dee' }]));
  assert.deepEqual(tidy.changeLog(session).rows, [
    ['2', 'Name', 'Combined with row 5', ' ANN BEE', 'Anne Bee'],
    ['2', 'Phone', 'Phones', '9135550100', '(913) 555-0100'],
    ['3', 'Name', 'Changed by you', 'Cy Dee', 'Cyd Dee'],
    ['4', '', 'Exact copy of row 3, so it was removed', 'Cy Dee, (913) 555-0111, c@x.com', ''],
    ['5', '', 'Combined into row 2', 'ANNE BEE, (913) 555-0100, a@x.com', '']
  ]);
});
test('10,000 rows stay quick', () => {
  const start = performance.now();
  const { rows, source, types } = clean(longList());
  const pairs = tidy.findLookalikes(rows, types);
  const time = performance.now() - start;
  assert.equal(source.rows.length, 10000);
  assert(pairs.length > 50);
  assert(time < 2500, `took ${Math.round(time)} ms`);
});

// ---------- Only certain fixes ----------

const cellsOf = (text, choices) => { const source = tidy.readList(text, choices); const result = tidy.cleanTable(source, tidy.allFixes()); return { source, ...result, cells: result.rows.map(row => row.cells), asks: result.rows.flatMap(row => row.problems.filter(Boolean).map(problem => problem.text)) }; };
/** Every value stays as typed, and nothing is questioned unless `asked` says so. */
function untouched(text, asked = 0) {
  const { source, cells, asks } = cellsOf(text);
  assert.deepEqual(cells, source.rows);
  assert.equal(asks.length, asked, asks.join());
}

test('IDs and quantities are not phone numbers', () => {
  untouched('customer_id,Name,Member Number\n4100293847,Ann Lee,2000000001\n4100293848,Bo Dee,2000000002');
  untouched('CustomerID,Ref\n4102293847,8165550100\n4102293848,8165550101');
  untouched('Name,Qty\nA,1234567.891\nB,1234567.892');
  assert.equal(cellsOf('Name,Reach me\nAnn,816-555-0100\nBo,816.555.0101').cells[0][1], '(816) 555-0100', 'punctuated numbers are still found');
  assert.equal(cellsOf('Name,cell_phone\nAnn,8165550100').cells[0][1], '(816) 555-0100');
});
test('complete numbers from other countries are left alone, without asking', () => {
  untouched('Name,Phone\nLars,+45 12 34 56 78\nBruce,0412 345 678\nMarie,01 23 45 67 89\nOna,+44 20 7946 0958\nMei,+65 6123 4567');
  untouched('Name,Phone\nAnn,116 555 0100\nBo,816 155 0100\nCy,+45 12', 3);
  assert.equal(cellsOf('Name,Phone\nAnn,+1 816 555 0100').cells[0][1], '(816) 555-0100');
});
test('slashes and extensions are part of a good phone number', () => {
  const { cells, asks } = cellsOf('Name,Phone\nAnn,816/555-0100\nBo,816-555-0100 x12\nCy,(816) 555-0100 ext. 7\nDi,8165550100 #4');
  assert.deepEqual(cells.map(row => row[1]), ['(816) 555-0100', '(816) 555-0100 ext. 12', '(816) 555-0100 ext. 7', '(816) 555-0100 ext. 4']);
  assert.deepEqual(asks, []);
});
test('dates follow the style the list already uses', () => {
  const dates = text => cellsOf(`Name,Date\n${text.map(value => `A,"${value}"`).join('\n')}`).cells.map(row => row[1]);
  assert.deepEqual(dates(['3/9/2026', '2026-02-28', 'Mar 2, 2026', '12/25/2026', '1/30/26']), ['3/9/2026', '2/28/2026', '3/2/2026', '12/25/2026', '1/30/2026']);
  assert.deepEqual(dates(['2026-03-09', '2026-02-28', '12/25/2026']), ['2026-03-09', '2026-02-28', '2026-12-25']);
  assert.deepEqual(dates(['25.12.2026', '03.04.2026', '2026-02-28']), ['25.12.2026', '03.04.2026', '28.02.2026']);
  assert.deepEqual(dates(['March 2, 2026', 'March 9, 2026', '12/25/2026']), ['March 2, 2026', 'March 9, 2026', 'December 25, 2026']);
});
test('the order of a date comes from the column, never from a guess', () => {
  assert.deepEqual(cellsOf('Name,Date\nAnn,03/04/2026\nBo,05/06/2026\nCy,25/12/2026').cells.map(row => row[1]), ['03/04/2026', '05/06/2026', '25/12/2026']);
  assert.deepEqual(cellsOf('Name,Date\nAnn,03/04/2026\nCy,12/25/2026').cells.map(row => row[1]), ['03/04/2026', '12/25/2026']);
  untouched('Name,Date\nAnn,03/04/2026\nBo,2026-02-28\nCy,"Mar 2, 2026"\nDi,5/6/2026', 2);
  untouched('Name,Date\nAnn,03/04/2026\nBo,25/12/2026\nCy,12/25/2026', 3);
  untouched('Name,Date\nAnn,03/04/2026\nBo,05/06/2026', 2);
  assert.deepEqual(cellsOf('Name,Date\nBo,25/12/2026\nCy,12/25/2026').cells.map(row => row[1]), ['12/25/2026', '12/25/2026'], 'nothing here reads two ways');
  const source = tidy.readList('Name,Date\nAnn,03/04/2026\nBo,2026-02-28\nCy,05/06/2026');
  const rules = tidy.columnRules(source).map(rule => (rule.type === 'date' ? { ...rule, order: 'day', why: 'chosen' } : rule));
  assert.equal(tidy.cleanTable(source, tidy.allFixes(), new Map(), { rules }).rows[1].cells[1], '28/02/2026');
});
test('a birthday is never in the future, and an unclear year is asked about', () => {
  const read = (header, value) => tidy.settle(value, { ...tidy.ruleFor(header, [value, '11/30/1990'], { type: 'date', today: '2026-12-15' }) });
  assert.equal(read('Birthday', '5/12/58').value, '5/12/1958');
  assert.equal(read('date_of_birth', '11/30/47').value, '11/30/1947');
  assert.match(read('DOB', '5/12/20').question.text, /1920 or 2020/);
  assert.match(read('DOB', '5/12/2031').question.text, /future/);
  assert.match(read('Last visit', '5/12/58').question.text, /1958 or 2058/);
  assert.equal(read('Last visit', '5/12/26').value, '5/12/2026');
});
test('particles follow the rest of the list, and odd capitals are only marked', () => {
  const names = text => cellsOf(`Name\n${text}`).cells.map(row => row[0]);
  assert.deepEqual(names('Jan van der Meer\nANNA VAN DER BERG\nROSA DE LA CRUZ'), ['Jan van der Meer', 'Anna van der Berg', 'ROSA DE LA CRUZ']);
  const session = opened('Name\nPat McDONALD\nROSA DE LA CRUZ\nDeShawn McDonald');
  assert.deepEqual(session.result.rows.map(row => row.problems.filter(Boolean).length), [1, 1, 0]);
  assert.equal(questionsOf(session).length, 0, 'marked, not asked');
});
test('initials and abbreviations keep their capitals', () => {
  const { cells, asks } = cellsOf('Customer Name,City\nACME HVAC LLC,NYC\nIBM,WASHINGTON DC\nJOHN SMITH MD,LA\nDJ,ST. LOUIS\nmacdonald,OFALLON');
  assert.deepEqual(cells, [['Acme HVAC LLC', 'NYC'], ['IBM', 'Washington DC'], ['John Smith MD', 'LA'], ['DJ', 'St. Louis'], ['macdonald', 'OFALLON']]);
  assert.equal(asks.length, 3);
  untouched('Account Name,Plan Name\nKPMG LLP,VIP\nIBM,PRO');
  untouched('Product Name,File name\nUSB HUB,README');
});
test('states become two letters, and unknown ones are asked about', () => {
  const { cells, asks } = cellsOf('Name,State\nAnn,Kansas\nBo,mo\nCy,KS\nDi,Kanzas');
  assert.deepEqual(cells.map(row => row[1]), ['KS', 'MO', 'KS', 'Kanzas']);
  assert.deepEqual(asks, ['Which state is this?']);
});
test('only text that could run is guarded, and the person is told', () => {
  for (const plain of ['- call first', '@zoe on insta', '-5.00', '-10', '+3', '+45 12 34 56 78']) assert.equal(tidy.safeCell(plain), plain);
  for (const risky of ['=1+1', '-1+1', '+1-2', '- 1+1', '- call first()', "-cmd|' /C calc'!A0", '@SUM(A1:A9)', '@A1', '- A1', '+A1', '-call', '- HYPERLINK("x")', '@zoe!A1', '\t=1', '\r=1', '- a\n=1+1 (x)', '-2+3+cmd', '＝1', '+44 x']) assert.equal(tidy.safeCell(risky), `'${risky}`, risky);
  const guarded = tidy.guardedValues(cellsOf('Name,Note\nJosé Núñez,- call first\nZoë,=1+1').rows);
  assert.equal(describeGuarded(guarded), "1 cell started with =, so we added a ' to stop Excel treating it as math.");
});
test('files that are not lists are refused', () => {
  const bytes = (...start) => Uint8Array.from([...start, 0, 0, 1, 2]).buffer;
  assert.throws(() => tidy.decodeFile(bytes(0x89, 0x50, 0x4e, 0x47)), /picture/);
  assert.throws(() => tidy.decodeFile(new TextEncoder().encode('%PDF-1.7 x').buffer), /PDF/);
  assert.throws(() => tidy.decodeFile(bytes(65, 66)), /isn’t a list/);
});
test('a quote that never closes does not swallow rows', () => {
  const { source, cells, asks } = cellsOf('Name,Note\nA,"oops\nB,two\nC,three');
  assert.equal(cells.length, 3);
  assert.match(asks[0], /never closes/);
});
test('pipes, title lines and headers are worked out, and can be corrected', () => {
  assert.deepEqual(tidy.readTable('Name|Email\nA|a@b.com\nB|b@b.com').columns, ['Name', 'Email']);
  const titled = 'Customer report,,\nName,Email,Phone\nA,a@b.com,8165550100';
  const { source } = cellsOf(titled);
  assert.deepEqual([source.columns, source.numbers], [['Name', 'Email', 'Phone'], [3]]);
  assert.equal(source.title, 'Customer report');
  assert.equal(tidy.readList(titled, { titles: 0 }).rows.length, 2);
  assert.equal(tidy.readList('Ann,Lee\nBo,Dee', { header: false }).rows.length, 2);
  assert.deepEqual(tidy.readTable('Full name\nSmith, John\nDoe, Jane').rows, [['Smith, John'], ['Doe, Jane']]);
});
test('rows keep the numbers they had in the file', () => {
  const { source } = cellsOf('Name,Email\nAnn,a@b.com\n\n\nBo,bad@x');
  assert.deepEqual(source.rows.map((_, index) => tidy.rowNumber(source, index)), [2, 5]);
});

// ---------- What people see ----------

function opened(text) { const session = createSession(); session.open(text, 'list.csv'); return session; }
const questionsOf = session => findQuestions(findOpen(session), session.list.opened);

test('fixes are described in plain sentences, and stay listed when switched off', () => {
  const session = opened(demoText);
  const texts = describeFixes(session).map(fix => fix.text);
  const total = countFixes(session.result);
  const capitals = texts.find(text => text.endsWith('names and cities had the wrong capitals'));
  assert(capitals);
  session.change({ fixes: { ...session.list.fixes, names: false } });
  const off = describeFixes(session).find(fix => fix.name === 'names');
  assert.deepEqual([off.on, off.text, off.before, off.after], [false, capitals, 'MARIA DELGADO', 'Maria Delgado']);
  assert(session.undo());
  assert.equal(countFixes(session.result), total);
});
test('a column of unclear dates is one question, and the answer settles all of them', () => {
  const session = opened('Name,Visit\nAnn,25/12/2026\nBo,03/04/2026\nCy,12/25/2026');
  const [question, ...rest] = questionsOf(session);
  assert.equal(rest.length, 0);
  assert.match(question.problem.text, /^Is 03\/04\/2026 March 4 or April 3\?$/);
  const before = session.list;
  session.change({ rules: before.rules.map((rule, index) => (index === question.column ? { ...rule, order: 'day', why: 'chosen' } : rule)) });
  assert.deepEqual(session.result.rows.map(row => row.cells[1]), ['25/12/2026', '03/04/2026', '25/12/2026']);
  session.undo();
  session.change(leaveAsTyped(session.list, questionsOf(session)));
  assert.deepEqual([questionsOf(session).length, session.result.rows[1].cells[1]], [0, '03/04/2026']);
});
test('many questions of one kind are asked as one, and the same city only once', () => {
  const lines = Array.from({ length: 30 }, (_, index) => `Person ${index}x,555-01${10 + index},Kanzas`);
  const session = opened(`Note,Phone,State\nA,8165550100,KS\n${lines.join('\n')}\n${'B,9135550122,MO\n'.repeat(40)}`);
  const questions = questionsOf(session);
  assert.deepEqual(questions.map(item => [item.kind, item.items?.length ?? item.cells.length]), [['group', 30], ['cell', 30]]);
  assert.equal(findQuestions(findOpen(session), new Set([questions[0].group])).length, 31);
  session.change(leaveAsTyped(session.list, questions[0].items));
  assert.equal(session.result.problems, 30);
});
test('combining two people keeps what was shown', () => {
  const session = opened(demoText);
  const pair = session.pairs.find(({ a }) => a === 2);
  const fields = compareRows(session, pair);
  assert(fields.filter(field => field.same).length >= 3);
  session.change(combine(session, pair, fields.map(field => tidy.pickedValue(field.a, field.b, field.pick))));
  const row = session.result.rows.find(({ index }) => index === 2);
  assert.deepEqual([row.cells[0], row.cells[5], row.cells[6]], ['Tessa Nguyen', '4/20/2026', 'Asked about fleet pricing; Fleet of six vans']);
  assert.deepEqual(describeDecisions(session, 0), ['You combined 1 row with another one']);
});
test('rows from Excel keep their numbers and go through the same checks', () => {
  const source = tidy.readList({ rows: [{ number: 1, cells: ['Customers', ''] }, { number: 3, cells: ['Name', 'Phone'] }, { number: 7, cells: ['ANN LEE', '8165550100'] }], sheet: { name: 'One', others: 0 } });
  assert.deepEqual([source.title, source.columns, source.numbers], ['Customers', ['Name', 'Phone'], [7]]);
});

test('the question count is the number of screens', () => {
  const session = opened(demoText);
  assert.equal(countQuestions(findOpen(session), session.list.opened), 4);
  assert.deepEqual(questionsOf(session).map(item => item.kind), ['pair', 'pair', 'cell', 'cell']);
  const lines = Array.from({ length: 12 }, (_, index) => `Person ${index}x,555-01${10 + index}`);
  const long = opened(`Note,Phone\nA,8165550100\n${lines.join('\n')}`);
  assert.equal(countQuestions(findOpen(long), new Set()), 1);
  assert.equal(countQuestions(findOpen(long), new Set([questionsOf(long)[0].group])), 1);
});
test('there is something to lose only in a person’s own list that was fixed and not saved', () => {
  const session = createSession();
  session.open(demoText, 'sample', { own: false });
  assert.equal(session.unsaved, false);
  session.open('Name\nAnn Lee', 'a.csv');
  assert.equal(session.unsaved, false, 'nothing was fixed');
  session.open('Name\nANN LEE', 'a.csv');
  assert.equal(session.unsaved, true);
  session.markSaved(session.list);
  assert.equal(session.unsaved, false);
  session.readAgain({ header: false });
  assert(session.undo(), 'reading the first row differently can be undone');
  assert.deepEqual(session.list.source.columns, ['Name']);
});
test('stored numbers read the way Excel shows them', () => {
  const shown = [['1234.5', '"$"#,##0.00', '$1,234.50'], ['-12', '"$"#,##0.00;[Red]("$"#,##0.00)', '($12.00)'], ['1234.5', '_("$"* #,##0.00_)', '$1,234.50'], ['0.256', '0.0%', '25.6%'], ['2139', '00000', '02139'], ['12345678', '000-00-0000', '012-34-5678'], ['8165550100', '[<=9999999]###-####;(###) ###-####', '(816) 555-0100'], ['46090', 'm/d/yyyy', '3/9/2026'], ['46090', '[$-409]d-mmm-yy;@', '9-Mar-26'], ['46090.5', 'm/d/yy h:mm AM/PM', '3/9/26 12:00 PM'], ['41002938471234', 'General', '41002938471234'], ['0.1', 'General', '0.1'], ['99', '[$€-407]#,##0', '€99']];
  for (const [raw, code, text] of shown) assert.equal(showStored(raw, code), text, code);
});
/** A list as the Excel reader hands it over. */
function fromExcel(columns, ...rows) {
  return { sheet: { name: 'One', others: 0 }, rows: [{ number: 1, cells: columns }, ...rows.map((cells, index) => ({ number: index + 2, cells: cells.map(cell => (typeof cell === 'string' ? cell : showStored(cell.raw, cell.code))), stored: new Map(cells.flatMap((cell, column) => (typeof cell === 'string' ? [] : [[column, cell]]))) }))] };
}
test('dates and money from Excel stay as they were, and IDs, ZIPs and phones become text', () => {
  const session = opened(fromExcel(['Name', 'Phone', 'Visit', 'Zip', 'Customer ID', 'Balance', 'Note'],
    ['Ann Lee', { raw: '8165550100', code: '0' }, { raw: '46090', code: 'm/d/yyyy', date: '2026-03-09' }, { raw: '2139', code: '00000' }, { raw: '41002', code: 'General' }, { raw: '1234.5', code: '"$"#,##0.00' }, '=1+1'],
    ['Bo Dee', '', { raw: '46114', code: 'm/d/yyyy', date: '2026-04-02' }, '02140', '00417', { raw: '12', code: 'General' }, '']));
  assert.deepEqual(session.result.counts, { spaces: 0, names: 0, emails: 0, phones: 1, dates: 0, states: 0, duplicates: 0 });
  assert.equal(questionsOf(session).length, 0, 'a real date is never asked about');
  assert.deepEqual(typedRows(session), [
    [{ text: 'Ann Lee' }, { text: '(816) 555-0100' }, { number: '46090', code: 'm/d/yyyy' }, { text: '02139' }, { text: '41002' }, { number: '1234.5', code: '"$"#,##0.00' }, { text: '=1+1' }],
    [{ text: 'Bo Dee' }, { text: '' }, { number: '46114', code: 'm/d/yyyy' }, { text: '02140' }, { text: '00417' }, { number: '12', code: 'General' }, { text: '' }]
  ]);
});
test('a real date that is rewritten to match its column is counted and listed', () => {
  const real = (raw, date, code) => ({ raw, code, date });
  const session = opened(fromExcel(['Name', 'Visit'], ['A', real('46090', '2026-03-09', 'm/d/yyyy')], ['B', real('46091', '2026-03-10', 'm/d/yyyy')], ['C', real('46092', '2026-03-11', 'yyyy-mm-dd')]));
  assert.equal(session.result.counts.dates, 1);
  assert.deepEqual(tidy.changeLog(session).rows, [['4', 'Visit', 'Dates', '2026-03-11', '3/11/2026']]);
  assert.deepEqual(typedRows(session)[2][1], { number: '46092', code: 'm/d/yyyy' });
});
test('a column of plain amounts becomes real numbers that look the same', () => {
  const column = (name, ...values) => typedRows(opened(`Name,${name}\n${values.map((value, index) => `Person ${index}x,"${value}"`).join('\n')}`)).map(row => row[1]);
  const numbers = (name, values, expected) => {
    const cells = column(name, ...values);
    assert.deepEqual(cells.map(cell => [cell.number, cell.code]), expected);
    cells.forEach((cell, index) => assert.equal(showStored(cell.number, cell.code), values[index]));
  };
  numbers('Balance', ['12.50', '7.00', '-3.25'], [['12.50', '0.00'], ['7.00', '0.00'], ['-3.25', '0.00']]);
  numbers('Account balance', ['1,234.50', '12.50', '(8.00)'], [['1234.50', '#,##0.00'], ['12.50', '#,##0.00'], ['-8.00', '#,##0.00;(#,##0.00)']]);
  numbers('Paid', ['$1,234.50', '-$5.00', '$-6.00', '($7.00)', '$20'], [['1234.50', '"$"#,##0.00'], ['-5.00', '"$"#,##0.00'], ['-6.00', '"$"#,##0.00;"$"-#,##0.00'], ['-7.00', '"$"#,##0.00;("$"#,##0.00)'], ['20', '"$"#,##0']]);
  const staysText = (name, ...values) => assert.deepEqual(column(name, ...values), values.map(text => ({ text })), `${name}: ${values}`);
  staysText('Note', '00417', '00418');
  staysText('Zip', '02139', '64101');
  staysText('Version', '1.10', '2.0');
  for (const odd of ['call me', '12.5', '7', '007.50', '1,23.50', '12,34', '=1+1', '-0.00', '€5.00', '12.50 USD', '--5.00', '(-5.00)', '12345678901234567.00']) staysText('Balance', '12.50', odd);
  for (const name of ['Customer ID', 'Zip', 'Phone', 'Code', 'Account', 'Invoice']) staysText(name, '12.50', '13.50');
  assert.deepEqual(column('Balance', '12.50', '', '3.00')[1], { text: '' }, 'empty cells stay empty');
});
test('a workbook that Excel could not hold is refused', async () => {
  await assert.rejects(writeWorkbook(['Note'], [[{ text: 'x'.repeat(32768) }]]), /too long for Excel.*CSV/);
});

test('common email typos are named for what they are, with a fix only when it is certain', () => {
  const cases = [
    ['jane@gmail,com', 'jane@gmail.com', 'It has a comma where a dot should be.'],
    ['jane @gmail.com', 'jane@gmail.com', 'It has a space in it. Emails have none.'],
    ['jane@@gmail.com', 'jane@gmail.com', 'It has two @ signs in a row. An email has one.'],
    ['jane@gmail.com.', 'jane@gmail.com', 'It ends with a dot. Emails end with letters, like .com.'],
    ['jane@gmail.con', 'jane@gmail.com', '“.con” looks like a typo for “.com”.'],
    ['jane@example.cmo', 'jane@example.com', '“.cmo” looks like a typo for “.com”.'],
    ['jane@gmailcom', 'jane@gmail.com', 'It’s missing the dot before “com”.'],
    ['jane@gmail..com', 'jane@gmail.com', 'It has two dots in a row.']
  ];
  for (const [typed, fixed, why] of cases) {
    assert.deepEqual(emailTypos(typed), { fixed, why: [why] }, typed);
    assert.deepEqual(askEmail(typed), { many: 'emails look mistyped', text: 'This email looks mistyped.', choices: [fixed] }, typed);
  }
  // Nothing to say about a good address, and no guess where the right one can't be known.
  for (const typed of ['jane@gmail.com', 'Jane@Example.com', 'ok@sub.example.co.uk']) assert.deepEqual(emailTypos(typed), { fixed: null, why: [] }, typed);
  for (const typed of ['bob@acmecom', 'a@b', 'jane@doe@x.com', 'janegmail.com']) assert.equal(emailTypos(typed).fixed, null, typed);
  assert.deepEqual(askEmail('jane@doe@x.com').choices, []);
  // A comma is never mistaken for a missing ending, and the cleaner asks rather than changing it unasked.
  const { rows } = clean('Name,Email\nAnn,"jane@gmail,com"\n');
  assert.equal(rows[0].cells[1], 'jane@gmail,com');
  assert.deepEqual(rows[0].problems[1].choices, ['jane@gmail.com']);
});
test('a value left as typed is counted apart from the clean rows', async () => {
  const { rowCounts } = await import('../../list-cleaner/summary.js');
  const session = opened('Name,Phone\nAnn Lee,(816) 555-0100\nBo Dee,555-0142\n');
  assert.deepEqual(rowCounts(session.result), { clean: 1, left: 1 });
  session.change(leaveAsTyped(session.list, questionsOf(session)));
  assert.deepEqual(rowCounts(session.result), { clean: 1, left: 1 }, 'Leaving it as typed does not make it clean');
  assert.deepEqual(describeDecisions(session, 0), ['1 value we weren’t sure of was left as you chose']);
});
