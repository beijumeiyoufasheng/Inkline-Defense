import {
  BRUSHES,
  ENEMY_TYPES,
  GRID_HEIGHT,
  GRID_WIDTH,
  TOWER_TYPES,
  WAVES,
  applyBrushStroke,
  canPlaceTowerInZone,
  clearPaintedCells,
  clamp,
  createDefaultTerrain,
  createScaledEnemy,
  createTower,
  expandWave,
  findPath,
  getActiveEntrances,
  normalizeReplayEvents,
  pixelToCell,
  sampleStrokeCells,
  stepEnemy,
  stepTower,
} from './core.mjs';

const canvas = document.querySelector('#gameCanvas');
const context = canvas.getContext('2d');

const elements = {
  lifeText: document.querySelector('#lifeText'),
  inkText: document.querySelector('#inkText'),
  coinText: document.querySelector('#coinText'),
  waveText: document.querySelector('#waveText'),
  phaseText: document.querySelector('#phaseText'),
  wavePreviewText: document.querySelector('#wavePreviewText'),
  warning: document.querySelector('#warning'),
  startButton: document.querySelector('#startButton'),
  replayButton: document.querySelector('#replayButton'),
  clearButton: document.querySelector('#clearButton'),
  placeTowerButton: document.querySelector('#placeTowerButton'),
  brushButtons: [...document.querySelectorAll('[data-tool]')],
  towerButtons: [...document.querySelectorAll('[data-tower]')],
};

const state = {
  grid: createDefaultTerrain(),
  phase: 'prep',
  selectedBrush: 'wall',
  selectedTower: 'arrow',
  mode: 'paint',
  life: 20,
  ink: 300,
  coins: 100,
  waveIndex: 0,
  enemies: [],
  towers: [],
  projectiles: [],
  floatingTexts: [],
  replayEvents: [],
  replayPlayback: null,
  spawnQueue: [],
  spawnTimer: 0,
  spawnCount: 0,
  paths: [],
  pathBlocked: false,
  pointer: {
    active: false,
    points: [],
    previewCells: [],
    blockedPreview: false,
    cell: null,
  },
  lastTime: performance.now(),
  shake: 0,
};

const exit = { x: GRID_WIDTH - 2, y: Math.floor(GRID_HEIGHT / 2) };

resizeCanvas();
recalculatePath();
syncUi();
requestAnimationFrame(frame);

window.addEventListener('resize', resizeCanvas);

elements.brushButtons.forEach((button) => {
  button.addEventListener('click', () => {
    state.selectedBrush = button.dataset.tool;
    state.mode = 'paint';
    syncUi();
  });
});

elements.towerButtons.forEach((button) => {
  button.addEventListener('click', () => {
    state.selectedTower = button.dataset.tower;
    syncUi();
  });
});

elements.placeTowerButton.addEventListener('click', () => {
  state.mode = state.mode === 'tower' ? 'paint' : 'tower';
  syncUi();
});

elements.clearButton.addEventListener('click', () => {
  if (state.phase !== 'prep') {
    addFloatingText('战斗中不能清空', { x: GRID_WIDTH / 2, y: 6 }, '#d95530');
    return;
  }

  const refund = clearPaintedCells(state.grid);
  state.ink += refund.refundedInk;
  if (refund.refundedInk > 0) {
    addFloatingText(`返还 ${refund.refundedInk} 墨水`, { x: GRID_WIDTH / 2, y: 6 }, '#2b83c6');
  }
  state.towers = [];
  state.replayEvents.push({ time: nowSeconds(), type: 'clear' });
  recalculatePath();
  syncUi();
});

elements.startButton.addEventListener('click', () => {
  if (state.phase !== 'prep' || state.pathBlocked) {
    state.shake = 0.35;
    return;
  }

  startWave();
});

elements.replayButton.addEventListener('click', () => {
  startReplay();
});

canvas.addEventListener('pointerdown', (event) => {
  canvas.setPointerCapture(event.pointerId);
  const cell = eventToCell(event);
  state.pointer.cell = cell;

  if (state.mode === 'tower') {
    placeTower(cell);
    return;
  }

  state.pointer.active = true;
  state.pointer.points = [cell];
  state.pointer.previewCells = [];
  updateBrushPreview();
});

canvas.addEventListener('pointermove', (event) => {
  const cell = eventToCell(event);
  state.pointer.cell = cell;

  if (!state.pointer.active) {
    state.pointer.points = [cell];
    updateBrushPreview();
    return;
  }

  const last = state.pointer.points.at(-1);
  if (last.x !== cell.x || last.y !== cell.y) {
    state.pointer.points.push(cell);
    applyCurrentStroke();
  }
});

