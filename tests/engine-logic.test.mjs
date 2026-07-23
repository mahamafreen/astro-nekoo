import assert from 'node:assert/strict';
import test from 'node:test';
import { ACHIEVEMENTS, GAME_STATES, SCORE_VALUES } from '../src/game/constants.js';
import { GameEngine } from '../src/game/engine.js';

function playingState() {
  return {
    current: GAME_STATES.PLAYING,
    is(...states) { return states.includes(this.current); },
    transition(next) { this.current = next; }
  };
}

function completionHarness({ currentLevel = 1, levelTime = 40, targetTime = 60, damage = 0, health = 3 } = {}) {
  const calls = { records: [], progress: [], achievements: [], particles: 0, built: 0 };
  const progress = {
    unlockedLevel: currentLevel,
    highScores: {}, bestTimes: {}, bestStars: {}, achievements: {},
    totalDeaths: 0, totalOrbs: 0, totalRescues: 0
  };
  const fake = {
    state: playingState(),
    level: { targetTime, portal: { x: 100, y: 100 } },
    player: { health, score: 1000 },
    currentLevel,
    levelTime,
    levelStartScore: 200,
    damageTakenThisLevel: damage,
    runStars: 0,
    lastLevelStars: 0,
    progress,
    store: {
      recordLevelResult(...args) {
        calls.records.push(args);
        progress.bestStars[String(args[0])] = args[3];
      },
      getProgress() { return structuredClone(progress); },
      updateProgress(patch) { Object.assign(progress, patch); calls.progress.push(patch); return structuredClone(progress); }
    },
    unlockAchievement(value) { calls.achievements.push(value.id); },
    audio: { playEffect() { } },
    createParticles() { calls.particles += 1; },
    buildLevelSelect() { calls.built += 1; },
    transitionTimer: 0,
    transitionAlpha: 0,
    transitionLabel: '',
    pendingNextLevel: null,
    settings: { reducedMotion: true }
  };
  return { fake, calls };
}

test('completion awards three stars for target time plus flawless play and unlocks the next level', () => {
  const { fake, calls } = completionHarness();
  GameEngine.prototype.completeLevel.call(fake);
  assert.equal(fake.lastLevelStars, 3);
  assert.equal(fake.runStars, 3);
  assert.equal(calls.records[0][3], 3);
  assert.equal(fake.progress.unlockedLevel, 2);
  assert.equal(fake.pendingNextLevel, 2);
  assert.match(fake.transitionLabel, /★★★/);
  assert.ok(calls.achievements.includes(ACHIEVEMENTS.UNTOUCHABLE.id));
  assert.ok(calls.achievements.includes(ACHIEVEMENTS.SPEED_RUNNER.id));
});

test('completion always gives one star but does not give performance stars when requirements are missed', () => {
  const { fake, calls } = completionHarness({ levelTime: 80, targetTime: 60, damage: 2, health: 1 });
  GameEngine.prototype.completeLevel.call(fake);
  assert.equal(fake.lastLevelStars, 1);
  assert.equal(calls.records[0][3], 1);
  assert.match(fake.transitionLabel, /★☆☆/);
  assert.deepEqual(calls.achievements, []);
});

test('the final level transitions to win instead of creating a nonexistent level six', () => {
  const { fake } = completionHarness({ currentLevel: 5 });
  fake.progress.unlockedLevel = 5;
  GameEngine.prototype.completeLevel.call(fake);
  assert.equal(fake.pendingNextLevel, 'win');
  assert.equal(fake.progress.unlockedLevel, 5);
});

test('checkpoints require real two-dimensional contact and preserve protected state', () => {
  let captures = 0;
  const checkpoint = { id: 'checkpoint-0', x: 500, y: 420, width: 36, height: 80, active: false };
  const fake = {
    level: { checkpoints: [checkpoint] },
    player: { x: 500, y: 50, width: 64, height: 85 },
    awardScore(points) { assert.equal(points, SCORE_VALUES.CHECKPOINT); },
    captureCheckpoint() { captures += 1; return { score: 123 }; },
    audio: { playEffect() { } },
    createParticles() { },
    showToast() { },
    checkpointSnapshot: null
  };

  GameEngine.prototype.checkCheckpoints.call(fake);
  assert.equal(checkpoint.active, false, 'matching x alone must not trigger a checkpoint');
  assert.equal(captures, 0);

  fake.player.y = 430;
  GameEngine.prototype.checkCheckpoints.call(fake);
  assert.equal(checkpoint.active, true);
  assert.equal(captures, 1);
  assert.deepEqual(fake.checkpointSnapshot, { score: 123 });
});

