// @ts-check

import { PLAYER_DEFAULTS, POWERUP_TYPES, VIEWPORT } from './constants.js';
import { ENVIRONMENT_SPRITES, FX_SPRITES, drawAtlasFrame } from './atlas.js';
import { QUALITY_LEVELS } from './performance.js';
import { clamp, formatTime, lerp, seededNoise } from './utils.js';
import { isImageReady } from './assets.js';

function roundedRect(ctx, x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

function fillPanel(ctx, x, y, width, height, alpha = 0.78) {
  roundedRect(ctx, x, y, width, height, 13);
  ctx.fillStyle = `rgba(5, 8, 25, ${alpha})`;
  ctx.fill();
  ctx.strokeStyle = 'rgba(154, 170, 255, 0.30)';
  ctx.lineWidth = 1.25;
  ctx.stroke();
}

function makeCanvas(width, height) {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(width, height);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function imageContext(canvas) {
  return canvas.getContext('2d', { alpha: true, desynchronized: true });
}

function colorWithAlpha(hex, alpha) {
  const value = String(hex).replace('#', '');
  if (value.length !== 6) return `rgba(124,92,255,${alpha})`;
  const r = Number.parseInt(value.slice(0, 2), 16);
  const g = Number.parseInt(value.slice(2, 4), 16);
  const b = Number.parseInt(value.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}

function fxFrame(name) {
  const map = {
    'glow-cyan': FX_SPRITES.glowCyan,
    'glow-gold': FX_SPRITES.glowGold,
    'glow-red': FX_SPRITES.glowRed,
    'glow-green': FX_SPRITES.glowGreen,
    'glow-purple': FX_SPRITES.glowPurple,
    'glow-white': FX_SPRITES.glowWhite,
    smoke: FX_SPRITES.smoke,
    spark: FX_SPRITES.spark,
    'ring-cyan': FX_SPRITES.ringCyan,
    'ring-purple': FX_SPRITES.ringPurple,
    slash: FX_SPRITES.slash,
    speedStreak: FX_SPRITES.speedStreak,
    dust: FX_SPRITES.dust,
    projectile: FX_SPRITES.projectile,
    shieldHex: FX_SPRITES.shieldHex,
    impact: FX_SPRITES.impact,
    debris: FX_SPRITES.spark
  };
  return map[name] ?? null;
}

function powerupGlyph(type) {
  if (type === POWERUP_TYPES.SHIELD) return '◆';
  if (type === POWERUP_TYPES.SPEED) return '»';
  if (type === POWERUP_TYPES.HEALTH) return '+';
  if (type === POWERUP_TYPES.FIRST_AID) return '✚';
  return '★';
}

/**
 * Interpolated, culled canvas renderer. Static gradients and star fields are
 * generated once; the hot render path avoids per-object gradients, filters,
 * and shadow blur allocations.
 */
export class Renderer {
  /** @param {HTMLCanvasElement} canvas @param {CanvasRenderingContext2D} ctx @param {import('./assets.js').AssetManager} assets */
  constructor(canvas, ctx, assets) {
    this.canvas = canvas;
    this.ctx = ctx;
    this.assets = assets;
    this.spriteMetrics = { frameWidth: 128, frameHeight: 170 };
    this.metricsSynced = false;
    this.starLayers = new Map();
    this.nebulaLayer = null;
    this.vignetteDamage = null;
    this.vignetteLowHealth = null;
    this.vignettePortal = null;
    this.preparedLevelId = null;
    this.renderScale = 1;
    /** @type {number} */
    this.lastQuality = QUALITY_LEVELS.HIGH;
    /** @type {{left:number, right:number, top:number, bottom:number}} */
    this.visible = { left: 0, right: VIEWPORT.width, top: 0, bottom: VIEWPORT.height };
    this.buildScreenCaches();
  }


  /**
   * Changes only the canvas backing resolution. All game/world coordinates
   * remain in the fixed 1200×700 logical viewport, so physics and layout are
   * never affected by performance scaling.
   * @param {number} scale
   */
  setRenderScale(scale) {
    const next = clamp(Number(scale) || 1, 0.65, 1);
    if (Math.abs(next - this.renderScale) < 0.005
      && this.canvas.width === Math.round(VIEWPORT.width * next)
      && this.canvas.height === Math.round(VIEWPORT.height * next)) return;
    this.renderScale = next;
    this.canvas.width = Math.round(VIEWPORT.width * next);
    this.canvas.height = Math.round(VIEWPORT.height * next);
    this.ctx.imageSmoothingEnabled = true;
    this.ctx.imageSmoothingQuality = next < 0.8 ? 'medium' : 'high';
  }

  buildScreenCaches() {
    const makeVignette = (inner, outer) => {
      const canvas = makeCanvas(VIEWPORT.width, VIEWPORT.height);
      const ctx = imageContext(canvas);
      if (!ctx) return canvas;
      const gradient = ctx.createRadialGradient(
        VIEWPORT.width / 2,
        VIEWPORT.height / 2,
        VIEWPORT.height * 0.19,
        VIEWPORT.width / 2,
        VIEWPORT.height / 2,
        VIEWPORT.width * 0.66
      );
      gradient.addColorStop(0, inner);
      gradient.addColorStop(1, outer);
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, VIEWPORT.width, VIEWPORT.height);
      return canvas;
    };
    this.vignetteDamage = makeVignette('rgba(255,20,68,0)', 'rgba(255,20,68,0.92)');
    this.vignetteLowHealth = makeVignette('rgba(255,28,70,0)', 'rgba(165,0,34,0.78)');
    this.vignettePortal = makeVignette('rgba(70,226,255,0.30)', 'rgba(70,226,255,0)');
  }

  syncAssetMetrics() {
    if (this.metricsSynced) return;
    const playerSprite = this.assets.image('playerSprite');
    if (isImageReady(playerSprite)) {
      this.spriteMetrics.frameWidth = Math.floor(playerSprite.naturalWidth / 4);
      this.spriteMetrics.frameHeight = Math.floor(playerSprite.naturalHeight / 3);
      this.metricsSynced = true;
    }
  }

  /** @param {any} level */
  prepareLevel(level) {
    if (!level) return;
    this.preparedLevelId = level.id;
    const canvas = makeCanvas(VIEWPORT.width, VIEWPORT.height);
    const ctx = imageContext(canvas);
    if (ctx) {
      const gradient = ctx.createRadialGradient(760, 225, 15, 760, 225, 510);
      gradient.addColorStop(0, colorWithAlpha(level.accent, 0.26));
      gradient.addColorStop(0.48, colorWithAlpha(level.secondary ?? level.accent, 0.08));
      gradient.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, VIEWPORT.width, VIEWPORT.height);
      ctx.globalAlpha = 0.09;
      ctx.strokeStyle = level.secondary ?? level.accent;
      ctx.lineWidth = 1;
      for (let y = 110; y < VIEWPORT.height; y += 96) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(VIEWPORT.width, y - 42);
        ctx.stroke();
      }
    }
    this.nebulaLayer = canvas;
  }

  buildStarLayer(quality) {
    const count = quality === QUALITY_LEVELS.PERFORMANCE ? 38 : quality === QUALITY_LEVELS.BALANCED ? 68 : 104;
    const width = VIEWPORT.width + 256;
    const canvas = makeCanvas(width, VIEWPORT.height);
    const ctx = imageContext(canvas);
    if (!ctx) return canvas;
    for (let i = 0; i < count; i += 1) {
      const x = seededNoise(i * 13 + quality * 101 + 7) * width;
      const y = seededNoise(i * 19 + quality * 71 + 333) * VIEWPORT.height;
      const size = 1 + (i % 4) * 0.45;
      const alpha = 0.28 + seededNoise(i * 31 + 88) * 0.66;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = i % 11 === 0 ? '#a8d8ff' : '#ffffff';
      ctx.fillRect(Math.round(x), Math.round(y), size, size);
    }
    return canvas;
  }

  getStarLayer(quality) {
    if (!this.starLayers.has(quality)) this.starLayers.set(quality, this.buildStarLayer(quality));
    return this.starLayers.get(quality);
  }

  isVisible(object, margin = 90) {
    return this.isRectVisible(object.x, object.y, object.width ?? 0, object.height ?? 0, margin);
  }

  isRectVisible(x, y, width = 0, height = 0, margin = 90) {
    return x + width >= this.visible.left - margin
      && x <= this.visible.right + margin
      && y + height >= this.visible.top - margin
      && y <= this.visible.bottom + margin;
  }

  interp(object, alpha) {
    return {
      x: lerp(Number(object.previousX ?? object.x), object.x, alpha),
      y: lerp(Number(object.previousY ?? object.y), object.y, alpha)
    };
  }

  /** @param {any} game @param {number} [alpha] */
  render(game, alpha = 1) {
    this.syncAssetMetrics();
    const ctx = this.ctx;
    const quality = game.performance?.effectiveQuality ?? QUALITY_LEVELS.BALANCED;
    this.setRenderScale(game.performance?.renderScale ?? 0.86);
    this.lastQuality = quality;
    if (game.level && this.preparedLevelId !== game.level.id) this.prepareLevel(game.level);

    const cameraX = lerp(game.camera.previousX ?? game.camera.x, game.camera.x, alpha);
    const cameraY = lerp(game.camera.previousY ?? game.camera.y, game.camera.y, alpha);
    let shakeX = 0;
    let shakeY = 0;
    if (!game.settings.reducedMotion && game.camera.shake > 0) {
      const seed = game.camera.shakeSeed ?? game.visualTime * 53;
      shakeX = Math.sin(seed * 2.31) * game.camera.shake;
      shakeY = Math.sin(seed * 3.77 + 1.7) * game.camera.shake * 0.42;
    }
    const renderCameraX = cameraX + shakeX;
    const renderCameraY = cameraY + shakeY;
    this.visible.left = renderCameraX;
    this.visible.right = renderCameraX + VIEWPORT.width;
    this.visible.top = renderCameraY;
    this.visible.bottom = renderCameraY + VIEWPORT.height;

    ctx.setTransform(this.renderScale, 0, 0, this.renderScale, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = game.settings.highContrast ? '#02030a' : '#06081d';
    ctx.fillRect(0, 0, VIEWPORT.width, VIEWPORT.height);
    this.drawBackground(game, renderCameraX, renderCameraY, quality);

    if (!game.level) {
      this.drawAmbientTitleBackdrop(game);
      return;
    }

    ctx.save();
    ctx.translate(-renderCameraX, -renderCameraY);
    this.drawEnvironmentProps(game, 'back');
    this.drawPlatforms(game, alpha);
    this.drawWorldHints(game);
    this.drawHazards(game);
    this.drawCheckpoints(game);
    this.drawSwitchesAndBreakables(game);
    this.drawCollectibles(game);
    this.drawEnemies(game, alpha);
    this.drawProjectiles(game, alpha);
    this.drawPortal(game);
    this.drawWorldParticles(game, alpha);
    this.drawPlayer(game, alpha);
    this.drawEnvironmentProps(game, 'front');
    ctx.restore();

    this.drawHud(game);
    this.drawZoneBanner(game);
    this.drawScreenEffects(game);
    if (game.debugMode) this.drawDebug(game, renderCameraX, renderCameraY);
    this.drawTransition(game);
  }

  drawAmbientTitleBackdrop(game) {
    const ctx = this.ctx;
    ctx.save();
    ctx.globalAlpha = game.settings.reducedMotion ? 0.08 : 0.13 + Math.sin(game.visualTime * 0.9) * 0.025;
    ctx.fillStyle = '#6d4fff';
    ctx.fillRect(VIEWPORT.width * 0.25, VIEWPORT.height * 0.22, VIEWPORT.width * 0.5, VIEWPORT.height * 0.5);
    ctx.restore();
  }

  drawBackground(game, cameraX, cameraY, quality) {
    const ctx = this.ctx;
    const image = this.assets.image('background');
    if (isImageReady(image)) {
      const parallax = cameraX * 0.10;
      const drawWidth = 1792;
      const offset = -((parallax % drawWidth + drawWidth) % drawWidth);
      ctx.save();
      ctx.globalAlpha = game.settings.highContrast ? 0.28 : 0.48;
      ctx.drawImage(image, offset - drawWidth, -cameraY * 0.025, drawWidth, VIEWPORT.height + 20);
      ctx.drawImage(image, offset, -cameraY * 0.025, drawWidth, VIEWPORT.height + 20);
      ctx.drawImage(image, offset + drawWidth, -cameraY * 0.025, drawWidth, VIEWPORT.height + 20);
      ctx.restore();
    }

    const layer = this.getStarLayer(quality);
    if (layer) {
      const width = layer.width;
      const offset = -((cameraX * 0.055) % width);
      ctx.save();
      ctx.globalAlpha = 0.82;
      ctx.drawImage(layer, offset, -cameraY * 0.015);
      if (offset + width < VIEWPORT.width) ctx.drawImage(layer, offset + width, -cameraY * 0.015);
      if (offset > 0) ctx.drawImage(layer, offset - width, -cameraY * 0.015);
      ctx.restore();
    }

    if (this.nebulaLayer) {
      ctx.save();
      ctx.globalAlpha = game.settings.highContrast ? 0.62 : 1;
      ctx.drawImage(this.nebulaLayer, -cameraX * 0.018, -cameraY * 0.018);
      ctx.restore();
    }
  }

  drawEnvironmentProps(game, layer) {
    const ctx = this.ctx;
    const atlas = this.assets.image('environmentAtlas');
    const fxAtlas = this.assets.image('fxAtlas');
    if (!isImageReady(atlas)) return;

    const anchorTarget = (prop) => {
      if (prop.anchorTarget) return prop.anchorTarget;
      if (!prop.anchorCollection || !prop.anchorId) return null;
      if (prop.anchorCollection === 'portal') return game.level.portal?.id === prop.anchorId ? game.level.portal : null;
      const collection = game.level[prop.anchorCollection];
      return Array.isArray(collection) ? collection.find((item) => item.id === prop.anchorId) ?? null : null;
    };

    for (const prop of game.level.props ?? []) {
      if (prop.layer !== layer || !this.isVisible(prop, 120)) continue;
      const source = ENVIRONMENT_SPRITES[prop.type];
      if (!source) continue;

      const target = anchorTarget(prop);
      const pulse = game.settings.reducedMotion ? 0 : (Math.sin(game.visualTime * 4.2 + prop.x * 0.013) + 1) * 0.5;
      let opacity = clamp(Number(prop.opacity ?? 1), 0.1, 1);
      let glow = null;
      let glowAlpha = 0;

      if (prop.anchorCollection === 'lasers' && target) {
        opacity *= target.disabled ? 0.42 : 0.9;
        glow = target.disabled ? FX_SPRITES.glowGreen : FX_SPRITES.glowRed;
        glowAlpha = target.disabled ? 0.20 : target.warning ? 0.42 + pulse * 0.20 : target.active ? 0.34 : 0.14;
      } else if (prop.anchorCollection === 'prisoners' && target) {
        opacity *= target.rescued ? 0.28 : 0.88;
        glow = target.type === 'queen' ? FX_SPRITES.glowGold : FX_SPRITES.glowCyan;
        glowAlpha = target.rescued ? 0 : 0.16 + pulse * 0.10;
      } else if (prop.anchorCollection === 'checkpoints' && target) {
        opacity *= target.active ? 1 : 0.72;
        glow = target.active ? FX_SPRITES.glowGreen : FX_SPRITES.glowCyan;
        glowAlpha = target.active ? 0.20 + pulse * 0.12 : 0.08;
      } else if (prop.anchorCollection === 'enemies' && target) {
        opacity *= target.dead ? 0.22 : 0.86;
        glow = target.dead ? null : FX_SPRITES.glowRed;
        glowAlpha = target.dead ? 0 : target.shootState === 'charging' ? 0.42 + pulse * 0.18 : 0.08;
      } else if (prop.type === 'portalFrame') {
        opacity *= game.level.portal.active ? 1 : 0.62;
        glow = game.level.portal.active ? FX_SPRITES.glowCyan : FX_SPRITES.glowPurple;
        glowAlpha = game.level.portal.active ? 0.22 + pulse * 0.12 : 0.06;
      } else if (prop.type === 'beacon' || prop.type === 'rescueBeacon' || prop.type === 'lamp') {
        glow = prop.type === 'rescueBeacon' ? FX_SPRITES.glowGold : FX_SPRITES.glowCyan;
        glowAlpha = 0.10 + pulse * 0.08;
      }

      if (glow && glowAlpha > 0 && isImageReady(fxAtlas) && this.lastQuality !== QUALITY_LEVELS.PERFORMANCE) {
        ctx.save();
        ctx.globalAlpha = glowAlpha;
        ctx.globalCompositeOperation = 'lighter';
        const padding = Math.max(18, Math.min(prop.width, prop.height) * 0.30);
        drawAtlasFrame(ctx, fxAtlas, glow, prop.x - padding, prop.y - padding, prop.width + padding * 2, prop.height + padding * 2);
        ctx.restore();
      }

      ctx.save();
      ctx.globalAlpha = opacity;
      const centerX = prop.x + prop.width / 2;
      const centerY = prop.y + prop.height / 2;
      ctx.translate(centerX, centerY);
      ctx.scale(prop.flipX ? -1 : 1, prop.flipY ? -1 : 1);
      drawAtlasFrame(ctx, atlas, source, -prop.width / 2, -prop.height / 2, prop.width, prop.height);
      ctx.restore();
    }
  }

  drawPlatforms(game, alpha) {
    const ctx = this.ctx;
    const texture = this.assets.image('rockPlatform');
    const accent = game.level.accent;

    const drawSolid = (platform, x, y, moving = false) => {
      if (!this.isRectVisible(x, y, platform.width, platform.height, 40)) return;
      ctx.fillStyle = moving ? '#176a86' : '#30266f';
      ctx.fillRect(x, y, platform.width, platform.height);
      if (isImageReady(texture)) {
        ctx.globalAlpha = moving ? 0.42 : 0.62;
        ctx.drawImage(texture, x, y, platform.width, platform.height);
        ctx.globalAlpha = 1;
      }
      ctx.fillStyle = moving ? '#62efff' : accent;
      ctx.fillRect(x, y, platform.width, Math.min(4, platform.height));
      ctx.fillStyle = moving ? 'rgba(255,255,255,0.32)' : 'rgba(255,255,255,0.10)';
      for (let marker = 18; marker < platform.width - 8; marker += 46) ctx.fillRect(x + marker, y + 8, 18, 2);
    };

    for (const platform of game.level.platforms) drawSolid(platform, platform.x, platform.y, false);
    for (const platform of game.level.movingPlatforms) {
      const position = this.interp(platform, alpha);
      drawSolid(platform, position.x, position.y, true);
    }

    for (const platform of game.level.crumblePlatforms) {
      if (platform.state === 'gone') continue;
      const position = this.interp(platform, alpha);
      if (!this.isRectVisible(position.x, position.y, platform.width, platform.height)) continue;
      const warningShake = platform.state === 'crumbling' && !game.settings.reducedMotion
        ? Math.sin(game.visualTime * 70) * 2
        : 0;
      ctx.globalAlpha = platform.state === 'falling' ? 0.76 : 1;
      ctx.fillStyle = '#8b4034';
      roundedRect(ctx, position.x + warningShake, position.y, platform.width, platform.height, 5);
      ctx.fill();
      ctx.fillStyle = '#ffb55f';
      ctx.fillRect(position.x + warningShake, position.y, platform.width, 4);
      ctx.strokeStyle = '#3d1f28';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(position.x + 14 + warningShake, position.y + 4);
      ctx.lineTo(position.x + 29 + warningShake, position.y + platform.height - 2);
      ctx.moveTo(position.x + platform.width * 0.65 + warningShake, position.y + 3);
      ctx.lineTo(position.x + platform.width * 0.52 + warningShake, position.y + platform.height - 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    for (const pad of game.level.bouncePads) {
      if (!this.isVisible(pad)) continue;
      const pulse = game.settings.reducedMotion ? 0 : Math.sin(game.visualTime * 7) * 2;
      ctx.fillStyle = '#0a3c3b';
      roundedRect(ctx, pad.x, pad.y - pulse, pad.width, pad.height + pulse, 6);
      ctx.fill();
      ctx.fillStyle = '#43ffb2';
      ctx.fillRect(pad.x + 4, pad.y - pulse, pad.width - 8, 4);
      ctx.fillStyle = '#baffdf';
      ctx.font = 'bold 14px Arial';
      ctx.textAlign = 'center';
      ctx.fillText('⇧', pad.x + pad.width / 2, pad.y + 15 - pulse);
    }
  }

  drawWorldHints(game) {
    const ctx = this.ctx;
    const playerCenter = game.player.x + game.player.width / 2;
    let hint = null;
    let distance = Number.POSITIVE_INFINITY;
    for (const candidate of game.level.hints ?? []) {
      const candidateDistance = Math.abs(playerCenter - candidate.x);
      if (candidateDistance > 310 || candidate.x < this.visible.left - 80 || candidate.x > this.visible.right + 80) continue;
      if (candidateDistance < distance) {
        hint = candidate;
        distance = candidateDistance;
      }
    }

    if (!hint) return;
    const alpha = clamp(1 - distance / 350, 0.22, 0.92);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = 'bold 13px Arial';
    ctx.textAlign = 'center';
    const width = clamp(ctx.measureText(hint.text).width + 30, 150, 430);
    const x = hint.x - width / 2;
    const y = hint.y - 23;
    fillPanel(ctx, x, y, width, 32, 0.72);
    ctx.fillStyle = '#eef4ff';
    ctx.fillText(hint.text, hint.x, hint.y - 2);
    ctx.restore();
  }

  drawHazards(game) {
    const ctx = this.ctx;
    const spikeImage = this.assets.image('spike');
    for (const spike of game.level.spikes) {
      if (!this.isVisible(spike)) continue;
      if (isImageReady(spikeImage)) ctx.drawImage(spikeImage, spike.x, spike.y, spike.width, spike.height);
      else {
        ctx.fillStyle = '#ff4968';
        ctx.beginPath();
        ctx.moveTo(spike.x, spike.y + spike.height);
        ctx.lineTo(spike.x + spike.width / 2, spike.y);
        ctx.lineTo(spike.x + spike.width, spike.y + spike.height);
        ctx.fill();
      }
    }

    for (const laser of game.level.lasers) {
      if (!this.isVisible(laser, 120)) continue;
      if (laser.disabled) {
        ctx.fillStyle = 'rgba(90,255,190,0.18)';
        ctx.fillRect(laser.x - 2, laser.y, laser.width + 4, laser.height);
        continue;
      }
      if (laser.active) {
        ctx.fillStyle = '#ff355f';
        ctx.globalAlpha = 0.94;
        ctx.fillRect(laser.x + laser.width * 0.25, laser.y, laser.width * 0.5, laser.height);
        ctx.fillStyle = 'rgba(255,71,104,0.22)';
        ctx.fillRect(laser.x - 7, laser.y, laser.width + 14, laser.height);
      } else if (laser.warning) {
        ctx.globalAlpha = 0.35 + (Math.floor(game.visualTime * 10) % 2) * 0.35;
        ctx.fillStyle = '#ff9a54';
        ctx.fillRect(laser.x + laser.width * 0.35, laser.y, Math.max(3, laser.width * 0.3), laser.height);
      } else {
        ctx.globalAlpha = 0.16;
        ctx.fillStyle = '#ff667f';
        ctx.fillRect(laser.x + laser.width * 0.4, laser.y, Math.max(2, laser.width * 0.2), laser.height);
      }
      ctx.globalAlpha = 1;
    }
  }

  drawCheckpoints(game) {
    const ctx = this.ctx;
    for (const checkpoint of game.level.checkpoints) {
      if (!this.isVisible(checkpoint)) continue;
      const pulse = checkpoint.active && !game.settings.reducedMotion ? Math.sin(game.visualTime * 5) * 4 : 0;
      ctx.fillStyle = checkpoint.active ? '#61ffc2' : '#667492';
      ctx.fillRect(checkpoint.x + checkpoint.width / 2 - 3, checkpoint.y, 6, checkpoint.height);
      ctx.strokeStyle = checkpoint.active ? '#b9ffe4' : '#a0aac0';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(checkpoint.x + checkpoint.width / 2, checkpoint.y + 13, 11 + pulse * 0.15, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  drawSwitchesAndBreakables(game) {
    const ctx = this.ctx;
    const atlas = this.assets.image('environmentAtlas');
    for (const item of game.level.switches ?? []) {
      if (!this.isVisible(item)) continue;
      const source = item.active ? ENVIRONMENT_SPRITES.switchOn : ENVIRONMENT_SPRITES.switchOff;
      if (isImageReady(atlas)) drawAtlasFrame(ctx, atlas, source, item.x - 10, item.y - 8, item.width + 20, item.height + 16);
      else {
        ctx.fillStyle = item.active ? '#58ffbd' : '#ffb64f';
        ctx.fillRect(item.x, item.y, item.width, item.height);
      }

    }

    for (const item of game.level.breakables ?? []) {
      if (item.broken || !this.isVisible(item)) continue;
      if (isImageReady(atlas)) drawAtlasFrame(ctx, atlas, ENVIRONMENT_SPRITES.crate, item.x, item.y, item.width, item.height);
      else {
        ctx.fillStyle = '#9a603b';
        ctx.fillRect(item.x, item.y, item.width, item.height);
      }
      ctx.fillStyle = item.loot === 'health' ? '#ff5578' : item.loot === 'speed' ? '#5dff9b' : item.loot === 'shield' ? '#55ddff' : '#ffd45a';
      ctx.fillRect(item.x + item.width / 2 - 3, item.y + 9, 6, item.height - 18);
      ctx.fillRect(item.x + 9, item.y + item.height / 2 - 3, item.width - 18, 6);
    }
  }

  drawCollectibles(game) {
    const ctx = this.ctx;
    const orbImage = this.assets.image('orb');
    const prisonerImage = this.assets.image('prisoner');
    const queenImage = this.assets.image('queenCat');
    const fxAtlas = this.assets.image('fxAtlas');

    for (const orb of game.level.orbs) {
      if (orb.collected || !this.isVisible(orb)) continue;
      const bob = game.settings.reducedMotion ? 0 : Math.sin(game.visualTime * 4.2 + orb.x * 0.01) * 5;
      if (isImageReady(fxAtlas)) drawAtlasFrame(ctx, fxAtlas, FX_SPRITES.glowGold, orb.x - 12, orb.y + bob - 12, orb.width + 24, orb.height + 24);
      if (isImageReady(orbImage)) ctx.drawImage(orbImage, orb.x, orb.y + bob, orb.width, orb.height);
      else {
        ctx.fillStyle = '#ffd84a';
        ctx.beginPath();
        ctx.arc(orb.x + 16, orb.y + 16 + bob, 12, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    for (const prisoner of game.level.prisoners) {
      if (prisoner.rescued || !this.isVisible(prisoner, 80)) continue;
      const image = prisoner.type === 'queen' ? queenImage : prisonerImage;
      const bob = game.settings.reducedMotion ? 0 : Math.sin(game.visualTime * 3.1 + prisoner.x * 0.01) * 3;
      if (isImageReady(fxAtlas)) drawAtlasFrame(ctx, fxAtlas, prisoner.type === 'queen' ? FX_SPRITES.glowPurple : FX_SPRITES.glowGreen, prisoner.x - 16, prisoner.y + bob - 16, prisoner.width + 32, prisoner.height + 32);
      if (isImageReady(image)) ctx.drawImage(image, prisoner.x, prisoner.y + bob, prisoner.width, prisoner.height);
    }

    for (const powerup of game.level.powerups) {
      if (powerup.collected || !this.isVisible(powerup)) continue;
      const color = powerup.type === POWERUP_TYPES.SHIELD ? '#55d9ff'
        : powerup.type === POWERUP_TYPES.SPEED ? '#67ff91'
          : powerup.type === POWERUP_TYPES.HEALTH ? '#ff537a'
            : powerup.type === POWERUP_TYPES.FIRST_AID ? '#ff3344' : '#ffd84a';
      const bob = game.settings.reducedMotion ? 0 : Math.sin(game.visualTime * 4.5 + powerup.x * 0.013) * 4;
      ctx.fillStyle = colorWithAlpha(color, 0.28);
      ctx.beginPath();
      ctx.arc(powerup.x + powerup.width / 2, powerup.y + powerup.height / 2 + bob, powerup.width * 0.68, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(powerup.x + powerup.width / 2, powerup.y + powerup.height / 2 + bob, powerup.width * 0.44, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 15px Arial';
      ctx.textAlign = 'center';
      ctx.fillText(powerupGlyph(powerup.type), powerup.x + powerup.width / 2, powerup.y + powerup.height / 2 + bob + 5);
    }
  }

  drawEnemies(game, alpha) {
    const ctx = this.ctx;
    const image = this.assets.image('enemy');
    const fxAtlas = this.assets.image('fxAtlas');
    for (const enemy of game.level.enemies) {
      if (enemy.dead) continue;
      const position = this.interp(enemy, alpha);
      if (!this.isRectVisible(position.x, position.y, enemy.width, enemy.height, 80)) continue;

      if (enemy.alert > 0) {
        ctx.globalAlpha = clamp(enemy.alert, 0, 1) * 0.7;
        ctx.fillStyle = enemy.type === 'turret' ? '#ff536f' : '#ffb54f';
        ctx.font = 'bold 17px Arial';
        ctx.textAlign = 'center';
        ctx.fillText('!', position.x + enemy.width / 2, position.y - 8);
        ctx.globalAlpha = 1;
      }

      if (enemy.type === 'turret' && enemy.shootState === 'charging') {
        const chargeTotal = game.settings.assistMode ? 0.72 : 0.56;
        const charge = clamp(1 - (enemy.chargeTimer ?? 0) / chargeTotal, 0, 1);
        ctx.strokeStyle = `rgba(255,73,108,${0.22 + charge * 0.62})`;
        ctx.lineWidth = 1 + charge * 2;
        ctx.setLineDash([8, 7]);
        ctx.beginPath();
        ctx.moveTo(position.x + enemy.width / 2, position.y + enemy.height * 0.42);
        ctx.lineTo(enemy.aimX ?? game.player.x, enemy.aimY ?? game.player.y);
        ctx.stroke();
        ctx.setLineDash([]);
        if (isImageReady(fxAtlas)) drawAtlasFrame(ctx, fxAtlas, FX_SPRITES.glowRed, position.x - 12, position.y - 12, enemy.width + 24, enemy.height + 24);
      }

      ctx.save();
      const flip = enemy.direction < 0;
      ctx.translate(flip ? position.x + enemy.width : position.x, position.y);
      if (flip) ctx.scale(-1, 1);
      if (isImageReady(image)) ctx.drawImage(image, 0, 0, enemy.width, enemy.height);
      else {
        ctx.fillStyle = '#ff4f79';
        ctx.fillRect(0, 0, enemy.width, enemy.height);
      }
      ctx.restore();


    }
  }

  drawProjectiles(game, alpha) {
    const ctx = this.ctx;
    const fxAtlas = this.assets.image('fxAtlas');
    for (const projectile of game.projectiles) {
      const x = lerp(projectile.previousX ?? projectile.x, projectile.x, alpha);
      const y = lerp(projectile.previousY ?? projectile.y, projectile.y, alpha);
      if (x < this.visible.left - 50 || x > this.visible.right + 50 || y < this.visible.top - 50 || y > this.visible.bottom + 50) continue;
      if (isImageReady(fxAtlas)) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(projectile.rotation ?? 0);
        drawAtlasFrame(ctx, fxAtlas, FX_SPRITES.projectile, -18, -18, 36, 36);
        ctx.restore();
      } else {
        ctx.fillStyle = '#ff4c72';
        ctx.beginPath();
        ctx.arc(x, y, projectile.radius, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  drawPortal(game) {
    const ctx = this.ctx;
    const portal = game.level.portal;
    if (!this.isVisible(portal, 100)) return;
    const image = this.assets.image('portal');
    const fxAtlas = this.assets.image('fxAtlas');
    const active = portal.active;
    const pulse = game.settings.reducedMotion ? 0 : Math.sin(game.visualTime * 3.8) * (active ? 7 : 2);
    if (active && isImageReady(fxAtlas)) drawAtlasFrame(ctx, fxAtlas, FX_SPRITES.glowCyan, portal.x - 28 - pulse, portal.y - 18 - pulse, portal.width + 56 + pulse * 2, portal.height + 36 + pulse * 2);
    ctx.globalAlpha = active ? 1 : 0.32;
    if (isImageReady(image)) ctx.drawImage(image, portal.x, portal.y, portal.width, portal.height);
    else {
      ctx.strokeStyle = active ? '#45dfff' : '#68718b';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.ellipse(portal.x + portal.width / 2, portal.y + portal.height / 2, 32, 45, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

  }

  drawWorldParticles(game, alpha) {
    const ctx = this.ctx;
    const atlas = this.assets.image('fxAtlas');
    const particles = game.particles;
    const budget = this.lastQuality === QUALITY_LEVELS.PERFORMANCE ? 68
      : this.lastQuality === QUALITY_LEVELS.BALANCED ? 112 : 160;
    const start = Math.max(0, particles.length - budget);
    /** @type {GlobalCompositeOperation} */
    let currentBlend = 'source-over';
    ctx.globalCompositeOperation = currentBlend;

    for (let index = start; index < particles.length; index += 1) {
      const particle = particles[index];
      if (particle.space === 'screen') continue;
      const x = lerp(particle.previousX ?? particle.x, particle.x, alpha);
      const y = lerp(particle.previousY ?? particle.y, particle.y, alpha);
      if (x < this.visible.left - 100 || x > this.visible.right + 100 || y < this.visible.top - 100 || y > this.visible.bottom + 100) continue;
      const progress = clamp(1 - particle.life / Math.max(0.001, particle.maxLife), 0, 1);
      const size = lerp(particle.startSize ?? particle.size, particle.endSize ?? 0, progress);
      const opacity = clamp((particle.life / Math.max(0.001, particle.maxLife)) * (particle.alpha ?? 1), 0, 1);
      if (opacity <= 0.015 || size <= 0.4) continue;

      const blend = /** @type {GlobalCompositeOperation} */ (particle.blend ?? 'source-over');
      if (blend !== currentBlend) {
        currentBlend = blend;
        ctx.globalCompositeOperation = currentBlend;
      }
      ctx.globalAlpha = opacity;
      const source = fxFrame(particle.sprite);
      const sprite = String(particle.sprite ?? '');
      const rotation = Number(particle.rotation ?? 0);
      const rotationMatters = Math.abs(rotation) > 0.015
        && !sprite.startsWith('glow-')
        && !sprite.startsWith('ring-')
        && sprite !== 'smoke'
        && sprite !== 'dust';

      if (source && isImageReady(atlas)) {
        if (rotationMatters) {
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(rotation);
          drawAtlasFrame(ctx, atlas, source, -size / 2, -size / 2, size, size);
          ctx.restore();
        } else {
          drawAtlasFrame(ctx, atlas, source, x - size / 2, y - size / 2, size, size);
        }
      } else {
        ctx.fillStyle = particle.color ?? '#ffffff';
        ctx.beginPath();
        ctx.arc(x, y, Math.max(0.5, size / 2), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }

  drawPlayer(game, alpha) {
    const ctx = this.ctx;
    const player = game.player;
    const position = this.interp(player, alpha);
    const fxAtlas = this.assets.image('fxAtlas');

    for (const trail of player.trail) {
      ctx.globalAlpha = clamp(trail.alpha * 0.32, 0, 0.35);
      this.drawPlayerSprite(player, trail.x, trail.y, player.facing === 'left');
    }
    ctx.globalAlpha = 1;

    if ((player.shieldCharges > 0 || player.shieldTime > 0) && isImageReady(fxAtlas)) {
      const pulse = game.settings.reducedMotion ? 0 : Math.sin(game.visualTime * 6) * 4;
      drawAtlasFrame(ctx, fxAtlas, FX_SPRITES.shieldHex, position.x - 22 - pulse, position.y - 13 - pulse, player.width + 44 + pulse * 2, player.height + 26 + pulse * 2);
    }

    ctx.save();
    if (player.invulnerableTime > 0 && Math.floor(player.invulnerableTime * 14) % 2 === 0) ctx.globalAlpha = 0.42;
    this.drawPlayerSprite(player, position.x, position.y, player.facing === 'left');
    ctx.restore();
  }

  drawPlayerSprite(player, x, y, flipX) {
    const ctx = this.ctx;
    const image = this.assets.image('playerSprite');
    if (!isImageReady(image)) {
      ctx.fillStyle = '#a67cff';
      ctx.fillRect(x, y, player.width, player.height);
      return;
    }
    const fw = this.spriteMetrics.frameWidth;
    const fh = this.spriteMetrics.frameHeight;
    const sx = player.animationFrame * fw;
    const sy = player.animationRow * fh;
    ctx.save();
    ctx.translate(flipX ? x + player.width : x, y);
    if (flipX) ctx.scale(-1, 1);
    ctx.drawImage(image, sx, sy, fw, fh, 0, 0, player.width, player.height);
    ctx.restore();
  }

  drawHud(game) {
    const ctx = this.ctx;
    const player = game.player;
    const level = game.level;
    const collectedOrbs = level.orbs.reduce((sum, orb) => sum + Number(orb.collected), 0);
    const rescuedPrisoners = level.prisoners.reduce((sum, prisoner) => sum + Number(prisoner.rescued), 0);
    const heartImage = this.assets.image('heartFull');

    fillPanel(ctx, 16, 14, 230, 72);
    for (let i = 0; i < player.maxHealth; i += 1) {
      const x = 30 + i * 34;
      ctx.globalAlpha = i < player.health ? 1 : 0.19;
      ctx.textAlign = 'left';
      if (isImageReady(heartImage)) ctx.drawImage(heartImage, x, 45, 27, 27);
      else {
        ctx.fillStyle = '#ff4f80';
        ctx.font = 'bold 24px Arial';
        ctx.fillText('♥', x, 68);
      }
    }
    ctx.globalAlpha = 1;
    if (player.shieldCharges > 0 || player.shieldTime > 0) {
      ctx.fillStyle = '#55d9ff';
      ctx.font = 'bold 12px Arial';
      ctx.textAlign = 'left';
      ctx.fillText(`◆ ×${Math.max(1, player.shieldCharges)}`, 30, 77);
    }

    fillPanel(ctx, VIEWPORT.width / 2 - 210, 14, 420, 96);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 18px Arial';
    ctx.fillText(`LEVEL ${level.id}  •  ${level.name.toUpperCase()}`, VIEWPORT.width / 2, 39);
    ctx.fillStyle = '#aebad8';
    ctx.font = '14px Arial';
    ctx.fillText(level.subtitle, VIEWPORT.width / 2, 61);
    ctx.fillStyle = level.accent;
    ctx.font = 'bold 17px monospace';
    ctx.fillText(formatTime(game.levelTime), VIEWPORT.width / 2, 89);

    fillPanel(ctx, VIEWPORT.width - 246, 14, 230, 96);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#aebad8';
    ctx.font = 'bold 12px Arial';
    ctx.fillText('SCORE', VIEWPORT.width - 30, 35);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 27px Arial';
    ctx.fillText(String(Math.floor(player.score)), VIEWPORT.width - 30, 65);
    if (player.scoreBoostTime > 0) {
      ctx.fillStyle = '#ffd84a';
      ctx.font = 'bold 13px Arial';
      ctx.fillText(`2× SCORE  ${player.scoreBoostTime.toFixed(1)}s`, VIEWPORT.width - 30, 91);
    }

    fillPanel(ctx, 16, 102, 230, 58, 0.62);
    ctx.textAlign = 'left';
    ctx.font = 'bold 14px Arial';
    ctx.fillStyle = collectedOrbs === level.orbs.length ? '#61ffc2' : '#ffd84a';
    ctx.fillText(`★ ${collectedOrbs}/${level.orbs.length}`, 30, 127);
    ctx.fillStyle = rescuedPrisoners === level.prisoners.length ? '#61ffc2' : '#56e5ff';
    ctx.fillText(`♥ ${rescuedPrisoners}/${level.prisoners.length}`, 30, 151);

    const dashProgress = 1 - clamp(player.dashCooldown / PLAYER_DEFAULTS.dashCooldown, 0, 1);
    fillPanel(ctx, VIEWPORT.width / 2 - 126, VIEWPORT.height - 52, 252, 36, 0.62);
    roundedRect(ctx, VIEWPORT.width / 2 - 108, VIEWPORT.height - 39, 216, 10, 5);
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fill();
    if (dashProgress > 0) {
      roundedRect(ctx, VIEWPORT.width / 2 - 108, VIEWPORT.height - 39, 216 * dashProgress, 10, 5);
      ctx.fillStyle = dashProgress >= 0.999 ? '#69ffc3' : '#9e67ff';
      ctx.fill();
    }


    const effects = [];
    if (player.speedBoostTime > 0) effects.push(`» SPEED ${player.speedBoostTime.toFixed(1)}s`);
    if (game.checkpointSnapshot) effects.push(`✦ CP ${game.checkpointSnapshot.index + 1}`);
    if (effects.length) {
      fillPanel(ctx, VIEWPORT.width - 246, 108, 230, 24 + effects.length * 21, 0.58);
      ctx.fillStyle = '#dbe5ff';
      ctx.font = 'bold 12px Arial';
      ctx.textAlign = 'right';
      effects.forEach((effect, index) => ctx.fillText(effect, VIEWPORT.width - 30, 128 + index * 20));
    }

    if (!level.portal.active && game.levelIntroTimer <= 0 && !game.zoneBanner) {
      const remaining = (level.orbs.length - collectedOrbs) + (level.prisoners.length - rescuedPrisoners);
      if (remaining > 0) {
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(235,242,255,0.72)';
        ctx.font = 'bold 12px Arial';
        ctx.fillText(`PORTAL LOCKED  ·  ${remaining} left`, VIEWPORT.width / 2, 122);
      }
    }
  }

  drawZoneBanner(game) {
    const ctx = this.ctx;
    if (game.levelIntroTimer > 0) {
      const duration = 1.65;
      const remaining = clamp(game.levelIntroTimer, 0, duration);
      const elapsed = duration - remaining;
      const alpha = Math.min(1, elapsed / 0.16, remaining / 0.28);
      ctx.save();
      ctx.globalAlpha = alpha;
      fillPanel(ctx, VIEWPORT.width / 2 - 225, 124, 450, 84, 0.74);
      ctx.textAlign = 'center';
      ctx.fillStyle = game.level.accent;
      ctx.font = 'bold 12px Arial';
      ctx.fillText(`MISSION ${game.level.id}`, VIEWPORT.width / 2, 146);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 25px Arial';
      ctx.fillText(game.level.name.toUpperCase(), VIEWPORT.width / 2, 174);
      ctx.fillStyle = '#c7d0e7';
      ctx.font = '13px Arial';
      ctx.fillText(game.level.subtitle, VIEWPORT.width / 2, 196);
      ctx.restore();
      return;
    }

    const banner = game.zoneBanner;
    if (!banner) return;
    const t = clamp(banner.timer / Math.max(0.001, banner.maxTimer), 0, 1);
    const alpha = Math.min(1, (1 - t) * 5, t * 2.5);
    ctx.save();
    ctx.globalAlpha = alpha;
    fillPanel(ctx, VIEWPORT.width / 2 - 200, 124, 400, 62, 0.66);
    ctx.textAlign = 'center';
    ctx.fillStyle = game.level.accent;
    ctx.font = 'bold 16px Arial';
    ctx.fillText(banner.title, VIEWPORT.width / 2, 149);
    ctx.fillStyle = '#c7d0e7';
    ctx.font = '12px Arial';
    ctx.fillText(banner.subtitle, VIEWPORT.width / 2, 170);
    ctx.restore();
  }

  drawScreenEffects(game) {
    const ctx = this.ctx;
    const screen = game.vfx?.screen;
    if (!screen) return;

    if (!game.settings.reducedMotion && (screen.dash > 0 || game.player.speedBoostTime > 0)) {
      const intensity = Math.max(screen.dash, Math.min(0.5, game.player.speedBoostTime / 10));
      const count = this.lastQuality === QUALITY_LEVELS.PERFORMANCE ? 5 : this.lastQuality === QUALITY_LEVELS.BALANCED ? 8 : 12;
      ctx.save();
      ctx.globalAlpha = 0.08 + intensity * 0.17;
      ctx.strokeStyle = game.player.speedBoostTime > 0 ? '#69ffb2' : '#c16cff';
      ctx.lineWidth = 2;
      for (let i = 0; i < count; i += 1) {
        const y = ((i * 79 + game.visualTime * 330) % (VIEWPORT.height + 120)) - 60;
        const x = seededNoise(i * 71 + Math.floor(game.visualTime * 4)) * VIEWPORT.width;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - (game.player.facing === 'right' ? 1 : -1) * (70 + i * 5), y + 8);
        ctx.stroke();
      }
      ctx.restore();
    }

    if (screen.portal > 0 && this.vignettePortal) {
      ctx.globalAlpha = clamp(screen.portal, 0, 1) * 0.72;
      ctx.drawImage(this.vignettePortal, 0, 0);
    }
    if (screen.damage > 0 && this.vignetteDamage) {
      ctx.globalAlpha = clamp(screen.damage, 0, 1) * 0.62;
      ctx.drawImage(this.vignetteDamage, 0, 0);
    } else if (game.player.health === 1 && this.vignetteLowHealth) {
      const pulse = game.settings.reducedMotion ? 0.22 : 0.16 + (Math.sin(game.visualTime * 3.2) + 1) * 0.07;
      ctx.globalAlpha = pulse;
      ctx.drawImage(this.vignetteLowHealth, 0, 0);
    }
    if (screen.pickup > 0) {
      ctx.globalAlpha = clamp(screen.pickup, 0, 1) * 0.15;
      ctx.fillStyle = '#fff1a0';
      ctx.fillRect(0, 0, VIEWPORT.width, VIEWPORT.height);
    }
    if (screen.flash > 0) {
      ctx.globalAlpha = clamp(screen.flash / Math.max(0.001, screen.flashDuration), 0, 1) * 0.26;
      ctx.fillStyle = screen.flashColor;
      ctx.fillRect(0, 0, VIEWPORT.width, VIEWPORT.height);
    }
    ctx.globalAlpha = 1;
  }

  drawDebug(game, cameraX, cameraY) {
    const ctx = this.ctx;
    ctx.save();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#52ff7a';
    ctx.strokeRect(game.player.x - cameraX, game.player.y - cameraY, game.player.width, game.player.height);
    for (const platform of [...game.level.platforms, ...game.level.movingPlatforms, ...game.level.crumblePlatforms]) {
      if (platform.state === 'gone') continue;
      ctx.strokeStyle = '#62d8ff';
      ctx.strokeRect(platform.x - cameraX, platform.y - cameraY, platform.width, platform.height);
    }
    for (const enemy of game.level.enemies) {
      if (enemy.dead) continue;
      ctx.strokeStyle = '#ff537a';
      ctx.strokeRect(enemy.x - cameraX, enemy.y - cameraY, enemy.width, enemy.height);
    }
    fillPanel(ctx, 12, VIEWPORT.height - 92, 650, 78, 0.84);
    ctx.fillStyle = '#5cff83';
    ctx.font = 'bold 13px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`DEBUG x:${game.player.x.toFixed(1)} y:${game.player.y.toFixed(1)} vx:${game.player.velX.toFixed(1)} vy:${game.player.velY.toFixed(1)}`, 24, VIEWPORT.height - 62);
    const quality = ['PERFORMANCE', 'BALANCED', 'HIGH'][game.performance?.effectiveQuality ?? 1] ?? 'BALANCED';
    ctx.fillText(`FPS:${(game.performance?.fps ?? 0).toFixed(1)}  render:${(game.performance?.lastRenderMs ?? 0).toFixed(2)}ms  quality:${quality}  fixed:${game.performance?.fixedStepsLastFrame ?? 0}`, 24, VIEWPORT.height - 38);
    ctx.fillStyle = '#ffc85c';
    ctx.fillText(`objects:${game.level.props.length} props / ${game.particles.length} particles / ${game.projectiles.length} projectiles  dropped-sim:${game.droppedSimulationTime.toFixed(3)}s`, 24, VIEWPORT.height - 20);
    ctx.restore();
  }

  drawTransition(game) {
    if (!game.transitionAlpha) return;
    const ctx = this.ctx;
    ctx.save();
    ctx.fillStyle = `rgba(2, 3, 14, ${clamp(game.transitionAlpha, 0, 1)})`;
    ctx.fillRect(0, 0, VIEWPORT.width, VIEWPORT.height);
    if (game.transitionLabel) {
      ctx.globalAlpha = clamp(game.transitionAlpha * 1.25, 0, 1);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 38px Arial';
      ctx.textAlign = 'center';
      ctx.fillText(game.transitionLabel, VIEWPORT.width / 2, VIEWPORT.height / 2);
    }
    ctx.restore();
  }
}
