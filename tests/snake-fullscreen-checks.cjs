const assert = require('node:assert/strict');
const fs = require('node:fs');
const playwright = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const output = process.env.TDS_OUTPUT_DIR || 'output/snake-fullscreen';
const preview = process.env.TDS_PREVIEW_URL || 'http://127.0.0.1:4174/';
const browserName = process.env.TDS_BROWSER || 'chromium';
const directions = [
  { x: 0, y: -1, key: 'ArrowUp', name: 'up' },
  { x: 1, y: 0, key: 'ArrowRight', name: 'right' },
  { x: 0, y: 1, key: 'ArrowDown', name: 'down' },
  { x: -1, y: 0, key: 'ArrowLeft', name: 'left' }
];

function nextMove(state) {
  const occupied = new Set(state.snake.body.slice(0, -1).map(cell => `${cell.x},${cell.y}`));
  const current = directions.find(direction => direction.name === state.snake.direction);
  const queue = [{ ...state.snake.head, first: null }];
  const seen = new Set([`${state.snake.head.x},${state.snake.head.y}`]);
  while (queue.length) {
    const cell = queue.shift();
    for (const direction of directions) {
      if (!cell.first && direction.x + current.x === 0 && direction.y + current.y === 0) continue;
      const next = {
        x: (cell.x + direction.x + state.cols) % state.cols,
        y: (cell.y + direction.y + state.rows) % state.rows,
        first: cell.first || direction
      };
      const key = `${next.x},${next.y}`;
      if (occupied.has(key) || seen.has(key)) continue;
      if (next.x === state.food.x && next.y === state.food.y) return next.first;
      seen.add(key);
      queue.push(next);
    }
  }
  throw new Error('No safe path to food');
}

const read = page => page.evaluate(() => JSON.parse(window.render_game_to_text()));
const logicalState = state => Object.fromEntries(
  ['score', 'lastRunScore', 'best', 'level', 'streak', 'shield', 'focusActive', 'cols', 'rows', 'snake', 'food', 'powerup']
    .map(key => [key, state[key]])
);

async function advanceCell(page) {
  await page.evaluate(() => {
    const before = JSON.parse(window.render_game_to_text()).snake.head;
    for (let frame = 0; frame < 12; frame++) {
      window.advanceTime(16);
      const after = JSON.parse(window.render_game_to_text());
      if (after.mode !== 'playing' || after.snake.head.x !== before.x || after.snake.head.y !== before.y) break;
    }
  });
}

async function earnScore(page) {
  let state = await read(page);
  for (let step = 0; state.score === 0 && step < 160; step++) {
    await page.keyboard.press(nextMove(state).key);
    await advanceCell(page);
    state = await read(page);
    assert.equal(state.mode, 'playing', 'Food route remains collision-free');
  }
  assert(state.score > 0, 'Fullscreen is tested on an actual scored run');
  return logicalState(state);
}

async function waitExpanded(page, expanded) {
  await page.waitForFunction(expected => {
    const dialog = document.querySelector('.snake-dialog');
    const button = document.querySelector('[data-snake-fullscreen]');
    return dialog.classList.contains('snake-expanded') === expected &&
      button.getAttribute('aria-pressed') === String(expected);
  }, expanded, { polling: 50 });
  assert.equal(await page.locator('[data-snake-fullscreen]').innerText(), expanded ? 'Exit fullscreen' : 'Fullscreen');
}

async function assertPreserved(page, expected, label) {
  // ResizeObserver and fullscreenchange must both settle before checking the board.
  await page.waitForTimeout(120);
  const state = await read(page);
  assert.equal(state.mode, 'paused', `${label}: playing pauses for intentional resume`);
  assert.deepEqual(logicalState(state), expected, `${label}: complete logical board and scoring remain unchanged`);
}

