// @ts-check

import { GAME_STATES } from './constants.js';

/** @type {Set<string>} */
const VALID_STATES = new Set(Object.values(GAME_STATES));

/** Lightweight state manager for game screen and lifecycle transitions. */
export class GameStateManager {
  /** @param {string} initialState */
  constructor(initialState = GAME_STATES.LOADING) {
    if (!VALID_STATES.has(initialState)) throw new Error(`Unknown game state: ${initialState}`);
    this.current = initialState;
    this.previous = null;
    this.listeners = new Set();
  }

  /** @param {string} next @param {Record<string, any>} [detail] */
  transition(next, detail = {}) {
    if (!VALID_STATES.has(next)) throw new Error(`Unknown game state: ${next}`);
    if (this.current === next && !detail.force) return;
    const from = this.current;
    this.previous = from;
    this.current = next;
    for (const listener of this.listeners) listener({ from, to: next, detail });
  }

  /** @param {(transition:{from:string,to:string,detail:Record<string,any>})=>void} listener */
  subscribe(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  is(...states) {
    return states.includes(this.current);
  }
}
