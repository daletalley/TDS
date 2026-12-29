/* TDS List Cleaner in a real browser, on desktop and phone. Needs the site at TDS_PREVIEW_URL. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { deflateRawSync, crc32 } = require('node:zlib');
const url = `${process.env.TDS_PREVIEW_URL || 'http://127.0.0.1:4174'}/list-cleaner/`;

// ---------- Lists to open ----------

const FIRST = 'Amelia,Andre,Beatriz,Calvin,Carmen,Dana,Dominic,Edith,Felix,Gloria,Harvey,Imani,Isaac,Joanna,Kendra,Lamar,Lydia,Malik,Miriam,Nadia,Nolan,Odessa,Pablo,Quentin,Rebecca,Ruben,Sylvia,Terrence,Ursula,Vincent,Wanda,Yusuf'.split(',');
const LAST = 'Abbott,Ballard,Castillo,Drummond,Eastman,Farrow,Gallegos,Hendrix,Ingram,Jankowski,Kessler,Lockhart,Maddox,Navarro,Osborne,Pacheco,Quigley,Rutledge,Santoro,Thackeray,Underhill,Valdez,Westbrook,Yarbrough,Zimmerman,Ashworth,Birch,Collier,Delacroix,Emmerich,Fontaine,Grady'.split(',');
const TOWNS = [['Overland Park', 'KS'], ['Olathe', 'KS'], ['Kansas City', 'MO'], ['Independence', 'MO'], ['Lawrence', 'KS'], ['Liberty', 'MO'], ['Topeka', 'KS'], ['Lenexa', 'KS']];
const NOTES = ['', '', '', 'Prefers mornings', 'Invoice by email', 'Asked about  pricing', ' Call first', 'Annual plan'];
/** The same list every time: 10,000 rows with the same kinds of mess, including some people entered twice. */
function longList(size = 10000) {
  let seed = 20260309;
  const next = limit => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return Math.floor(seed / 4294967296 * limit); };
  const recase = text => [text, text, text.toUpperCase(), text.toLowerCase(), ` ${text.replace(' ', '  ')}`][next(5)];
  const phone = (area, line) => [`(${area}) 555-${line}`, `${area}-555-${line}`, `${area}.555.${line}`, `${area}555${line}`, `555-${line}`][next(60) ? next(4) : 4];
  const date = () => { const [m, d, y] = [1 + next(12), 1 + next(28), 2024 + next(2)]; return [`${m}/${d}/${y}`, `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`, `${m}/${d}/${y % 100}`][next(3)]; };
  const people = [];
  const lines = ['Customer Name,Email,Phone,City,State,Last Visit,Notes'];
  for (let index = 0; index < size; index += 1) {
    const repeat = index > 50 && next(40) === 0 && people[next(people.length)];
    const person = repeat || { first: FIRST[next(32)], last: LAST[next(32)], area: 300 + Math.floor(index / 100), line: `01${String(index % 100).padStart(2, '0')}`, town: TOWNS[next(8)], id: index };
    people.push(person);
    const copied = repeat && next(3) === 0;
    const visit = copied ? person.visit : date();
    const note = copied ? person.note : NOTES[next(8)];
    Object.assign(person, { visit, note });
    const email = `${person.first}.${person.last}${person.id}@example.com`;
    lines.push([recase(`${repeat && !copied && next(2) ? person.first.slice(0, -1) : person.first} ${person.last}`), next(3) ? email.toLowerCase() : email, phone(person.area, person.line), recase(person.town[0]), person.town[1], visit, note].join(','));
  }
  return lines.join('\n');
}

