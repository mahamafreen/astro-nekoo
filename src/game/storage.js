// @ts-check

import {
  DEFAULT_PROGRESS,
  DEFAULT_SETTINGS,
  SAVE_VERSION,
  STORAGE_KEY
} from './constants.js';
import { clamp, deepClone } from './utils.js';
import { auth, saveUserDataToCloud } from '../firebase.js';

function freshSave() {
  return {
    version: SAVE_VERSION,
    settings: deepClone(DEFAULT_SETTINGS),
    progress: deepClone(DEFAULT_PROGRESS)
  };
}

function normalizeSave(candidate) {
  const base = freshSave();
  if (!candidate || typeof candidate !== 'object') return base;

  const settings = candidate.settings && typeof candidate.settings === 'object'
    ? candidate.settings
    : {};
  const progress = candidate.progress && typeof candidate.progress === 'object'
    ? candidate.progress
    : {};

  base.settings = {
    ...base.settings,
    ...settings,
    volume: clamp(Number(settings.volume ?? base.settings.volume), 0, 1),
    muted: Boolean(settings.muted ?? base.settings.muted),
    reducedMotion: Boolean(settings.reducedMotion ?? base.settings.reducedMotion),
    highContrast: Boolean(settings.highContrast ?? base.settings.highContrast),
    assistMode: Boolean(settings.assistMode ?? base.settings.assistMode),
    touchControls: Boolean(settings.touchControls ?? base.settings.touchControls),
    effectsQuality: ['auto', 'high', 'balanced', 'performance'].includes(String(settings.effectsQuality))
      ? String(settings.effectsQuality)
      : base.settings.effectsQuality
  };

  base.progress = {
    ...base.progress,
    ...progress,
    unlockedLevel: Math.max(1, Math.floor(Number(progress.unlockedLevel) || 1)),
    highScores: progress.highScores && typeof progress.highScores === 'object' ? progress.highScores : {},
    bestTimes: progress.bestTimes && typeof progress.bestTimes === 'object' ? progress.bestTimes : {},
    bestStars: progress.bestStars && typeof progress.bestStars === 'object' ? progress.bestStars : {},
    achievements: progress.achievements && typeof progress.achievements === 'object' ? progress.achievements : {},
    totalDeaths: Math.max(0, Math.floor(Number(progress.totalDeaths) || 0)),
    totalOrbs: Math.max(0, Math.floor(Number(progress.totalOrbs) || 0)),
    totalRescues: Math.max(0, Math.floor(Number(progress.totalRescues) || 0))
  };

  return base;
}

/**
 * Safe wrapper around localStorage. The game remains playable when storage is
 * blocked (private mode, sandboxed embeds, or strict browser settings).
 */
export class SaveStore {
  /** @param {Storage | null | undefined} storage */
  constructor(storage) {
    this.storage = storage;
    this.data = freshSave();
  }

  load() {
    try {
      const raw = this.storage?.getItem(STORAGE_KEY);
      this.data = raw ? normalizeSave(JSON.parse(raw)) : freshSave();
    } catch (error) {
      console.warn('AstroNeko save data could not be read; using a temporary save.', error);
      this.data = freshSave();
    }
    return this.snapshot();
  }

  persist() {
    try {
      this.storage?.setItem(STORAGE_KEY, JSON.stringify(this.data));

      // FIREBASE SYNC: If user is logged in, sync this data to the cloud
      if (auth && auth.currentUser) {
        saveUserDataToCloud(auth.currentUser.uid, this.data);
      }

      return true;
    } catch (error) {
      console.warn('AstroNeko save data could not be written.', error);
      return false;
    }
  }

  snapshot() {
    return deepClone(this.data);
  }

  getSettings() {
    return deepClone(this.data.settings);
  }

  getProgress() {
    return deepClone(this.data.progress);
  }

  /** @param {Partial<typeof DEFAULT_SETTINGS>} patch */
  updateSettings(patch) {
    this.data.settings = normalizeSave({ settings: { ...this.data.settings, ...patch } }).settings;
    this.persist();
    return this.getSettings();
  }

  /** @param {Record<string, any>} patch */
  updateProgress(patch) {
    this.data.progress = normalizeSave({ progress: { ...this.data.progress, ...patch } }).progress;
    this.persist();
    return this.getProgress();
  }

  /** @param {number} level @param {number} score @param {number} time @param {number} [stars] */
  recordLevelResult(level, score, time, stars = 0) {
    const key = String(level);
    const highScores = { ...this.data.progress.highScores };
    const bestTimes = { ...this.data.progress.bestTimes };
    const bestStars = { ...this.data.progress.bestStars };
    highScores[key] = Math.max(Number(highScores[key]) || 0, Math.floor(score));
    if (time > 0 && (!Number(bestTimes[key]) || time < Number(bestTimes[key]))) {
      bestTimes[key] = Number(time.toFixed(3));
    }
    bestStars[key] = Math.max(Number(bestStars[key]) || 0, Math.max(0, Math.min(3, Math.floor(stars))));
    this.updateProgress({ highScores, bestTimes, bestStars });
  }

  /** @param {string} id */
  unlockAchievement(id) {
    if (this.data.progress.achievements[id]) return false;
    const achievements = {
      ...this.data.progress.achievements,
      [id]: new Date().toISOString()
    };
    this.updateProgress({ achievements });
    return true;
  }

  resetProgress() {
    const settings = this.getSettings();
    this.data = freshSave();
    this.data.settings = settings;
    this.persist();
    return this.snapshot();
  }
}

export function createSaveStore() {
  let storage = null;
  try {
    storage = window.localStorage;
  } catch {
    storage = null;
  }
  const store = new SaveStore(storage);
  store.load();
  return store;
}
