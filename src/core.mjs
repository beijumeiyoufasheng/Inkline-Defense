// Core game logic is implemented with no browser dependencies so it can be
// exercised by Node's built-in test runner.

export const GRID_WIDTH = 128;
export const GRID_HEIGHT = 72;
export const TOWER_ZONE_SIZE = 8;
export const MAX_TOWERS_PER_ZONE = 2;

export const BRUSHES = {
  wall: {
    id: 'wall',
    label: '墙',
    inkCost: 3,
    blocked: true,
    moveCost: Number.POSITIVE_INFINITY,
    damagePerSecond: 0,
    durability: 100,
    color: '#17202a',
  },
  water: {
    id: 'water',
    label: '水',
    inkCost: 1,
    blocked: false,
    moveCost: 3,
    damagePerSecond: 0,
    durability: 0,
    color: '#2b83c6',
  },
  fire: {
    id: 'fire',
    label: '火',
    inkCost: 2,
    blocked: false,
    moveCost: 1.2,
    damagePerSecond: 10,
    durability: 0,
    color: '#d95530',
  },
};

export const ENEMY_TYPES = {
  normal: {
    id: 'normal',
    label: '普通',
    maxHp: 100,
    speed: 8.5,
    reward: 8,
    lifeDamage: 1,
    wallDamagePerSecond: 0,
    radius: 0.7,
    color: '#2c6e49',
  },
  swift: {
    id: 'swift',
    label: '迅捷',
    maxHp: 72,
    speed: 12.4,
    reward: 10,
    lifeDamage: 1,
    wallDamagePerSecond: 0,
    radius: 0.58,
    color: '#7a9f35',
  },
  armored: {
    id: 'armored',
    label: '重甲',
    maxHp: 260,
    speed: 4.7,
    reward: 18,
    lifeDamage: 2,
    wallDamagePerSecond: 28,
    radius: 0.9,
    color: '#6f4e37',
  },
  shielded: {
    id: 'shielded',
    label: '盾兵',
    maxHp: 180,
    speed: 6.4,
    reward: 16,
    lifeDamage: 1,
    wallDamagePerSecond: 12,
    damageReduction: 0.35,
    radius: 0.82,
    color: '#59656f',
  },
  immune: {
    id: 'immune',
    label: '抗性',
    maxHp: 170,
    speed: 8.2,
    reward: 20,
    lifeDamage: 1,
    wallDamagePerSecond: 0,
    slowImmune: true,
    radius: 0.75,
    color: '#8b5fbf',
  },
  boss: {
    id: 'boss',
    label: '首领',
    maxHp: 980,
    speed: 4.2,
    reward: 90,
    lifeDamage: 5,
    wallDamagePerSecond: 44,
    damageReduction: 0.2,
    slowResist: 0.5,
    radius: 1.35,
    color: '#9d2d2d',
  },
};

export const TOWER_TYPES = {
  arrow: {
    id: 'arrow',
    label: '箭塔',
    cost: 35,
    range: 10,
    damage: 22,
    cooldown: 0.45,
    splashRadius: 0,
    color: '#254f7a',
  },
  cannon: {
    id: 'cannon',
    label: '炮塔',
    cost: 70,
    range: 8,
    damage: 44,
    cooldown: 1.2,
    splashRadius: 2.2,
    color: '#723d46',
  },
  frost: {
    id: 'frost',
    label: '霜塔',
    cost: 55,
    range: 9,
    damage: 10,
    cooldown: 0.75,
    splashRadius: 1.4,
    slowMultiplier: 0.58,
    slowDuration: 1.8,
    color: '#3a86a8',
  },
  spark: {
    id: 'spark',
    label: '电塔',
    cost: 90,
    range: 7,
    damage: 30,
    cooldown: 0.95,
    splashRadius: 0,
    chainCount: 3,
    chainRange: 4.5,
    color: '#8a6f20',
  },
};

