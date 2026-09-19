const assert = require('node:assert/strict');
const fs = require('node:fs');
const playwright = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = process.env.TDS_PREVIEW_URL || 'http://127.0.0.1:4174/';
const output = process.env.TDS_OUTPUT_DIR || 'output/snake-score';
const storageKey = 'tds-snake-best-v2';
const moves = [
  { x: 0, y: -1, key: 'ArrowUp', name: 'up' },
  { x: 1, y: 0, key: 'ArrowRight', name: 'right' },
  { x: 0, y: 1, key: 'ArrowDown', name: 'down' },
  { x: -1, y: 0, key: 'ArrowLeft', name: 'left' }
];

const read = page => page.evaluate(() => JSON.parse(window.render_game_to_text()));

function firstMove(state) {
  const occupied = new Set(state.snake.body.slice(0, -1).map(cell => `${cell.x},${cell.y}`));
  const current = moves.find(move => move.name === state.snake.direction);
  const queue = [{ ...state.snake.head, first: null }];
  const seen = new Set([`${state.snake.head.x},${state.snake.head.y}`]);
  for (let i = 0; i < queue.length; i++) {
    const cell = queue[i];
    for (const move of moves) {
      if (!cell.first && move.x + current.x === 0 && move.y + current.y === 0) continue;
      const next = {
        x: (cell.x + move.x + state.cols) % state.cols,
        y: (cell.y + move.y + state.rows) % state.rows,
        first: cell.first || move
      };
      const key = `${next.x},${next.y}`;
      if (seen.has(key) || occupied.has(key)) continue;
      if (next.x === state.food.x && next.y === state.food.y) return next.first;
      seen.add(key);
      queue.push(next);
    }
  }
  throw new Error('No clear path to food');
}

async function advanceOne(page, useClock = false) {
  const before = await read(page);
  for (let frame = 0; frame < 14; frame++) {
    if (useClock) await page.clock.runFor(16);
    else await page.evaluate(() => window.advanceTime(16));
    const state = await read(page);
    if (state.mode !== 'playing' || state.shield !== before.shield || state.snake.head.x !== before.snake.head.x || state.snake.head.y !== before.snake.head.y) return state;
  }
  throw new Error(`Active game did not advance one cell: ${JSON.stringify({ before, after: await read(page) })}`);
}

async function eatFood(page, useClock = false) {
  let state = await read(page);
  const previous = state.score;
  for (let step = 0; step < 150 && state.score === previous; step++) {
    await page.keyboard.press(firstMove(state).key);
    state = await advanceOne(page, useClock);
    assert.equal(state.mode, 'playing', 'Clear path to food must keep the run active');
  }
  assert(state.score > previous, 'Eating actual food must award points');
  return state;
}

async function collide(page, useClock = false) {
  let state = await read(page);
  assert.equal(state.shield, 0, 'Collision fixture must not have a protective shield');
  // Four clockwise moves form a square and return to an occupied body cell.
  for (let turn = 0; turn < 4 && state.mode === 'playing'; turn++) {
    const index = moves.findIndex(move => move.name === state.snake.direction);
    await page.keyboard.press(moves[(index + 1) % moves.length].key);
    state = await advanceOne(page, useClock);
  }
  assert.equal(state.mode, 'over', 'An unprotected self-collision must end the run');
  return state;
}

async function assertScoreboard(page, score, best) {
  const state = await read(page);
  assert.equal(state.score, score, 'Engine score must match the current/final run');
  assert.equal(state.best, best, 'Engine Best must retain the highest earned score');
  assert.equal(await page.locator('[data-snake-score]').textContent(), String(score), 'Visible Score must match the engine');
  assert.equal(await page.locator('[data-snake-best]').textContent(), String(best), 'Visible Best must match the engine');
}

async function assertFreshRun(page, best) {
  const state = await read(page);
  assert.equal(state.mode, 'playing');
  assert.equal(state.streak, 0, 'Replay clears the previous combo');
  assert.equal(state.level, 1, 'Replay starts at level one');
  assert.equal(state.shield, 0, 'Replay clears the previous shield');
  assert.equal(state.focusActive, false, 'Replay clears previous powerups');
  await assertScoreboard(page, 0, best);
}