canvas.addEventListener('pointerup', (event) => {
  if (state.pointer.active) {
    applyCurrentStroke(true);
  }

  state.pointer.active = false;
  state.pointer.points = [];
  state.pointer.previewCells = [];
  state.pointer.cell = eventToCell(event);
  canvas.releasePointerCapture(event.pointerId);
});

canvas.addEventListener('pointercancel', () => {
  state.pointer.active = false;
  state.pointer.points = [];
  state.pointer.previewCells = [];
});

canvas.addEventListener('pointerleave', () => {
  if (!state.pointer.active) {
    state.pointer.cell = null;
    state.pointer.previewCells = [];
  }
});

function frame(time) {
  const deltaSeconds = clamp((time - state.lastTime) / 1000, 0, 0.05);
  state.lastTime = time;

  update(deltaSeconds);
  render();

  requestAnimationFrame(frame);
}

function update(deltaSeconds) {
  if (state.phase === 'combat') {
    updateWave(deltaSeconds);
    updateEnemies(deltaSeconds);
    updateTowers(deltaSeconds);
  }

  for (const projectile of state.projectiles) {
    projectile.age += deltaSeconds;
  }
  state.projectiles = state.projectiles.filter((projectile) => projectile.age < projectile.life);

  for (const text of state.floatingTexts) {
    text.age += deltaSeconds;
    text.position.y -= deltaSeconds * 5;
  }
  state.floatingTexts = state.floatingTexts.filter((text) => text.age < 1.1);

  if (state.shake > 0) {
    state.shake = Math.max(0, state.shake - deltaSeconds);
  }

  if (state.replayPlayback) {
    updateReplay(deltaSeconds);
  }
}

function updateWave(deltaSeconds) {
  state.spawnTimer -= deltaSeconds;
  const wave = WAVES[state.waveIndex] ?? WAVES.at(-1);

  if (state.spawnQueue.length > 0 && state.spawnTimer <= 0) {
    const type = state.spawnQueue.shift();
    spawnEnemy(type);
    state.spawnTimer = wave.interval;
  }

  if (state.spawnQueue.length === 0 && state.enemies.length === 0) {
    finishWave();
  }
}

function updateEnemies(deltaSeconds) {
  for (const enemy of state.enemies) {
    enemy.repathTimer -= deltaSeconds;

    if (enemy.repathTimer <= 0 || enemy.path.length === 0) {
      const result = findPath(state.grid, enemy.position, exit);
      enemy.repathTimer = 0.65;

      if (result.found) {
        enemy.path = result.path;
        enemy.pathIndex = 0;
        enemy.blockedTime = 0;
      }
    }

    stepEnemy(enemy, state.grid, deltaSeconds);

    if (enemy.reachedEnd) {
      state.life = Math.max(0, state.life - enemy.lifeDamage);
      addFloatingText(`-${enemy.lifeDamage} 生命`, exit, '#d95530');
    }

    if (enemy.dead) {
      state.coins += enemy.reward;
      addFloatingText(`+${enemy.reward}`, enemy.position, '#c07d28');
    }
  }

  state.enemies = state.enemies.filter((enemy) => !enemy.dead && !enemy.reachedEnd);

  if (state.life <= 0) {
    state.phase = 'lost';
    state.enemies = [];
    state.spawnQueue = [];
  }
}

function updateTowers(deltaSeconds) {
  for (const tower of state.towers) {
    const shot = stepTower(tower, state.enemies, deltaSeconds);

    if (shot) {
      state.projectiles.push({
        from: { ...tower.position },
        to: { ...shot.position },
        radius: shot.radius,
        age: 0,
        life: 0.18,
        color: TOWER_TYPES[tower.type].color,
      });
    }
  }
}

function startWave() {
  state.phase = 'combat';
  state.spawnQueue = expandWave(state.waveIndex);
  state.spawnTimer = 0.2;
  state.spawnCount = 0;
  state.replayEvents.push({ time: nowSeconds(), type: 'wave-start', wave: state.waveIndex + 1 });
  syncUi();
}

function finishWave() {
  const wave = WAVES[state.waveIndex] ?? WAVES.at(-1);
  state.ink = Math.min(420, state.ink + wave.inkReward);
  state.coins += 18 + state.waveIndex * 3;
  state.waveIndex += 1;

  if (state.waveIndex >= WAVES.length) {
    state.phase = 'won';
  } else {
    state.phase = 'prep';
  }

  recalculatePath();
  syncUi();
}