export const WAVES = [
  { normal: 8, armored: 0, interval: 0.9, inkReward: 42 },
  { normal: 12, armored: 0, interval: 0.75, inkReward: 44 },
  { normal: 15, swift: 2, armored: 1, interval: 0.68, inkReward: 46 },
  { normal: 19, swift: 4, armored: 2, interval: 0.6, inkReward: 48 },
  { normal: 22, swift: 5, armored: 3, shielded: 2, interval: 0.55, inkReward: 50 },
  { normal: 26, swift: 7, armored: 4, shielded: 4, interval: 0.5, inkReward: 52 },
  { normal: 30, swift: 8, armored: 5, shielded: 5, immune: 3, interval: 0.46, inkReward: 54 },
  { normal: 34, swift: 10, armored: 7, shielded: 6, immune: 5, interval: 0.42, inkReward: 56 },
  { normal: 38, swift: 12, armored: 9, shielded: 8, immune: 7, interval: 0.38, inkReward: 58 },
  { normal: 44, swift: 14, armored: 12, shielded: 10, immune: 10, boss: 1, interval: 0.34, inkReward: 64 },
];

export const ENTRANCES = [
  { x: 1, y: Math.floor(GRID_HEIGHT / 2), unlockWave: 0, label: '中路' },
  { x: 1, y: Math.floor(GRID_HEIGHT * 0.24), unlockWave: 3, label: '上路' },
  { x: 1, y: Math.floor(GRID_HEIGHT * 0.76), unlockWave: 6, label: '下路' },
];

const BASE_CELL = Object.freeze({
  blocked: false,
  moveCost: 1,
  damagePerSecond: 0,
  durability: 0,
  maxDurability: 0,
  paintType: 'none',
  obstacle: false,
  inkInvested: 0,
});

export class TerrainGrid {
  constructor(width = GRID_WIDTH, height = GRID_HEIGHT) {
    this.width = width;
    this.height = height;
    this.cells = Array.from({ length: height }, () =>
      Array.from({ length: width }, () => ({ ...BASE_CELL })),
    );
  }

  inBounds(x, y) {
    return x >= 0 && y >= 0 && x < this.width && y < this.height;
  }

  getCell(x, y) {
    if (!this.inBounds(x, y)) {
      return null;
    }

    return this.cells[y][x];
  }

  setObstacle(x, y) {
    if (!this.inBounds(x, y)) {
      return false;
    }

    this.cells[y][x] = {
      ...BASE_CELL,
      blocked: true,
      moveCost: Number.POSITIVE_INFINITY,
      durability: Number.POSITIVE_INFINITY,
      maxDurability: Number.POSITIVE_INFINITY,
      paintType: 'obstacle',
      obstacle: true,
    };

    return true;
  }

  paintCell(x, y, brushId) {
    const brush = BRUSHES[brushId];
    const cell = this.getCell(x, y);

    if (!brush || !cell || cell.obstacle) {
      return false;
    }

    if (cell.paintType === brushId) {
      return false;
    }

    cell.blocked = brush.blocked;
    cell.moveCost = brush.moveCost;
    cell.damagePerSecond = brush.damagePerSecond;
    cell.durability = brush.durability;
    cell.maxDurability = brush.durability;
    cell.paintType = brushId;
    cell.inkInvested += brush.inkCost;

    return true;
  }

  clearPaint(x, y) {
    const cell = this.getCell(x, y);

    if (!cell || cell.obstacle) {
      return false;
    }

    this.cells[y][x] = { ...BASE_CELL };
    return true;
  }

  damageWall(x, y, damage) {
    const cell = this.getCell(x, y);

    if (!cell || cell.paintType !== 'wall' || !Number.isFinite(cell.durability)) {
      return false;
    }

    cell.durability = Math.max(0, cell.durability - damage);
    if (cell.durability <= 0) {
      this.clearPaint(x, y);
      return true;
    }

    return false;
  }

