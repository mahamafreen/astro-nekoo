// @ts-check

import { clamp } from './utils.js';

export const QUALITY_LEVELS = Object.freeze({
  PERFORMANCE: 0,
  BALANCED: 1,
  HIGH: 2
});

const QUALITY_FROM_SETTING = Object.freeze({
  performance: QUALITY_LEVELS.PERFORMANCE,
  balanced: QUALITY_LEVELS.BALANCED,
  high: QUALITY_LEVELS.HIGH
});

/**
 * Lightweight frame monitor used for adaptive effects. It never changes game
 * physics or controls; only decorative density is adjusted when a device is
 * consistently missing the 60 fps target. It may also lower only the canvas backing resolution; logical simulation coordinates never change.
 */
export class PerformanceMonitor {
  constructor() {
    this.smoothedFrameMs = 16.67;
    this.fps = 60;
    // Auto mode begins balanced to protect first-impression frame pacing,
    // then promotes to high only after sustained headroom.
    this.effectiveQuality = QUALITY_LEVELS.BALANCED;
    this.lowFpsTime = 0;
    this.highFpsTime = 0;
    this.droppedFrames = 0;
    this.fixedStepsLastFrame = 0;
    this.renderedFrames = 0;
    this.lastRenderMs = 0;
  }

  /** @param {number} frameSeconds @param {string} setting @param {number} fixedSteps */
  update(frameSeconds, setting, fixedSteps = 0) {
    const frameMs = clamp(frameSeconds * 1000, 0.1, 100);
    this.smoothedFrameMs += (frameMs - this.smoothedFrameMs) * 0.06;
    this.fps = clamp(1000 / Math.max(1, this.smoothedFrameMs), 1, 240);
    this.fixedStepsLastFrame = fixedSteps;
    if (frameMs > 25) this.droppedFrames += 1;

    if (setting !== 'auto') {
      this.effectiveQuality = QUALITY_FROM_SETTING[setting] ?? QUALITY_LEVELS.BALANCED;
      this.lowFpsTime = 0;
      this.highFpsTime = 0;
      return;
    }

    if (this.fps < 52) {
      this.lowFpsTime += frameSeconds;
      this.highFpsTime = 0;
    } else if (this.fps > 58) {
      this.highFpsTime += frameSeconds;
      this.lowFpsTime = Math.max(0, this.lowFpsTime - frameSeconds * 0.5);
    } else {
      this.lowFpsTime = Math.max(0, this.lowFpsTime - frameSeconds * 0.25);
      this.highFpsTime = Math.max(0, this.highFpsTime - frameSeconds * 0.25);
    }

    if (this.lowFpsTime > 1.8 && this.effectiveQuality > QUALITY_LEVELS.PERFORMANCE) {
      this.effectiveQuality -= 1;
      this.lowFpsTime = 0;
      this.highFpsTime = 0;
    } else if (this.highFpsTime > 8 && this.effectiveQuality < QUALITY_LEVELS.HIGH) {
      this.effectiveQuality += 1;
      this.lowFpsTime = 0;
      this.highFpsTime = 0;
    }
  }

  markRender(durationMs) {
    this.lastRenderMs = durationMs;
    this.renderedFrames += 1;
  }

  get particleScale() {
    return [0.45, 0.72, 1][this.effectiveQuality] ?? 0.72;
  }

  get ambientScale() {
    return [0.35, 0.65, 1][this.effectiveQuality] ?? 0.65;
  }

  get backgroundStarCount() {
    return [34, 64, 96][this.effectiveQuality] ?? 64;
  }

  /** Backing-store resolution only; logical gameplay coordinates stay 1200×700. */
  get renderScale() {
    return [0.72, 0.86, 1][this.effectiveQuality] ?? 0.86;
  }
}
