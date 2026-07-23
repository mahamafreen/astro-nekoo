import assert from 'node:assert/strict';
import test from 'node:test';
import { STORAGE_KEY } from '../src/game/constants.js';
import { SaveStore } from '../src/game/storage.js';

class MemoryStorage {
  constructor(seed = {}) { this.values = new Map(Object.entries(seed)); }
  getItem(key) { return this.values.has(key) ? this.values.get(key) : null; }
  setItem(key, value) { this.values.set(key, String(value)); }
  removeItem(key) { this.values.delete(key); }
}

test('level records keep the highest score, fastest time, and highest star rating', () => {
  const store = new SaveStore(new MemoryStorage());
  store.load();
  store.recordLevelResult(2, 1200, 70, 2);
  store.recordLevelResult(2, 900, 75, 1);
  store.recordLevelResult(2, 1500, 68.25, 3);
  const progress = store.getProgress();
  assert.equal(progress.highScores['2'], 1500);
  assert.equal(progress.bestTimes['2'], 68.25);
  assert.equal(progress.bestStars['2'], 3);
});

test('settings and progress survive a storage round trip', () => {
  const storage = new MemoryStorage();
  const first = new SaveStore(storage);
  first.load();
  first.updateSettings({ volume: 0.62, muted: true, assistMode: true });
  first.updateProgress({ unlockedLevel: 4, totalDeaths: 7 });
  first.unlockAchievement('firstOrb');

  const second = new SaveStore(storage);
  second.load();
  assert.deepEqual(second.getSettings(), first.getSettings());
  assert.deepEqual(second.getProgress(), first.getProgress());
});

test('malformed and out-of-range save values are normalized safely', () => {
  const storage = new MemoryStorage({
    [STORAGE_KEY]: JSON.stringify({
      settings: { volume: 99, muted: 'yes', reducedMotion: 0 },
      progress: { unlockedLevel: -9, totalDeaths: -2, bestStars: null }
    })
  });
  const store = new SaveStore(storage);
  store.load();
  const settings = store.getSettings();
  const progress = store.getProgress();
  assert.equal(settings.volume, 1);
  assert.equal(settings.muted, true);
  assert.equal(settings.reducedMotion, false);
  assert.equal(progress.unlockedLevel, 1);
  assert.equal(progress.totalDeaths, 0);
  assert.deepEqual(progress.bestStars, {});
});

test('reset clears progression while retaining accessibility and audio settings', () => {
  const store = new SaveStore(new MemoryStorage());
  store.load();
  store.updateSettings({ volume: 0.17, highContrast: true, touchControls: false });
  store.updateProgress({ unlockedLevel: 5, totalDeaths: 9, bestStars: { 1: 3 } });
  store.resetProgress();
  assert.equal(store.getProgress().unlockedLevel, 1);
  assert.deepEqual(store.getProgress().bestStars, {});
  assert.equal(store.getProgress().totalDeaths, 0);
  assert.equal(store.getSettings().volume, 0.17);
  assert.equal(store.getSettings().highContrast, true);
  assert.equal(store.getSettings().touchControls, false);
});