  clone() {
    const next = new TerrainGrid(this.width, this.height);
    next.cells = this.cells.map((row) => row.map((cell) => ({ ...cell })));
    return next;
  }
}

export function createDefaultTerrain(width = GRID_WIDTH, height = GRID_HEIGHT) {
  const grid = new TerrainGrid(width, height);
  const blocks = [
    { x: 31, y: 12, w: 11, h: 18 },
    { x: 31, y: 42, w: 11, h: 18 },
    { x: 62, y: 22, w: 9, h: 28 },
    { x: 88, y: 10, w: 12, h: 20 },
    { x: 91, y: 43, w: 11, h: 18 },
  ];

  for (const block of blocks) {
    for (let y = block.y; y < block.y + block.h; y += 1) {
      for (let x = block.x; x < block.x + block.w; x += 1) {
        grid.setObstacle(x, y);
      }
    }
  }

  return grid;
}

export function sampleStrokeCells(points, radius = 2) {
  if (!Array.isArray(points) || points.length === 0) {
    return [];
  }

  const safeRadius = Math.max(0.5, radius);
  const step = Math.max(0.25, safeRadius / 2);
  const cells = [];
  const seen = new Set();

  const addDisk = (point) => {
    const centerX = Math.round(point.x);
    const centerY = Math.round(point.y);
    const ceilRadius = Math.ceil(safeRadius);

    for (let y = centerY - ceilRadius; y <= centerY + ceilRadius; y += 1) {
      for (let x = centerX - ceilRadius; x <= centerX + ceilRadius; x += 1) {
        const distance = Math.hypot(x - point.x, y - point.y);

        if (distance <= safeRadius + 0.001) {
          const key = `${x},${y}`;
          if (!seen.has(key)) {
            seen.add(key);
            cells.push({ x, y });
          }
        }
      }
    }
  };

  addDisk(points[0]);
  for (let i = 1; i < points.length; i += 1) {
    const prev = points[i - 1];
    const current = points[i];
    const distance = Math.hypot(current.x - prev.x, current.y - prev.y);
    const segments = Math.max(1, Math.ceil(distance / step));

    for (let segment = 1; segment <= segments; segment += 1) {
      const t = segment / segments;
      addDisk({
        x: lerp(prev.x, current.x, t),
        y: lerp(prev.y, current.y, t),
      });
    }
  }

  return cells;
}

export function applyBrushStroke(grid, brushId, points, radius, availableInk) {
  const brush = BRUSHES[brushId];

  if (!brush) {
    return {
      ok: false,
      reason: 'unknown-brush',
      cost: 0,
      changedCells: [],
      affectedCells: [],
    };
  }

  const affectedCells = sampleStrokeCells(points, radius).filter((cell) =>
    grid.inBounds(cell.x, cell.y),
  );
  const changedCells = affectedCells.filter((cell) => {
    const existing = grid.getCell(cell.x, cell.y);
    return existing && !existing.obstacle && existing.paintType !== brushId;
  });
  const cost = changedCells.length * brush.inkCost;

  if (cost > availableInk) {
    return {
      ok: false,
      reason: 'ink',
      cost,
      changedCells: [],
      affectedCells,
    };
  }

  for (const cell of changedCells) {
    grid.paintCell(cell.x, cell.y, brushId);
  }

  return {
    ok: true,
    reason: 'painted',
    cost,
    changedCells,
    affectedCells,
  };
}

export function clearPaintedCells(grid, cells = null) {
  const targets = cells ?? allGridCells(grid);
  const clearedCells = [];
  let refundedInk = 0;

  for (const target of targets) {
    if (!grid.inBounds(target.x, target.y)) {
      continue;
    }

    const cell = grid.getCell(target.x, target.y);
    const brush = BRUSHES[cell?.paintType];

    if (!cell || cell.obstacle || !brush) {
      continue;
    }

    refundedInk += cell.inkInvested || brush.inkCost;
    clearedCells.push({ x: target.x, y: target.y, paintType: cell.paintType });
    grid.clearPaint(target.x, target.y);
  }

  return {
    refundedInk,
    clearedCells,
  };
}