function spawnEnemy(type) {
  const entrances = getActiveEntrances(state.waveIndex);
  const entrance = entrances[state.spawnCount % entrances.length] ?? entrances[0];
  state.spawnCount += 1;
  const result = findPath(state.grid, entrance, exit);
  const enemy = createScaledEnemy(type, entrance, result.found ? result.path : [], state.waveIndex);
  enemy.position = { x: entrance.x, y: entrance.y + (Math.random() - 0.5) * 1.6 };
  state.enemies.push(enemy);
}

function applyCurrentStroke(finalize = false) {
  if (state.selectedBrush === 'erase') {
    eraseStroke(finalize);
    return;
  }

  const points = state.pointer.points;
  if (points.length === 0) {
    return;
  }

  const before = state.grid.clone();
  const result = applyBrushStroke(state.grid, state.selectedBrush, points, brushRadius(), state.ink);

  if (!result.ok) {
    state.grid = before;
    state.pointer.blockedPreview = result.reason === 'ink';
    if (finalize && result.reason === 'ink') {
      addFloatingText('墨水不足', points.at(-1), '#d95530');
    }
    updateBrushPreview();
    return;
  }

  if (result.changedCells.length === 0) {
    updateBrushPreview();
    return;
  }

  state.ink -= result.cost;

  recalculatePath();

  if (state.phase === 'prep' && state.pathBlocked) {
    state.grid = before;
    state.ink += result.cost;
    recalculatePath();
    state.pointer.blockedPreview = true;
    state.shake = 0.25;
    addFloatingText('不能完全堵死', points.at(-1), '#d95530');
    updateBrushPreview();
    syncUi();
    return;
  }

  if (finalize) {
    state.replayEvents.push({
      time: nowSeconds(),
      type: 'paint',
      brush: state.selectedBrush,
      radius: brushRadius(),
      points: points.map((point) => ({ x: point.x, y: point.y })),
      cost: result.cost,
    });
  }

  state.pointer.points = [points.at(-1)];
  updateBrushPreview();
  syncUi();
}

function eraseStroke(finalize) {
  const cells = sampleStrokeCells(state.pointer.points, brushRadius())
    .filter((cell) => state.grid.inBounds(cell.x, cell.y))
    .filter((cell) => {
      const terrain = state.grid.getCell(cell.x, cell.y);
      return terrain && !terrain.obstacle && terrain.paintType !== 'none';
    });

  const refund = clearPaintedCells(state.grid, cells);

  if (refund.clearedCells.length > 0) {
    state.ink += refund.refundedInk;
    recalculatePath();
    syncUi();
  }

  if (finalize && refund.clearedCells.length > 0) {
    state.replayEvents.push({
      time: nowSeconds(),
      type: 'erase',
      radius: brushRadius(),
      points: state.pointer.points.map((point) => ({ x: point.x, y: point.y })),
      refund: refund.refundedInk,
    });
    addFloatingText(`返还 ${refund.refundedInk} 墨水`, state.pointer.points.at(-1), '#2b83c6');
  }

  state.pointer.points = [state.pointer.points.at(-1)];
  updateBrushPreview();
}

function updateBrushPreview() {
  if (state.mode === 'tower') {
    state.pointer.previewCells = [];
    state.pointer.blockedPreview = false;
    return;
  }

  const points = state.pointer.points;
  if (points.length === 0) {
    state.pointer.previewCells = [];
    state.pointer.blockedPreview = false;
    return;
  }

  state.pointer.previewCells = sampleStrokeCells(points, brushRadius())
    .filter((cell) => state.grid.inBounds(cell.x, cell.y));

  if (state.selectedBrush === 'erase') {
    state.pointer.blockedPreview = false;
    return;
  }

  const changedCount = state.pointer.previewCells.filter((cell) => {
    const terrain = state.grid.getCell(cell.x, cell.y);
    return terrain && !terrain.obstacle && terrain.paintType !== state.selectedBrush;
  }).length;
  const cost = changedCount * BRUSHES[state.selectedBrush].inkCost;
  state.pointer.blockedPreview = cost > state.ink;
}