async function assertExpandedLayout(page, label) {
  const layout = await page.evaluate(() => {
    const bounds = element => {
      const rect = element.getBoundingClientRect();
      return { x: rect.x, y: rect.y, width: rect.width, height: rect.height, right: rect.right, bottom: rect.bottom };
    };
    const dialog = document.querySelector('.snake-dialog');
    const selectors = ['.snake-dialog-header', '.snake-dialog-footer', '.snake-stage', '.snake-scoreboard', '.snake-direction-pad', '.snake-dialog button'];
    const elements = [...new Set(selectors.flatMap(selector => [...document.querySelectorAll(selector)]))];
    return {
      viewport: { width: innerWidth, height: innerHeight },
      dialog: bounds(dialog),
      controls: elements.filter(element => !element.hidden && getComputedStyle(element).display !== 'none' && element.getClientRects().length)
        .map(element => {
          const rect = bounds(element);
          const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
          return {
            label: element.getAttribute('aria-label') || element.className || element.textContent.trim(),
            isButton: element.tagName === 'BUTTON',
            receivesPointer: element === hit || element.contains(hit),
            ...rect
          };
        })
    };
  });
  assert(Math.abs(layout.dialog.x) <= 2 && Math.abs(layout.dialog.y) <= 2, `${label}: expanded view starts at viewport origin`);
  assert(Math.abs(layout.dialog.width - layout.viewport.width) <= 2, `${label}: expanded view fills viewport width`);
  assert(Math.abs(layout.dialog.height - layout.viewport.height) <= 2, `${label}: expanded view fills viewport height`);
  for (const control of layout.controls) {
    assert(control.width > 0 && control.height > 0, `${label}: ${control.label} has usable dimensions`);
    assert(control.x >= -1 && control.y >= -1 && control.right <= layout.viewport.width + 1 && control.bottom <= layout.viewport.height + 1,
      `${label}: ${control.label} remains inside the viewport (${JSON.stringify(control)})`);
    if (control.isButton) assert.equal(control.receivesPointer, true, `${label}: ${control.label} is above the fullscreen document and receives clicks`);
  }
  assert(layout.controls.find(control => control.label === 'Snake play area').height >= 80, `${label}: play area remains visible`);
  return layout;
}

