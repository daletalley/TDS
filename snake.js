(() => {
  function mountSnake() {
  const canvas = document.getElementById('snake-field');
  if (!canvas) return;
  const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
  let reduced = motionPreference.matches;

  const ambientHost = canvas.closest('.hero-ambient');
  const ctx = canvas.getContext('2d', { alpha: true });
  if (!ctx) return;

  const CELL = 24;
  const START_LENGTH = 8;
  const IDLE_RESET_MS = 22000;
  const COMBO_WINDOW_MS = 3800;
  const POWERUP_MS = 6500;
  const TICK_AMBIENT = 185;
  const TICK_PLAY = 104;
  const TICK_FOCUS = 132;
  const MAX_AMBIENT_LENGTH = 28;
  const MAX_PLAY_LENGTH = 84;
  const OPEN_SPACE_LIMIT = 220;
  const STORAGE_KEY = 'tds-snake-best-v2';
  const DIRECTIONS = [
    { x: 0, y: -1, name: 'up' },
    { x: 1, y: 0, name: 'right' },
    { x: 0, y: 1, name: 'down' },
    { x: -1, y: 0, name: 'left' }
  ];
  const INPUT_KEYS = new Map([
    ['ArrowUp', DIRECTIONS[0]],
    ['w', DIRECTIONS[0]],
    ['ArrowRight', DIRECTIONS[1]],
    ['d', DIRECTIONS[1]],
    ['ArrowDown', DIRECTIONS[2]],
    ['s', DIRECTIONS[2]],
    ['ArrowLeft', DIRECTIONS[3]],
    ['a', DIRECTIONS[3]]
  ]);

  const events = new AbortController();
  const listen = (target, type, handler, options = {}) => target.addEventListener(type, handler, { ...options, signal: events.signal });
  const originalSlot = document.createComment('Snake background canvas');
  canvas.before(originalSlot);
  const launchers = [...document.querySelectorAll('[data-snake-open]')];
  let generatedLauncher = null;
  if (!launchers.length) {
    generatedLauncher = document.createElement('button');
    generatedLauncher.type = 'button';
    generatedLauncher.className = 'snake-launcher';
    generatedLauncher.textContent = 'Play Snake';
    document.body.append(generatedLauncher);
    launchers.push(generatedLauncher);
  }
  launchers.forEach(button => button.setAttribute('aria-haspopup', 'dialog'));
  const dialog = document.createElement('dialog');
  dialog.className = 'snake-dialog';
  dialog.setAttribute('aria-labelledby', 'snake-title');
  dialog.setAttribute('aria-describedby', 'snake-instructions');
  dialog.innerHTML = `
    <header class="snake-dialog-header">
      <div><p class="snake-eyebrow">You found the break room</p><h2 id="snake-title">Paper Snake</h2></div>
      <button class="snake-button snake-close" type="button" data-snake-exit aria-label="Exit Snake">Exit <span aria-hidden="true">×</span></button>
    </header>
    <div class="snake-dialog-body">
      <div class="snake-scoreboard" aria-label="Game score">
        <p>Score <strong data-snake-score>0</strong></p>
        <p>Best <strong data-snake-best>0</strong></p>
        <p class="snake-level" data-snake-level>Level 1</p>
      </div>
      <div class="snake-stage" tabindex="0" role="group" aria-label="Snake play area" aria-describedby="snake-instructions">
        <div class="snake-stage-message" hidden></div>
      </div>
      <p class="snake-instructions" id="snake-instructions"><span class="snake-keyboard-instructions">Arrow keys to steer, space to pause. </span><span class="snake-touch-instructions">Swipe to steer. </span>Eat the loose paperwork, not your own tail. App tiles count double.</p>
      <div class="snake-direction-pad" aria-label="Direction controls">
        <button class="snake-button" type="button" data-snake-direction="up" aria-label="Move up">↑</button>
        <button class="snake-button" type="button" data-snake-direction="left" aria-label="Move left">←</button>
        <button class="snake-button" type="button" data-snake-direction="down" aria-label="Move down">↓</button>
        <button class="snake-button" type="button" data-snake-direction="right" aria-label="Move right">→</button>
      </div>
      <p class="snake-status" role="status" aria-live="polite" data-snake-status></p>
    </div>
    <footer class="snake-dialog-footer">
      <button class="snake-button snake-primary" type="button" data-snake-pause>Pause</button>
      <button class="snake-button" type="button" data-snake-restart>Restart</button>
      <button class="snake-button" type="button" data-snake-fullscreen aria-pressed="false">Fullscreen</button>
      <span class="snake-exit-hint">Esc to exit</span>
    </footer>`;
  document.body.append(dialog);
  const stage = dialog.querySelector('.snake-stage');
  const stageMessage = dialog.querySelector('.snake-stage-message');
  const scoreLabel = dialog.querySelector('[data-snake-score]');
  const bestLabel = dialog.querySelector('[data-snake-best]');
  const levelLabel = dialog.querySelector('[data-snake-level]');
  const statusLabel = dialog.querySelector('[data-snake-status]');
  const pauseButton = dialog.querySelector('[data-snake-pause]');
  const restartButton = dialog.querySelector('[data-snake-restart]');
  const fullscreenButton = dialog.querySelector('[data-snake-fullscreen]');
  const exitHint = dialog.querySelector('.snake-exit-hint');
  let opener = null;
  let frameId = 0;
  let destroyed = false;
  let pausedAt = 0;
  let hudSignature = '';
  let statusMessage = '';
  let ownsFullscreen = false;
  let expanded = false;
  let fullscreenPending = false;
  let fullscreenRequest = 0;
  let lastFullscreenExit = -Infinity;
  let stageSize = { width: 0, height: 0 };
  let seed = 1337;
  let cols = 0;
  let rows = 0;
  let viewport = { width: 0, height: 0, dpr: 1 };
  let snake = [];
  let direction = DIRECTIONS[1];
  let queuedDirection = DIRECTIONS[1];
  let food = { x: 0, y: 0, kind: 'snack' };
  let powerup = null;
  let sparks = [];
  let floaters = [];
  let avoidRects = [];
  let mode = 'ambient';
  let score = 0;
  let lastRunScore = 0;
  let best = 0;
  let streak = 0;
  let eaten = 0;
  let level = 1;
  let focusUntil = 0;
  let shield = 0;
  let lastInputAt = 0;
  let lastEatAt = 0;
  let tickCarry = 0;
  let lastFrame = 0;
  let hidden = document.hidden;
  let touchStart = null;
  let testingNow = null;

  const now = () => testingNow ?? performance.now();
  const random = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const sameCell = (a, b) => a.x === b.x && a.y === b.y;
  const opposite = (a, b) => a.x + b.x === 0 && a.y + b.y === 0;
  const cellKey = cell => `${cell.x}:${cell.y}`;
  const wrapCell = cell => ({
    x: (cell.x + cols) % cols,
    y: (cell.y + rows) % rows
  });
  const cellCenter = cell => ({ x: cell.x * CELL + CELL / 2, y: cell.y * CELL + CELL / 2 });
  const isTyping = target => target instanceof Element && (target.matches('input, textarea, select') || target.isContentEditable || Boolean(target.closest('[contenteditable]:not([contenteditable="false"])')));
  const isPlaying = () => mode === 'playing' || mode === 'paused' || mode === 'over';
  const hasFocus = () => mode === 'playing' && now() < focusUntil;

  // The site's own colours: the dark desk from the apps section, its paper scraps, and the four apps' icon colours.
  const colors = {
    desk: '#17181b', grid: 'rgba(255,255,255,.045)', gridStrong: 'rgba(255,255,255,.075)',
    papers: ['#f6d35b', '#fbf5ea', '#f2b8a2', '#bfe0f2', '#d3e9a6'], edge: 'rgba(17,20,24,.38)',
    head: '#f6d35b', food: '#fbf5ea', foodLine: '#8a8f99', power: '#c7b8ff', shield: '#8fdcb4',
    apps: ['#ffc21a', '#93e25e', '#c8352b', '#6c4bf0'], ink: '#111418', muted: '#8a8f99', paper: '#17181b'
  };
  const palette = () => colors;

  const syncHud = () => {
    if (mode === 'ambient') return;
    const signature = [mode, score, best, level, shield, hasFocus(), lastRunScore, statusMessage].join(':');
    if (signature === hudSignature) return;
    hudSignature = signature;
    scoreLabel.textContent = String(mode === 'over' ? lastRunScore : score);
    bestLabel.textContent = String(best);
    levelLabel.textContent = `${hasFocus() ? 'Focus' : `Level ${level}`}${shield ? ` · Shield ${shield}` : ''}`;
    pauseButton.textContent = mode === 'paused' ? 'Resume' : mode === 'over' ? 'Play again' : 'Pause';
    // Once a run ends, Play again already starts a fresh game.
    const returnFocus = mode === 'over' && document.activeElement === restartButton;
    restartButton.hidden = mode === 'over';
    dialog.querySelectorAll('[data-snake-direction]').forEach(button => { button.disabled = mode === 'over'; });
    if (returnFocus) pauseButton.focus({ preventScroll: true });
    stageMessage.hidden = mode === 'playing';
    stageMessage.textContent = mode === 'over' ? `${lastRunScore} scraps filed.` : 'Paused';
    const message = mode === 'over' ? `Game over. Score ${lastRunScore}. Select Play again to restart.` : statusMessage;
    if (statusLabel.textContent !== message) statusLabel.textContent = message;
  };

  const occupied = (includeTail = true) => new Set((includeTail ? snake : snake.slice(0, -1)).map(cellKey));
  const gridDistance = (a, b) => {
    const dx = Math.abs(a.x - b.x);
    const dy = Math.abs(a.y - b.y);
    return Math.min(dx, cols - dx) + Math.min(dy, rows - dy);
  };
  const cellVisible = cell => {
    const center = cellCenter(cell);
    return center.x >= CELL / 2 && center.x <= viewport.width - CELL / 2 && center.y >= CELL / 2 && center.y <= viewport.height - CELL / 2;
  };
  const inAvoidRect = cell => {
    const center = cellCenter(cell);
    return avoidRects.some(rect => center.x > rect.left && center.x < rect.right && center.y > rect.top && center.y < rect.bottom);
  };
  const openSpaceFrom = (start, blocked = occupied(false), limit = OPEN_SPACE_LIMIT) => {
    const seen = new Set([cellKey(start)]);
    const queue = [start];
    const maxCells = Math.min(cols * rows, limit);

    while (queue.length && seen.size < maxCells) {
      const cell = queue.shift();
      DIRECTIONS.forEach(move => {
        const next = wrapCell({ x: cell.x + move.x, y: cell.y + move.y });
        const key = cellKey(next);
        if (seen.has(key) || blocked.has(key) || !cellVisible(next)) return;
        seen.add(key);
        queue.push(next);
      });
    }

    return seen.size;
  };
  const exitsFrom = (cell, blocked = occupied(false)) => DIRECTIONS.reduce((total, move) => {
    const next = wrapCell({ x: cell.x + move.x, y: cell.y + move.y });
    return total + (!blocked.has(cellKey(next)) && cellVisible(next) && !inAvoidRect(next) ? 1 : 0);
  }, 0);
  const tailReachableFrom = (start, blocked = occupied(false)) => {
    const tail = snake[snake.length - 1];
    if (!tail) return true;

    const tailKey = cellKey(tail);
    const seen = new Set([cellKey(start)]);
    const queue = [start];

    while (queue.length && seen.size < OPEN_SPACE_LIMIT) {
      const cell = queue.shift();
      if (cellKey(cell) === tailKey) return true;
      DIRECTIONS.forEach(move => {
        const next = wrapCell({ x: cell.x + move.x, y: cell.y + move.y });
        const key = cellKey(next);
        if (seen.has(key) || (blocked.has(key) && key !== tailKey) || !cellVisible(next)) return;
        seen.add(key);
        queue.push(next);
      });
    }

    return false;
  };

  const readAvoidRects = () => {
    if (isPlaying()) { avoidRects = []; return; }
    const margin = CELL;
    const origin = canvas.getBoundingClientRect();
    avoidRects = [...document.querySelectorAll('.tds-foot__brand,.tds-foot__col a,.tds-foot__col span,.tds-foot__base span,[data-snake-open]')]
      .map(node => node.getBoundingClientRect())
      .filter(rect => rect.width > 0 && rect.height > 0)
      .map(rect => ({
        left: rect.left - origin.left - margin,
        right: rect.right - origin.left + margin,
        top: rect.top - origin.top - margin,
        bottom: rect.bottom - origin.top + margin
      }));
  };

  const emitSparks = (cell, count, color) => {
    if (reduced) return;
    const center = cellCenter(cell);
    for (let i = 0; i < count; i += 1) {
      const angle = random() * Math.PI * 2;
      const speed = 22 + random() * 80;
      sparks.push({
        x: center.x,
        y: center.y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 360 + random() * 420,
        age: 0,
        size: 2 + random() * 4,
        color
      });
    }
    sparks = sparks.slice(-96);
  };

  const addFloater = (cell, text, color) => {
    if (reduced) return;
    const center = cellCenter(cell);
    floaters.push({ x: center.x, y: center.y, text, color, age: 0, life: 860 });
    floaters = floaters.slice(-8);
  };

  const randomFreeCell = ({ nearHead = false, radius = 12, avoidContent = true, minDistance = 5 } = {}) => {
    const taken = occupied();
    if (powerup) taken.add(cellKey(powerup));
    if (food) taken.add(cellKey(food));
    const head = snake[0] || { x: Math.floor(cols / 2), y: Math.floor(rows / 2) };

    for (let i = 0; i < 160; i += 1) {
      const candidate = nearHead && i < 84
        ? wrapCell({
            x: head.x + Math.floor((random() * 2 - 1) * radius),
            y: head.y + Math.floor((random() * 2 - 1) * Math.max(4, radius * .72))
          })
        : {
            x: Math.floor(random() * cols),
            y: Math.floor(random() * rows)
          };
      const farEnough = gridDistance(candidate, head) >= minDistance;
      const openEnough = openSpaceFrom(candidate, taken, 72) > Math.min(46, snake.length + 12);
      if (cellVisible(candidate) && !taken.has(cellKey(candidate)) && farEnough && openEnough && (!avoidContent || !inAvoidRect(candidate))) {
        return candidate;
      }
    }

    for (let y = 0; y < rows; y += 1) {
      for (let x = 0; x < cols; x += 1) {
        const candidate = { x, y };
        if (cellVisible(candidate) && !taken.has(cellKey(candidate)) && (!avoidContent || !inAvoidRect(candidate))) {
          return candidate;
        }
      }
    }

    return { x: Math.max(1, Math.floor(cols / 2)), y: Math.max(1, Math.floor(rows / 2)) };
  };

  const placeFood = () => {
    const bonus = mode === 'playing' && streak > 0 && streak % 5 === 0;
    food = {
      ...randomFreeCell({
        nearHead: true,
        radius: bonus ? 16 : 10,
        avoidContent: true,
        minDistance: Math.min(10, Math.max(4, snake.length * .24))
      }),
      kind: bonus ? 'bonus' : 'snack'
    };
  };

  const maybePlacePowerup = (force = false) => {
    if (!force && (mode !== 'playing' || powerup || eaten < 2 || random() > .28)) return;
    const roll = random();
    powerup = {
      ...randomFreeCell({ nearHead: true, radius: 18, avoidContent: true, minDistance: 7 }),
      kind: roll > .54 ? 'focus' : 'shield',
      expiresAt: now() + POWERUP_MS
    };
  };

  const readBest = () => {
    try {
      const stored = Number(window.localStorage?.getItem(STORAGE_KEY) || 0);
      return Number.isFinite(stored) && stored > 0 ? stored : 0;
    } catch {
      return 0;
    }
  };

  const saveBest = value => {
    // Read the saved record too, so another open tab cannot lose a higher best.
    best = Math.max(best, value, readBest());
    try {
      window.localStorage?.setItem(STORAGE_KEY, String(best));
    } catch {
      // Local storage can be unavailable in strict browser modes.
    }
  };

  const resetScore = () => {
    score = 0;
    lastRunScore = 0;
    streak = 0;
    eaten = 0;
    level = 1;
    lastEatAt = 0;
  };

  const resetSnake = ({ play = false, keepScore = false } = {}) => {
    readAvoidRects();
    const start = {
      x: Math.min(cols - 1, Math.max(5, Math.floor(cols * (play ? .34 : .72)))),
      y: Math.min(rows - 1, Math.max(3, Math.floor(rows * (play ? .42 : .34))))
    };
    direction = DIRECTIONS[1];
    queuedDirection = DIRECTIONS[1];
    snake = Array.from({ length: START_LENGTH }, (_, index) => ({
      x: wrapCell({ x: start.x - index, y: start.y }).x,
      y: start.y
    }));
    powerup = null;
    sparks = [];
    floaters = [];
    focusUntil = 0;
    shield = 0;
    tickCarry = 0;
    if (!keepScore) {
      resetScore();
    }
    placeFood();
  };

  const startPlaying = () => {
    if (mode === 'playing' || !dialog.open) return;
    if (mode === 'over' || mode === 'ambient') resetSnake({ play: true });
    if (mode === 'paused' && pausedAt) {
      const elapsed = now() - pausedAt;
      if (focusUntil) focusUntil += elapsed;
      if (powerup) powerup.expiresAt += elapsed;
      if (lastEatAt) lastEatAt += elapsed;
    }
    mode = 'playing';
    pausedAt = 0;
    lastInputAt = now();
    lastFrame = 0;
    statusMessage = matchMedia('(pointer: coarse)').matches ? 'Playing.' : expanded ? 'Playing. Escape leaves fullscreen.' : 'Playing. Escape exits the game.';
    readAvoidRects();
    syncHud();
    draw();
    scheduleFrame();
  };

  const gameOver = () => {
    if (mode !== 'playing') return;
    if (shield > 0) {
      const remainingShields = shield - 1;
      resetSnake({ play: true, keepScore: true });
      shield = remainingShields;
      statusMessage = 'Shield used. Your run continues.';
      emitSparks(snake[0], 22, palette().shield);
      addFloater(snake[0], 'Shield used', palette().shield);
      syncHud();
      return;
    }
    lastRunScore = score;
    saveBest(score);
    mode = 'over';
    tickCarry = 0;
    lastFrame = 0;
    pausedAt = 0;
    window.cancelAnimationFrame(frameId);
    frameId = 0;
    emitSparks(snake[0], 34, palette().head);
    syncHud();
  };

  const trimSnake = () => {
    const maxLength = Math.min(mode === 'playing' ? MAX_PLAY_LENGTH : MAX_AMBIENT_LENGTH, Math.max(START_LENGTH, cols * rows - 1));
    if (snake.length > maxLength) snake.length = maxLength;
  };

  const safeDirection = (next, { avoidContent = false } = {}) => {
    const head = snake[0];
    if (!head) return false;
    const taken = occupied(false);
    const candidate = wrapCell({ x: head.x + next.x, y: head.y + next.y });
    if (taken.has(cellKey(candidate))) return false;
    if (!cellVisible(candidate)) return false;
    if (avoidContent && inAvoidRect(candidate)) return false;
    return true;
  };

  const ambientDirection = () => {
    // The footer's snake keeps to the empty space around the words; only if it is boxed in does it cross them.
    const choices = clear => [direction, ...DIRECTIONS].filter((option, index, list) => (
      list.findIndex(item => item.x === option.x && item.y === option.y) === index
      && !opposite(option, direction)
      && safeDirection(option, { avoidContent: clear })
    ));
    const clearOptions = choices(true), options = clearOptions.length ? clearOptions : choices(false);
    if (!options.length) return null;

    return options.reduce((bestOption, option) => {
      const scoreMove = move => {
        const candidate = wrapCell({ x: snake[0].x + move.x, y: snake[0].y + move.y });
        const blocked = occupied(false);
        const distance = gridDistance(candidate, food);
        const turnCost = move.x === direction.x && move.y === direction.y ? 0 : 2;
        const contentCost = inAvoidRect(candidate) ? 9 : 0;
        const openSpace = openSpaceFrom(candidate, blocked);
        const exits = exitsFrom(candidate, blocked);
        const spaceTarget = Math.min(OPEN_SPACE_LIMIT, snake.length * 3 + 18);
        const trapCost = openSpace < spaceTarget ? (spaceTarget - openSpace) * 1.25 : 0;
        const exitCost = exits < 2 ? 22 : exits === 2 ? 4 : 0;
        const tailCost = tailReachableFrom(candidate, blocked) ? 0 : 18;
        const spaceBonus = Math.min(openSpace, 112) / 10;
        return distance * 5 + turnCost + contentCost + trapCost + exitCost + tailCost - spaceBonus;
      };
      const current = scoreMove(option);
      const bestScore = scoreMove(bestOption);
      return current < bestScore || (current === bestScore && random() > .66) ? option : bestOption;
    }, options[0]);
  };

  const applySnack = nextHead => {
    const colors = palette();
    const bonus = food.kind === 'bonus';
    // The background demonstration never earns player points or records.
    if (mode === 'playing') {
      const comboAlive = streak > 0 && now() - lastEatAt < COMBO_WINDOW_MS;
      streak = comboAlive ? streak + 1 : 1;
      lastEatAt = now();
      eaten += 1;
      level = 1 + Math.floor(eaten / 6);
      const gained = (bonus ? 45 : 10) + Math.min(40, (streak - 1) * 4);
      score += gained;
      saveBest(score);
      addFloater(nextHead, `+${gained}`, bonus ? colors.power : colors.food);
    }
    emitSparks(nextHead, bonus ? 26 : 15, bonus ? colors.power : colors.food);
    placeFood();
    maybePlacePowerup();
  };

  const applyPowerup = nextHead => {
    if (mode !== 'playing' || !powerup || !sameCell(nextHead, powerup)) return false;
    const colors = palette();
    if (powerup.kind === 'focus') {
      focusUntil = now() + 7000;
      addFloater(nextHead, 'focus', colors.power);
      emitSparks(nextHead, 24, colors.power);
    } else {
      shield = Math.min(2, shield + 1);
      addFloater(nextHead, 'shield', colors.shield);
      emitSparks(nextHead, 24, colors.shield);
    }
    score += 25;
    saveBest(score);
    powerup = null;
    return true;
  };

  const step = () => {
    if (!snake.length || mode === 'paused' || mode === 'over') return;

    const nextDirection = mode === 'playing' ? queuedDirection : ambientDirection();

    if (!nextDirection || (mode !== 'playing' && !safeDirection(nextDirection))) {
      if (mode === 'playing') gameOver();
      else resetSnake();
      return;
    }

    direction = nextDirection;
    queuedDirection = direction;

    const nextHead = wrapCell({
      x: snake[0].x + direction.x,
      y: snake[0].y + direction.y
    });

    const body = occupied(false);
    if (body.has(cellKey(nextHead))) {
      if (mode === 'playing') gameOver();
      else resetSnake();
      return;
    }

    snake.unshift(nextHead);
    let grew = false;

    if (sameCell(nextHead, food)) {
      grew = true;
      applySnack(nextHead);
    }

    if (applyPowerup(nextHead)) grew = true;

    if (!grew) snake.pop();
    trimSnake();

    if (powerup && now() > powerup.expiresAt) powerup = null;
    if (mode === 'playing' && now() - lastInputAt > IDLE_RESET_MS) {
      pauseGame('Paused after a quiet moment. Resume when you’re ready.');
    }
    syncHud();
  };

  const tickRate = () => {
    if (mode !== 'playing') return TICK_AMBIENT;
    const base = hasFocus() ? TICK_FOCUS : TICK_PLAY;
    return Math.max(58, base - Math.max(0, level - 1) * 6 - Math.max(0, snake.length - START_LENGTH) * .4);
  };

  const updateEffects = delta => {
    sparks.forEach(spark => {
      spark.age += delta;
      spark.x += spark.vx * delta / 1000;
      spark.y += spark.vy * delta / 1000;
      spark.vx *= .982;
      spark.vy *= .982;
    });
    sparks = sparks.filter(spark => spark.age < spark.life);

    floaters.forEach(item => {
      item.age += delta;
      item.y -= delta * .026;
    });
    floaters = floaters.filter(item => item.age < item.life);
  };

  const update = deltaMs => {
    if (hidden || mode === 'paused' || mode === 'over' || (reduced && mode === 'ambient')) return;
    tickCarry += deltaMs;
    while ((mode === 'playing' || mode === 'ambient') && tickCarry >= tickRate()) {
      tickCarry -= tickRate();
      step();
    }
    updateEffects(deltaMs);
  };

  const roundRect = (x, y, w, h, r) => {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  };

  const drawGrid = colors => {
    ctx.save();
    for (let x = CELL; x < viewport.width; x += CELL) for (let y = CELL; y < viewport.height; y += CELL) {
      ctx.fillStyle = (x / CELL) % 5 === 0 && (y / CELL) % 5 === 0 ? colors.gridStrong : colors.grid;
      ctx.fillRect(x - 1, y - 1, 2, 2);
    }
    ctx.restore();
  };

  // A scrap of paper: slightly turned, with a soft shadow, the way the papers lie in the apps section.
  const scrap = (x, y, w, h, turn, fill, edge, lift = 2) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(turn);
    ctx.fillStyle = 'rgba(0,0,0,.32)';
    roundRect(-w / 2 + lift * .6, -h / 2 + lift, w, h, 2.5);
    ctx.fill();
    ctx.fillStyle = fill;
    roundRect(-w / 2, -h / 2, w, h, 2.5);
    ctx.fill();
    ctx.strokeStyle = edge;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
  };
  const turnFor = index => Math.sin(index * 12.9898) * .16;

  const drawCollectible = (item, colors) => {
    if (!item) return;
    const center = cellCenter(item);
    const bob = reduced ? 0 : Math.sin(now() / 260) * 1.2;
    const isPower = item.kind === 'focus' || item.kind === 'shield';
    ctx.save();
    if (isPower) {
      const color = item.kind === 'shield' ? colors.shield : colors.power;
      ctx.translate(center.x, center.y + bob);
      ctx.globalAlpha = .22;
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.arc(0, 0, 15, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.2;
      ctx.lineJoin = 'round';
      // Fixed silhouettes tell the two apart without relying on colour.
      ctx.beginPath();
      if (item.kind === 'shield') { ctx.moveTo(0, -9); ctx.lineTo(8, -5); ctx.lineTo(6, 4); ctx.lineTo(0, 9); ctx.lineTo(-6, 4); ctx.lineTo(-8, -5); }
      else { ctx.moveTo(-7, -8); ctx.lineTo(7, -8); ctx.lineTo(0, 0); ctx.lineTo(7, 8); ctx.lineTo(-7, 8); ctx.lineTo(0, 0); }
      ctx.closePath();
      ctx.stroke();
    } else if (item.kind === 'bonus') {
      // A bonus is one of the apps: its icon tile, the thing the paperwork turns into.
      const tint = colors.apps[(item.x + item.y) % colors.apps.length];
      ctx.translate(center.x, center.y + bob);
      ctx.rotate(-.12);
      ctx.fillStyle = 'rgba(0,0,0,.35)';
      roundRect(-9, -7, 19, 19, 5); ctx.fill();
      ctx.fillStyle = tint;
      roundRect(-10, -10, 20, 20, 5); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.85)';
      roundRect(-5, -4, 10, 2.4, 1); ctx.fill();
      roundRect(-5, 1, 7, 2.4, 1); ctx.fill();
    } else {
      // Plain food is a receipt scrap with a few printed lines.
      ctx.translate(center.x, center.y + bob);
      const turn = turnFor(item.x * 7 + item.y);
      scrap(0, 0, 14, 18, turn, colors.food, colors.edge, 2.5);
      ctx.rotate(turn);
      ctx.fillStyle = colors.foodLine;
      [-5, -1.5, 2, 5.5].forEach((y, index) => ctx.fillRect(-4.5, y, index === 3 ? 5 : 9, 1.3));
    }
    ctx.restore();
  };

  const drawSnake = colors => {
    ctx.save();
    for (let i = snake.length - 1; i >= 0; i -= 1) {
      const cell = snake[i];
      const center = cellCenter(cell);
      const head = i === 0;
      const age = i / Math.max(1, snake.length - 1);
      const size = head ? CELL - 3 : CELL - 6 - age * 3;
      ctx.globalAlpha = 1;
      scrap(center.x, center.y, size, size, head ? 0 : turnFor(i), head ? colors.head : colors.papers[i % colors.papers.length], colors.edge, head ? 3 : 2);
      if (head) {
        // The sticky strip along the top, then two ink eyes looking where it's going.
        ctx.fillStyle = 'rgba(0,0,0,.08)';
        ctx.fillRect(center.x - size / 2, center.y - size / 2, size, 4);
        const side = direction.x !== 0 ? { x: 0, y: 1 } : { x: 1, y: 0 };
        ctx.fillStyle = colors.ink;
        ctx.beginPath();
        ctx.arc(center.x + direction.x * 4 + side.x * 4.5, center.y + direction.y * 4 + side.y * 4.5, 2.2, 0, Math.PI * 2);
        ctx.arc(center.x + direction.x * 4 - side.x * 4.5, center.y + direction.y * 4 - side.y * 4.5, 2.2, 0, Math.PI * 2);
        ctx.fill();
        if (shield > 0) {
          ctx.globalAlpha = .5;
          ctx.strokeStyle = colors.shield;
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(center.x, center.y, 18 + (reduced ? 0 : Math.sin(now() / 200) * 2), 0, Math.PI * 2);
          ctx.stroke();
        }
      }
    }
    ctx.restore();
  };

  const drawEffects = () => {
    ctx.save();
    sparks.forEach(spark => {
      const alpha = Math.max(0, 1 - spark.age / spark.life);
      ctx.globalAlpha = alpha * .78;
      ctx.fillStyle = spark.color;
      ctx.beginPath();
      ctx.arc(spark.x, spark.y, spark.size * alpha, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.font = '700 13px Inter, -apple-system, BlinkMacSystemFont, Segoe UI, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    floaters.forEach(item => {
      const alpha = Math.max(0, 1 - item.age / item.life);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = item.color;
      ctx.fillText(item.text, item.x, item.y);
    });
    ctx.restore();
  };

  const draw = () => {
    const colors = palette();
    ctx.clearRect(0, 0, viewport.width, viewport.height);
    if (isPlaying()) {
      ctx.fillStyle = colors.desk;
      ctx.fillRect(0, 0, viewport.width, viewport.height);
      drawGrid(colors);
    }
    drawCollectible(food, colors);
    drawCollectible(powerup, colors);
    drawSnake(colors);
    drawEffects();
    ctx.globalAlpha = 1;
  };

  // The footer's slow snake only moves while the footer is on screen, so it never takes frames from the rest of the page.
  let offscreen = false;
  const shouldAnimate = () => !destroyed && !hidden && (mode === 'playing' || (mode === 'ambient' && !reduced && !offscreen));
  const scheduleFrame = () => {
    if (!frameId && shouldAnimate()) frameId = window.requestAnimationFrame(frame);
  };
  const frame = timestamp => {
    frameId = 0;
    if (!shouldAnimate()) return;
    if (!lastFrame) lastFrame = timestamp;
    const delta = Math.min(80, timestamp - lastFrame);
    lastFrame = timestamp;
    testingNow = null;
    update(delta);
    draw();
    scheduleFrame();
  };

  const setDirection = next => {
    if (!dialog.open || mode === 'over' || opposite(next, direction)) return false;
    startPlaying();
    queuedDirection = next;
    lastInputAt = now();
    return true;
  };

  const pauseGame = (message = 'Paused. Resume when you’re ready.') => {
    if (mode !== 'playing') return;
    mode = 'paused';
    pausedAt = now();
    statusMessage = message;
    window.cancelAnimationFrame(frameId);
    frameId = 0;
    syncHud();
    draw();
  };

  const togglePause = () => {
    if (!dialog.open) return;
    if (mode === 'playing') pauseGame();
    else {
      startPlaying();
      stage.focus({ preventScroll: true });
    }
  };

  const restart = () => {
    if (!dialog.open) return;
    resetSnake({ play: true });
    mode = 'paused';
    pausedAt = 0;
    startPlaying();
    stage.focus({ preventScroll: true });
  };

  const setExpanded = value => {
    if (expanded === value) return;
    pauseGame('Paused. Resume when you’re ready.');
    expanded = value;
    dialog.classList.toggle('snake-expanded', value);
    fullscreenButton.textContent = value ? 'Exit fullscreen' : 'Fullscreen';
    fullscreenButton.setAttribute('aria-pressed', String(value));
    exitHint.textContent = value ? 'Esc to leave fullscreen' : 'Esc to exit';
    if (!value) lastFullscreenExit = performance.now();
    if (dialog.open) {
      resize();
      stage.focus({ preventScroll: true });
    }
  };

  const leaveFullscreen = () => {
    fullscreenRequest += 1;
    setExpanded(false);
    if (ownsFullscreen && document.fullscreenElement === document.documentElement) {
      document.exitFullscreen().catch(() => {});
    }
    ownsFullscreen = false;
  };

  const toggleFullscreen = async () => {
    if (!dialog.open) return;
    if (expanded) { leaveFullscreen(); return; }
    if (fullscreenPending) return;
    setExpanded(true);
    // The viewport-filling view also works where native fullscreen is unavailable.
    if (document.fullscreenElement || !document.fullscreenEnabled || !document.documentElement.requestFullscreen) return;
    const request = ++fullscreenRequest;
    fullscreenPending = true;
    try {
      await document.documentElement.requestFullscreen();
      if (destroyed || !dialog.open || !expanded || request !== fullscreenRequest) {
        if (document.fullscreenElement === document.documentElement) await document.exitFullscreen();
        return;
      }
      ownsFullscreen = document.fullscreenElement === document.documentElement;
    } catch {
      // Keep the working expanded view if the browser denies native fullscreen.
    } finally {
      fullscreenPending = false;
    }
  };

  const resize = ({ entering = false } = {}) => {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    const width = dialog.open ? stage.clientWidth : (ambientHost?.clientWidth || window.innerWidth);
    const height = dialog.open ? stage.clientHeight : (ambientHost?.clientHeight || window.innerHeight);
    if (!width || !height) return;
    // The address bar resizes the window, not the footer: nothing to redraw then.
    if (!dialog.open && !entering && snake.length && Math.abs(width - stageSize.width) <= 1 && Math.abs(height - stageSize.height) <= 1) return;
    const keepBoard = dialog.open && !entering && snake.length;
    const nextCols = keepBoard ? cols : Math.max(8, Math.floor(width / CELL));
    const nextRows = keepBoard ? rows : Math.max(8, Math.floor(height / CELL));
    const changed = cols !== nextCols || rows !== nextRows;
    const displayChanged = Math.abs(width - stageSize.width) > 1 || Math.abs(height - stageSize.height) > 1;
    stageSize = { width, height };
    cols = nextCols;
    rows = nextRows;
    // Resize the drawing, never the live grid: every body cell, food and powerup survives.
    const logicalWidth = dialog.open ? cols * CELL : width;
    const logicalHeight = dialog.open ? rows * CELL : height;
    const scale = dialog.open ? Math.min(width / logicalWidth, height / logicalHeight) : 1;
    const drawWidth = logicalWidth * scale;
    const drawHeight = logicalHeight * scale;
    viewport = { width: logicalWidth, height: logicalHeight, dpr };
    canvas.width = Math.max(1, Math.round(drawWidth * dpr));
    canvas.height = Math.max(1, Math.round(drawHeight * dpr));
    canvas.style.width = `${drawWidth}px`;
    canvas.style.height = `${drawHeight}px`;
    canvas.style.left = `${(width - drawWidth) / 2}px`;
    canvas.style.top = `${(height - drawHeight) / 2}px`;
    ctx.setTransform(canvas.width / logicalWidth, 0, 0, canvas.height / logicalHeight, 0, 0);
    if (changed || entering || !snake.length) {
      resetSnake({ play: dialog.open });
    } else if (keepBoard && displayChanged && mode === 'playing') {
      pauseGame('Paused for the new view. Resume when you’re ready.');
    }
    readAvoidRects();
    draw();
  };

  const openGame = event => {
    if (dialog.open) return;
    opener = event.currentTarget;
    mode = 'paused';
    statusMessage = '';
    pausedAt = 0;
    dialog.showModal();
    stage.prepend(canvas);
    canvas.classList.add('snake-field-playing');
    document.body.classList.add('snake-playing');
    resize({ entering: true });
    startPlaying();
    stage.focus({ preventScroll: true });
  };

  const exitGame = () => {
    if (!dialog.open) return;
    saveBest(mode === 'over' ? lastRunScore : score);
    leaveFullscreen();
    dialog.close();
    canvas.classList.remove('snake-field-playing');
    originalSlot.after(canvas);
    document.body.classList.remove('snake-playing');
    mode = 'ambient';
    pausedAt = 0;
    hudSignature = '';
    resize({ entering: true });
    lastFrame = 0;
    scheduleFrame();
    opener?.focus({ preventScroll: true });
  };

  launchers.forEach(button => {
    listen(button, 'click', openGame);
    button.hidden = false;
  });
  listen(dialog.querySelector('[data-snake-exit]'), 'click', exitGame);
  listen(pauseButton, 'click', togglePause);
  listen(restartButton, 'click', restart);
  listen(fullscreenButton, 'click', toggleFullscreen);
  const dismissGame = (fromCancel = false) => {
    if (expanded) leaveFullscreen();
    // Some browsers deliver a dialog cancel for the same Escape that left fullscreen.
    else if (!fromCancel || performance.now() - lastFullscreenExit > 250) exitGame();
  };
  listen(dialog, 'cancel', event => { event.preventDefault(); dismissGame(true); });
  dialog.querySelectorAll('[data-snake-direction]').forEach(button => {
    listen(button, 'click', () => setDirection(DIRECTIONS.find(item => item.name === button.dataset.snakeDirection)));
  });

  listen(window, 'keydown', event => {
    if (!dialog.open || isTyping(event.target) || event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      if (!event.repeat) dismissGame();
      return;
    }
    const normalized = INPUT_KEYS.has(event.key) ? event.key : event.key.toLowerCase();
    const next = INPUT_KEYS.get(normalized);
    if (next) {
      event.preventDefault();
      setDirection(next);
      return;
    }
    if ((normalized === ' ' || normalized === 'enter') && !event.target.closest('button, a')) {
      event.preventDefault();
      if (!event.repeat) togglePause();
    } else if (normalized === 'r') {
      event.preventDefault();
      if (!event.repeat) restart();
    } else if (normalized === 'f') {
      event.preventDefault();
      if (!event.repeat) toggleFullscreen();
    }
  });

  listen(stage, 'pointerdown', event => {
    if (!dialog.open || mode === 'over' || event.pointerType === 'mouse') return;
    touchStart = { x: event.clientX, y: event.clientY, id: event.pointerId };
    stage.setPointerCapture?.(event.pointerId);
  });
  listen(stage, 'pointerup', event => {
    if (!touchStart || touchStart.id !== event.pointerId) return;
    const dx = event.clientX - touchStart.x;
    const dy = event.clientY - touchStart.y;
    touchStart = null;
    if (mode === 'over') return;
    if (Math.hypot(dx, dy) < 22) { togglePause(); return; }
    const next = Math.abs(dx) > Math.abs(dy)
      ? (dx > 0 ? DIRECTIONS[1] : DIRECTIONS[3])
      : (dy > 0 ? DIRECTIONS[2] : DIRECTIONS[0]);
    setDirection(next);
  });
  listen(stage, 'pointercancel', () => { touchStart = null; });

  listen(document, 'visibilitychange', () => {
    hidden = document.hidden;
    lastFrame = 0;
    if (hidden) {
      pauseGame('Paused while you were away. Resume when you’re ready.');
      window.cancelAnimationFrame(frameId);
      frameId = 0;
    } else scheduleFrame();
  });
  if (ambientHost && 'IntersectionObserver' in window) {
    const watch = new IntersectionObserver(entries => { const entry = entries[entries.length - 1]; offscreen = !entry.isIntersecting; lastFrame = 0; if (!offscreen) { readAvoidRects(); scheduleFrame(); } }, { rootMargin: '200px 0px' });
    watch.observe(ambientHost); events.signal.addEventListener('abort', () => watch.disconnect());
  }
  listen(window, 'resize', () => resize(), { passive: true });
  listen(document, 'fullscreenchange', () => {
    if (document.fullscreenElement === document.documentElement && (fullscreenPending || ownsFullscreen) && expanded && dialog.open) {
      ownsFullscreen = true;
      // The browser puts the fullscreen root above the modal. Promote the same
      // dialog again so the game, its focus trap and controls remain on top.
      dialog.close();
      dialog.showModal();
      stage.focus({ preventScroll: true });
    } else if (ownsFullscreen && document.fullscreenElement !== document.documentElement) {
      ownsFullscreen = false;
      setExpanded(false);
    }
    resize();
  });
  // The words it steers around move with the footer, so they are measured when the footer appears or changes size, never on scroll.
  if (ambientHost && window.ResizeObserver) {
    const footerWatch = new ResizeObserver(() => readAvoidRects());
    footerWatch.observe(ambientHost.parentElement || ambientHost);
    events.signal.addEventListener('abort', () => footerWatch.disconnect());
  }
  listen(motionPreference, 'change', event => {
    reduced = event.matches;
    sparks = [];
    floaters = [];
    window.cancelAnimationFrame(frameId);
    frameId = 0;
    lastFrame = 0;
    draw();
    scheduleFrame();
  });
  const stageObserver = new ResizeObserver(() => { if (dialog.open) resize(); });
  stageObserver.observe(stage);

  window.render_game_to_text = () => JSON.stringify({
    note: 'Snake grid origin is top-left. x increases right, y increases down. Wraparound edges are active.',
    mode,
    score,
    lastRunScore,
    best,
    level,
    streak,
    shield,
    focusActive: hasFocus(),
    reducedMotion: reduced,
    expanded,
    hidden,
    cols,
    rows,
    snake: {
      head: snake[0],
      length: snake.length,
      direction: direction.name,
      body: snake
    },
    food,
    powerup,
    controls: ['Select Play Snake to enter', 'Arrow keys/WASD move', 'Space/Enter pause or restart', 'R restart', 'F toggles fullscreen', 'Escape leaves fullscreen, then exits the game', 'Swipe or use direction buttons on touch screens']
  });

  window.advanceTime = ms => {
    const steps = Math.max(1, Math.round(ms / (1000 / 60)));
    for (let i = 0; i < steps; i += 1) {
      testingNow = (testingNow ?? performance.now()) + (1000 / 60);
      update(1000 / 60);
    }
    draw();
  };

  const destroy = event => {
    destroyed = true;
    events.abort();
    stageObserver.disconnect();
    window.cancelAnimationFrame(frameId);
    if (isPlaying()) saveBest(mode === 'over' ? lastRunScore : score);
    leaveFullscreen();
    if (dialog.open) dialog.close();
    originalSlot.after(canvas);
    originalSlot.remove();
    canvas.classList.remove('snake-field-playing');
    document.body.classList.remove('snake-playing');
    dialog.remove();
    launchers.forEach(button => { button.hidden = true; });
    generatedLauncher?.remove();
    delete window.render_game_to_text;
    delete window.advanceTime;
    if (event.persisted) window.addEventListener('pageshow', mountSnake, { once: true });
  };
  listen(window, 'pagehide', destroy);
  best = readBest();
  resize();
  scheduleFrame();
  }
  mountSnake();
})();