export function findPath(grid, start, goal) {
  const startCell = normalizeGridPoint(start);
  const goalCell = normalizeGridPoint(goal);

  if (!grid.inBounds(startCell.x, startCell.y) || !grid.inBounds(goalCell.x, goalCell.y)) {
    return { found: false, path: [], cost: Number.POSITIVE_INFINITY };
  }

  const startTerrain = grid.getCell(startCell.x, startCell.y);
  const goalTerrain = grid.getCell(goalCell.x, goalCell.y);
  if (startTerrain.blocked || goalTerrain.blocked) {
    return { found: false, path: [], cost: Number.POSITIVE_INFINITY };
  }

  const startKey = cellKey(startCell.x, startCell.y);
  const goalKey = cellKey(goalCell.x, goalCell.y);
  const open = [{ ...startCell, key: startKey, f: heuristic(startCell, goalCell) }];
  const openKeys = new Set([startKey]);
  const cameFrom = new Map();
  const gScore = new Map([[startKey, 0]]);
  const closed = new Set();

  while (open.length > 0) {
    open.sort((a, b) => a.f - b.f);
    const current = open.shift();
    openKeys.delete(current.key);

    if (current.key === goalKey) {
      return {
        found: true,
        path: reconstructPath(cameFrom, current.key).map(parseCellKey),
        cost: gScore.get(current.key),
      };
    }

    closed.add(current.key);

    for (const neighbor of getNeighbors(grid, current)) {
      const neighborKey = cellKey(neighbor.x, neighbor.y);
      if (closed.has(neighborKey)) {
        continue;
      }

      const terrain = grid.getCell(neighbor.x, neighbor.y);
      if (!terrain || terrain.blocked) {
        continue;
      }

      const moveDistance = neighbor.x !== current.x && neighbor.y !== current.y ? Math.SQRT2 : 1;
      const tentative = gScore.get(current.key) + moveDistance;

      if (tentative >= (gScore.get(neighborKey) ?? Number.POSITIVE_INFINITY)) {
        continue;
      }

      cameFrom.set(neighborKey, current.key);
      gScore.set(neighborKey, tentative);

      if (!openKeys.has(neighborKey)) {
        openKeys.add(neighborKey);
        open.push({
          x: neighbor.x,
          y: neighbor.y,
          key: neighborKey,
          f: tentative + heuristic(neighbor, goalCell),
        });
      } else {
        const item = open.find((entry) => entry.key === neighborKey);
        if (item) {
          item.f = tentative + heuristic(neighbor, goalCell);
        }
      }
    }
  }

  return { found: false, path: [], cost: Number.POSITIVE_INFINITY };
}

export function createEnemy(type, position, path = []) {
  const config = ENEMY_TYPES[type] ?? ENEMY_TYPES.normal;
  const normalizedPosition = { x: position.x, y: position.y };

  return {
    id: `enemy-${Math.random().toString(36).slice(2, 9)}`,
    type: config.id,
    hp: config.maxHp,
    maxHp: config.maxHp,
    baseSpeed: config.speed,
    reward: config.reward,
    lifeDamage: config.lifeDamage,
    wallDamagePerSecond: config.wallDamagePerSecond,
    slowImmune: Boolean(config.slowImmune),
    slowResist: config.slowResist ?? 0,
    damageReduction: config.damageReduction ?? 0,
    radius: config.radius,
    color: config.color,
    position: normalizedPosition,
    path: path.map((point) => ({ x: point.x, y: point.y })),
    pathIndex: 0,
    reachedEnd: false,
    dead: false,
    blockedTime: 0,
    repathTimer: 0,
    speedMultiplier: 1,
    towerSlowMultiplier: 1,
    towerSlowRemaining: 0,
  };
}

