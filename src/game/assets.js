// @ts-check

import { clamp } from './utils.js';

const ORIGINAL_IMAGE_MANIFEST = Object.freeze({
  background: 'backgrounds/space-bg.jpg',
  introBackground: 'backgrounds/intro-bg.jpg',
  playerSprite: 'sprites/player.png',
  orb: 'sprites/orb.png',
  portal: 'sprites/portal.png',
  enemy: 'sprites/enemy.png',
  heartFull: 'sprites/heart-full.png',
  prisoner: 'sprites/prisoner.png',
  queenCat: 'sprites/queen-cat.png',
  spike: 'sprites/spike.png',
  rockPlatform: 'sprites/rock-platform.png'
});

// Runtime images are deliberately sized close to their maximum on-screen size.
// The original high-resolution files remain untouched for preservation and
// future art edits, but are not decoded into GPU memory during normal play.
const RUNTIME_IMAGE_MANIFEST = Object.freeze({
  background: 'backgrounds/space-bg.jpg',
  introBackground: 'backgrounds/intro-bg.jpg',
  playerSprite: 'runtime/player-runtime.png',
  orb: 'runtime/orb-runtime.png',
  portal: 'runtime/portal-runtime.png',
  enemy: 'runtime/enemy-runtime.png',
  heartFull: 'runtime/heart-runtime.png',
  prisoner: 'runtime/prisoner-runtime.png',
  queenCat: 'runtime/queen-runtime.png',
  spike: 'runtime/spike-runtime.png',
  rockPlatform: 'runtime/platform-runtime.png',
  environmentAtlas: 'runtime/environment-atlas.png',
  fxAtlas: 'runtime/fx-atlas.png'
});

// Backwards-compatible export used by documentation and integrity tooling.
const IMAGE_MANIFEST = ORIGINAL_IMAGE_MANIFEST;

const SOUND_MANIFEST = Object.freeze({
  menuMusic: 'sounds/menu-music.mp3',
  bgMusic: 'sounds/bg-music.mp3',
  collect: 'sounds/collect.mp3',
  death: 'sounds/death.mp3',
  fireball: 'sounds/fireball.mp3',
  hit: 'sounds/hit.mp3',
  jump: 'sounds/jump.mp3',
  portal: 'sounds/portal.mp3',
  win: 'sounds/win.mp3',
  enemyKill: 'sounds/enemy-kill.mp3'
});

function assetBase() {
  const viteBase = (/** @type {any} */ (import.meta)).env?.BASE_URL || './';
  const normalized = viteBase.endsWith('/') ? viteBase : `${viteBase}/`;
  return `${normalized}assets/`;
}

function isImageReady(image) {
  return Boolean(image?.complete && image.naturalWidth > 0);
}

/** Loads all original art and audio while allowing graceful fallback on errors. */
export class AssetManager {
  constructor() {
    this.images = {};
    this.sounds = {};
    this.failures = [];
    this.loaded = false;
  }

  /** @param {{onProgress?:(loaded:number,total:number,label:string)=>void, timeoutMs?:number}} [options] */
  async load(options = {}) {
    if (this.loaded) return this;
    const onProgress = options.onProgress ?? (() => {});
    const timeoutMs = options.timeoutMs ?? 15000;
    const base = assetBase();
    const entries = [
      ...Object.entries(RUNTIME_IMAGE_MANIFEST).map(([key, path]) => ({ kind: 'image', key, path })),
      ...Object.entries(SOUND_MANIFEST).map(([key, path]) => ({ kind: 'sound', key, path }))
    ];
    let completed = 0;

    const mark = (label) => {
      completed += 1;
      onProgress(completed, entries.length, label);
    };

    const jobs = entries.map((entry) => new Promise((resolve) => {
      let settled = false;
      let timeoutId = null;
      const finish = (failed = false) => {
        if (settled) return;
        settled = true;
        if (timeoutId !== null) window.clearTimeout(timeoutId);
        if (failed) this.failures.push(`${entry.kind}:${entry.key}`);
        mark(entry.key);
        resolve(null);
      };

      if (entry.kind === 'image') {
        const image = new Image();
        image.decoding = 'async';
        this.images[entry.key] = image;
        image.onload = async () => {
          try { await image.decode?.(); } catch { /* onload already confirms a usable fallback */ }
          finish(false);
        };
        image.onerror = () => finish(true);
        image.src = `${base}${entry.path}`;
        if (image.complete) queueMicrotask(() => finish(!isImageReady(image)));
      } else {
        const sound = new Audio();
        this.sounds[entry.key] = sound;
        sound.preload = 'auto';
        sound.onloadeddata = () => finish(false);
        sound.oncanplaythrough = () => finish(false);
        sound.onerror = () => finish(true);
        sound.src = `${base}${entry.path}`;
        if (sound.readyState >= 2) queueMicrotask(() => finish(false));
        else sound.load?.();
      }

      timeoutId = window.setTimeout(() => finish(true), timeoutMs);
    }));

    await Promise.all(jobs);
    this.loaded = true;
    return this;
  }

