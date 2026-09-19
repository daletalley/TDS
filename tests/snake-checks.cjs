const assert = require('node:assert/strict');
const fs = require('node:fs');
const output = process.env.TDS_OUTPUT_DIR || 'output/playwright';
fs.mkdirSync(output, { recursive: true });
const playwright = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browserType = playwright[process.env.TDS_BROWSER || 'chromium'];
const launchOptions = { headless: true, ...(process.env.TDS_BROWSER_PATH ? { executablePath: process.env.TDS_BROWSER_PATH } : {}) };
(async () => {
  const browser = await browserType.launch(launchOptions);
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
    // Freeze real RAF for deterministic movement through the engine's existing test hook.
    await page.addInitScript(() => { window.requestAnimationFrame = () => 0; window.cancelAnimationFrame = () => {}; });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const read = () => page.evaluate(() => JSON.parse(window.render_game_to_text()));
    await page.goto(process.env.TDS_PREVIEW_URL || 'http://127.0.0.1:4174/');
    const initial = await read();
    await page.evaluate(() => window.advanceTime(1000));
    assert.deepEqual((await read()).snake.head, initial.snake.head, 'Reduced-motion ambient remains still');
    await page.locator('[data-snake-open]').click();
    assert.equal((await read()).mode, 'playing');
    const moves = [{ x: 0, y: -1, key: 'ArrowUp', name: 'up' }, { x: 1, y: 0, key: 'ArrowRight', name: 'right' }, { x: 0, y: 1, key: 'ArrowDown', name: 'down' }, { x: -1, y: 0, key: 'ArrowLeft', name: 'left' }];
    function firstMove(state) {
      const start = state.snake.head;
      const occupied = new Set(state.snake.body.slice(0, -1).map(p => `${p.x},${p.y}`));
      const current = moves.find(m => m.name === state.snake.direction);
      const queue = [{ ...start, first: null }];
      const seen = new Set([`${start.x},${start.y}`]);
      while (queue.length) {
        const cell = queue.shift();
        for (const move of moves) {
          if (!cell.first && move.x + current.x === 0 && move.y + current.y === 0) continue;
          const next = { x: (cell.x + move.x + state.cols) % state.cols, y: (cell.y + move.y + state.rows) % state.rows, first: cell.first || move };
          const key = `${next.x},${next.y}`;
          if (seen.has(key) || occupied.has(key)) continue;
          if (next.x === state.food.x && next.y === state.food.y) return next.first;
          seen.add(key); queue.push(next);
        }
      }
      throw new Error('No path to initial food');
    }
    let state = await read();
    for (let steps = 0; state.score === 0 && steps < 100; steps++) {
      const next = firstMove(state);
      await page.keyboard.press(next.key);
      await page.evaluate(() => {
        const before = JSON.parse(window.render_game_to_text()).snake.head;
        for (let i = 0; i < 12; i++) {
          window.advanceTime(16);
          const after = JSON.parse(window.render_game_to_text());
          if (after.mode !== 'playing' || before.x !== after.snake.head.x || before.y !== after.snake.head.y) return;
        }
      });
      state = await read();
      assert.equal(state.mode, 'playing', 'No unexpected collision while following a clear path');
    }
    assert(state.score > 0, 'Eating real food increases the score');
    const earnedScore = state.score;
    await page.keyboard.press('Space');
    const paused = await read();
    assert.equal(paused.mode, 'paused');
    await page.evaluate(() => window.advanceTime(2000));
    assert.deepEqual((await read()).snake.head, paused.snake.head);
    await page.locator('[data-snake-pause]').click();
    await page.setViewportSize({ width: 390, height: 844 });
    // This suite freezes page RAF; use a timer to observe the resize in every engine.
    await page.waitForFunction(() => JSON.parse(window.render_game_to_text()).mode === 'paused', null, { polling: 50 });
    assert.equal((await read()).score, earnedScore, 'Resizing explicitly pauses and preserves score');
    await page.locator('[data-snake-pause]').click();
    await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, value: true }); document.dispatchEvent(new Event('visibilitychange')); });
    assert.equal((await read()).mode, 'paused');
    await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, value: false }); document.dispatchEvent(new Event('visibilitychange')); });
    assert.equal((await read()).mode, 'paused', 'Returning to the tab requires intentional resume');
    await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(() => Number(localStorage.getItem('tds-snake-best-v2'))), earnedScore);
    await page.reload();
    assert.equal((await read()).best, earnedScore, 'Best score survives reload');
    await page.locator('[data-snake-open]').click();
    await page.keyboard.press('r');
    assert.equal((await read()).score, 0, 'Restart clears the current score');
    assert.equal((await read()).best, earnedScore);
    await page.screenshot({ path: `${output}/snake-playing-390.png` });
    for (const key of ['ArrowDown', 'ArrowLeft', 'ArrowUp']) {
      await page.keyboard.press(key);
      await page.evaluate(() => {
        const before = JSON.parse(window.render_game_to_text()).snake.head;
        for (let i = 0; i < 12; i++) {
          window.advanceTime(16);
          const after = JSON.parse(window.render_game_to_text());
          if (after.mode !== 'playing' || before.x !== after.snake.head.x || before.y !== after.snake.head.y) return;
        }
      });
    }
    assert.equal((await read()).mode, 'over', 'Self collision reaches the original game-over state');
    assert.equal(await page.locator('[data-snake-restart]').isVisible(), false, 'Game over has one replay action');
    assert.equal(await page.locator('[data-snake-pause]').innerText(), 'Play again');
    await page.screenshot({ path: `${output}/snake-game-over-390.png` });
    await page.keyboard.press('Enter');
    assert.equal((await read()).mode, 'playing', 'Enter starts another run');
    await page.keyboard.press('Escape');
    assert.deepEqual(errors, []);
    fs.writeFileSync(`${output}/snake-verification.json`, JSON.stringify({ passed: true, earnedScore, checks: ['reduced motion', 'movement', 'food/scoring', 'pause/resume', 'resize', 'visibility lifecycle', 'score persistence', 'restart', 'self collision', 'game-over restart'], errors }, null, 2));
    console.log('PASS Snake: real movement, scoring, pause, resize, visibility, persistence and restart');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exit(1); });