(async () => {
  fs.mkdirSync(output, { recursive: true });
  const browser = await playwright[process.env.TDS_BROWSER || 'chromium'].launch({
    headless: true,
    ...(process.env.TDS_BROWSER_PATH ? { executablePath: process.env.TDS_BROWSER_PATH } : {})
  });
  const errors = [];
  const trackErrors = page => page.on('pageerror', error => errors.push(error.message));
  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
    await context.addInitScript(() => {
      window.requestAnimationFrame = () => 0;
      window.cancelAnimationFrame = () => {};
    });
    const page = await context.newPage();
    trackErrors(page);
    await page.goto(base);
    await page.locator('[data-snake-open]').click();
    await assertFreshRun(page, 0);

    let earned = await eatFood(page);
    assert.equal(earned.score, 10, 'The first snack of the first run is worth ten points');
    earned = await eatFood(page);
    assert(earned.score > 10, 'Use a nontrivial record to detect replay carryover');
    let best = earned.score;
    await assertScoreboard(page, earned.score, best);
    assert.equal(await page.evaluate(key => Number(localStorage.getItem(key)), storageKey), best, 'A new record is persisted as soon as it is earned');

    const over = await collide(page);
    best = Math.max(best, over.score);
    assert.equal(over.lastRunScore, over.score, 'Game over captures the actual final score');
    await assertScoreboard(page, over.score, best);
    assert.equal(await page.locator('[data-snake-pause]').textContent(), 'Play again');
    assert.equal(await page.locator('[data-snake-restart]').isVisible(), false);
    await page.screenshot({ path: `${output}/snake-scored-game-over.png` });

    const assertStillOver = async label => {
      const current = await read(page);
      assert.equal(current.mode, 'over', `${label}: directional input cannot restart a finished run`);
      assert.deepEqual(current.snake, over.snake, `${label}: the final board stays frozen`);
      assert.equal(current.lastRunScore, over.score, `${label}: final score stays frozen`);
      await assertScoreboard(page, over.score, best);
    };
    await page.evaluate(() => window.advanceTime(5000));
    await assertStillOver('elapsed time');
    for (const key of [...moves.map(move => move.key), 'w', 'a', 's', 'd']) {
      await page.keyboard.press(key);
      await page.evaluate(keyValue => window.dispatchEvent(new KeyboardEvent('keydown', { key: keyValue, repeat: true, bubbles: true })), key);
      await page.evaluate(() => window.advanceTime(250));
      await assertStillOver(key);
    }
    for (const move of moves) {
      const button = page.locator(`[data-snake-direction="${move.name}"]`);
      assert.equal(await button.isDisabled(), true, 'Finished runs disable directional controls');
      await button.dispatchEvent('click');
      await assertStillOver(`direction pad ${move.name}`);
    }
    await page.evaluate(() => {
      const stage = document.querySelector('.snake-stage');
      // Synthetic gestures exercise the actual handlers without claiming an OS pointer.
      const capture = stage.setPointerCapture;
      stage.setPointerCapture = () => {};
      try {
        stage.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 7, pointerType: 'touch', clientX: 100, clientY: 100, bubbles: true }));
        stage.dispatchEvent(new PointerEvent('pointerup', { pointerId: 7, pointerType: 'touch', clientX: 160, clientY: 100, bubbles: true }));
      } finally { stage.setPointerCapture = capture; }
    });
    await assertStillOver('touch swipe');

    // Use the visible replay button, not only the keyboard shortcut.
    await page.locator('[data-snake-pause]').click();
    await assertFreshRun(page, best);
    await page.screenshot({ path: `${output}/snake-fresh-replay.png` });
    assert.equal((await eatFood(page)).score, 10, 'The next run starts scoring at ten, without the previous run or combo');
    await collide(page);
    await assertScoreboard(page, (await read(page)).lastRunScore, best);
    await page.locator('[data-snake-pause]').click();
    await assertFreshRun(page, best);

    // Restart an active, record-setting run, then verify the record survives reload.
    let record = await read(page);
    for (let snack = 0; record.score <= best && snack < 6; snack++) record = await eatFood(page);
    assert(record.score > best, 'The active restart fixture establishes a new record');
    best = record.score;
    await page.locator('[data-snake-restart]').click();
    await assertFreshRun(page, best);
    assert.equal(await page.evaluate(key => Number(localStorage.getItem(key)), storageKey), best, 'Manual Restart cannot discard a new Best');
    await page.reload();
    assert.equal((await read(page)).best, best, 'Best survives a page reload');
    await page.locator('[data-snake-open]').click();
    await assertFreshRun(page, best);
    await page.keyboard.press('Escape');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.evaluate(() => window.advanceTime(15000));
    const ambient = await read(page);
    assert.equal(ambient.mode, 'ambient');
    assert.equal(ambient.score, 0, 'Decorative ambient food cannot add to player score');
    assert.equal(ambient.best, best, 'Decorative ambient play cannot alter Best');
    await context.close();

    // Exercise the production frame callback and timer scheduling, rather than advanceTime.
    const rafContext = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'no-preference' });
    const rafPage = await rafContext.newPage();
    trackErrors(rafPage);
    await rafPage.clock.install({ time: new Date('2026-09-19T12:00:00Z') });
    await rafPage.goto(base);
    await rafPage.clock.pauseAt(new Date('2026-09-19T12:01:00Z'));
    await rafPage.locator('[data-snake-open]').dispatchEvent('click');
    const rafEarned = await eatFood(rafPage, true);
    const rafOver = await collide(rafPage, true);
    assert(rafEarned.score > 0);
    await rafPage.clock.runFor(5000);
    await assertScoreboard(rafPage, rafOver.score, rafOver.score);
    assert.equal((await read(rafPage)).mode, 'over', 'Production animation frames cannot continue a finished run');
    await rafPage.locator('[data-snake-pause]').dispatchEvent('click');
    await assertFreshRun(rafPage, rafOver.score);
    assert.equal((await eatFood(rafPage, true)).score, 10, 'The production frame loop also starts replay scoring from zero');
    await rafContext.close();

    // Reach a real generated powerup through normal controls; no engine state setters.
    const powerContext = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
    await powerContext.addInitScript(() => {
      window.requestAnimationFrame = () => 0;
      window.cancelAnimationFrame = () => {};
    });
    const powerPage = await powerContext.newPage();
    trackErrors(powerPage);
    await powerPage.goto(base);
    await powerPage.locator('[data-snake-open]').click();
    let powered = await read(powerPage);
    let collectedPowerups = 0;
    for (let run = 0; run < 10 && powered.shield === 0; run++) {
      if (run > 0) await powerPage.locator('[data-snake-restart]').click();
      for (let snack = 0; snack < 5 && powered.shield === 0; snack++) {
        powered = await eatFood(powerPage);
        if (!powered.powerup) continue;
        const target = { ...powered.powerup };
        for (let step = 0; step < 100 && powered.powerup && powered.shield === 0; step++) {
          const previous = powered;
          await powerPage.keyboard.press(firstMove({ ...powered, food: target }).key);
          powered = await advanceOne(powerPage);
          assert.equal(powered.mode, 'playing', 'Navigating to a powerup must keep the run active');
          if (powered.snake.head.x === target.x && powered.snake.head.y === target.y) {
            assert.equal(powered.score, previous.score + 25, 'Collecting a powerup awards exactly twenty-five points');
            assert.equal(powered.best, Math.max(previous.best, powered.score), 'Powerup points immediately update Best');
            assert.equal(await powerPage.evaluate(key => Number(localStorage.getItem(key)), storageKey), powered.best, 'Powerup record is persisted immediately');
            collectedPowerups++;
            break;
          }
        }
      }
    }
    assert(powered.shield > 0, 'The bounded natural-play fixture must collect a generated shield');
    let shieldUsed = false;
    for (let turn = 0; turn < 4 && !shieldUsed; turn++) {
      const previous = powered;
      const index = moves.findIndex(move => move.name === powered.snake.direction);
      await powerPage.keyboard.press(moves[(index + 1) % moves.length].key);
      powered = await advanceOne(powerPage);
      assert.equal(powered.mode, 'playing', 'A shield protects one collision without ending the run');
      shieldUsed = powered.shield < previous.shield;
      if (shieldUsed) {
        assert.equal(powered.score, previous.score, 'Using a shield preserves the same run score');
        assert.equal(powered.best, previous.best, 'Using a shield preserves Best');
        assert.match(await powerPage.locator('[data-snake-status]').textContent(), /Shield used/);
        const body = powered.snake.body;
        assert.equal(new Set(body.map(cell => `${cell.x},${cell.y}`)).size, body.length, 'Protected collision produces a nonoverlapping snake');
        for (let cell = 1; cell < body.length; cell++) {
          const dx = Math.abs(body[cell].x - body[cell - 1].x);
          const dy = Math.abs(body[cell].y - body[cell - 1].y);
          assert.equal(Math.min(dx, powered.cols - dx) + Math.min(dy, powered.rows - dy), 1, 'Protected collision leaves the whole snake connected');
        }
      }
    }
    assert(shieldUsed, 'The square collision must consume the shield');
    const powerOver = await collide(powerPage);
    await assertScoreboard(powerPage, powerOver.score, powerOver.best);
    await powerPage.locator('[data-snake-pause]').click();
    await assertFreshRun(powerPage, powerOver.best);
    assert.equal((await eatFood(powerPage)).score, 10, 'A powered previous run cannot affect the next run');
    await powerContext.close();

    // A browser that refuses storage must still have correct, separate runs in memory.
    const blockedContext = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
    await blockedContext.addInitScript(key => {
      window.requestAnimationFrame = () => 0;
      window.cancelAnimationFrame = () => {};
      const get = Storage.prototype.getItem;
      const set = Storage.prototype.setItem;
      Storage.prototype.getItem = function(name) {
        if (name === key) throw new DOMException('Storage blocked by test', 'SecurityError');
        return get.call(this, name);
      };
      Storage.prototype.setItem = function(name, value) {
        if (name === key) throw new DOMException('Storage blocked by test', 'SecurityError');
        return set.call(this, name, value);
      };
    }, storageKey);
    const blockedPage = await blockedContext.newPage();
    trackErrors(blockedPage);
    await blockedPage.goto(base);
    await blockedPage.locator('[data-snake-open]').click();
    await eatFood(blockedPage);
    const blockedOver = await collide(blockedPage);
    await assertScoreboard(blockedPage, blockedOver.score, blockedOver.score);
    await blockedPage.locator('[data-snake-pause]').click();
    await assertFreshRun(blockedPage, blockedOver.score);
    assert.equal((await eatFood(blockedPage)).score, 10, 'Storage failure cannot leak the previous run into replay');
    await blockedContext.close();

    assert.deepEqual(errors, [], 'Scoring and replay must not raise browser errors');
    fs.writeFileSync(`${output}/snake-score-verification.json`, JSON.stringify({
      passed: true,
      highestScore: best,
      collectedPowerups,
      checks: ['instant visible/persisted Best', 'nonzero self collision', 'frozen final score', 'repeated arrows and WASD', 'direction pad and swipe after loss', 'actual Play again button', 'fresh ten-point snack', 'multiple runs', 'active restart retains Best', 'reload persistence', 'ambient score isolation', 'production RAF callback through controlled clock', 'natural powerup scoring', 'shield collision and coherent board', 'blocked storage'],
      errors
    }, null, 2));
    console.log('PASS Snake score lifecycle: earned records, frozen game over, fresh replay, persistence, RAF and storage failure');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exit(1); });