test('fatal falls bypass dash invulnerability and shields', () => {
  let gameOverTitle = null;
  const fake = {
    player: { health: 3, invulnerableTime: 99, shieldCharges: 1 },
    gameOver(title) { gameOverTitle = title; }
  };
  GameEngine.prototype.takeDamage.call(fake, 3, { fatal: true });
  assert.equal(fake.player.health, 0);
  assert.equal(gameOverTitle, 'Lost in the void');
});

test('the update pipeline stops before collectibles after a fatal player update', () => {
  const calls = [];
  const fake = {
    level: {}, levelTime: 0, runTime: 0,
    state: playingState(),
    updateMovingPlatforms() { calls.push('moving'); },
    updateCrumblePlatforms() { calls.push('crumble'); },
    updateLasers() { calls.push('lasers'); },
    updatePlayer() { calls.push('player'); this.state.current = GAME_STATES.GAME_OVER; },
    updateEnemies() { calls.push('enemies'); },
    updateProjectiles() { calls.push('projectiles'); },
    checkDamageCollisions() { calls.push('damage'); },
    checkCollectibles() { calls.push('collect'); },
    checkCheckpoints() { calls.push('checkpoint'); },
    checkPortal() { calls.push('portal'); },
    updateParticles() { calls.push('particles'); },
    updateCamera() { calls.push('camera'); }
  };
  GameEngine.prototype.updatePlaying.call(fake, 1 / 60);
  assert.deepEqual(calls, ['moving', 'crumble', 'lasers', 'player']);
});

test('dash or stomp breaks a supply crate and applies its meaningful loot', () => {
  const awarded = [];
  const messages = [];
  const item = { id: 'breakable-0', x: 100, y: 100, width: 52, height: 52, loot: 'shield', broken: false, hitFlash: 0 };
  const fake = {
    level: { breakables: [item] },
    player: {
      x: 100, y: 100, width: 64, height: 85,
      previousY: 100, preCollisionVelY: 0, isDashing: true,
      health: 2, maxHealth: 3, shieldCharges: 0, shieldTime: 0,
      speedBoostTime: 0
    },
    awardScore(points) { awarded.push(points); return points; },
    audio: { playEffect() { } },
    createParticles() { },
    showToast(title) { messages.push(title); },
    settings: { reducedMotion: true }
  };
  GameEngine.prototype.checkBreakables.call(fake);
  assert.equal(item.broken, true);
  assert.deepEqual(awarded, [SCORE_VALUES.BREAKABLE]);
  assert.equal(fake.player.shieldCharges, 1);
  assert.ok(fake.player.shieldTime > 0);
  assert.deepEqual(messages, ['Shield cache recovered']);
});

test('security switches permanently disable only their linked energy gates', () => {
  const linked = { id: 'laser-0', active: true, warning: true, disabled: false };
  const unrelated = { id: 'laser-1', active: true, warning: false, disabled: false };
  const item = { id: 'switch-0', x: 100, y: 100, width: 44, height: 58, controls: ['laser-0'], active: false, pulse: 0 };
  const fake = {
    level: { switches: [item], lasers: [linked, unrelated] },
    player: { x: 100, y: 100, width: 64, height: 85 },
    awardScore(points) { assert.equal(points, SCORE_VALUES.SWITCH); return points; },
    audio: { playEffect() { } },
    createParticles() { },
    showToast() { }
  };
  GameEngine.prototype.checkSwitches.call(fake);
  assert.equal(item.active, true);
  assert.deepEqual({ active: linked.active, warning: linked.warning, disabled: linked.disabled }, { active: false, warning: false, disabled: true });
  assert.equal(unrelated.disabled, false);
});

test('disabled lasers remain inactive regardless of their timer phase', () => {
  const disabled = { disabled: true, active: true, warning: true, activeDuration: 1, phase: 0, period: 3 };
  const enabled = { disabled: false, active: false, warning: false, activeDuration: 1, phase: 0, period: 3 };
  const fake = { level: { lasers: [disabled, enabled] }, levelTime: 0.5, settings: { assistMode: false } };
  GameEngine.prototype.updateLasers.call(fake);
  assert.equal(disabled.active, false);
  assert.equal(disabled.warning, false);
  assert.equal(enabled.active, true);
});

test('first aid powerup restores 2 health points up to max health', () => {
  const fake = {
    player: { health: 1, maxHealth: 3 },
    showToast() { },
    audio: { playEffect() { } },
    vfx: { triggerPickup() { }, emitRing() { } },
    powerupColor() { return '#ff3344'; }
  };
  GameEngine.prototype.activatePowerup.call(fake, 'first_aid');
  assert.equal(fake.player.health, 3);

  fake.player.health = 2;
  GameEngine.prototype.activatePowerup.call(fake, 'first_aid');
  assert.equal(fake.player.health, 3);
});