export function getScaledEnemyStats(type, waveIndex = 0) {
  const config = ENEMY_TYPES[type] ?? ENEMY_TYPES.normal;
  const hpScale = 1 + waveIndex * 0.21;
  const speedScale = 1 + waveIndex * 0.05;
  const rewardScale = 1 + waveIndex * 0.06;

  return {
    ...config,
    maxHp: Math.round(config.maxHp * hpScale),
    speed: Number((config.speed * speedScale).toFixed(2)),
    reward: Math.round(config.reward * rewardScale),
  };
}

export function createScaledEnemy(type, position, path = [], waveIndex = 0) {
  const enemy = createEnemy(type, position, path);
  const stats = getScaledEnemyStats(type, waveIndex);

  enemy.hp = stats.maxHp;
  enemy.maxHp = stats.maxHp;
  enemy.baseSpeed = stats.speed;
  enemy.reward = stats.reward;
  enemy.slowImmune = Boolean(stats.slowImmune);
  enemy.slowResist = stats.slowResist ?? 0;
  enemy.damageReduction = stats.damageReduction ?? 0;

  return enemy;
}

export function stepEnemy(enemy, grid, deltaSeconds) {
  if (enemy.dead || enemy.reachedEnd) {
    return enemy;
  }

  let remainingTime = deltaSeconds;
  let lowestMultiplier = 1;

  while (remainingTime > 0.0001 && !enemy.dead && !enemy.reachedEnd) {
    const tick = Math.min(0.05, remainingTime);
    const currentCell = normalizeGridPoint(enemy.position);
    const terrain = grid.getCell(currentCell.x, currentCell.y);
    const moveCost = terrain && Number.isFinite(terrain.moveCost) && !enemy.slowImmune ? terrain.moveCost : 1;
    const terrainMultiplier = Math.max(0.22, 1 / moveCost);
    lowestMultiplier = Math.min(lowestMultiplier, terrainMultiplier);

    if (terrain?.damagePerSecond > 0) {
      enemy.hp -= terrain.damagePerSecond * tick;
      if (enemy.hp <= 0) {
        enemy.hp = 0;
        enemy.dead = true;
        break;
      }
    }

    if (enemy.towerSlowRemaining > 0) {
      enemy.towerSlowRemaining = Math.max(0, enemy.towerSlowRemaining - tick);
    } else {
      enemy.towerSlowMultiplier = 1;
    }

    const towerMultiplier = enemy.slowImmune ? 1 : enemy.towerSlowMultiplier;
    const totalMultiplier = terrainMultiplier * towerMultiplier;
    lowestMultiplier = Math.min(lowestMultiplier, totalMultiplier);
    let remainingDistance = enemy.baseSpeed * totalMultiplier * tick;

    while (remainingDistance > 0 && !enemy.reachedEnd) {
      const target = enemy.path[enemy.pathIndex + 1];

      if (!target) {
        enemy.reachedEnd = true;
        break;
      }

      const targetTerrain = grid.getCell(target.x, target.y);
      if (targetTerrain?.blocked) {
        enemy.blockedTime += tick;
        if (enemy.wallDamagePerSecond > 0 && targetTerrain.paintType === 'wall') {
          grid.damageWall(target.x, target.y, enemy.wallDamagePerSecond * tick);
        }
        remainingDistance = 0;
        break;
      }

      const dx = target.x - enemy.position.x;
      const dy = target.y - enemy.position.y;
      const distance = Math.hypot(dx, dy);

      if (distance <= remainingDistance || distance < 0.001) {
        enemy.position = { x: target.x, y: target.y };
        enemy.pathIndex += 1;
        remainingDistance -= distance;
      } else {
        enemy.position = {
          x: enemy.position.x + (dx / distance) * remainingDistance,
          y: enemy.position.y + (dy / distance) * remainingDistance,
        };
        remainingDistance = 0;
      }
    }

    remainingTime -= tick;
  }

  enemy.speedMultiplier = lowestMultiplier;

  return enemy;
}

