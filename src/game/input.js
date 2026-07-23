// @ts-check

const KEY_TO_ACTION = Object.freeze({
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  ArrowUp: 'jump',
  KeyW: 'jump',
  Space: 'dash',
  ShiftLeft: 'dash',
  ShiftRight: 'dash',
  KeyP: 'pause',
  Escape: 'pause',
  KeyM: 'mute',
  KeyR: 'restart',
  F3: 'debug',
  Backquote: 'debug'
});

const GAMEPLAY_ACTIONS = new Set(['left', 'right', 'jump', 'dash']);

/** @param {Map<any, string>} bindings @param {string} action */
function mapHasAction(bindings, action) {
  for (const boundAction of bindings.values()) {
    if (boundAction === action) return true;
  }
  return false;
}

/** Unified keyboard, pointer/touch, and gamepad input with edge detection. */
export class InputManager {
  /** @param {{isGameplayActive?:()=>boolean}} [options] */
  constructor(options = {}) {
    this.isGameplayActive = options.isGameplayActive ?? (() => false);
    this.down = new Set();
    this.pressed = new Set();
    this.released = new Set();

    // Bind by physical source rather than only by action. This means holding A
    // and Left Arrow together keeps moving left when either one is released.
    this.keyboardBindings = new Map();
    this.pointerBindingsById = new Map();
    this.keyboardDown = new Set();
    this.pointerDown = new Set();
    this.gamepadDown = new Set();

    this.attached = false;
    this.pointerBindings = [];
    this.onKeyDown = this.onKeyDown.bind(this);
    this.onKeyUp = this.onKeyUp.bind(this);
    this.clear = this.clear.bind(this);
    this.onVisibilityChange = this.onVisibilityChange.bind(this);
  }

  /** @param {Document} documentRef */
  attach(documentRef = document) {
    if (this.attached) return;
    this.attached = true;
    this.documentRef = documentRef;
    documentRef.addEventListener('keydown', this.onKeyDown, { passive: false });
    documentRef.addEventListener('keyup', this.onKeyUp, { passive: false });
    window.addEventListener('blur', this.clear);
    documentRef.addEventListener('visibilitychange', this.onVisibilityChange);

    const controls = Array.from(documentRef.querySelectorAll('[data-control]'));
    for (const element of controls) {
      const action = element.getAttribute('data-control');
      if (!action) continue;

      const press = (event) => {
        event.preventDefault();
        element.setPointerCapture?.(event.pointerId);
        this.setPointerAction(action, true, event.pointerId);
      };
      const release = (event) => {
        event.preventDefault();
        this.setPointerAction(action, false, event.pointerId);
      };
      const context = (event) => event.preventDefault();

      element.addEventListener('pointerdown', press, { passive: false });
      element.addEventListener('pointerup', release, { passive: false });
      element.addEventListener('pointercancel', release, { passive: false });
      element.addEventListener('lostpointercapture', release, { passive: false });
      element.addEventListener('contextmenu', context);
      this.pointerBindings.push({ element, press, release, context });
    }
  }

  detach() {
    if (!this.attached) return;
    this.attached = false;
    this.documentRef?.removeEventListener('keydown', this.onKeyDown);
    this.documentRef?.removeEventListener('keyup', this.onKeyUp);
    this.documentRef?.removeEventListener('visibilitychange', this.onVisibilityChange);
    window.removeEventListener('blur', this.clear);
    for (const { element, press, release, context } of this.pointerBindings) {
      element.removeEventListener('pointerdown', press);
      element.removeEventListener('pointerup', release);
      element.removeEventListener('pointercancel', release);
      element.removeEventListener('lostpointercapture', release);
      element.removeEventListener('contextmenu', context);
    }
    this.pointerBindings = [];
    this.clear();
  }

  onVisibilityChange() {
    if (this.documentRef?.hidden) this.clear();
  }