/** A small but real .xlsx: one compressed part, one stored, dates as numbers, and a ZIP code padded by its format. */
function workbook() {
  const parts = {
    'xl/workbook.xml': '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Old" sheetId="1" state="hidden" r:id="rId9"/><sheet name="Customers" sheetId="2" r:id="rId1"/><sheet name="Notes" sheetId="3" r:id="rId2"/></sheets></workbook>',
    'xl/_rels/workbook.xml.rels': '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>',
    'xl/sharedStrings.xml': '<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><si><t>Name</t></si><si><r><t>ANN </t></r><r><t>LEE</t></r></si><si><t>José Núñez</t></si></sst>',
    'xl/styles.xml': '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts><numFmt numFmtId="170" formatCode="00000"/></numFmts><cellXfs><xf numFmtId="0"/><xf numFmtId="14"/><xf numFmtId="170"/></cellXfs></styleSheet>',
    'xl/worksheets/sheet1.xml': '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="inlineStr"><is><t>Phone</t></is></c><c r="C1" t="str"><v>Last Visit</v></c><c r="D1" t="str"><v>Zip</v></c><c r="E1" t="str"><v>Customer ID</v></c></row><row r="3"><c r="A3" t="s"><v>1</v></c><c r="B3"><v>8165550100</v></c><c r="C3" s="1"><v>46090</v></c><c r="D3" s="2"><v>2139</v></c><c r="E3"><v>4100293847</v></c></row><row r="4"><c r="A4" t="s"><v>2</v></c><c r="E4"><v>4100293848</v></c></row></sheetData></worksheet>'
  };
  const files = [];
  const central = [];
  let offset = 0;
  Object.entries(parts).forEach(([name, text], index) => {
    const data = Buffer.from(text);
    const packed = index ? deflateRawSync(data) : data;
    const shared = Buffer.alloc(26);
    shared.writeUInt16LE(20, 0);
    shared.writeUInt16LE(index ? 8 : 0, 4);
    shared.writeUInt32LE(crc32(data), 10);
    shared.writeUInt32LE(packed.length, 14);
    shared.writeUInt32LE(data.length, 18);
    shared.writeUInt16LE(name.length, 22);
    const tail = Buffer.alloc(14);
    tail.writeUInt32LE(offset, 10);
    files.push(Buffer.from('PK\x03\x04', 'latin1'), shared, Buffer.from(name), packed);
    central.push(Buffer.from('PK\x01\x02\x14\x00', 'latin1'), shared, tail, Buffer.from(name));
    offset += 30 + name.length + packed.length;
  });
  const directory = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.write('PK\x05\x06', 0, 'latin1');
  end.writeUInt16LE(Object.keys(parts).length, 8);
  end.writeUInt16LE(Object.keys(parts).length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...files, directory, end]);
}

// ---------- Helpers ----------

const byName = (page, role, name) => page.getByRole(role, { name, exact: true });
const press = (page, name) => byName(page, 'button', name).click();
const title = page => page.locator('h1').innerText();
const cell = (page, row, column) => page.locator(`.sheet-body [data-row="${row}"] [data-column="${column}"]`);
const value = (page, row, column) => cell(page, row, column).locator('> span').innerText();
async function choose(page, name, data) {
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), press(page, 'Choose a file')]);
  await chooser.setFiles({ name, mimeType: 'application/octet-stream', buffer: Buffer.from(data) });
}
async function load(page, name, data) {
  await choose(page, name, data);
  await page.getByText('Step 2 of 3').waitFor();
}
async function saved(page, name) {
  const [file] = await Promise.all([page.waitForEvent('download'), press(page, name)]);
  const data = fs.readFileSync(await file.path());
  return { name: file.suggestedFilename(), data, text: data.toString('utf8') };
}
/** Downloads the Excel file and opens it with the app's own reader. */
async function savedWorkbook(page, name = 'Download Excel file') {
  const file = await saved(page, name);
  if (process.env.TDS_KEEP) fs.writeFileSync(`${process.env.TDS_KEEP}/${file.name}`, file.data);
  return { ...file, ...await page.evaluate(async bytes => {
    const { readWorkbook } = await import(new URL('xlsx.js', location.href));
    const { rows } = await readWorkbook(Uint8Array.from(bytes).buffer);
    return { rows: rows.map(row => row.cells), stored: rows.map(row => [...row.stored]) };
  }, [...file.data]) };
}
const heading = async page => (await title(page)).replace(/\s+/g, ' ');
const paste = (page, text) => page.evaluate(text => {
  const clipboardData = new DataTransfer();
  clipboardData.setData('text/plain', text);
  document.activeElement.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }));
}, text);

