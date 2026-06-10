import assert from 'node:assert/strict';
import test from 'node:test';

import {
  ENEMY_TYPES,
  TerrainGrid,
  applyBrushStroke,
  clearPaintedCells,
  createEnemy,
  createScaledEnemy,
  createTower,
  expandWave,
  getActiveEntrances,
  getScaledEnemyStats,
  getTowerZoneKey,
  canPlaceTowerInZone,
  findPath,
  normalizeReplayEvents,
  sampleStrokeCells,
  stepEnemy,
  stepTower,
} from '../src/core.mjs';

test('sampleStrokeCells interpolates fast pointer movement into continuous cells', () => {
  const cells = sampleStrokeCells(
    [
      { x: 2, y: 4 },
      { x: 12, y: 4 },
    ],
    1,
  );

  const uniqueKeys = new Set(cells.map((cell) => `${cell.x},${cell.y}`));

  for (let x = 2; x <= 12; x += 1) {
    assert.equal(uniqueKeys.has(`${x},4`), true);
  }
});

test('applyBrushStroke charges ink only for newly affected cells', () => {
  const grid = new TerrainGrid(16, 10);
  const points = [
    { x: 3, y: 3 },
    { x: 6, y: 3 },
  ];

  const first = applyBrushStroke(grid, 'wall', points, 1, 300);
  const second = applyBrushStroke(grid, 'wall', points, 1, 300);

  assert.equal(first.ok, true);
  assert.equal(first.changedCells.length > 0, true);
  assert.equal(first.cost, first.changedCells.length * 3);
  assert.equal(second.ok, true);
  assert.equal(second.changedCells.length, 0);
  assert.equal(second.cost, 0);
});

test('clearPaintedCells refunds ink for erased painted cells only once', () => {
  const grid = new TerrainGrid(16, 10);
  const stroke = applyBrushStroke(
    grid,
    'wall',
    [
      { x: 3, y: 3 },
      { x: 4, y: 3 },
    ],
    1,
    300,
  );

  const refund = clearPaintedCells(grid, stroke.changedCells);
  const repeatRefund = clearPaintedCells(grid, stroke.changedCells);

  assert.equal(refund.refundedInk, stroke.cost);
  assert.equal(refund.clearedCells.length, stroke.changedCells.length);
  assert.equal(repeatRefund.refundedInk, 0);
  assert.equal(repeatRefund.clearedCells.length, 0);
});

test('clearPaintedCells refunds all non-obstacle ink when no cells are provided', () => {
  const grid = new TerrainGrid(16, 10);
  const wall = applyBrushStroke(grid, 'wall', [{ x: 2, y: 2 }], 1, 300);
  const fire = applyBrushStroke(grid, 'fire', [{ x: 10, y: 5 }], 1, 300);

  const refund = clearPaintedCells(grid);

  assert.equal(refund.refundedInk, wall.cost + fire.cost);
  assert.equal(refund.clearedCells.length, wall.changedCells.length + fire.changedCells.length);
});

test('clearPaintedCells refunds the accumulated ink invested in repainted cells', () => {
  const grid = new TerrainGrid(16, 10);
  const water = applyBrushStroke(grid, 'water', [{ x: 4, y: 4 }], 0.5, 300);
  const wall = applyBrushStroke(grid, 'wall', [{ x: 4, y: 4 }], 0.5, 300);

  const refund = clearPaintedCells(grid, [{ x: 4, y: 4 }]);

  assert.equal(refund.refundedInk, water.cost + wall.cost);
  assert.equal(refund.clearedCells.length, 1);
});

test('findPath returns a route on open terrain and no route when a wall fully blocks the map', () => {
  const grid = new TerrainGrid(12, 8);
  const open = findPath(grid, { x: 0, y: 4 }, { x: 11, y: 4 });

  assert.equal(open.found, true);
  assert.equal(open.path.at(0).x, 0);
  assert.equal(open.path.at(-1).x, 11);

  for (let y = 0; y < grid.height; y += 1) {
    grid.paintCell(5, y, 'wall');
  }

  const blocked = findPath(grid, { x: 0, y: 4 }, { x: 11, y: 4 });

  assert.equal(blocked.found, false);
  assert.deepEqual(blocked.path, []);
});