function placeTower(cell) {
  if (state.phase !== 'prep') {
    addFloatingText('只能准备阶段建塔', cell, '#d95530');
    return;
  }

  const config = TOWER_TYPES[state.selectedTower];
  const terrain = state.grid.getCell(cell.x, cell.y);

  if (!terrain || terrain.blocked || terrain.paintType !== 'none') {
    addFloatingText('塔位不可用', cell, '#d95530');
    return;
  }

  if (state.coins < config.cost) {
    addFloatingText('金币不足', cell, '#d95530');
    return;
  }

  const overlaps = state.towers.some((tower) => Math.hypot(tower.position.x - cell.x, tower.position.y - cell.y) < 4);
  if (overlaps) {
    addFloatingText('距离太近', cell, '#d95530');
    return;
  }

  const zoneLimit = canPlaceTowerInZone(state.towers, cell);
  if (!zoneLimit.ok) {
    addFloatingText('本区塔已满', cell, '#d95530');
    return;
  }

  state.coins -= config.cost;
  state.towers.push(createTower(state.selectedTower, cell));
  state.replayEvents.push({
    time: nowSeconds(),
    type: 'tower',
    tower: state.selectedTower,
    position: { x: cell.x, y: cell.y },
  });
  syncUi();
}

function recalculatePath() {
  state.paths = getActiveEntrances(state.waveIndex).map((entrance) => ({
    entrance,
    result: findPath(state.grid, entrance, exit),
  }));
  state.pathBlocked = state.paths.some((entry) => !entry.result.found);
}

function formatWavePreview(wave) {
  const labels = {
    normal: '普通',
    swift: '迅捷',
    armored: '重甲',
    shielded: '盾兵',
    immune: '抗性',
    boss: '首领',
  };

  return Object.entries(labels)
    .filter(([type]) => wave[type] > 0)
    .map(([type, label]) => `${wave[type]} ${label}`)
    .join('，');
}

function syncUi() {
  elements.lifeText.textContent = String(state.life);
  elements.inkText.textContent = String(Math.floor(state.ink));
  elements.coinText.textContent = String(Math.floor(state.coins));
  elements.waveText.textContent = `${Math.min(state.waveIndex + 1, WAVES.length)}/${WAVES.length}`;

  const wave = WAVES[Math.min(state.waveIndex, WAVES.length - 1)];
  const activeRouteCount = getActiveEntrances(state.waveIndex).length;
  elements.wavePreviewText.textContent =
    state.phase === 'won'
      ? '全部波次已守住'
      : `下一波：${formatWavePreview(wave)} · ${activeRouteCount} 条入口 · 强度 x${(1 + state.waveIndex * 0.21).toFixed(1)}`;

  const phaseLabels = {
    prep: '准备阶段',
    combat: '战斗阶段',
    won: '胜利',
    lost: '防线失守',
  };
  elements.phaseText.textContent = phaseLabels[state.phase];

  elements.warning.hidden = !(state.pathBlocked && state.phase === 'prep');
  elements.startButton.disabled = state.phase !== 'prep' || state.pathBlocked;
  elements.startButton.textContent = state.phase === 'prep' ? '开始波次' : '战斗中';
  elements.replayButton.textContent = state.replayPlayback ? '关闭回放' : '回放绘制';
  elements.replayButton.classList.toggle('is-active', Boolean(state.replayPlayback));

  elements.brushButtons.forEach((button) => {
    button.classList.toggle('is-active', state.mode === 'paint' && button.dataset.tool === state.selectedBrush);
  });

  elements.towerButtons.forEach((button) => {
    button.classList.toggle('is-active', button.dataset.tower === state.selectedTower);
  });

  elements.placeTowerButton.classList.toggle('is-active', state.mode === 'tower');
}

function startReplay() {
  if (state.replayPlayback) {
    state.replayPlayback = null;
    syncUi();
    return;
  }

  if (state.replayEvents.length === 0) {
    addFloatingText('还没有绘制记录', { x: GRID_WIDTH / 2, y: 8 }, '#d95530');
    return;
  }

  const events = normalizeReplayEvents(state.replayEvents);
  if (events.length === 0) {
    addFloatingText('还没有绘制记录', { x: GRID_WIDTH / 2, y: 8 }, '#d95530');
    return;
  }

  state.replayPlayback = {
    elapsed: 0,
    index: 0,
    events,
    grid: createDefaultTerrain(),
    towers: [],
    closeTimer: null,
  };
  syncUi();
}