// ---------- Flows ----------

/** The owner's test: from the opening screen to a clean file, using only what is written on the screen. */
async function startToFile(page) {
  let clicks = 0;
  const click = async name => { clicks += 1; await press(page, name); };
  assert.equal(await title(page), 'Clean up a messy customer list');
  clicks += 1;
  await load(page, 'Spring Customers.csv', 'Name,Phone,Email\nANN LEE,816.555.0100,Ann@Example.com\nBo Dee,(816) 555-0101,bo@example.com\nBo Dee,(816) 555-0101,bo@example.com');
  assert.equal(await title(page), 'We fixed 4 things in 3 rows');
  for (const text of ['1 name had the wrong capitals', 'ANN LEE', 'Ann Lee', '1 row was an exact copy']) assert(await page.getByText(text, { exact: true }).isVisible(), text);
  await click('Looks good');
  assert.equal((await title(page)).replace(/\s+/g, ' '), 'Your list is ready: 2 clean rows');
  const offer = byName(page, 'link', 'I build custom tools.');
  assert.equal(await offer.count(), 0);
  clicks += 1;
  const { name, rows } = await savedWorkbook(page);
  assert.equal(await offer.getAttribute('href'), '../?interest=software#contact');
  assert((await offer.boundingBox()).height >= 43.5);
  assert.equal(name, 'spring-customers-clean.xlsx');
  assert.deepEqual(rows, [['Name', 'Phone', 'Email'], ['Ann Lee', '(816) 555-0100', 'ann@example.com'], ['Bo Dee', '(816) 555-0101', 'bo@example.com']]);
  assert(await page.getByText('Saved as spring-customers-clean.xlsx').isVisible());
  assert.equal((await saved(page, 'Download as CSV')).text, '\uFEFFName,Phone,Email\r\nAnn Lee,(816) 555-0100,ann@example.com\r\nBo Dee,(816) 555-0101,bo@example.com');
  console.log(`     start to file: ${clicks} clicks`);
  assert(clicks <= 4);
}

async function sampleQuestions(page) {
  await press(page, 'Try it with a sample list');
  const before = await heading(page);
  await page.getByRole('switch', { name: /wrong capitals/ }).click();
  assert.notEqual(await heading(page), before);
  await page.getByRole('switch', { name: /wrong capitals/ }).click();
  assert.equal(await heading(page), before);
  await press(page, 'Answer 4 questions');
  assert.equal(await title(page), 'Is this the same person?');
  await press(page, 'Yes, combine them');
  assert(await page.getByText('Question 2 of 4').isVisible());
  await press(page, 'Back');
  assert(await page.getByText('Question 1 of 4').isVisible(), 'Back takes the last answer back');
  await press(page, 'Yes, combine them');
  await press(page, 'Yes, combine them');
  assert.match(await page.getByRole('alert').innerText(), /pick which Customer Name/, 'Nothing is guessed');
  await page.getByRole('radio', { name: 'Customer Name: Steven Marsh' }).check();
  await press(page, 'Yes, combine them');
  assert.equal(await title(page), 'This email looks wrong.');
  assert(await page.getByText('Question 3 of 4').isVisible());
  await page.getByLabel('Email', { exact: true }).fill('jordan.ellis@example.com');
  await press(page, 'Save');
  await page.getByLabel('Phone', { exact: true }).fill('9135550171');
  await page.keyboard.press('Enter');
  assert.equal(await heading(page), 'Your list is ready: 42 clean rows');
  for (const text of ['You combined 2 rows with another one', 'You changed 2 cells yourself']) assert(await page.getByText(text).isVisible(), text);
  const all = (await savedWorkbook(page)).rows.flat();
  for (const part of ['Steven Marsh', '(913) 555-0171', 'jordan.ellis@example.com', 'Asked about fleet pricing; Fleet of six vans', '3/9/2026']) assert(all.includes(part), part);
  const changes = await savedWorkbook(page, 'Save a list of every change');
  assert(changes.rows.some(row => /^Combined into row \d+$/.test(row[2])) && changes.rows.some(row => /^Combined with row \d+$/.test(row[2])));
}