  /** @param {string} name */
  image(name) {
    return this.images[name] ?? null;
  }

  /** @param {string} name */
  sound(name) {
    return this.sounds[name] ?? null;
  }

  imageReady(name) {
    return isImageReady(this.image(name));
  }
}

/** Centralized music/effect volume, mute, overlap, and track switching. */
export class AudioController {
  /** @param {AssetManager} assets */
  constructor(assets) {
    this.assets = assets;
    this.volume = 0.35;
    this.muted = false;
    this.currentMusic = null;
    this.fadeToken = 0;
    this.musicGain = 0.75;
    this.effectGain = 1;
    this.effectPools = new Map();
    this.effectPoolCursor = new Map();
  }

  setVolume(value) {
    this.volume = clamp(Number(value), 0, 1);
    this.applyMusicVolume();
  }

  setMuted(value) {
    this.muted = Boolean(value);
    this.applyMusicVolume();
  }

  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  applyMusicVolume() {
    for (const name of ['menuMusic', 'bgMusic']) {
      const sound = this.assets.sound(name);
      if (sound) sound.volume = this.muted ? 0 : this.volume * this.musicGain;
    }
  }

  /** @param {string} name @param {{restart?:boolean, fade?:boolean}} [options] */
  async playMusic(name, options = {}) {
    const next = this.assets.sound(name);
    if (!next) return false;
    const restart = options.restart ?? false;
    const fade = options.fade ?? true;
    const previousName = this.currentMusic;
    const previous = previousName ? this.assets.sound(previousName) : null;

    if (previousName === name && !next.paused) return true;
    this.fadeToken += 1;
    const token = this.fadeToken;

    if (restart) {
      try { next.currentTime = 0; } catch { /* ignored */ }
    }
    next.loop = true;
    next.volume = fade ? 0 : (this.muted ? 0 : this.volume * this.musicGain);

    try {
      await next.play();
    } catch {
      // Browsers may block autoplay. A later user gesture will call this again.
      this.currentMusic = name;
      return false;
    }

    this.currentMusic = name;
    if (!fade) {
      if (previous && previous !== next) previous.pause();
      return true;
    }

    const duration = 360;
    const start = performance.now();
    const previousStart = previous?.volume ?? 0;
    const target = this.muted ? 0 : this.volume * this.musicGain;

    const step = (now) => {
      if (token !== this.fadeToken) return;
      const t = clamp((now - start) / duration, 0, 1);
      next.volume = target * t;
      if (previous && previous !== next) previous.volume = previousStart * (1 - t);
      if (t < 1) requestAnimationFrame(step);
      else if (previous && previous !== next) previous.pause();
    };
    requestAnimationFrame(step);
    return true;
  }

  /** @param {string} name @param {number} [gain] */
  playEffect(name, gain = 1) {
    if (this.muted || this.volume <= 0) return null;
    const source = this.assets.sound(name);
    if (!source) return null;

    let pool = this.effectPools.get(name);
    if (!pool) {
      pool = Array.from({ length: 4 }, () => {
        const clone = typeof source.cloneNode === 'function' ? source.cloneNode(true) : source;
        clone.preload = 'auto';
        return clone;
      });
      this.effectPools.set(name, pool);
      this.effectPoolCursor.set(name, 0);
    }

    let cursor = this.effectPoolCursor.get(name) ?? 0;
    let sound = pool.find((item) => item.paused || item.ended) ?? pool[cursor % pool.length];
    cursor = (cursor + 1) % pool.length;
    this.effectPoolCursor.set(name, cursor);
    sound.volume = clamp(this.volume * this.effectGain * gain, 0, 1);
    try { sound.currentTime = 0; } catch { /* ignored */ }
    const promise = sound.play?.();
    promise?.catch?.(() => {});
    return sound;
  }

  pauseMusic() {
    const current = this.currentMusic ? this.assets.sound(this.currentMusic) : null;
    current?.pause?.();
  }

  resumeMusic() {
    if (this.currentMusic) this.playMusic(this.currentMusic, { fade: true });
  }

  stopAll() {
    this.fadeToken += 1;
    for (const sound of Object.values(this.assets.sounds)) {
      sound.pause?.();
      try { sound.currentTime = 0; } catch { /* ignored */ }
    }
    this.currentMusic = null;
  }
}

export { IMAGE_MANIFEST, ORIGINAL_IMAGE_MANIFEST, RUNTIME_IMAGE_MANIFEST, SOUND_MANIFEST, isImageReady };