test('findPath keeps routing through water and fire because only walls reshape the route', () => {
  const grid = new TerrainGrid(12, 8);
  const open = findPath(grid, { x: 0, y: 4 }, { x: 11, y: 4 });
  const trapCells = open.path.slice(3, 7);

  for (const cell of trapCells.slice(0, 2)) {
    grid.paintCell(cell.x, cell.y, 'water');
  }

  for (const cell of trapCells.slice(2)) {
    grid.paintCell(cell.x, cell.y, 'fire');
  }

  const withTraps = findPath(grid, { x: 0, y: 4 }, { x: 11, y: 4 });

  assert.equal(withTraps.found, true);
  assert.deepEqual(withTraps.path, open.path);
});

test('stepEnemy applies water slow and fire damage while moving along a path', () => {
  const grid = new TerrainGrid(16, 10);
  grid.paintCell(2, 4, 'water');
  grid.paintCell(3, 4, 'fire');

  const enemy = createEnemy('normal', { x: 1, y: 4 }, [
    { x: 1, y: 4 },
    { x: 2, y: 4 },
    { x: 3, y: 4 },
    { x: 4, y: 4 },
  ]);

  const hpBefore = enemy.hp;
  stepEnemy(enemy, grid, 1);

  assert.equal(enemy.speedMultiplier < 1, true);
  assert.equal(enemy.hp < hpBefore, true);
});

test('normalizeReplayEvents starts playback immediately from absolute event times', () => {
  const events = normalizeReplayEvents([
    { type: 'wave-start', time: 100 },
    { type: 'paint', time: 125, brush: 'wall', points: [{ x: 1, y: 1 }], radius: 1 },
    { type: 'erase', time: 126.5, points: [{ x: 2, y: 1 }], radius: 1 },
    { type: 'tower', time: 130, tower: 'arrow', position: { x: 5, y: 5 } },
  ]);

  assert.equal(events.length, 3);
  assert.equal(events[0].time, 0);
  assert.equal(events[1].time, 1.5);
  assert.equal(events[2].time, 5);
});

test('getScaledEnemyStats increases enemy health and speed as waves advance', () => {
  const early = getScaledEnemyStats('normal', 0);
  const late = getScaledEnemyStats('normal', 8);

  assert.equal(late.maxHp > early.maxHp, true);
  assert.equal(late.speed > early.speed, true);
  assert.equal(late.reward >= early.reward, true);
});

test('getActiveEntrances unlocks extra routes in later waves', () => {
  assert.equal(getActiveEntrances(0).length, 1);
  assert.equal(getActiveEntrances(3).length, 2);
  assert.equal(getActiveEntrances(6).length, 3);
});

test('canPlaceTowerInZone limits each 8x8 zone to two towers', () => {
  const towers = [
    createTower('arrow', { x: 10, y: 10 }),
    createTower('cannon', { x: 13, y: 12 }),
  ];
  const blocked = canPlaceTowerInZone(towers, { x: 15, y: 15 });
  const allowed = canPlaceTowerInZone(towers, { x: 24, y: 15 });

  assert.equal(getTowerZoneKey({ x: 10, y: 10 }), getTowerZoneKey({ x: 15, y: 15 }));
  assert.equal(blocked.ok, false);
  assert.equal(blocked.reason, 'zone-limit');
  assert.equal(allowed.ok, true);
});

test('createTower supports frost and spark tower types', () => {
  const frost = createTower('frost', { x: 4, y: 4 });
  const spark = createTower('spark', { x: 8, y: 8 });

  assert.equal(frost.type, 'frost');
  assert.equal(frost.slowMultiplier < 1, true);
  assert.equal(spark.type, 'spark');
  assert.equal(spark.chainCount > 1, true);
});

test('later waves include more enemy varieties and harder compositions', () => {
  const early = expandWave(1);
  const mid = expandWave(5);
  const late = expandWave(9);

  assert.equal(early.includes('swift'), false);
  assert.equal(mid.includes('swift'), true);
  assert.equal(mid.includes('shielded'), true);
  assert.equal(late.includes('immune'), true);
  assert.equal(late.includes('boss'), true);
  assert.equal(late.length > early.length, true);
});

test('immune enemy ignores water and tower slow effects', () => {
  const grid = new TerrainGrid(16, 10);
  grid.paintCell(2, 4, 'water');

  const immune = createScaledEnemy('immune', { x: 1, y: 4 }, [
    { x: 1, y: 4 },
    { x: 2, y: 4 },
    { x: 3, y: 4 },
  ]);
  const frost = createTower('frost', { x: 2, y: 4 });

  stepTower(frost, [immune], 1);
  stepEnemy(immune, grid, 1);

  assert.equal(ENEMY_TYPES.immune.slowImmune, true);
  assert.equal(immune.towerSlowMultiplier, 1);
  assert.equal(immune.speedMultiplier, 1);
});