/** Only the switch turns a fix off. The words open the list at those changes. */
async function seeOneFix(page) {
  await load(page, 'a.csv', 'Name,Phone\nANN LEE,(816) 555-0100\nBo Dee,8165550101\nBo Dee,8165550101');
  const before = await heading(page);
  await page.getByRole('button', { name: /1 name had the wrong capitals/ }).click();
  assert.equal(await page.locator('.sheet-body .sheet-row').count(), 1);
  assert.equal(await value(page, 0, 0), 'Ann Lee');
  await press(page, 'Show all rows');
  assert.equal(await page.locator('.sheet-body .sheet-row').count(), 2);
  await press(page, 'Back');
  assert.equal(await heading(page), before);
  await page.getByRole('button', { name: /exact copy/ }).click();
  assert(await byName(page, 'button', 'Keep this row').isVisible());
}

async function asksBeforeLeaving(page) {
  const question = page.getByText('You haven’t downloaded your list. Leave anyway?');
  const messy = 'Name,City\nANN LEE,Olathe';
  await load(page, 'a.csv', messy);
  await press(page, 'Back');
  await question.waitFor();
  await press(page, 'Stay here');
  await question.waitFor({ state: 'detached' });
  assert.match(await title(page), /We fixed/);
  await page.goBack();
  await question.waitFor();
  await press(page, 'Stay here');
  await question.waitFor({ state: 'detached' });
  await press(page, 'Looks good');
  await press(page, 'Start over');
  await press(page, 'Leave');
  assert.equal(await title(page), 'Clean up a messy customer list');
  await load(page, 'a.csv', messy);
  await press(page, 'Looks good');
  await saved(page, 'Download Excel file');
  await press(page, 'Start over');
  assert.equal(await title(page), 'Clean up a messy customer list', 'Nothing to lose after a download');
  await press(page, 'Try it with a sample list');
  await press(page, 'Back');
  assert.equal(await title(page), 'Clean up a messy customer list', 'Nothing to lose in the sample');
  await load(page, 'tidy.csv', 'Name,City\nAnn Lee,Olathe');
  await press(page, 'Back');
  assert.equal(await title(page), 'Clean up a messy customer list', 'Nothing to lose when nothing was fixed');
}

/** An Excel file in, an Excel file out, and the same file opened once more. */
async function workbookRoundTrip(page) {
  const messy = 'Name,Customer ID,Zip,Balance,Visit,Note,Version,Fee\nJosé Núñez,00417,02139,$12.50,3/19/2026,"=HYPERLINK(""http://x.example"")",1.10,12.50\nANN LEE,00418,64101,"$1,234.00",2026-12-25,"two\nlines & <b>",2.0,waived';
  await load(page, 'round.csv', messy);
  await press(page, 'Looks good');
  const first = await savedWorkbook(page);
  const expected = [['Name', 'Customer ID', 'Zip', 'Balance', 'Visit', 'Note', 'Version', 'Fee'], ['José Núñez', '00417', '02139', '$12.50', '3/19/2026', '=HYPERLINK("http://x.example")', '1.10', '12.50'], ['Ann Lee', '00418', '64101', '$1,234.00', '12/25/2026', 'two\nlines & <b>', '2.0', 'waived']];
  assert.deepEqual(first.rows, expected);
  assert.deepEqual(first.stored.map(row => row.map(([column, { raw, date }]) => [column, date ?? raw])), [[], [[3, '12.50'], [4, '2026-03-19']], [[3, '1234.00'], [4, '2026-12-25']]], 'Only the money and the dates are numbers');
  await press(page, 'Start over');
  await load(page, 'again.xlsx', first.data);
  await press(page, 'Looks good');
  const second = await savedWorkbook(page);
  assert.deepEqual([second.rows, second.stored], [first.rows, first.stored]);
}