function updateReplay(deltaSeconds) {
  const replay = state.replayPlayback;
  replay.elapsed += deltaSeconds * 3;

  while (replay.index < replay.events.length && replay.events[replay.index].time <= replay.elapsed) {
    const event = replay.events[replay.index];

    if (event.type === 'paint') {
      applyBrushStroke(replay.grid, event.brush, event.points, event.radius, Number.POSITIVE_INFINITY);
    }

    if (event.type === 'erase') {
      for (const cell of sampleStrokeCells(event.points, event.radius)) {
        replay.grid.clearPaint(cell.x, cell.y);
      }
    }

    if (event.type === 'tower') {
      replay.towers.push(createTower(event.tower, event.position));
    }

    replay.index += 1;
  }

  if (replay.index >= replay.events.length) {
    replay.closeTimer ??= 0.55;
    replay.closeTimer -= deltaSeconds;
    if (replay.closeTimer <= 0) {
      state.replayPlayback = null;
      syncUi();
    }
  }
}

function render() {
  const width = canvas.width;
  const height = canvas.height;
  const cellSize = Math.min(width / GRID_WIDTH, height / GRID_HEIGHT);
  const offsetX = (width - GRID_WIDTH * cellSize) / 2;
  const offsetY = (height - GRID_HEIGHT * cellSize) / 2;
  const shakeX = state.shake > 0 ? (Math.random() - 0.5) * 8 * state.shake : 0;

  context.clearRect(0, 0, width, height);
  context.save();
  context.translate(offsetX + shakeX, offsetY);

  renderMap(cellSize);
  renderPath(cellSize);
  renderTowers(cellSize);
  renderTowerPlacementPreview(cellSize);
  renderEnemies(cellSize);
  renderProjectiles(cellSize);
  renderBrushPreview(cellSize);
  renderFloatingTexts(cellSize);
  renderReplay(cellSize);
  renderEndStateOverlay(cellSize);

  context.restore();
}

function renderMap(cellSize) {
  context.fillStyle = '#eadfca';
  context.fillRect(0, 0, GRID_WIDTH * cellSize, GRID_HEIGHT * cellSize);

  context.strokeStyle = 'rgba(23, 32, 42, 0.07)';
  context.lineWidth = 1;
  for (let x = 0; x <= GRID_WIDTH; x += 8) {
    context.beginPath();
    context.moveTo(x * cellSize, 0);
    context.lineTo(x * cellSize, GRID_HEIGHT * cellSize);
    context.stroke();
  }
  for (let y = 0; y <= GRID_HEIGHT; y += 8) {
    context.beginPath();
    context.moveTo(0, y * cellSize);
    context.lineTo(GRID_WIDTH * cellSize, y * cellSize);
    context.stroke();
  }

  for (let y = 0; y < state.grid.height; y += 1) {
    for (let x = 0; x < state.grid.width; x += 1) {
      const cell = state.grid.getCell(x, y);

      if (cell.paintType === 'none') {
        continue;
      }

      if (cell.paintType === 'obstacle') {
        context.fillStyle = '#6b604e';
      } else {
        context.fillStyle = BRUSHES[cell.paintType].color;
      }

      const alpha = cell.paintType === 'water' ? 0.58 : cell.paintType === 'fire' ? 0.7 : 0.9;
      context.globalAlpha = alpha;
      context.fillRect(x * cellSize, y * cellSize, cellSize + 0.4, cellSize + 0.4);

      if (cell.paintType === 'wall' && cell.maxDurability > 0 && cell.durability < cell.maxDurability) {
        context.globalAlpha = 1;
        context.fillStyle = '#d95530';
        context.fillRect(x * cellSize, y * cellSize, cellSize * (cell.durability / cell.maxDurability), cellSize * 0.24);
      }

      context.globalAlpha = 1;
    }
  }

  for (const entrance of getActiveEntrances(state.waveIndex)) {
    drawMarker(entrance, cellSize, '#2c6e49', entrance.label?.slice(0, 1) ?? '入');
  }
  drawMarker(exit, cellSize, '#d95530', '出');
}

function renderPath(cellSize) {
  if (state.paths.length === 0) {
    return;
  }

  context.save();
  state.paths.forEach((entry, pathIndex) => {
    if (entry.result.path.length < 2) {
      return;
    }

    context.strokeStyle = entry.result.found
      ? `rgba(192, 125, 40, ${Math.max(0.45, 0.88 - pathIndex * 0.13)})`
      : 'rgba(217, 85, 48, 0.9)';
    context.lineWidth = Math.max(2, cellSize * 0.45);
    context.setLineDash([cellSize * 1.4, cellSize * 0.9]);
    context.lineCap = 'round';
    context.beginPath();
    entry.result.path.forEach((point, index) => {
      const x = (point.x + 0.5) * cellSize;
      const y = (point.y + 0.5) * cellSize;
      if (index === 0) {
        context.moveTo(x, y);
      } else {
        context.lineTo(x, y);
      }
    });
    context.stroke();
  });
  context.restore();
}

