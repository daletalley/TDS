/* TDS Spaces details that are easy to break: words clear of a tile's options button, a checklist's count and hint
   never cut off, and Tab moving on from a checklist's field instead of losing its place. */
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const url = `${process.env.TDS_PREVIEW_URL || 'http://127.0.0.1:4174'}/spaces/`;
const words = 'Supercalifragilisticexpialidocious words and a phone number 913-555-0142 that runs right up to the edge of the tile';
const list = (title, size, count) => ({ kind: 'list', title, size, items: Array.from({ length: count }, (_, index) => ({ text: `Item ${index}`, done: false })) });
const data = { settings: { arranged: true }, folders: [{ name: 'Check', color: 'leaf', links: [
  ...['small', 'wide', 'tall', 'large'].map(size => ({ kind: 'note', text: words, size })),
  list('A checklist with a rather long name', 'wide', 9), list('Tall', 'tall', 14), list('Large', 'large', 3)
] }] };

async function check(browser, [width, height, touch]) {
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch && width < 700 });
  const page = await context.newPage();
  await page.goto(url); await page.locator('.tile').first().waitFor();
  await page.evaluate(value => window.TDSStorage.set('spaces_v1', value), data);
  await page.reload(); await page.locator('.tile').first().waitFor(); await page.waitForTimeout(900);
  const problems = await page.evaluate(() => [...document.querySelectorAll('.panel:not(.offstage) .tile')].flatMap(tile => {
    const found = [];
    const dots = tile.querySelector('.tile-menu svg').getBoundingClientRect();
    const note = tile.querySelector('.note');
    if (note) {
      const box = note.getBoundingClientRect(), end = box.right - parseFloat(getComputedStyle(note).paddingRight);
      if (end > dots.left - 4) found.push(`${tile.dataset.size} note words reach the options button`);
    }
    const count = tile.querySelector('.list-head .tile-meta');
    if (count && count.scrollWidth > count.clientWidth + 1) found.push(`${tile.dataset.size} checklist count is cut off`);
    const field = tile.querySelector('.list-add');
    if (field) {
      const style = getComputedStyle(field), pen = document.createElement('canvas').getContext('2d');
      pen.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
      if (pen.measureText(field.placeholder).width > field.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) + 1) found.push(`${tile.dataset.size} checklist hint "${field.placeholder}" is cut off`);
    }
    return found;
  }));
  assert.deepEqual(problems, [], `${width}px`);
  if (!touch) {
    await page.locator('.panel:not(.offstage) .list-add').first().focus();
    await page.keyboard.press('Tab');
    assert.notEqual(await page.evaluate(() => document.activeElement.tagName), 'BODY', 'Tab from a checklist field keeps its place');
  }
  await context.close();
}

(async () => {
  const browser = await chromium.launch(process.env.TDS_BROWSER_PATH ? { executablePath: process.env.TDS_BROWSER_PATH } : {});
  try {
    for (const size of [[360, 740, true], [390, 844, true], [768, 1024, true], [1024, 768, false], [1440, 900, false], [1920, 1080, false]]) {
      await check(browser, size);
      console.log(`PASS spaces polish at ${size[0]}px`);
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