async function uncertain(page) {
  await load(page, 'visits.csv', 'Name,Visit,Phone\nAnn Lee,3/4/2026,+45 12 34 56 78\nBo Dee,5/6/2026,8165550100');
  await press(page, 'Answer 1 question');
  assert.equal(await title(page), 'Is 3/4/2026 March 4 or April 3?');
  await press(page, 'April 3');
  assert.deepEqual((await savedWorkbook(page)).stored[1], [[2 - 1, { raw: '46115', code: 'd/m/yyyy', date: '2026-04-03' }]]);
  await press(page, 'Start over');
  await load(page, 'skipped.csv', 'Name,Visit\nAnn Lee,3/4/2026\nBo Dee,2026-02-28\nCY DEE,"Mar 2, 2026"');
  await press(page, 'Answer 1 question');
  await press(page, 'Skip the questions');
  assert.equal((await saved(page, 'Download as CSV')).text, '\uFEFFName,Visit\r\nAnn Lee,3/4/2026\r\nBo Dee,2026-02-28\r\nCy Dee,"Mar 2, 2026"', 'A skipped column is not touched');
  await press(page, 'Start over');
  await load(page, 'report.csv', 'Customer report,\nName,Note\nJosé,- call first\nBo,=1+1');
  assert(await page.getByText('We skipped “Customer report” above your headings.').isVisible());
  await press(page, 'Looks good');
  assert.equal((await savedWorkbook(page)).rows[2][1], '=1+1', 'Excel files need no apostrophe');
  assert.equal((await saved(page, 'Download as CSV')).text, "\uFEFFName,Note\r\nJosé,- call first\r\nBo,'=1+1");
  assert(await page.getByText("1 cell started with =, so we added a ' to stop Excel").isVisible());
}

/** A mistyped email is explained as what it is, with a one-tap fix that is never applied unasked. A value left as typed is not called clean. */
async function emailTypos(page) {
  await press(page, 'Try it with a sample list');
  await page.getByRole('switch', { name: /extra spaces/ }).click();
  assert(await page.getByText('Turning off extra spaces adds 2 questions.').isVisible(), 'Says what the switch did, in plain words');
  await page.goto(url);
  await load(page, 'typos.csv', 'Name,Email,Phone\nAnn Lee,"jane@gmail,com",(816) 555-0101\nCarl Diaz,carl@example.com,555-0142\nEve Ng,eve@yahoo.con,(816) 555-0104\n');
  await press(page, 'Answer 3 questions');
  assert.equal(await title(page), 'This email looks mistyped.');
  assert.equal(await page.locator('.why-wrong').innerText(), 'It has a comma where a dot should be.');
  assert.equal(await page.getByLabel(/^Email, with our best guess/).inputValue(), 'jane@gmail.com', 'The fix is offered, already in the box');
  await press(page, 'Use jane@gmail.com');
  assert.equal(await title(page), 'This phone number has no area code.');
  await press(page, 'Leave it as it is');
  assert.equal(await title(page), 'This email looks mistyped.');
  assert.equal(await page.locator('.why-wrong').innerText(), '“.con” looks like a typo for “.com”.');
  const box = page.getByLabel(/^Email, with our best guess/);
  await box.fill('eve.ng@yahoo.com');
  assert.equal(await byName(page, 'button', 'Use eve@yahoo.com').count(), 0, 'Editing turns the button back into Save');
  await press(page, 'Save');
  assert.equal(await heading(page), 'Your list is ready: 2 clean rows and 1 left as you chose');
  assert(await page.getByText('1 value we weren’t sure of was left as you chose').isVisible());
  assert.equal((await saved(page, 'Download as CSV')).text, '\uFEFFName,Email,Phone\r\nAnn Lee,jane@gmail.com,(816) 555-0101\r\nCarl Diaz,carl@example.com,555-0142\r\nEve Ng,eve.ng@yahoo.com,(816) 555-0104');
}

