import assert from 'node:assert/strict';
import test from 'node:test';
import { InputManager } from '../src/game/input.js';

function key(code, options = {}) {
  let prevented = false;
  return {
    code,
    ctrlKey: Boolean(options.ctrlKey),
    repeat: Boolean(options.repeat),
    preventDefault() { prevented = true; },
    get prevented() { return prevented; }
  };
}

test('alternate keys for one action no longer cancel each other when one is released', () => {
  const input = new InputManager({ isGameplayActive: () => true });
  input.onKeyDown(key('KeyA'));
  assert.equal(input.consumePress('left'), true);
  input.onKeyDown(key('ArrowLeft'));
  assert.equal(input.consumePress('left'), false, 'second binding should not create a second press edge');
  input.onKeyUp(key('KeyA'));
  assert.equal(input.isDown('left'), true);
  assert.equal(input.consumeRelease('left'), false);
  input.onKeyUp(key('ArrowLeft'));
  assert.equal(input.isDown('left'), false);
  assert.equal(input.consumeRelease('left'), true);
});

test('held jump and dash keys only create one press edge', () => {
  const input = new InputManager({ isGameplayActive: () => true });
  input.onKeyDown(key('ArrowUp'));
  input.onKeyDown(key('ArrowUp', { repeat: true }));
  assert.equal(input.consumePress('jump'), true);
  assert.equal(input.consumePress('jump'), false);

  input.onKeyDown(key('Space'));
  input.onKeyDown(key('Space', { repeat: true }));
  assert.equal(input.consumePress('dash'), true);
  assert.equal(input.consumePress('dash'), false);
});

test('Ctrl+D toggles debug without also moving right', () => {
  const input = new InputManager({ isGameplayActive: () => true });
  const down = key('KeyD', { ctrlKey: true });
  input.onKeyDown(down);
  assert.equal(down.prevented, true);
  assert.equal(input.consumePress('debug'), true);
  assert.equal(input.isDown('right'), false);
  input.onKeyUp(key('KeyD'));
  assert.equal(input.consumeRelease('debug'), true);
});

test('multiple touch pointers bound to one action release independently', () => {
  const input = new InputManager();
  input.setPointerAction('left', true, 11);
  input.setPointerAction('left', true, 12);
  assert.equal(input.consumePress('left'), true);
  input.setPointerAction('left', false, 11);
  assert.equal(input.isDown('left'), true);
  input.setPointerAction('left', false, 12);
  assert.equal(input.isDown('left'), false);
  assert.equal(input.consumeRelease('left'), true);
});

test('clear removes all held sources and preserves release information for the frame', () => {
  const input = new InputManager();
  input.onKeyDown(key('KeyA'));
  input.setPointerAction('jump', true, 5);
  input.clear();
  assert.equal(input.isDown('left'), false);
  assert.equal(input.isDown('jump'), false);
  assert.equal(input.consumeRelease('left'), true);
  assert.equal(input.consumeRelease('jump'), true);
});