function renderTowers(cellSize) {
  for (const tower of state.towers) {
    const x = (tower.position.x + 0.5) * cellSize;
    const y = (tower.position.y + 0.5) * cellSize;

    context.save();
    context.globalAlpha = 0.12;
    context.fillStyle = tower.color;
    context.beginPath();
    context.arc(x, y, tower.range * cellSize, 0, Math.PI * 2);
    context.fill();
    context.globalAlpha = 1;

    context.fillStyle = tower.color;
    context.strokeStyle = '#fff8e9';
    context.lineWidth = Math.max(1, cellSize * 0.25);
    context.beginPath();
    context.arc(x, y, cellSize * 1.45, 0, Math.PI * 2);
    context.fill();
    context.stroke();

    context.fillStyle = '#fff8e9';
    context.font = `${Math.max(9, cellSize * 1.3)}px Trebuchet MS`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    const labels = {
      arrow: '弓',
      cannon: '炮',
      frost: '霜',
      spark: '电',
    };
    context.fillText(labels[tower.type] ?? '塔', x, y);
    context.restore();
  }
}

function renderTowerPlacementPreview(cellSize) {
  if (state.mode !== 'tower' || !state.pointer.cell) {
    return;
  }

  const cell = state.pointer.cell;
  const config = TOWER_TYPES[state.selectedTower];
  const terrain = state.grid.getCell(cell.x, cell.y);
  const hasCoins = state.coins >= config.cost;
  const openTerrain = terrain && !terrain.blocked && terrain.paintType === 'none';
  const clearDistance = !state.towers.some((tower) => Math.hypot(tower.position.x - cell.x, tower.position.y - cell.y) < 4);
  const zoneLimit = canPlaceTowerInZone(state.towers, cell);
  const canPlace = state.phase === 'prep' && hasCoins && openTerrain && clearDistance && zoneLimit.ok;
  const x = (cell.x + 0.5) * cellSize;
  const y = (cell.y + 0.5) * cellSize;
  const color = canPlace ? config.color : '#d95530';

  context.save();
  context.globalAlpha = 0.16;
  context.fillStyle = color;
  context.beginPath();
  context.arc(x, y, config.range * cellSize, 0, Math.PI * 2);
  context.fill();

  context.globalAlpha = 0.9;
  context.strokeStyle = color;
  context.lineWidth = Math.max(2, cellSize * 0.25);
  context.setLineDash([cellSize * 1.2, cellSize * 0.8]);
  context.beginPath();
  context.arc(x, y, config.range * cellSize, 0, Math.PI * 2);
  context.stroke();

  context.setLineDash([]);
  context.fillStyle = color;
  context.strokeStyle = '#fff8e9';
  context.lineWidth = Math.max(1, cellSize * 0.2);
  context.beginPath();
  context.arc(x, y, cellSize * 1.55, 0, Math.PI * 2);
  context.fill();
  context.stroke();

  const label = `攻击 ${config.damage} / 范围 ${config.range}`;
  const labelX = clamp(x + cellSize * 2.2, cellSize * 3, GRID_WIDTH * cellSize - cellSize * 18);
  const labelY = clamp(y - cellSize * 2.3, cellSize * 3, GRID_HEIGHT * cellSize - cellSize * 4);

  context.font = `${Math.max(11, cellSize * 1.25)}px Trebuchet MS`;
  const metrics = context.measureText(label);
  const paddingX = cellSize * 1.1;
  const boxWidth = metrics.width + paddingX * 2;
  const boxHeight = cellSize * 3.1;

  context.globalAlpha = 0.94;
  context.fillStyle = '#fff8e9';
  context.fillRect(labelX, labelY, boxWidth, boxHeight);
  context.strokeStyle = color;
  context.strokeRect(labelX, labelY, boxWidth, boxHeight);
  context.globalAlpha = 1;
  context.fillStyle = '#17202a';
  context.textAlign = 'left';
  context.textBaseline = 'middle';
  context.fillText(label, labelX + paddingX, labelY + boxHeight / 2);

  if (!canPlace) {
    const reason = state.phase !== 'prep'
      ? '战斗中不能建塔'
      : !hasCoins
        ? '金币不足'
      : !openTerrain
        ? '塔位不可用'
        : !zoneLimit.ok
          ? '本区塔已满'
          : '距离太近';
    context.fillStyle = '#d95530';
    context.fillText(reason, labelX + paddingX, labelY + boxHeight + cellSize * 1.4);
  }

  context.restore();
}