async function openingFiles(page) {
  await choose(page, 'pic.csv', [0x89, 0x50, 0x4e, 0x47, 0, 1]);
  assert.match(await page.getByRole('alert').innerText(), /picture/);
  await choose(page, 'broken.xlsx', 'PK\x03\x04 nothing more');
  await page.getByText('That Excel file can’t be read.').waitFor();
  await load(page, 'book.xlsx', workbook());
  assert(await page.getByText('This is the first sheet, “Customers”. The other one isn’t included.').isVisible());
  await press(page, 'Looks good');
  const { stored } = await savedWorkbook(page);
  assert.deepEqual(stored, [[], [[2, { raw: '46090', code: 'm/d/yyyy', date: '2026-03-09' }]], []]);
  assert.equal((await saved(page, 'Download as CSV')).text, '\uFEFFName,Phone,Last Visit,Zip,Customer ID\r\nAnn Lee,(816) 555-0100,3/9/2026,02139,4100293847\r\nJosé Núñez,,,,4100293848');
  await press(page, 'Start over');
  await press(page, 'Paste from a spreadsheet');
  await paste(page, 'Name\tCity\nANN LEE\tOLATHE');
  assert.equal((await title(page)).replace(/\s+/g, ' '), 'We fixed 2 things in 1 row', 'A paste is the whole answer');
  await page.evaluate(() => {
    const dataTransfer = new DataTransfer();
    dataTransfer.items.add(new File(['[{"Name":"<img src=x onerror=alert(1)>","City":"Olathe"}]'], 'people.json', { type: 'application/json' }));
    document.body.dispatchEvent(new DragEvent('drop', { dataTransfer, bubbles: true, cancelable: true }));
  });
  await press(page, 'Leave');
  await page.getByText('in 1 row').waitFor();
  await press(page, 'See the whole list');
  assert.equal(await value(page, 0, 0), '<img src=x onerror=alert(1)>');
  assert.equal(await page.locator('main img').count(), 0, 'File contents are only ever text');
}

async function wholeList(page) {
  await press(page, 'Try it with a sample list');
  await press(page, 'See the whole list');
  assert.equal(await value(page, 0, 0), 'Maria Delgado');
  await press(page, 'Before');
  assert.equal(await value(page, 0, 0), 'MARIA DELGADO');
  await cell(page, 0, 0).click();
  assert.equal(await page.locator('.sheet-editor').count(), 0, 'The original can’t be changed');
  await press(page, 'After');
  await cell(page, 1, 0).click();
  await page.keyboard.type('New Name');
  await page.keyboard.press('Enter');
  assert.equal(await value(page, 1, 0), 'New Name');
  await page.keyboard.press('Control+z');
  assert.equal(await value(page, 1, 0), 'Owen Pratt');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('F2');
  await page.keyboard.type('zzz');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Control+End');
  await page.waitForTimeout(80);
  assert.match(await page.evaluate(() => document.activeElement.parentElement.dataset.row), /47/, 'Focus follows to the last row');
  await press(page, 'Show removed rows (4)');
  await press(page, 'Keep this row');
  await press(page, 'After');
  assert.equal(await page.locator('.sheet').getAttribute('aria-rowcount'), '46');
  await press(page, 'Back');
  assert.match(await title(page), /We fixed/);
}

async function keepsLineBreaks(page) {
  await load(page, 'm.csv', 'Name,Address\nAnn Lee,"12 Main St\nApt 4"\nBo Dee,"9 Oak\r\nUnit 2"');
  await press(page, 'See the whole list');
  for (const row of [0, 1]) { await cell(page, row, 1).click(); await page.keyboard.press('Enter'); }
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('.changed.sheet-cell').count(), 0, 'Opening a cell changes nothing');
  await cell(page, 0, 1).click();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Alt+Enter');
  await page.keyboard.type('Rear');
  await page.keyboard.press('Enter');
  await press(page, 'Back');
  await press(page, 'Looks good');
  assert.equal((await saved(page, 'Download as CSV')).text, '\uFEFFName,Address\r\nAnn Lee,"12 Main St\nApt 4\nRear"\r\nBo Dee,"9 Oak\r\nUnit 2"');
}

