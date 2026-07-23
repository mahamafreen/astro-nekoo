import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { ORIGINAL_IMAGE_MANIFEST, RUNTIME_IMAGE_MANIFEST, SOUND_MANIFEST } from '../src/game/assets.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MEDIA = [...Object.values(ORIGINAL_IMAGE_MANIFEST), ...Object.values(SOUND_MANIFEST)];

test('package scripts and lockfile dependency layout are consistent', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const lock = JSON.parse(fs.readFileSync(path.join(ROOT, 'package-lock.json'), 'utf8'));
  const lockRoot = lock.packages[''];

  assert.equal(manifest.scripts.dev, 'vite');
  assert.equal(manifest.scripts.build, 'vite build');
  assert.equal(manifest.scripts.test, 'node --test tests/*.test.mjs');
  assert.equal(manifest.scripts.verify, 'npm run test && npm run build');
  assert.deepEqual(manifest.dependencies, lockRoot.dependencies);
  assert.deepEqual(manifest.devDependencies, lockRoot.devDependencies);
  assert.equal(manifest.version, lockRoot.version);
});

test('all 21 original media assets remain present and byte-identical in both source asset trees', () => {
  assert.equal(MEDIA.length, 21);
  for (const relative of MEDIA) {
    const publicAsset = path.join(ROOT, 'public', 'assets', relative);
    const sourceAsset = path.join(ROOT, 'assets', relative);
    assert.ok(fs.existsSync(publicAsset), `missing public asset: ${relative}`);
    assert.ok(fs.existsSync(sourceAsset), `missing source asset: ${relative}`);
    assert.ok(fs.statSync(publicAsset).size > 0, `empty asset: ${relative}`);
    assert.deepEqual(fs.readFileSync(publicAsset), fs.readFileSync(sourceAsset), `asset copies differ: ${relative}`);
  }
});

test('React UI includes every game, settings, progression, result, and touch-control hook', () => {
  const source = fs.readFileSync(path.join(ROOT, 'src', 'App.jsx'), 'utf8');
  const ids = [
    'gameCanvas', 'startScreen', 'levelSelectScreen', 'settingsScreen', 'pauseScreen',
    'gameOverScreen', 'winScreen', 'startButton', 'restartButton', 'playAgainButton',
    'levelGrid', 'achievementGrid', 'achievementSummary', 'statsSummary',
    'volumeSlider', 'muteButton', 'reducedMotionToggle', 'highContrastToggle',
    'assistModeToggle', 'touchControlsToggle', 'effectsQualitySelect', 'resetProgressButton', 'touchControls',
    'toastContainer', 'fullscreenButton'
  ];
  for (const id of ids) assert.match(source, new RegExp(`id=["']${id}["']`), `missing UI hook #${id}`);
  for (const control of ['left', 'right', 'jump', 'dash', 'pause']) {
    assert.match(source, new RegExp(`data-control=["']${control}["']`), `missing touch action ${control}`);
  }
});

test('the entry module stays thin and gameplay remains split into focused modules', () => {
  const entry = fs.readFileSync(path.join(ROOT, 'game.js'), 'utf8');
  assert.ok(entry.split(/\r?\n/).length < 35, 'game.js should remain a thin bootstrap module');
  for (const moduleName of ['assets', 'atlas', 'constants', 'engine', 'input', 'levels', 'performance', 'renderer', 'state', 'storage', 'utils', 'vfx']) {
    const modulePath = path.join(ROOT, 'src', 'game', `${moduleName}.js`);
    assert.ok(fs.existsSync(modulePath), `missing modular game file ${moduleName}.js`);
    assert.match(fs.readFileSync(modulePath, 'utf8'), /\/\/ @ts-check/, `${moduleName}.js should opt into JS type checking`);
  }
});

test('deployment configuration uses a relative production base path', () => {
  const vite = fs.readFileSync(path.join(ROOT, 'vite.config.js'), 'utf8');
  assert.match(vite, /VITE_BASE_PATH\s*\|\|\s*['"]\.\/['"]/);
  assert.ok(fs.existsSync(path.join(ROOT, '.github', 'workflows', 'deploy.yml')));
});


test('optimized runtime artwork and the two new atlases are present in both asset trees', () => {
  const runtimePaths = [...new Set(Object.values(RUNTIME_IMAGE_MANIFEST).filter((value) => value.startsWith('runtime/')))];
  assert.equal(runtimePaths.length, 11);
  let runtimeBytes = 0;
  for (const relative of runtimePaths) {
    const publicAsset = path.join(ROOT, 'public', 'assets', relative);
    const sourceAsset = path.join(ROOT, 'assets', relative);
    assert.ok(fs.existsSync(publicAsset), `missing runtime public asset: ${relative}`);
    assert.ok(fs.existsSync(sourceAsset), `missing runtime source asset: ${relative}`);
    assert.deepEqual(fs.readFileSync(publicAsset), fs.readFileSync(sourceAsset), `runtime copies differ: ${relative}`);
    runtimeBytes += fs.statSync(sourceAsset).size;
  }
  assert.ok(runtimeBytes < 1_100_000, `runtime art should stay compact; got ${runtimeBytes} bytes`);
  assert.ok(runtimePaths.includes('runtime/environment-atlas.png'));
  assert.ok(runtimePaths.includes('runtime/fx-atlas.png'));
});

test('runtime sprites are dramatically smaller than the preserved editing masters', () => {
  const pairs = [
    ['playerSprite', 'playerSprite'], ['orb', 'orb'], ['portal', 'portal'], ['enemy', 'enemy'],
    ['heartFull', 'heartFull'], ['prisoner', 'prisoner'], ['queenCat', 'queenCat'], ['spike', 'spike'],
    ['rockPlatform', 'rockPlatform']
  ];
  let originalBytes = 0;
  let runtimeBytes = 0;
  for (const [originalKey, runtimeKey] of pairs) {
    originalBytes += fs.statSync(path.join(ROOT, 'assets', ORIGINAL_IMAGE_MANIFEST[originalKey])).size;
    runtimeBytes += fs.statSync(path.join(ROOT, 'assets', RUNTIME_IMAGE_MANIFEST[runtimeKey])).size;
  }
  assert.ok(runtimeBytes < originalBytes * 0.2, `runtime sprites should be under 20% of master art size (${runtimeBytes}/${originalBytes})`);
});

test('the hot render path uses interpolation and avoids shadow-blur work', () => {
  const renderer = fs.readFileSync(path.join(ROOT, 'src', 'game', 'renderer.js'), 'utf8');
  const engine = fs.readFileSync(path.join(ROOT, 'src', 'game', 'engine.js'), 'utf8');
  assert.match(renderer, /lerp\(game\.camera\.previousX/);
  assert.match(renderer, /interp\(object, alpha\)/);
  assert.doesNotMatch(renderer, /shadowBlur/);
  assert.match(engine, /steps < MAX_STEPS_PER_FRAME/);
  assert.match(engine, /droppedSimulationTime/);
  assert.match(engine, /interpolationAlpha/);
  assert.match(renderer, /setRenderScale/);
  assert.match(renderer, /ctx\.setTransform\(this\.renderScale/);
});