function renderEnemies(cellSize) {
  for (const enemy of state.enemies) {
    const x = (enemy.position.x + 0.5) * cellSize;
    const y = (enemy.position.y + 0.5) * cellSize;
    const radius = enemy.radius * cellSize;
    const config = ENEMY_TYPES[enemy.type];

    context.fillStyle = config.color;
    context.strokeStyle = '#fff8e9';
    context.lineWidth = Math.max(1, cellSize * 0.18);
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.fill();
    context.stroke();

    const enemyLabels = {
      normal: '普',
      swift: '迅',
      armored: '甲',
      shielded: '盾',
      immune: '抗',
      boss: '首',
    };
    context.fillStyle = '#fff8e9';
    context.font = `${Math.max(8, radius * 0.95)}px Trebuchet MS`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(enemyLabels[enemy.type] ?? '怪', x, y);

    const barWidth = radius * 2.2;
    const barY = y - radius - cellSize * 0.9;
    context.fillStyle = 'rgba(23, 32, 42, 0.32)';
    context.fillRect(x - barWidth / 2, barY, barWidth, Math.max(2, cellSize * 0.28));
    context.fillStyle = enemy.type === 'armored' ? '#c07d28' : '#2c6e49';
    context.fillRect(x - barWidth / 2, barY, barWidth * (enemy.hp / enemy.maxHp), Math.max(2, cellSize * 0.28));
  }
}

function renderProjectiles(cellSize) {
  for (const projectile of state.projectiles) {
    const t = projectile.age / projectile.life;
    const fromX = (projectile.from.x + 0.5) * cellSize;
    const fromY = (projectile.from.y + 0.5) * cellSize;
    const toX = (projectile.to.x + 0.5) * cellSize;
    const toY = (projectile.to.y + 0.5) * cellSize;

    context.save();
    context.globalAlpha = 1 - t;
    context.strokeStyle = projectile.color;
    context.lineWidth = Math.max(2, cellSize * 0.35);
    context.beginPath();
    context.moveTo(fromX, fromY);
    context.lineTo(toX, toY);
    context.stroke();

    if (projectile.radius > 0) {
      context.globalAlpha = 0.22 * (1 - t);
      context.fillStyle = projectile.color;
      context.beginPath();
      context.arc(toX, toY, projectile.radius * cellSize, 0, Math.PI * 2);
      context.fill();
    }
    context.restore();
  }
}

function renderBrushPreview(cellSize) {
  if (state.mode !== 'paint' || state.pointer.previewCells.length === 0) {
    return;
  }

  const color = state.pointer.blockedPreview
    ? '#d95530'
    : state.selectedBrush === 'erase'
      ? '#fff8e9'
      : BRUSHES[state.selectedBrush].color;

  context.save();
  context.globalAlpha = state.pointer.blockedPreview ? 0.55 : 0.34;
  context.fillStyle = color;
  for (const cell of state.pointer.previewCells) {
    context.fillRect(cell.x * cellSize, cell.y * cellSize, cellSize + 0.4, cellSize + 0.4);
  }
  context.restore();
}

function renderFloatingTexts(cellSize) {
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.font = `${Math.max(10, cellSize * 1.5)}px Trebuchet MS`;

  for (const text of state.floatingTexts) {
    const alpha = 1 - text.age / 1.1;
    context.globalAlpha = alpha;
    context.fillStyle = text.color;
    context.fillText(text.value, (text.position.x + 0.5) * cellSize, (text.position.y + 0.5) * cellSize);
  }

  context.globalAlpha = 1;
}

function renderReplay(cellSize) {
  if (!state.replayPlayback) {
    return;
  }

  const replay = state.replayPlayback;
  const panelWidth = 34 * cellSize;
  const panelHeight = 18 * cellSize;
  const x = GRID_WIDTH * cellSize - panelWidth - 2 * cellSize;
  const y = 2 * cellSize;

  context.save();
  context.globalAlpha = 0.94;
  context.fillStyle = '#fff8e9';
  context.fillRect(x, y, panelWidth, panelHeight);
  context.strokeStyle = '#17202a';
  context.strokeRect(x, y, panelWidth, panelHeight);
  context.beginPath();
  context.rect(x, y, panelWidth, panelHeight);
  context.clip();
  context.translate(x, y);

  const scale = panelWidth / GRID_WIDTH;
  for (let yy = 0; yy < replay.grid.height; yy += 1) {
    for (let xx = 0; xx < replay.grid.width; xx += 1) {
      const cell = replay.grid.getCell(xx, yy);
      if (cell.paintType === 'none') {
        continue;
      }
      context.fillStyle = cell.paintType === 'obstacle' ? '#6b604e' : BRUSHES[cell.paintType].color;
      context.globalAlpha = cell.paintType === 'obstacle' ? 0.22 : 0.72;
      context.fillRect(xx * scale, yy * scale, scale + 0.3, scale + 0.3);
    }
  }

  context.globalAlpha = 1;
  context.fillStyle = '#17202a';
  context.font = `${Math.max(9, cellSize * 1.2)}px Trebuchet MS`;
  context.textAlign = 'left';
  context.textBaseline = 'middle';
  context.fillText('绘制回放', 3 * cellSize, 3 * cellSize);
  context.fillText(
    `${Math.min(replay.index, replay.events.length)} / ${replay.events.length}`,
    3 * cellSize,
    6 * cellSize,
  );
  context.restore();
}