  /** @param {KeyboardEvent} event */
  onKeyDown(event) {
    const action = event.code === 'KeyD' && event.ctrlKey
      ? 'debug'
      : (KEY_TO_ACTION[event.code] ?? null);
    if (!action) return;

    if ((action === 'debug' && event.ctrlKey) || (GAMEPLAY_ACTIONS.has(action) && this.isGameplayActive())) {
      event.preventDefault();
    }
    if (event.repeat || this.keyboardBindings.has(event.code)) return;

    this.keyboardBindings.set(event.code, action);
    this.keyboardDown.add(action);
    this.recalculateAction(action);
  }

  /** @param {KeyboardEvent} event */
  onKeyUp(event) {
    // Use the action remembered at key-down time. This also releases Ctrl+D
    // correctly even when Ctrl itself was released before the D key.
    const action = this.keyboardBindings.get(event.code) ?? KEY_TO_ACTION[event.code] ?? null;
    if (!action) return;
    if (GAMEPLAY_ACTIONS.has(action) && this.isGameplayActive()) event.preventDefault();

    this.keyboardBindings.delete(event.code);
    if (!mapHasAction(this.keyboardBindings, action)) this.keyboardDown.delete(action);
    this.recalculateAction(action);
  }

  /** @param {string} action @param {boolean} active @param {number|string} [pointerId] */
  setPointerAction(action, active, pointerId = action) {
    if (active) this.pointerBindingsById.set(pointerId, action);
    else this.pointerBindingsById.delete(pointerId);

    if (mapHasAction(this.pointerBindingsById, action)) this.pointerDown.add(action);
    else this.pointerDown.delete(action);
    this.recalculateAction(action);
  }

  /** @param {string} action */
  recalculateAction(action) {
    const active = mapHasAction(this.keyboardBindings, action)
      || mapHasAction(this.pointerBindingsById, action)
      || this.gamepadDown.has(action);
    const wasActive = this.down.has(action);
    if (active && !wasActive) {
      this.down.add(action);
      this.pressed.add(action);
    } else if (!active && wasActive) {
      this.down.delete(action);
      this.released.add(action);
    }
  }

  /** Polls the first connected standard gamepad. */
  pollGamepad() {
    if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') return;
    const pads = Array.from(navigator.getGamepads?.() ?? []).filter(Boolean);
    const pad = pads[0];
    const next = new Set();

    if (pad) {
      const x = pad.axes?.[0] ?? 0;
      if (x < -0.35) next.add('left');
      if (x > 0.35) next.add('right');
      if (pad.buttons?.[0]?.pressed || pad.buttons?.[12]?.pressed) next.add('jump');
      if (pad.buttons?.[1]?.pressed || pad.buttons?.[2]?.pressed || pad.buttons?.[5]?.pressed) next.add('dash');
      if (pad.buttons?.[9]?.pressed) next.add('pause');
    }

    const allActions = new Set([...this.gamepadDown, ...next]);
    this.gamepadDown = next;
    for (const action of allActions) this.recalculateAction(action);
  }

  /** @param {string} action */
  isDown(action) {
    return this.down.has(action);
  }

  /** @param {string} action */
  wasPressed(action) {
    return this.pressed.has(action);
  }

  /** Returns true once and removes the press from the frame queue. */
  consumePress(action) {
    if (!this.pressed.has(action)) return false;
    this.pressed.delete(action);
    return true;
  }

  /** Returns true once and removes the release from the frame queue. */
  consumeRelease(action) {
    if (!this.released.has(action)) return false;
    this.released.delete(action);
    return true;
  }

  getHorizontalAxis() {
    return (this.isDown('right') ? 1 : 0) - (this.isDown('left') ? 1 : 0);
  }

  endFrame() {
    this.pressed.clear();
    this.released.clear();
  }

  clear() {
    const previouslyDown = [...this.down];
    this.down.clear();
    this.pressed.clear();
    this.released.clear();
    this.keyboardBindings.clear();
    this.pointerBindingsById.clear();
    this.keyboardDown.clear();
    this.pointerDown.clear();
    this.gamepadDown.clear();
    for (const action of previouslyDown) this.released.add(action);
  }
}

export { KEY_TO_ACTION };