export function createTower(type, position) {
  const config = TOWER_TYPES[type] ?? TOWER_TYPES.arrow;

  return {
    id: `tower-${Math.random().toString(36).slice(2, 9)}`,
    type: config.id,
    position: { x: position.x, y: position.y },
    range: config.range,
    damage: config.damage,
    cooldown: config.cooldown,
    cooldownRemaining: 0,
    splashRadius: config.splashRadius,
    slowMultiplier: config.slowMultiplier ?? 1,
    slowDuration: config.slowDuration ?? 0,
    chainCount: config.chainCount ?? 1,
    chainRange: config.chainRange ?? 0,
    color: config.color,
  };
}

export function stepTower(tower, enemies, deltaSeconds) {
  tower.cooldownRemaining = Math.max(0, tower.cooldownRemaining - deltaSeconds);

  if (tower.cooldownRemaining > 0) {
    return null;
  }

  const target = enemies
    .filter((enemy) => !enemy.dead && !enemy.reachedEnd)
    .filter((enemy) => distanceBetween(enemy.position, tower.position) <= tower.range)
    .sort((a, b) => b.pathIndex - a.pathIndex || a.hp - b.hp)[0];

  if (!target) {
    return null;
  }

  tower.cooldownRemaining = tower.cooldown;

  let hitEnemies = tower.splashRadius > 0
    ? enemies.filter(
        (enemy) =>
          !enemy.dead &&
          !enemy.reachedEnd &&
          distanceBetween(enemy.position, target.position) <= tower.splashRadius,
      )
    : [target];

  if (tower.chainCount > 1) {
    const chained = [...hitEnemies];
    const candidates = enemies
      .filter((enemy) => !enemy.dead && !enemy.reachedEnd && !chained.includes(enemy))
      .filter((enemy) => distanceBetween(enemy.position, target.position) <= tower.chainRange)
      .sort((a, b) => distanceBetween(a.position, target.position) - distanceBetween(b.position, target.position));

    for (const enemy of candidates) {
      if (chained.length >= tower.chainCount) {
        break;
      }
      chained.push(enemy);
    }

    hitEnemies = chained;
  }

  for (const enemy of hitEnemies) {
    const damage = tower.damage * (1 - (enemy.damageReduction ?? 0));
    enemy.hp = Math.max(0, enemy.hp - damage);
    if (tower.slowDuration > 0 && !enemy.slowImmune) {
      const resistedSlow = 1 - (1 - tower.slowMultiplier) * (1 - (enemy.slowResist ?? 0));
      enemy.towerSlowMultiplier = Math.min(enemy.towerSlowMultiplier ?? 1, resistedSlow);
      enemy.towerSlowRemaining = Math.max(enemy.towerSlowRemaining ?? 0, tower.slowDuration);
    }
    if (enemy.hp <= 0) {
      enemy.dead = true;
    }
  }

  return {
    targetId: target.id,
    position: { ...target.position },
    radius: tower.splashRadius,
    hitCount: hitEnemies.length,
  };
}

export function expandWave(waveIndex) {
  const wave = WAVES[Math.min(waveIndex, WAVES.length - 1)] ?? WAVES[0];
  const queue = [];

  for (const [type, count] of Object.entries(wave)) {
    if (type === 'interval' || type === 'inkReward') {
      continue;
    }

    for (let i = 0; i < count; i += 1) {
      queue.push(type);
    }
  }

  return interleaveEnemyQueue(queue);
}

export function getActiveEntrances(waveIndex) {
  return ENTRANCES.filter((entrance) => waveIndex >= entrance.unlockWave)
    .map((entrance) => ({ x: entrance.x, y: entrance.y, label: entrance.label }));
}