async function nothingIsKept(page) {
  const sent = [];
  await page.waitForLoadState('networkidle');
  page.on('request', request => sent.push(request));
  await load(page, 'private.csv', 'Name,City\nPRIVATE PERSON,Olathe');
  await press(page, 'Looks good');
  await saved(page, 'Download Excel file');
  assert.deepEqual(sent.map(request => request.url()).filter(address => !address.startsWith('blob:')), [], 'Nothing is uploaded');
  await page.reload();
  assert.equal(await title(page), 'Clean up a messy customer list');
  assert.deepEqual(await page.evaluate(async () => [localStorage.length, sessionStorage.length, (await indexedDB.databases()).length, document.cookie]), [0, 0, 0, '']);
  assert(sent.every(request => /^blob:/.test(request.url()) || (request.url().startsWith(new URL(url).origin) && request.method() === 'GET')));
}

async function longFile(page) {
  const start = Date.now();
  await load(page, 'long.csv', longList());
  const opened = Date.now() - start;
  assert.match((await title(page)).replace(/\s+/g, ' '), /in 10,000 rows/);
  await page.getByRole('button', { name: /^Answer/ }).click();
  assert.match(await title(page), /pairs of rows might be the same person/);
  await press(page, 'Leave them all as they are');
  assert.match(await title(page), /phone numbers have no area code/);
  await press(page, 'Go through them one by one');
  assert.equal(await title(page), 'This phone number has no area code.');
  await press(page, 'Skip the questions');
  await press(page, 'See the whole list');
  assert((await page.locator('.sheet-body .sheet-row').count()) < 70, 'Only rows near the screen are built');
  const timing = await page.evaluate(async () => {
    const sheet = document.querySelector('.sheet');
    const button = name => [...document.querySelectorAll('button')].find(node => node.textContent === name);
    const frames = [];
    let last = performance.now();
    for (let frame = 0; frame < 60; frame += 1) {
      sheet.scrollTop += 2400;
      await new Promise(requestAnimationFrame);
      const now = performance.now();
      frames.push(now - last);
      last = now;
    }
    frames.sort((a, b) => a - b);
    const step = name => { const from = performance.now(); button(name).click(); void sheet.offsetHeight; return performance.now() - from; };
    return { scrollMedian: frames[30], before: step('Before'), after: step('After') };
  });
  await press(page, 'Back');
  await press(page, 'Back');
  const toggled = await page.getByRole('switch', { name: /written the same way/ }).evaluate(input => { const from = performance.now(); input.click(); return performance.now() - from; });
  console.log(`     10,000 rows: opened ${opened} ms, switch a fix ${toggled.toFixed(0)} ms, ${Object.entries(timing).map(([name, time]) => `${name} ${time.toFixed(1)} ms`).join(', ')}`);
  assert(timing.scrollMedian < 34 && toggled < 1500);
}

/** Every screen at every width, then again with the text at twice the size. */
async function layout(page) {
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  const screens = async (width, check) => {
    await page.goto(url);
    await check('add');
    await press(page, 'Try it with a sample list');
    await check('fixes');
    await page.getByRole('button', { name: /^Answer/ }).click();
    await check('pair');
    for (let left = 2; left; left -= 1) await press(page, 'No, keep both');
    await check('cell');
    await press(page, 'Skip the questions');
    await check('done');
    await press(page, 'See the whole list');
    await check('whole');
  };
  for (const width of [320, 390, 768, 1024, 1280, 1440]) {
    await page.setViewportSize({ width, height: 860 });
    await screens(width, async name => {
      assert(await overflow() <= 0, `${name} fits at ${width}`);
      const nodes = page.locator('main button:visible, main input:not(.sr-only):visible, main textarea:visible');
      assert(await nodes.count() <= ({ fixes: 18, pair: 12 }[name] ?? 9), `${name} has few controls`);
      const small = await page.locator('main :is(h1, h2, p, label, button, dt, dd, li, th, td):visible').evaluateAll(found => found.filter(node => !node.closest('.sheet-frame') && parseFloat(getComputedStyle(node).fontSize) < 16).map(node => node.textContent));
      assert.deepEqual(small, [], `${name} is readable`);
      if (width < 800) assert.deepEqual(await nodes.evaluateAll(found => found.filter(node => { const box = (['checkbox', 'radio'].includes(node.type) ? node.closest('label') : node).getBoundingClientRect(); return box.height < 43.5 || box.width < 35; }).map(node => node.textContent)), [], `${name} touch targets at ${width}`);
    });
    if ([320, 390, 768, 1440].includes(width)) await screens(width, async name => {
      await page.evaluate(() => {
        document.querySelectorAll('[style]').forEach(node => { node.style.fontSize = ''; });
        const sizes = [...document.querySelectorAll('body, body *')].map(node => [node, parseFloat(getComputedStyle(node).fontSize)]);
        sizes.forEach(([node, size]) => { node.style.fontSize = `${size * 2}px`; });
      });
      await page.waitForTimeout(60);
      assert(await overflow() <= 0, `${name} fits at ${width} with 200% text`);
    });
  }
}