function renderEndStateOverlay(cellSize) {
  if (state.phase !== 'won' && state.phase !== 'lost') {
    return;
  }

  const width = GRID_WIDTH * cellSize;
  const height = GRID_HEIGHT * cellSize;
  const boxWidth = Math.min(width * 0.48, cellSize * 58);
  const boxHeight = cellSize * 20;
  const x = (width - boxWidth) / 2;
  const y = (height - boxHeight) / 2;
  const won = state.phase === 'won';

  context.save();
  context.globalAlpha = 0.72;
  context.fillStyle = '#17202a';
  context.fillRect(0, 0, width, height);
  context.globalAlpha = 1;
  context.fillStyle = '#fff8e9';
  context.strokeStyle = won ? '#2c6e49' : '#d95530';
  context.lineWidth = Math.max(2, cellSize * 0.4);
  context.fillRect(x, y, boxWidth, boxHeight);
  context.strokeRect(x, y, boxWidth, boxHeight);

  context.fillStyle = won ? '#2c6e49' : '#d95530';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.font = `${Math.max(24, cellSize * 3.8)}px Trebuchet MS`;
  context.fillText(won ? '通关成功' : '防线失守', x + boxWidth / 2, y + boxHeight * 0.34);

  context.fillStyle = '#17202a';
  context.font = `${Math.max(12, cellSize * 1.55)}px Trebuchet MS`;
  context.fillText(
    won ? '你守住了全部 10 波进攻' : '生命归零，调整路线和塔位后再试',
    x + boxWidth / 2,
    y + boxHeight * 0.58,
  );
  context.fillText('刷新页面可重新开始', x + boxWidth / 2, y + boxHeight * 0.74);
  context.restore();
}

function drawMarker(cell, cellSize, color, label) {
  const x = (cell.x + 0.5) * cellSize;
  const y = (cell.y + 0.5) * cellSize;

  context.fillStyle = color;
  context.beginPath();
  context.arc(x, y, cellSize * 1.35, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = '#fff8e9';
  context.font = `${Math.max(9, cellSize * 1.1)}px Trebuchet MS`;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(label, x, y);
}

function eventToCell(event) {
  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / rect.width;
  const scaleY = canvas.height / rect.height;
  const width = canvas.width;
  const height = canvas.height;
  const cellSize = Math.min(width / GRID_WIDTH, height / GRID_HEIGHT);
  const offsetX = (width - GRID_WIDTH * cellSize) / 2;
  const offsetY = (height - GRID_HEIGHT * cellSize) / 2;

  const point = {
    x: (event.clientX - rect.left) * scaleX - offsetX,
    y: (event.clientY - rect.top) * scaleY - offsetY,
  };

  const cell = pixelToCell(point, cellSize);
  cell.x = clamp(cell.x, 0, GRID_WIDTH - 1);
  cell.y = clamp(cell.y, 0, GRID_HEIGHT - 1);
  return cell;
}

function resizeCanvas() {
  const rect = canvas.getBoundingClientRect();
  const ratio = window.devicePixelRatio || 1;
  canvas.width = Math.max(640, Math.floor(rect.width * ratio));
  canvas.height = Math.max(360, Math.floor(rect.height * ratio));
}

function addFloatingText(value, position, color) {
  state.floatingTexts.push({
    value,
    position: { x: position.x, y: position.y },
    color,
    age: 0,
  });
}

function brushRadius() {
  return state.selectedBrush === 'wall' ? 1.6 : state.selectedBrush === 'erase' ? 2.2 : 2.1;
}

function nowSeconds() {
  return performance.now() / 1000;
}