export function getTowerZoneKey(position) {
  return `${Math.floor(position.x / TOWER_ZONE_SIZE)},${Math.floor(position.y / TOWER_ZONE_SIZE)}`;
}

export function canPlaceTowerInZone(towers, position) {
  const zoneKey = getTowerZoneKey(position);
  const count = towers.filter((tower) => getTowerZoneKey(tower.position) === zoneKey).length;

  if (count >= MAX_TOWERS_PER_ZONE) {
    return {
      ok: false,
      reason: 'zone-limit',
      count,
      max: MAX_TOWERS_PER_ZONE,
    };
  }

  return {
    ok: true,
    reason: 'ok',
    count,
    max: MAX_TOWERS_PER_ZONE,
  };
}

export function normalizeReplayEvents(events) {
  const playableEvents = events
    .filter((event) => event.type === 'paint' || event.type === 'erase' || event.type === 'tower')
    .map((event) => ({
      ...event,
      points: event.points?.map((point) => ({ x: point.x, y: point.y })),
      position: event.position ? { x: event.position.x, y: event.position.y } : undefined,
    }));

  if (playableEvents.length === 0) {
    return [];
  }

  const startTime = playableEvents[0].time;
  return playableEvents.map((event) => ({
    ...event,
    time: Math.max(0, event.time - startTime),
  }));
}

export function cellToPixel(cell, cellSize) {
  return {
    x: (cell.x + 0.5) * cellSize,
    y: (cell.y + 0.5) * cellSize,
  };
}

export function pixelToCell(point, cellSize) {
  return {
    x: clamp(Math.floor(point.x / cellSize), 0, GRID_WIDTH - 1),
    y: clamp(Math.floor(point.y / cellSize), 0, GRID_HEIGHT - 1),
  };
}

export function distanceBetween(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function getNeighbors(grid, current) {
  const neighbors = [];

  for (let y = -1; y <= 1; y += 1) {
    for (let x = -1; x <= 1; x += 1) {
      if (x === 0 && y === 0) {
        continue;
      }

      const next = { x: current.x + x, y: current.y + y };

      if (!grid.inBounds(next.x, next.y)) {
        continue;
      }

      if (x !== 0 && y !== 0) {
        const horizontal = grid.getCell(current.x + x, current.y);
        const vertical = grid.getCell(current.x, current.y + y);
        if (horizontal?.blocked || vertical?.blocked) {
          continue;
        }
      }

      neighbors.push(next);
    }
  }

  return neighbors;
}

function allGridCells(grid) {
  const cells = [];

  for (let y = 0; y < grid.height; y += 1) {
    for (let x = 0; x < grid.width; x += 1) {
      cells.push({ x, y });
    }
  }

  return cells;
}

function interleaveEnemyQueue(queue) {
  const buckets = new Map();
  for (const type of queue) {
    buckets.set(type, [...(buckets.get(type) ?? []), type]);
  }

  const priority = ['boss', 'immune', 'shielded', 'armored', 'swift', 'normal'];
  const result = [];
  let added = true;

  while (added) {
    added = false;
    for (const type of priority) {
      const bucket = buckets.get(type);
      if (bucket?.length > 0) {
        result.push(bucket.shift());
        added = true;
      }
    }
  }

  return result;
}

function heuristic(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function reconstructPath(cameFrom, currentKey) {
  const path = [currentKey];

  while (cameFrom.has(currentKey)) {
    currentKey = cameFrom.get(currentKey);
    path.push(currentKey);
  }

  return path.reverse();
}

function normalizeGridPoint(point) {
  return {
    x: Math.round(point.x),
    y: Math.round(point.y),
  };
}

function cellKey(x, y) {
  return `${x},${y}`;
}

function parseCellKey(key) {
  const [x, y] = key.split(',').map(Number);
  return { x, y };
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}
