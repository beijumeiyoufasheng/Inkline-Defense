import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

test('index page loads concrete gameplay instructions', async () => {
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');

  assert.match(html, /id="gameplayGuide"/);
  assert.match(html, /玩法说明/);
  assert.match(html, /守住 10 波/);
  assert.match(html, /墙会阻挡敌人/);
  assert.match(html, /水会减速/);
  assert.match(html, /火会持续伤害/);
  assert.match(html, /水和火不会让虚线绕开/);
  assert.match(html, /擦除和清空会返还墨水/);
  assert.match(html, /放置塔模式/);
  assert.match(html, /路径被堵死/);
});

test('tower panel exposes combat stats before placement', async () => {
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');

  assert.match(html, /data-tower="arrow"[\s\S]*攻击 22/);
  assert.match(html, /data-tower="arrow"[\s\S]*范围 10/);
  assert.match(html, /data-tower="cannon"[\s\S]*攻击 44/);
  assert.match(html, /data-tower="cannon"[\s\S]*范围 8/);
  assert.match(html, /data-tower="frost"[\s\S]*霜塔/);
  assert.match(html, /data-tower="spark"[\s\S]*电塔/);
  assert.match(html, /地图上会预览攻击范围和攻击力/);
});

test('page explains victory, scaling, route unlocks, and tower zone limit', async () => {
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');

  assert.match(html, /通关后会出现胜利提示/);
  assert.match(html, /每个 8x8 区块最多 2 座塔/);
  assert.match(html, /后续波次会开放额外入口路线/);
  assert.match(html, /怪物生命和速度会逐波提升/);
});

test('page explains expanded enemy varieties and slow immunity', async () => {
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');

  assert.match(html, /迅捷怪/);
  assert.match(html, /盾兵/);
  assert.match(html, /抗性怪免疫减速/);
  assert.match(html, /首领怪/);
});
