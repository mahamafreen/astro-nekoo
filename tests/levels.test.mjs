import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';
import { LEVELS, ORIGINAL_LEVEL_BLUEPRINTS, createLevelRuntime } from '../src/game/levels.js';

const ORIGINAL_LEVELS_SHA256 = 'db4d367b36878fc63674357e777405b7fa28cd987a5cdc10e3f1565a2695ab29';

function rebuildOriginalLevel({ platforms, enemies = [], orbs = [], spikes = [], prisoners = [], portalX, portalY = 450, levelWidth, canKillEnemies = false }) {
  return {
    platforms: platforms.map(([x, y, width, height = 20]) => ({ x, y, width, height })),
    enemies: enemies.map((enemy) => {
      const [x, y, width, height, type, startX, moveRange, moveSpeed] = enemy;
      return type === 'moving'
        ? { x, y, width, height, type, startX, moveRange, moveSpeed }
        : { x, y, width, height, type, startX: startX ?? x };
    }),
    orbs: orbs.map(([x, y]) => ({ x, y, collected: false })),
    spikes: spikes.map(([x, y, width, height = 20]) => ({ x, y, width, height })),
    prisoners: prisoners.map(([x, y, type = 'normal']) => ({ x, y, rescued: false, type })),
    portal: { x: portalX, y: portalY, active: false },
    levelWidth,
    canKillEnemies
  };
}

test('the original five campaign blueprints remain exactly unchanged', () => {
  const rebuilt = ORIGINAL_LEVEL_BLUEPRINTS.map(rebuildOriginalLevel);
  const hash = crypto.createHash('sha256').update(JSON.stringify(rebuilt)).digest('hex');
  assert.equal(hash, ORIGINAL_LEVELS_SHA256);
  assert.equal(ORIGINAL_LEVEL_BLUEPRINTS.length, 5);
});

test('all original objectives and the final queen remain in the enhanced levels', () => {
  assert.equal(LEVELS.length, 5);
  for (const [index, level] of LEVELS.entries()) {
    const original = ORIGINAL_LEVEL_BLUEPRINTS[index];
    assert.equal(level.originalCounts.platforms, original.platforms.length);
    assert.equal(level.originalCounts.enemies, original.enemies.length);
    assert.equal(level.originalCounts.orbs, original.orbs.length);
    assert.equal(level.originalCounts.spikes, original.spikes.length);
    assert.equal(level.originalCounts.prisoners, original.prisoners.length);
    assert.equal(level.levelWidth, original.levelWidth);
    assert.equal(level.canKillEnemies, original.canKillEnemies);
    assert.equal(level.orbs.length, original.orbs.length);
    assert.equal(level.prisoners.length, original.prisoners.length);
    assert.ok(level.portal);
  }
  assert.equal(LEVELS[0].canKillEnemies, false);
  assert.ok(LEVELS.slice(1).every((level) => level.canKillEnemies));
  assert.ok(LEVELS[4].prisoners.some((prisoner) => prisoner.type === 'queen'));
});

test('enhancements add variety without replacing campaign content', () => {
  assert.ok(LEVELS.every((level) => level.checkpoints.length > 0));
  assert.ok(LEVELS.every((level) => level.powerups.length > 0));
  assert.ok(LEVELS.some((level) => level.movingPlatforms.length > 0));
  assert.ok(LEVELS.some((level) => level.crumblePlatforms.length > 0));
  assert.ok(LEVELS.some((level) => level.lasers.length > 0));
  const enemyTypes = new Set(LEVELS.flatMap((level) => level.enemies.map((enemy) => enemy.type)));
  for (const type of ['stationary', 'moving', 'chaser', 'flyer', 'turret']) assert.ok(enemyTypes.has(type), `missing ${type} enemy`);
});

test('level runtime copies are independent and safe to mutate', () => {
  const first = createLevelRuntime(3);
  const second = createLevelRuntime(3);
  first.orbs[0].collected = true;
  first.enemies[0].dead = true;
  first.platforms[0].x = 9999;
  assert.equal(second.orbs[0].collected, false);
  assert.equal(second.enemies[0].dead, false);
  assert.notEqual(second.platforms[0].x, 9999);
  assert.throws(() => createLevelRuntime(6), RangeError);
});

test('enhanced level objects remain within practical campaign bounds', () => {
  for (const level of LEVELS) {
    const collections = [
      level.platforms, level.enemies, level.orbs, level.spikes, level.prisoners,
      [level.portal], level.checkpoints, level.powerups, level.bouncePads,
      level.movingPlatforms, level.crumblePlatforms, level.lasers, level.switches,
      level.breakables, level.props
    ];
    for (const object of collections.flat()) {
      assert.ok(Number.isFinite(object.x) && Number.isFinite(object.y));
      assert.ok(object.x > -200 && object.x < level.levelWidth + 200, `${level.name}: x out of bounds`);
      assert.ok(object.y > -300 && object.y < level.levelHeight + 300, `${level.name}: y out of bounds`);
    }
  }
});


test('every section has coherent zones and environmental objects with an explicit gameplay purpose', () => {
  for (const level of LEVELS) {
    assert.equal(level.zones.length, 3, `${level.name} should have three readable mission sections`);
    assert.equal(level.zones[0].startX, 0);
    assert.equal(level.zones.at(-1).endX, level.levelWidth);
    for (let index = 1; index < level.zones.length; index += 1) {
      assert.equal(level.zones[index - 1].endX, level.zones[index].startX, `${level.name} zones should be contiguous`);
    }
    assert.ok(level.props.length >= 10, `${level.name} should contain meaningful environmental dressing`);
    for (const prop of level.props) {
      assert.ok(prop.type && prop.width > 0 && prop.height > 0);
      assert.ok(String(prop.purpose).trim().length >= 12, `${level.name}/${prop.id} lacks a useful purpose`);
      assert.ok(['back', 'front'].includes(prop.layer));
    }
  }
});

test('security switches are placed before and control real laser gates', () => {
  for (const level of LEVELS) {
    const laserById = new Map(level.lasers.map((laser) => [laser.id, laser]));
    for (const item of level.switches) {
      assert.ok(item.controls.length > 0, `${level.name}/${item.id} should control a gate`);
      for (const id of item.controls) {
        const laser = laserById.get(id);
        assert.ok(laser, `${level.name}/${item.id} controls missing ${id}`);
        assert.ok(item.x < laser.x, `${level.name}/${item.id} should be reachable before ${id}`);
        assert.ok(laser.x - item.x <= 260, `${level.name}/${item.id} should visually relate to its gate`);
      }
    }
  }
});

test('supply crates carry a defined reward and are not used as empty decoration', () => {
  const validLoot = new Set(['score', 'health', 'speed', 'shield']);
  for (const level of LEVELS) {
    assert.ok(level.breakables.length >= 2);
    for (const item of level.breakables) assert.ok(validLoot.has(item.loot), `${level.name}/${item.id} has invalid loot`);
  }
});

test('each level contains exactly 2 first aid powerups', () => {
  for (const level of LEVELS) {
    const firstAidPowerups = level.powerups.filter(p => p.type === 'first_aid');
    assert.equal(firstAidPowerups.length, 2, `${level.name} should have exactly 2 first aid powerups`);
  }
});
