import assert from 'node:assert/strict';
import test from 'node:test';
import { PerformanceMonitor, QUALITY_LEVELS } from '../src/game/performance.js';
import { VFXSystem } from '../src/game/vfx.js';

test('automatic quality reduces visual workload without altering simulation timing when frame rate is low', () => {
  const monitor = new PerformanceMonitor();
  for (let i = 0; i < 150; i += 1) monitor.update(1 / 30, 'auto', 2);
  assert.equal(monitor.effectiveQuality, QUALITY_LEVELS.PERFORMANCE);
  assert.ok(monitor.particleScale < 0.5);
  assert.ok(monitor.fps < 52);
});

test('explicit quality settings remain stable instead of being overridden', () => {
  const monitor = new PerformanceMonitor();
  for (let i = 0; i < 180; i += 1) monitor.update(1 / 25, 'high', 3);
  assert.equal(monitor.effectiveQuality, QUALITY_LEVELS.HIGH);
  for (let i = 0; i < 20; i += 1) monitor.update(1 / 60, 'performance', 1);
  assert.equal(monitor.effectiveQuality, QUALITY_LEVELS.PERFORMANCE);
});

test('the VFX pool enforces its cap and reuses particles without changing game state', () => {
  const vfx = new VFXSystem(12);
  vfx.emitBurst(10, 20, 40, { speed: 20, life: 0.05, gravity: 0 }, 1);
  assert.equal(vfx.particles.length, 12);
  vfx.update(0.1);
  assert.equal(vfx.particles.length, 0);
  assert.equal(vfx.pool.length, 12);
  vfx.emitBurst(0, 0, 5, { speed: 0, life: 1, gravity: 0 }, 1);
  assert.equal(vfx.particles.length, 5);
  assert.equal(vfx.pool.length, 7);
});


test('adaptive backing resolution changes visual cost without changing the fixed simulation', () => {
  const monitor = new PerformanceMonitor();
  monitor.update(1 / 60, 'high', 1);
  assert.equal(monitor.renderScale, 1);
  monitor.update(1 / 60, 'balanced', 1);
  assert.equal(monitor.renderScale, 0.86);
  monitor.update(1 / 60, 'performance', 1);
  assert.equal(monitor.renderScale, 0.72);
});