/** Small things a first visit runs into: an empty paste, a list with nothing to fix, the removed rows, and First/Last headings. */
async function smallTouches(page) {
  await press(page, 'Paste from a spreadsheet');
  await press(page, 'Clean these rows');
  assert.equal(await page.locator('.trouble').innerText(), 'Paste your rows into the box first.');
  assert.equal(await page.evaluate(() => document.activeElement.dataset.key), 'pasted');

  await page.goto(url);
  await load(page, 'tidy.csv', 'Name,Notes\nJane Moore,Call first\n');
  assert.equal(await heading(page), 'Nothing needed fixing in 1 row');
  await press(page, 'Looks good');
  await page.getByText('Step 3 of 3').waitFor();
  assert.equal(await page.getByRole('heading', { name: 'What we fixed' }).count(), 0);
  await press(page, 'See the whole list');
  assert.match(await page.locator('.whole-note').innerText(), /^Nothing needed changing\. (Click|Tap) a cell to change it\.$/);

  await page.goto(url);
  await load(page, 'people.csv', 'First,Last,Email\namy,SMITH,amy@x.com\nBOB,jones,bob@x.com\nBOB,jones,bob@x.com\n');
  await press(page, 'See the whole list');
  assert.equal(await value(page, 0, 0), 'Amy');
  assert.equal(await value(page, 1, 1), 'Jones');
  await press(page, 'Show removed rows (1)');
  await press(page, 'Hide removed rows');
  assert.equal(await byName(page, 'button', 'After').getAttribute('aria-pressed'), 'true');
}

async function main() {
  const playwright = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
  const browser = await playwright[process.env.TDS_BROWSER || 'chromium'].launch({ headless: true, ...(process.env.TDS_BROWSER_PATH ? { executablePath: process.env.TDS_BROWSER_PATH } : {}) });
  let failed = 0;
  for (const [size, viewport] of [['desktop', { width: 1280, height: 860 }], ['phone', { width: 390, height: 844 }]]) {
    for (const run of [startToFile, sampleQuestions, seeOneFix, asksBeforeLeaving, workbookRoundTrip, uncertain, emailTypos, openingFiles, wholeList, keepsLineBreaks, nothingIsKept, longFile, layout, smallTouches]) {
      const context = await browser.newContext({ viewport, reducedMotion: 'reduce', acceptDownloads: true });
      const page = await context.newPage();
      page.setDefaultTimeout(5000);
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      page.on('dialog', dialog => dialog.accept());
      try { await page.goto(url); await run(page); assert.deepEqual(errors, []); console.log(`PASS ${run.name} on ${size}`); }
      catch (error) { failed += 1; console.log(`FAIL ${run.name} on ${size}: ${error.message.split('\n').slice(0, 6).join(' | ')} ${(error.stack.match(/list-cleaner\.cjs:\d+/g) || []).join(' ')} ${errors}`); }
      await context.close();
    }
  }
  await browser.close();
  process.exitCode = failed ? 1 : 0;
}

module.exports = { longList };
if (require.main === module) main();