(async () => {
  fs.mkdirSync(output, { recursive: true });
  const browser = await playwright[browserName].launch({
    headless: true,
    ...(process.env.TDS_BROWSER_PATH ? { executablePath: process.env.TDS_BROWSER_PATH } : {})
  });
  const errors = [];
  const results = [];
  try {
    for (const apiMode of ['native', 'unavailable', 'rejected']) {
      const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
      const page = await context.newPage();
      page.setDefaultTimeout(10000);
      page.setDefaultNavigationTimeout(30000);
      page.on('pageerror', error => errors.push(`${apiMode}: ${error.message}`));
      await page.addInitScript(mode => {
        window.requestAnimationFrame = () => 0;
        window.cancelAnimationFrame = () => {};
        window.fullscreenCalls = [];
        const nativeRequest = Element.prototype.requestFullscreen;
        if (mode === 'unavailable') {
          Object.defineProperty(document, 'fullscreenEnabled', { configurable: true, value: false });
          Object.defineProperty(Element.prototype, 'requestFullscreen', { configurable: true, value: undefined });
        } else if (mode === 'rejected' || typeof nativeRequest === 'function') {
          if (mode === 'rejected') Object.defineProperty(document, 'fullscreenEnabled', { configurable: true, value: true });
          Object.defineProperty(Element.prototype, 'requestFullscreen', {
            configurable: true,
            value: function (...args) {
              window.fullscreenCalls.push(this.tagName);
              return mode === 'rejected' ? Promise.reject(new TypeError('Fullscreen unavailable in this context')) : nativeRequest.apply(this, args);
            }
          });
        }
      }, apiMode);
      await page.goto(preview);
      await page.locator('[data-snake-open]').click();
      const expected = await earnScore(page);
      const nativeAvailable = await page.evaluate(() => Boolean(document.fullscreenEnabled && document.documentElement.requestFullscreen));
      const fullscreen = page.locator('[data-snake-fullscreen]');
      assert.equal(await fullscreen.isVisible(), true, `${apiMode}: fullscreen control is available`);

      await fullscreen.click();
      await waitExpanded(page, true);
      await assertPreserved(page, expected, `${apiMode} entry`);
      assert.equal(await page.locator('.snake-stage').evaluate(stage => document.activeElement === stage), true, `${apiMode}: keyboard control returns to the play area`);
      const desktop = await assertExpandedLayout(page, `${apiMode} desktop`);
      const nativeState = await page.evaluate(() => ({ calls: window.fullscreenCalls, element: document.fullscreenElement?.tagName || null }));
      if (apiMode !== 'unavailable' && nativeAvailable) assert.deepEqual(nativeState.calls, ['HTML'], `${apiMode}: fullscreen targets the document, not the modal dialog`);
      if (apiMode === 'native' && nativeAvailable) assert.equal(nativeState.element, 'HTML', 'Supported native fullscreen enters successfully');
      if (apiMode !== 'native') assert.equal(nativeState.element, null, `${apiMode}: expanded viewport works without native fullscreen`);
      await page.evaluate(() => window.advanceTime(2000));
      await assertPreserved(page, expected, `${apiMode} paused time`);
      if (apiMode === 'native') await page.screenshot({ path: `${output}/snake-fullscreen-desktop.png` });

      if (apiMode === 'native' && nativeAvailable) {
        await page.evaluate(() => document.exitFullscreen());
        await waitExpanded(page, false);
        assert.equal(await page.locator('.snake-dialog').evaluate(dialog => dialog.open), true, 'Browser fullscreen exit keeps the game open');
        await assertPreserved(page, expected, 'Browser fullscreen exit');
        await fullscreen.click();
        await waitExpanded(page, true);
        await assertPreserved(page, expected, 'Entry after browser fullscreen exit');
      }

      await fullscreen.click();
      await waitExpanded(page, false);
      await assertPreserved(page, expected, `${apiMode} exit button`);
      assert.equal(await page.evaluate(() => document.fullscreenElement === null), true);
      for (let cycle = 0; cycle < 2; cycle++) {
        await page.keyboard.press('f');
        await waitExpanded(page, true);
        await assertPreserved(page, expected, `${apiMode} F entry ${cycle + 1}`);
        await page.keyboard.press('f');
        await waitExpanded(page, false);
        await assertPreserved(page, expected, `${apiMode} F exit ${cycle + 1}`);
      }

      const responsive = [];
      for (const viewport of [{ width: 390, height: 844 }, { width: 844, height: 390 }, { width: 320, height: 568 }]) {
        await page.setViewportSize(viewport);
        await assertPreserved(page, expected, `${apiMode} resize ${viewport.width}×${viewport.height}`);
        await fullscreen.click();
        await waitExpanded(page, true);
        await assertPreserved(page, expected, `${apiMode} resized entry`);
        responsive.push(await assertExpandedLayout(page, `${apiMode} ${viewport.width}×${viewport.height}`));
        if (apiMode === 'native') await page.screenshot({ path: `${output}/snake-fullscreen-${viewport.width}x${viewport.height}.png` });
        await fullscreen.click();
        await waitExpanded(page, false);
      }

      await page.setViewportSize({ width: 1440, height: 1000 });
      await assertPreserved(page, expected, `${apiMode} return to desktop`);
      await page.locator('[data-snake-pause]').click();
      assert.equal((await read(page)).mode, 'playing', 'Resume returns control to the same run');
      await advanceCell(page);
      assert.notDeepEqual((await read(page)).snake.head, expected.snake.head, 'Preserved run moves again after intentional resume');
      await fullscreen.click();
      await waitExpanded(page, true);
      await page.keyboard.press('Escape');
      await waitExpanded(page, false);
      assert.equal(await page.locator('.snake-dialog').evaluate(dialog => dialog.open), true, 'First Escape exits fullscreen and keeps the game open');
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => !document.querySelector('.snake-dialog').open, null, { polling: 50 });
      assert.equal((await read(page)).mode, 'ambient', 'Second Escape exits the game');

      await page.locator('[data-snake-open]').click();
      await fullscreen.click();
      await waitExpanded(page, true);
      await page.locator('[data-snake-exit]').click();
      await page.waitForFunction(() => !document.querySelector('.snake-dialog').open && !document.fullscreenElement, null, { polling: 50 });
      assert.equal(await page.locator('.snake-dialog').evaluate(dialog => dialog.classList.contains('snake-expanded')), false, 'Exit cleans up expanded state');
      await page.locator('[data-snake-open]').click();
      assert.equal(await fullscreen.innerText(), 'Fullscreen', 'Reopening starts in the normal dialog');
      assert.equal((await read(page)).score, 0, 'Reopening starts a fresh run');
      results.push({ apiMode, earnedScore: expected.score, nativeState, desktop, responsive });
      await context.close();
      console.log(`PASS Snake fullscreen: ${apiMode}, earned-score preservation, repeated entry/exit, keyboard, responsive controls`);
    }

    // Fullscreen resolves asynchronously. Closing the game must invalidate an
    // in-flight request, including one whose native transition has already begun.
    for (const delayedMode of ['native', 'rejected']) {
      const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
      const page = await context.newPage();
      page.setDefaultTimeout(10000);
      page.setDefaultNavigationTimeout(30000);
      page.on('pageerror', error => errors.push(`delayed ${delayedMode}: ${error.message}`));
      await page.addInitScript(mode => {
        window.requestAnimationFrame = () => 0;
        window.cancelAnimationFrame = () => {};
        const nativeRequest = Element.prototype.requestFullscreen;
        const supported = Boolean(document.fullscreenEnabled && nativeRequest);
        window.delayedFullscreenTest = { supported, requested: false, nativeReady: false, settled: false };
        if (mode === 'native' && !supported) return;
        if (mode === 'rejected') Object.defineProperty(document, 'fullscreenEnabled', { configurable: true, value: true });
        Object.defineProperty(Element.prototype, 'requestFullscreen', {
          configurable: true,
          value: function (...args) {
            window.delayedFullscreenTest.requested = true;
            // Start the real API inside the click's user activation, then hold
            // the promise completion until the test has clicked Exit.
            const nativeTransition = mode === 'native' ? nativeRequest.apply(this, args) : Promise.resolve();
            const gate = new Promise(resolve => { window.releaseDelayedFullscreen = resolve; });
            return nativeTransition.then(() => {
              window.delayedFullscreenTest.nativeReady = true;
              return gate;
            }).then(() => {
              window.delayedFullscreenTest.settled = true;
              if (mode === 'rejected') throw new TypeError('Deferred fullscreen rejection');
            });
          }
        });
      }, delayedMode);
      await page.goto(preview);
      const supported = await page.evaluate(() => window.delayedFullscreenTest.supported);
      if (delayedMode === 'native' && !supported) {
        results.push({ delayedMode, skipped: 'Native fullscreen unavailable; deferred rejection is tested separately' });
        await context.close();
        continue;
      }
      await page.locator('[data-snake-open]').click();
      await page.locator('[data-snake-fullscreen]').click();
      await waitExpanded(page, true);
      await page.waitForFunction(() => window.delayedFullscreenTest.nativeReady, null, { polling: 50 });
      assert.equal(await page.evaluate(() => window.delayedFullscreenTest.settled), false, 'Fullscreen request is still pending before Exit');
      if (delayedMode === 'native') assert.equal(await page.evaluate(() => document.fullscreenElement?.tagName), 'HTML');
      await page.locator('[data-snake-exit]').click();
      assert.equal(await page.locator('.snake-dialog').evaluate(dialog => dialog.open), false, 'Exit closes the game before the pending request settles');
      assert.equal(await page.evaluate(() => window.delayedFullscreenTest.settled), false, 'Exit does not need to wait for the request');
      await page.evaluate(() => window.releaseDelayedFullscreen());
      await page.waitForFunction(() => window.delayedFullscreenTest.settled && !document.fullscreenElement, null, { polling: 50 });
      await page.waitForTimeout(120);
      assert.equal(await page.locator('.snake-dialog').evaluate(dialog => dialog.open || dialog.classList.contains('snake-expanded')), false, 'Late fullscreen completion cannot reopen or strand the dialog');
      assert.equal((await read(page)).mode, 'ambient', 'Late completion leaves the game exited');
      await page.locator('[data-snake-open]').click();
      assert.equal(await page.locator('[data-snake-fullscreen]').innerText(), 'Fullscreen', 'Game can be reopened normally after pending cancellation');
      results.push({ delayedMode, pendingExit: true, lateCompletionCleanedUp: true });
      await context.close();
      console.log(`PASS Snake fullscreen: Exit while ${delayedMode} request is pending`);
    }
    assert.deepEqual(errors, []);
    fs.writeFileSync(`${output}/snake-fullscreen-verification.json`, JSON.stringify({ passed: true, browser: browserName, results, errors }, null, 2));
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exit(1); });
