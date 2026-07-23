// @ts-check

import {
  ACHIEVEMENTS,
  FIXED_STEP,
  GAME_STATES,
  MAX_FRAME_TIME,
  MAX_STEPS_PER_FRAME,
  MENU_RENDER_INTERVAL,
  PARTICLE_LIMIT,
  PLAYER_DEFAULTS,
  POWERUP_TYPES,
  PROJECTILE_LIMIT,
  SCORE_VALUES,
  VIEWPORT
} from './constants.js';
import { AssetManager, AudioController } from './assets.js';
import { InputManager } from './input.js';
import { LEVELS, createLevelRuntime } from './levels.js';
import { Renderer } from './renderer.js';
import { PerformanceMonitor } from './performance.js';
import { VFXSystem } from './vfx.js';
import { createSaveStore } from './storage.js';
import { GameStateManager } from './state.js';
import { approach, clamp, formatTime, intersects } from './utils.js';

function requireElement(id) {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Required UI element #${id} was not found.`);
  return element;
}

function optionalElement(id) {
  return document.getElementById(id);
}

function createPlayer(settings) {
  const maxHealth = Number(settings.assistMode ? PLAYER_DEFAULTS.assistMaxHealth : PLAYER_DEFAULTS.maxHealth);
  return {
    x: 100,
    y: 300,
    previousX: 100,
    previousY: 300,
    width: PLAYER_DEFAULTS.width,
    height: PLAYER_DEFAULTS.height,
    velX: 0,
    velY: 0,
    preCollisionVelY: 0,
    facing: 'right',
    grounded: false,
    groundedPlatformId: null,
    touchingLeft: false,
    touchingRight: false,
    wallSliding: false,
    doubleJumpAvailable: true,
    coyoteTimer: 0,
    jumpBufferTimer: 0,
    maxHealth,
    health: maxHealth,
    invulnerableTime: 0,
    dashCooldown: 0,
    dashTime: 0,
    isDashing: false,
    canKillEnemies: false,
    score: 0,
    shieldCharges: 0,
    shieldTime: 0,
    speedBoostTime: 0,
    scoreBoostTime: 0,
    animationRow: 0,
    animationFrame: 0,
    animationTimer: 0,
    trailTimer: 0,
    trail: []
  };
}

function screenElements() {
  return {
    start: requireElement('startScreen'),
    levelSelect: requireElement('levelSelectScreen'),
    settings: requireElement('settingsScreen'),
    pause: requireElement('pauseScreen'),
    gameOver: requireElement('gameOverScreen'),
    win: requireElement('winScreen')
  };
}

/** Main game coordinator: lifecycle, simulation, progression, and UI wiring. */
export class GameEngine {
  /** @param {HTMLCanvasElement} canvas */
  constructor(canvas) {
    this.canvas = canvas;
    this.canvas.width = VIEWPORT.width;
    this.canvas.height = VIEWPORT.height;
    this.ctx = canvas.getContext('2d', { alpha: false, desynchronized: true });
    if (!this.ctx) throw new Error('AstroNeko requires a 2D canvas context.');
    this.ctx.imageSmoothingEnabled = true;
    this.ctx.imageSmoothingQuality = 'high';

    this.ui = {
      screens: screenElements(),
      startButton: /** @type {HTMLButtonElement} */ (requireElement('startButton')),
      loadingText: optionalElement('loadingText'),
      loadingBar: optionalElement('loadingBar'),
      levelGrid: requireElement('levelGrid'),
      achievementGrid: requireElement('achievementGrid'),
      achievementSummary: requireElement('achievementSummary'),
      statsSummary: requireElement('statsSummary'),
      volumeSlider: /** @type {HTMLInputElement} */ (requireElement('volumeSlider')),
      muteButton: requireElement('muteButton'),
      reducedMotionToggle: /** @type {HTMLInputElement} */ (requireElement('reducedMotionToggle')),
      highContrastToggle: /** @type {HTMLInputElement} */ (requireElement('highContrastToggle')),
      assistModeToggle: /** @type {HTMLInputElement} */ (requireElement('assistModeToggle')),
      touchControlsToggle: /** @type {HTMLInputElement} */ (requireElement('touchControlsToggle')),
      effectsQualitySelect: /** @type {HTMLSelectElement} */ (requireElement('effectsQualitySelect')),
      resetProgressButton: requireElement('resetProgressButton'),
      touchControls: requireElement('touchControls'),
      toastContainer: requireElement('toastContainer'),
      gameOverTitle: optionalElement('gameOverTitle'),
      gameOverSummary: optionalElement('gameOverSummary'),
      restartButton: requireElement('restartButton'),
      winSummary: optionalElement('winSummary'),
      progressSummary: optionalElement('progressSummary'),
      gameShell: requireElement('gameShell')
    };

    this.store = createSaveStore();
    this.settings = this.store.getSettings();
    this.progress = this.store.getProgress();
    this.state = new GameStateManager(GAME_STATES.LOADING);
    this.assets = new AssetManager();
    this.audio = new AudioController(this.assets);
    this.input = new InputManager({
      isGameplayActive: () => this.state.is(GAME_STATES.PLAYING)
    });
    this.renderer = new Renderer(this.canvas, this.ctx, this.assets);
    this.performance = new PerformanceMonitor();
    this.vfx = new VFXSystem(PARTICLE_LIMIT);

    this.currentLevel = 1;
    this.level = null;
    this.player = createPlayer(this.settings);
    this.camera = { x: 0, y: 0, previousX: 0, previousY: 0, shake: 0, shakeSeed: 0 };
    this.particles = this.vfx.particles;
    this.projectiles = [];
    this.checkpointSnapshot = null;
    this.levelStartScore = 0;
    this.levelTime = 0;
    this.runTime = 0;
    this.runDeaths = 0;
    this.runStars = 0;
    this.runStartLevel = 1;
    this.lastLevelStars = 0;
    this.damageTakenThisLevel = 0;
    this.portalAnnounced = false;
    this.currentZoneId = null;
    this.visitedZones = new Set();
    this.zoneBanner = null;
    this.levelIntroTimer = 0;
    this.ambientClock = 0;
    this.debugMode = false;
    this.visualTime = 0;
    this.transitionAlpha = 0;
    this.transitionLabel = '';
    this.transitionTimer = 0;
    this.transitionDuration = 1.45;
    this.pendingNextLevel = null;
    this.accumulator = 0;
    this.interpolationAlpha = 0;
    this.lastRenderTimestamp = 0;
    this.droppedSimulationTime = 0;
    this.lastTimestamp = null;
    this.rafId = null;
    this.initialized = false;
    /** @type {string} */
    this.settingsReturnState = GAME_STATES.START;
    this.resetConfirmationUntil = 0;
    this.resetConfirmationTimer = null;

    this.loop = this.loop.bind(this);
  }

  async initialize() {
    if (this.initialized) return;
    this.initialized = true;
    this.bindUI();
    this.input.attach(document);
    this.state.subscribe(({ to }) => this.syncScreens(to));
    this.applySettingsToUI();
    this.syncScreens(GAME_STATES.LOADING);
    this.buildLevelSelect();
    this.startLoop();

    await this.assets.load({
      onProgress: (loaded, total) => {
        const percent = Math.round((loaded / total) * 100);
        this.ui.startButton.textContent = `LOADING ${percent}%`;
        if (this.ui.loadingText) this.ui.loadingText.textContent = `Preparing starship systems… ${loaded}/${total}`;
        if (this.ui.loadingBar) this.ui.loadingBar.style.width = `${percent}%`;
      }
    });

    const intro = this.assets.image('introBackground');
    const introLayer = document.querySelector('.intro-background');
    if (intro?.src && introLayer instanceof HTMLElement) introLayer.style.backgroundImage = `url("${intro.src}")`;

    this.audio.setVolume(this.settings.volume);
    this.audio.setMuted(this.settings.muted);
    this.ui.startButton.disabled = false;
    this.ui.startButton.textContent = 'START NEW RUN';
    if (this.ui.loadingText) {
      this.ui.loadingText.textContent = this.assets.failures.length
        ? 'Ready — some optional media could not load, so visual fallbacks are active.'
        : 'All systems ready.';
    }
    this.state.transition(GAME_STATES.START);
    this.audio.playMusic('menuMusic', { restart: true, fade: true });
  }

  bindUI() {
    const onAll = (selector, handler) => {
      document.querySelectorAll(selector).forEach((element) => element.addEventListener('click', handler));
    };

    this.ui.startButton.disabled = true;
    this.ui.startButton.textContent = 'LOADING 0%';
    this.ui.startButton.addEventListener('click', () => this.startNewRun());

    onAll('[data-open-level-select]', () => this.openLevelSelect());
    onAll('[data-open-settings]', () => this.openSettings());
    onAll('[data-main-menu]', () => this.goToMenu());
    onAll('[data-resume-game]', () => this.resumeGame());
    onAll('[data-restart-level]', () => this.restartLevel());
    onAll('[data-close-settings]', () => this.closeSettings());
    onAll('[data-back-to-start]', () => this.goToMenu());

    optionalElement('playAgainButton')?.addEventListener('click', () => this.startNewRun());
    optionalElement('fullscreenButton')?.addEventListener('click', () => this.toggleFullscreen());

    this.ui.volumeSlider.addEventListener('input', () => {
      this.updateSettings({ volume: Number(this.ui.volumeSlider.value) / 100 });
    });
    this.ui.muteButton.addEventListener('click', () => {
      this.updateSettings({ muted: !this.settings.muted });
      this.showToast(this.settings.muted ? 'Audio muted' : 'Audio enabled', 'Press M at any time to toggle sound.', 'info');
    });
    this.ui.reducedMotionToggle.addEventListener('change', () => this.updateSettings({ reducedMotion: this.ui.reducedMotionToggle.checked }));
    this.ui.highContrastToggle.addEventListener('change', () => this.updateSettings({ highContrast: this.ui.highContrastToggle.checked }));
    this.ui.assistModeToggle.addEventListener('change', () => this.updateSettings({ assistMode: this.ui.assistModeToggle.checked }));
    this.ui.touchControlsToggle.addEventListener('change', () => this.updateSettings({ touchControls: this.ui.touchControlsToggle.checked }));
    this.ui.effectsQualitySelect.addEventListener('change', () => this.updateSettings({ effectsQuality: this.ui.effectsQualitySelect.value }));
    this.ui.resetProgressButton.addEventListener('click', () => this.requestProgressReset());

    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.state.is(GAME_STATES.PLAYING)) this.pauseGame();
    });

    const resumeAudio = () => {
      if (this.state.is(GAME_STATES.START, GAME_STATES.LEVEL_SELECT, GAME_STATES.SETTINGS)) {
        this.audio.playMusic('menuMusic', { fade: true });
      } else if (this.state.is(GAME_STATES.PLAYING)) {
        this.audio.playMusic('bgMusic', { fade: true });
      }
    };
    document.addEventListener('pointerdown', resumeAudio, { passive: true });
  }

  syncScreens(state) {
    const visible = {
      [GAME_STATES.LOADING]: this.ui.screens.start,
      [GAME_STATES.START]: this.ui.screens.start,
      [GAME_STATES.LEVEL_SELECT]: this.ui.screens.levelSelect,
      [GAME_STATES.SETTINGS]: this.ui.screens.settings,
      [GAME_STATES.PAUSED]: this.ui.screens.pause,
      [GAME_STATES.GAME_OVER]: this.ui.screens.gameOver,
      [GAME_STATES.WIN]: this.ui.screens.win
    }[state] ?? null;

    for (const screen of Object.values(this.ui.screens)) {
      const active = screen === visible;
      screen.classList.toggle('active', active);
      screen.classList.toggle('hidden', !active);
      screen.setAttribute('aria-hidden', active ? 'false' : 'true');
      screen.inert = !active;
    }

    if (visible) {
      queueMicrotask(() => {
        const focusTarget = visible.querySelector('button:not(:disabled), input:not(:disabled), [tabindex="0"]');
        focusTarget?.focus?.({ preventScroll: true });
      });
    }

    const showTouch = state === GAME_STATES.PLAYING && this.settings.touchControls;
    this.ui.touchControls.classList.toggle('active', showTouch);
    this.ui.touchControls.setAttribute('aria-hidden', showTouch ? 'false' : 'true');
  }

  applySettingsToUI() {
    this.ui.volumeSlider.value = String(Math.round(this.settings.volume * 100));
    this.ui.muteButton.textContent = this.settings.muted ? 'UNMUTE' : 'MUTE';
    this.ui.muteButton.setAttribute('aria-pressed', this.settings.muted ? 'true' : 'false');
    this.ui.reducedMotionToggle.checked = this.settings.reducedMotion;
    this.ui.highContrastToggle.checked = this.settings.highContrast;
    this.ui.assistModeToggle.checked = this.settings.assistMode;
    this.ui.touchControlsToggle.checked = this.settings.touchControls;
    this.ui.effectsQualitySelect.value = this.settings.effectsQuality ?? 'auto';
    document.body.classList.toggle('reduced-motion', this.settings.reducedMotion);
    document.body.classList.toggle('high-contrast', this.settings.highContrast);
    document.body.classList.toggle('assist-mode', this.settings.assistMode);
    this.syncScreens(this.state.current);
    this.updateProgressSummary();
  }

  updateSettings(patch) {
    const oldMaxHealth = this.player.maxHealth;
    this.settings = this.store.updateSettings(patch);
    this.audio.setVolume(this.settings.volume);
    this.audio.setMuted(this.settings.muted);
    this.applySettingsToUI();

    const newMaxHealth = this.settings.assistMode ? PLAYER_DEFAULTS.assistMaxHealth : PLAYER_DEFAULTS.maxHealth;
    if (newMaxHealth !== oldMaxHealth) {
      this.player.maxHealth = newMaxHealth;
      if (newMaxHealth > oldMaxHealth) this.player.health += newMaxHealth - oldMaxHealth;
      this.player.health = clamp(this.player.health, 1, newMaxHealth);
    }
  }

  updateProgressSummary() {
    if (!this.ui.progressSummary) return;
    const unlocked = Math.min(LEVELS.length, this.progress.unlockedLevel);
    const achievements = Object.keys(this.progress.achievements ?? {}).length;
    const totalStars = LEVELS.reduce(
      (sum, level) => sum + clamp(Number(this.progress.bestStars?.[String(level.id)]) || 0, 0, 3),
      0
    );
    this.ui.progressSummary.textContent = `${unlocked}/${LEVELS.length} levels unlocked • ${totalStars}/${LEVELS.length * 3} stars • ${achievements}/${Object.keys(ACHIEVEMENTS).length} achievements`;
  }

  buildLevelSelect() {
    this.progress = this.store.getProgress();
    this.ui.levelGrid.replaceChildren();
    for (const level of LEVELS) {
      const key = String(level.id);
      const unlocked = level.id <= this.progress.unlockedLevel;
      const bestScore = Number(this.progress.highScores[key]) || 0;
      const bestTime = Number(this.progress.bestTimes[key]) || 0;
      const stars = clamp(Math.floor(Number(this.progress.bestStars?.[key]) || 0), 0, 3);
      const starText = `${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}`;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'level-card';
      button.disabled = !unlocked;
      button.style.setProperty('--level-accent', level.accent);
      button.innerHTML = `
        <span class="level-number">${unlocked ? `LEVEL ${level.id}` : 'LOCKED'}</span>
        <span class="level-stars" aria-label="${stars} of 3 stars">${starText}</span>
        <strong>${level.name}</strong>
        <span>${level.orbs.length} orbs • ${level.prisoners.length} rescue${level.prisoners.length === 1 ? '' : 's'} • target ${formatTime(level.targetTime)}</span>
        <small>${bestScore ? `Best ${bestScore}` : 'No score yet'}${bestTime ? ` • ${formatTime(bestTime)}` : ''}</small>
      `;
      button.addEventListener('click', () => this.startSelectedLevel(level.id));
      this.ui.levelGrid.append(button);
    }
    this.buildProgressRecords();
    this.updateProgressSummary();
  }

  buildProgressRecords() {
    const bestStars = this.progress.bestStars ?? {};
    const completed = LEVELS.filter((level) => Number(bestStars[String(level.id)]) > 0).length;
    const totalStars = LEVELS.reduce(
      (sum, level) => sum + clamp(Number(bestStars[String(level.id)]) || 0, 0, 3),
      0
    );
    const totalHighScore = Object.values(this.progress.highScores ?? {})
      .reduce((sum, value) => sum + Math.max(0, Number(value) || 0), 0);
    this.ui.statsSummary.textContent = `${completed}/${LEVELS.length} complete • ${totalStars}/${LEVELS.length * 3} stars • ${Math.floor(totalHighScore)} combined best score • ${this.progress.totalDeaths} deaths`;

    this.ui.achievementGrid.replaceChildren();
    const achievements = Object.values(ACHIEVEMENTS);
    let unlockedCount = 0;
    for (const achievement of achievements) {
      const unlockedAt = this.progress.achievements?.[achievement.id];
      if (unlockedAt) unlockedCount += 1;
      const item = document.createElement('article');
      item.className = `achievement-chip${unlockedAt ? ' unlocked' : ''}`;
      item.setAttribute('aria-label', `${achievement.title}: ${unlockedAt ? 'unlocked' : 'locked'}`);

      const icon = document.createElement('span');
      icon.className = 'achievement-icon';
      icon.textContent = unlockedAt ? '★' : '◇';
      const copy = document.createElement('span');
      const title = document.createElement('strong');
      const description = document.createElement('small');
      title.textContent = achievement.title;
      description.textContent = achievement.description;
      copy.append(title, description);
      item.append(icon, copy);
      this.ui.achievementGrid.append(item);
    }
    this.ui.achievementSummary.textContent = `${unlockedCount}/${achievements.length} unlocked`;
  }

  requestProgressReset() {
    const now = Date.now();
    if (now > this.resetConfirmationUntil) {
      this.resetConfirmationUntil = now + 5000;
      this.ui.resetProgressButton.textContent = 'CONFIRM RESET';
      this.ui.resetProgressButton.setAttribute('aria-label', 'Click again within five seconds to confirm progress reset');
      if (this.resetConfirmationTimer !== null) window.clearTimeout(this.resetConfirmationTimer);
      this.resetConfirmationTimer = window.setTimeout(() => {
        this.resetConfirmationUntil = 0;
        this.resetConfirmationTimer = null;
        this.ui.resetProgressButton.textContent = 'RESET';
        this.ui.resetProgressButton.setAttribute('aria-label', 'Reset saved progress');
      }, 5000);
      this.showToast('Reset protection', 'Click CONFIRM RESET within five seconds to erase saved mission progress.', 'info');
      return;
    }

    if (this.resetConfirmationTimer !== null) window.clearTimeout(this.resetConfirmationTimer);
    this.resetConfirmationTimer = null;
    this.resetConfirmationUntil = 0;
    this.store.resetProgress();
    this.progress = this.store.getProgress();
    this.ui.resetProgressButton.textContent = 'RESET';
    this.ui.resetProgressButton.setAttribute('aria-label', 'Reset saved progress');
    this.buildLevelSelect();
    this.showToast('Progress reset', 'Level unlocks, records, stars, and achievements were cleared. Settings were kept.', 'success');
  }

  openLevelSelect() {
    if (!this.initialized) return;
    this.input.clear();
    this.buildLevelSelect();
    this.state.transition(GAME_STATES.LEVEL_SELECT);
    this.audio.playMusic('menuMusic', { fade: true });
  }

  openSettings() {
    this.settingsReturnState = this.state.current;
    if (this.state.is(GAME_STATES.PLAYING)) {
      this.settingsReturnState = GAME_STATES.PAUSED;
      this.audio.pauseMusic();
    }
    this.input.clear();
    this.state.transition(GAME_STATES.SETTINGS);
  }

  closeSettings() {
    const target = this.settingsReturnState || GAME_STATES.START;
    this.state.transition(target);
    if (target === GAME_STATES.PAUSED) this.audio.pauseMusic();
    else if (target === GAME_STATES.START || target === GAME_STATES.LEVEL_SELECT) this.audio.playMusic('menuMusic', { fade: true });
  }

  goToMenu() {
    this.input.clear();
    this.level = null;
    this.projectiles.length = 0;
    this.particles.length = 0;
    this.transitionAlpha = 0;
    this.transitionLabel = '';
    this.state.transition(GAME_STATES.START);
    this.audio.playMusic('menuMusic', { restart: true, fade: true });
  }

  startNewRun() {
    this.runTime = 0;
    this.runDeaths = 0;
    this.runStars = 0;
    this.runStartLevel = 1;
    this.levelStartScore = 0;
    this.loadLevel(1, { score: 0, levelStartScore: 0 });
    this.state.transition(GAME_STATES.PLAYING);
    this.audio.playMusic('bgMusic', { restart: true, fade: true });
  }

  startSelectedLevel(levelNumber) {
    if (levelNumber > this.progress.unlockedLevel) return;
    this.runTime = 0;
    this.runDeaths = 0;
    this.runStars = 0;
    this.runStartLevel = levelNumber;
    this.levelStartScore = 0;
    this.loadLevel(levelNumber, { score: 0, levelStartScore: 0 });
    this.state.transition(GAME_STATES.PLAYING);
    this.audio.playMusic('bgMusic', { restart: true, fade: true });
  }

  pauseGame() {
    if (!this.state.is(GAME_STATES.PLAYING)) return;
    this.input.clear();
    this.accumulator = 0;
    this.lastTimestamp = null;
    this.state.transition(GAME_STATES.PAUSED);
    this.audio.pauseMusic();
  }

  resumeGame() {
    if (!this.state.is(GAME_STATES.PAUSED)) return;
    this.input.clear();
    this.accumulator = 0;
    this.lastTimestamp = null;
    this.state.transition(GAME_STATES.PLAYING);
    this.audio.playMusic('bgMusic', { fade: true });
  }

  restartLevel() {
    if (!this.level) return;
    const snapshot = this.checkpointSnapshot;
    const score = snapshot ? snapshot.score : this.levelStartScore;
    this.loadLevel(this.currentLevel, {
      score,
      levelStartScore: this.levelStartScore,
      checkpoint: snapshot
    });
    this.state.transition(GAME_STATES.PLAYING);
    this.audio.playMusic('bgMusic', { restart: true, fade: true });
  }

  async toggleFullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await this.ui.gameShell.requestFullscreen?.();
    } catch (error) {
      console.warn('Fullscreen mode was not available.', error);
    }
  }

  loadLevel(levelNumber, options = {}) {
    this.currentLevel = levelNumber;
    this.level = createLevelRuntime(levelNumber);
    this.placeLevelObjects();
    this.projectiles.length = 0;
    this.vfx.clear();
    this.camera.x = 0;
    this.camera.y = 0;
    this.camera.previousX = 0;
    this.camera.previousY = 0;
    this.camera.shake = 0;
    this.camera.shakeSeed = 0;
    this.levelTime = 0;
    this.damageTakenThisLevel = 0;
    this.portalAnnounced = false;
    this.currentZoneId = null;
    this.visitedZones = new Set();
    this.zoneBanner = null;
    this.levelIntroTimer = 1.65;
    this.ambientClock = 0;
    this.transitionAlpha = 0;
    this.transitionLabel = '';
    this.transitionTimer = 0;
    this.pendingNextLevel = null;
    this.levelStartScore = Number(options.levelStartScore ?? options.score ?? 0);
    this.checkpointSnapshot = null;
    this.resetPlayer(Number(options.score ?? this.levelStartScore));

    if (options.checkpoint) this.restoreCheckpoint(options.checkpoint);
    this.renderer.prepareLevel?.(this.level);
    this.updateZones(0, true);
    this.accumulator = 0;
    this.lastTimestamp = null;
    this.input.clear();
  }

  placeLevelObjects() {
    if (!this.level) return;

    const platformAt = (x, hintY = null, maxHorizontalGap = 70) => {
      const direct = this.level.platforms.filter((platform) => x >= platform.x && x <= platform.x + platform.width);
      const candidates = direct.length
        ? direct
        : this.level.platforms.filter((platform) => {
          const gap = x < platform.x ? platform.x - x : x - (platform.x + platform.width);
          return gap <= maxHorizontalGap;
        });
      if (!candidates.length) return null;
      if (Number.isFinite(hintY) && Number(hintY) > 0) {
        candidates.sort((a, b) => Math.abs(a.y - Number(hintY)) - Math.abs(b.y - Number(hintY)));
      } else {
        candidates.sort((a, b) => a.y - b.y);
      }
      return candidates[0] ?? null;
    };

    const snap = (object, clearance = 0, maxGap = 70) => {
      const centerX = object.x + (object.width ?? 0) / 2;
      const platform = platformAt(centerX, object.y + (object.height ?? 0), maxGap);
      if (platform) object.y = platform.y - (object.height ?? 0) - clearance;
      return platform;
    };

    for (const orb of this.level.orbs) snap(orb, 3);
    for (const prisoner of this.level.prisoners) snap(prisoner, 0);
    for (const spike of this.level.spikes) snap(spike, 0);
    for (const checkpoint of this.level.checkpoints) snap(checkpoint, 0, 105);
    for (const powerup of this.level.powerups) snap(powerup, 10, 105);
    for (const pad of this.level.bouncePads) snap(pad, 0, 90);
    for (const item of this.level.breakables ?? []) snap(item, 0, 90);
    for (const item of this.level.switches ?? []) snap(item, 0, 90);

    for (const enemy of this.level.enemies) {
      if (enemy.type === 'flyer') {
        enemy.previousX = enemy.x;
        enemy.previousY = enemy.y;
        continue;
      }
      const support = snap(enemy, 0, 105);
      enemy.previousX = enemy.x;
      enemy.previousY = enemy.y;
      enemy.startY = enemy.y;
      if (!support) continue;
      enemy.supportPlatformId = support.id;
      enemy.patrolMin = support.x + 7;
      enemy.patrolMax = support.x + support.width - enemy.width - 7;
      if (enemy.patrolMax < enemy.patrolMin) {
        const center = support.x + support.width / 2 - enemy.width / 2;
        enemy.patrolMin = center;
        enemy.patrolMax = center;
      }
      enemy.x = clamp(enemy.x, enemy.patrolMin, enemy.patrolMax);
      enemy.startX = clamp(enemy.startX ?? enemy.x, enemy.patrolMin, enemy.patrolMax);
      enemy.previousX = enemy.x;
    }

    for (const prop of this.level.props ?? []) {
      if (!prop.snap) continue;
      const platform = platformAt(prop.x + prop.width / 2, prop.y, 95);
      if (platform) prop.y = platform.y - prop.height;
      prop.emitterTimer = (Number(prop.id.replace(/\D/g, '')) % 7) * 0.11;
    }

    const collectionTarget = (name, id) => {
      if (name === 'portal') return this.level.portal.id === id ? this.level.portal : null;
      const collection = this.level[name];
      return Array.isArray(collection) ? collection.find((item) => item.id === id) ?? null : null;
    };

    for (const prop of this.level.props ?? []) {
      if (!prop.anchorCollection || !prop.anchorId) continue;
      const target = collectionTarget(prop.anchorCollection, prop.anchorId);
      if (!target) continue;
      prop.anchorTarget = target;
      prop.x = target.x + Number(prop.offsetX ?? 0);
      prop.y = target.y + Number(prop.offsetY ?? 0);
    }

    this.separateOrbsFromObstacles();
  }

  /**
   * After snapping, nudge orbs away from any enemy or spike they overlap with.
   * Uses a 14-pixel safety margin so the orb is clearly reachable without
   * touching the hazard. Ground-based enemies only (flyers roam freely).
   */
  separateOrbsFromObstacles() {
    if (!this.level) return;
    const MARGIN = 14;
    const MAX_PASSES = 3; // iterate in case nudging creates a new collision

    const groundEnemies = this.level.enemies.filter((e) => e.type !== 'flyer');
    const obstacles = [...groundEnemies, ...this.level.spikes];

    for (let pass = 0; pass < MAX_PASSES; pass += 1) {
      let anyMoved = false;
      for (const orb of this.level.orbs) {
        for (const obs of obstacles) {
          const obsRight = obs.x + (obs.width ?? 30);
          const orbRight = orb.x + orb.width;
          const obsBottom = obs.y + (obs.height ?? 20);
          const orbBottom = orb.y + orb.height;

          // Check axis-aligned overlap (with margin)
          const xOverlap = orb.x < obsRight + MARGIN && orbRight > obs.x - MARGIN;
          const yOverlap = orb.y < obsBottom + MARGIN && orbBottom > obs.y - MARGIN;
          if (!xOverlap || !yOverlap) continue;

          // Nudge orb to whichever side requires less movement
          const pushRight = obsRight + MARGIN - orb.x;   // distance to clear right side
          const pushLeft = orbRight - (obs.x - MARGIN); // distance to clear left side
          if (pushRight <= pushLeft) {
            orb.x = obsRight + MARGIN;
          } else {
            orb.x = obs.x - MARGIN - orb.width;
          }
          orb.x = clamp(orb.x, 0, this.level.levelWidth - orb.width);
          anyMoved = true;
        }
      }
      if (!anyMoved) break;
    }
  }

  resetPlayer(score) {
    if (!this.level) return;
    const firstPlatform = this.level.platforms[0];
    const maxHealth = Number(this.settings.assistMode ? PLAYER_DEFAULTS.assistMaxHealth : PLAYER_DEFAULTS.maxHealth);
    this.player = createPlayer(this.settings);
    this.player.x = firstPlatform.x + 50;
    this.player.y = firstPlatform.y - this.player.height;
    this.player.previousX = this.player.x;
    this.player.previousY = this.player.y;
    this.player.grounded = true;
    this.player.groundedPlatformId = firstPlatform.id;
    this.player.maxHealth = maxHealth;
    this.player.health = maxHealth;
    this.player.score = score;
    this.player.canKillEnemies = Boolean(this.level.canKillEnemies);
  }

  captureCheckpoint(index) {
    if (!this.level) return null;
    const checkpoint = this.level.checkpoints[index];
    const platform = this.level.platforms
      .filter((item) => checkpoint.x + checkpoint.width / 2 >= item.x && checkpoint.x + checkpoint.width / 2 <= item.x + item.width)
      .sort((a, b) => Math.abs(a.y - (checkpoint.y + checkpoint.height)) - Math.abs(b.y - (checkpoint.y + checkpoint.height)))[0];
    const spawnX = clamp(checkpoint.x - 10, 0, this.level.levelWidth - this.player.width);
    const spawnY = platform ? platform.y - this.player.height : checkpoint.y;

    return {
      index,
      score: this.player.score,
      health: this.player.health,
      levelTime: this.levelTime,
      damageTakenThisLevel: this.damageTakenThisLevel,
      spawnX,
      spawnY,
      shieldCharges: this.player.shieldCharges,
      shieldTime: this.player.shieldTime,
      speedBoostTime: this.player.speedBoostTime,
      scoreBoostTime: this.player.scoreBoostTime,
      collectedOrbs: this.level.orbs.filter((orb) => orb.collected).map((orb) => orb.id),
      rescuedPrisoners: this.level.prisoners.filter((prisoner) => prisoner.rescued).map((prisoner) => prisoner.id),
      deadEnemies: this.level.enemies.filter((enemy) => enemy.dead).map((enemy) => enemy.id),
      collectedPowerups: this.level.powerups.filter((powerup) => powerup.collected).map((powerup) => powerup.id),
      activeCheckpoints: this.level.checkpoints.filter((item) => item.active).map((item) => item.id),
      brokenBreakables: (this.level.breakables ?? []).filter((item) => item.broken).map((item) => item.id),
      activeSwitches: (this.level.switches ?? []).filter((item) => item.active).map((item) => item.id)
    };
  }

  restoreCheckpoint(snapshot) {
    if (!this.level || !snapshot) return;
    const has = (list, id) => Array.isArray(list) && list.includes(id);
    this.level.orbs.forEach((orb) => { orb.collected = has(snapshot.collectedOrbs, orb.id); });
    this.level.prisoners.forEach((prisoner) => { prisoner.rescued = has(snapshot.rescuedPrisoners, prisoner.id); });
    this.level.enemies.forEach((enemy) => { enemy.dead = has(snapshot.deadEnemies, enemy.id); });
    this.level.powerups.forEach((powerup) => { powerup.collected = has(snapshot.collectedPowerups, powerup.id); });
    this.level.checkpoints.forEach((checkpoint) => { checkpoint.active = has(snapshot.activeCheckpoints, checkpoint.id); });
    (this.level.breakables ?? []).forEach((item) => { item.broken = has(snapshot.brokenBreakables, item.id); });
    (this.level.switches ?? []).forEach((item) => { item.active = has(snapshot.activeSwitches, item.id); });
    for (const laser of this.level.lasers ?? []) {
      laser.disabled = (this.level.switches ?? []).some((item) => item.active && item.controls.includes(laser.id));
    }
    this.player.x = snapshot.spawnX;
    this.player.y = snapshot.spawnY;
    this.player.previousX = snapshot.spawnX;
    this.player.previousY = snapshot.spawnY;
    this.player.score = snapshot.score;
    this.player.health = clamp(snapshot.health, 1, this.player.maxHealth);
    this.player.shieldCharges = snapshot.shieldCharges ?? 0;
    this.player.shieldTime = snapshot.shieldTime ?? 0;
    this.player.speedBoostTime = snapshot.speedBoostTime ?? 0;
    this.player.scoreBoostTime = snapshot.scoreBoostTime ?? 0;
    this.levelTime = snapshot.levelTime ?? 0;
    this.damageTakenThisLevel = snapshot.damageTakenThisLevel ?? 0;
    this.checkpointSnapshot = { ...snapshot };
  }

  startLoop() {
    if (this.rafId !== null) return;
    this.rafId = requestAnimationFrame(this.loop);
  }

  loop(timestamp) {
    this.rafId = requestAnimationFrame(this.loop);
    if (this.lastTimestamp === null) {
      this.lastTimestamp = timestamp;
      this.lastRenderTimestamp = timestamp - MENU_RENDER_INTERVAL * 1000;
    }

    const frameSeconds = clamp((timestamp - this.lastTimestamp) / 1000, 0, MAX_FRAME_TIME);
    this.lastTimestamp = timestamp;
    this.visualTime += frameSeconds;
    this.accumulator += frameSeconds;
    this.input.pollGamepad();
    this.handleGlobalInput();

    let steps = 0;
    while (this.accumulator >= FIXED_STEP && steps < MAX_STEPS_PER_FRAME) {
      if (this.state.is(GAME_STATES.PLAYING)) this.updatePlaying(FIXED_STEP);
      else if (this.state.is(GAME_STATES.LEVEL_TRANSITION)) this.updateTransition(FIXED_STEP);
      this.accumulator -= FIXED_STEP;
      steps += 1;
    }

    if (this.accumulator >= FIXED_STEP) {
      // Drop only excess catch-up time. This prevents a slow frame from causing
      // a long spiral of updates that makes later frames feel even worse.
      const retained = this.accumulator % FIXED_STEP;
      this.droppedSimulationTime += this.accumulator - retained;
      this.accumulator = retained;
    }

    this.interpolationAlpha = clamp(this.accumulator / FIXED_STEP, 0, 1);
    this.performance.update(frameSeconds, this.settings.effectsQuality ?? 'auto', steps);

    const realTimeGameplay = this.state.is(GAME_STATES.PLAYING, GAME_STATES.LEVEL_TRANSITION);
    const menuIntervalMs = MENU_RENDER_INTERVAL * 1000;
    const shouldRender = realTimeGameplay || timestamp - this.lastRenderTimestamp >= menuIntervalMs;
    if (shouldRender) {
      const renderStart = performance.now();
      this.renderer.render(this, this.interpolationAlpha);
      this.performance.markRender(performance.now() - renderStart);
      this.lastRenderTimestamp = timestamp;
    }

    if (steps > 0 || !this.state.is(GAME_STATES.PLAYING)) this.input.endFrame();
  }

  handleGlobalInput() {
    if (this.input.consumePress('mute')) {
      this.updateSettings({ muted: !this.settings.muted });
      this.showToast(this.settings.muted ? 'Audio muted' : 'Audio enabled', 'Press M to toggle sound.', 'info');
    }
    if (this.input.consumePress('debug')) {
      this.debugMode = !this.debugMode;
      this.showToast('Debug view', this.debugMode ? 'Collision geometry is visible.' : 'Collision geometry hidden.', 'info');
    }
    if (this.input.consumePress('pause')) {
      if (this.state.is(GAME_STATES.PLAYING)) this.pauseGame();
      else if (this.state.is(GAME_STATES.PAUSED)) this.resumeGame();
      else if (this.state.is(GAME_STATES.SETTINGS)) this.closeSettings();
      else if (this.state.is(GAME_STATES.LEVEL_SELECT)) this.goToMenu();
    }
    if (this.input.consumePress('restart') && this.state.is(GAME_STATES.PLAYING, GAME_STATES.PAUSED, GAME_STATES.GAME_OVER)) {
      this.restartLevel();
    }
  }

  updatePlaying(dt) {
    if (!this.level) return;
    this.levelTime += dt;
    this.runTime += dt;
    this.levelIntroTimer = Math.max(0, (this.levelIntroTimer ?? 0) - dt);
    if (this.zoneBanner) {
      this.zoneBanner.timer = Math.max(0, this.zoneBanner.timer - dt);
      if (this.zoneBanner.timer <= 0) this.zoneBanner = null;
    }

    this.updateMovingPlatforms();
    this.updateCrumblePlatforms(dt);
    this.updateLasers();
    this.updatePlayer(dt);
    if (!this.state.is(GAME_STATES.PLAYING)) return;

    this.updateEnemies(dt);
    this.updateProjectiles(dt);
    this.checkDamageCollisions();
    if (!this.state.is(GAME_STATES.PLAYING)) return;

    this.checkBreakables();
    this.checkSwitches();
    this.checkCollectibles();
    this.checkCheckpoints();
    this.checkPortal();
    this.updateZones(dt);
    this.updateAmbientVfx(dt);
    this.updateParticles(dt);
    this.updateCamera(dt);
  }

  updateMovingPlatforms() {
    for (const platform of this.level.movingPlatforms) {
      platform.previousX = platform.x;
      platform.previousY = platform.y;
      const wave = Math.sin(this.levelTime * platform.speed + platform.phase);
      if (platform.axis === 'x') platform.x = platform.originX + wave * platform.range;
      else platform.y = platform.originY + wave * platform.range;
      platform.deltaX = platform.x - platform.previousX;
      platform.deltaY = platform.y - platform.previousY;
    }
  }

  updateCrumblePlatforms(dt) {
    for (const platform of this.level.crumblePlatforms) {
      platform.previousX = platform.x;
      platform.previousY = platform.y;
      platform.deltaX = 0;
      platform.deltaY = 0;

      if (platform.state === 'crumbling') {
        platform.timer += dt;
        if (platform.timer >= platform.delay) {
          platform.state = 'falling';
          platform.timer = 0;
          platform.fallSpeed = 40;
        }
      } else if (platform.state === 'falling') {
        platform.fallSpeed += PLAYER_DEFAULTS.gravity * 0.65 * dt;
        platform.y += platform.fallSpeed * dt;
        platform.deltaY = platform.y - platform.previousY;
        if (platform.y > VIEWPORT.height + 180) {
          platform.state = 'gone';
          platform.timer = 0;
        }
      } else if (platform.state === 'gone') {
        platform.timer += dt;
        if (platform.timer >= platform.resetDelay) {
          platform.x = platform.originX;
          platform.y = platform.originY;
          platform.state = 'stable';
          platform.timer = 0;
          platform.fallSpeed = 0;
        }
      }
    }
  }

  updateLasers() {
    for (const laser of this.level.lasers) {
      if (laser.disabled) {
        laser.active = false;
        laser.warning = false;
        continue;
      }
      const activeDuration = this.settings.assistMode ? laser.activeDuration * 0.72 : laser.activeDuration;
      const cycle = (this.levelTime + laser.phase) % laser.period;
      laser.active = cycle < activeDuration;
      laser.warning = !laser.active && cycle > laser.period - 0.58;
    }
  }

  updatePlayer(dt) {
    const player = this.player;
    const wasGrounded = player.grounded;
    const priorGroundId = player.groundedPlatformId;
    const coyoteWindow = this.settings.assistMode ? PLAYER_DEFAULTS.assistCoyoteTime : PLAYER_DEFAULTS.coyoteTime;

    this.tickPlayerTimers(dt);
    if (this.input.consumePress('jump')) player.jumpBufferTimer = PLAYER_DEFAULTS.jumpBufferTime;
    if (this.input.consumeRelease('jump') && player.velY < -120 && !player.isDashing) {
      player.velY *= PLAYER_DEFAULTS.jumpCutMultiplier;
    }

    player.coyoteTimer = wasGrounded ? coyoteWindow : Math.max(0, player.coyoteTimer - dt);
    const axis = this.input.getHorizontalAxis();
    if (axis !== 0) player.facing = axis < 0 ? 'left' : 'right';

    if (this.input.consumePress('dash') && player.dashCooldown <= 0 && !player.isDashing) {
      this.startDash(axis);
    }

    if (!player.isDashing) {
      const speedMultiplier = player.speedBoostTime > 0 ? 1.34 : 1;
      const targetSpeed = axis * PLAYER_DEFAULTS.moveSpeed * speedMultiplier;
      const acceleration = wasGrounded ? PLAYER_DEFAULTS.accelerationGround : PLAYER_DEFAULTS.accelerationAir;
      const friction = wasGrounded ? PLAYER_DEFAULTS.frictionGround : PLAYER_DEFAULTS.frictionAir;
      player.velX = axis === 0
        ? approach(player.velX, 0, friction * dt)
        : approach(player.velX, targetSpeed, acceleration * dt);

      const touchingWall = (player.touchingLeft && axis < 0) || (player.touchingRight && axis > 0);
      player.wallSliding = !wasGrounded && touchingWall && player.velY > 0;
      this.tryBufferedJump(wasGrounded);
      player.velY = Math.min(player.velY + PLAYER_DEFAULTS.gravity * dt, PLAYER_DEFAULTS.maxFallSpeed);
      if (player.wallSliding) player.velY = Math.min(player.velY, PLAYER_DEFAULTS.wallSlideSpeed);
    } else {
      player.dashTime -= dt;
      player.velY = 0;
      if (player.dashTime <= 0) {
        player.isDashing = false;
        player.velX *= 0.72;
      }
    }

    const framePreviousX = player.x;
    const framePreviousY = player.y;
    const carriedBy = this.getSolidPlatforms().find((platform) => platform.id === priorGroundId);
    if (wasGrounded && carriedBy) {
      player.x += carriedBy.deltaX ?? 0;
      player.y += carriedBy.deltaY ?? 0;
    }

    // Render interpolation uses the true position from the previous fixed tick,
    // including motion inherited from moving platforms during this tick.
    player.previousX = framePreviousX;
    player.previousY = framePreviousY;
    player.preCollisionVelY = player.velY;
    player.touchingLeft = false;
    player.touchingRight = false;
    player.grounded = false;
    player.groundedPlatformId = null;

    player.x += player.velX * dt;
    this.resolveHorizontalCollisions();
    player.y += player.velY * dt;
    this.resolveVerticalCollisions();

    if (player.grounded) {
      player.doubleJumpAvailable = true;
      player.coyoteTimer = coyoteWindow;
      player.wallSliding = false;
      const crumble = this.level.crumblePlatforms.find((platform) => platform.id === player.groundedPlatformId);
      if (crumble?.state === 'stable') {
        crumble.state = 'crumbling';
        crumble.timer = 0;
      }
    } else {
      const wallAxis = this.input.getHorizontalAxis();
      player.wallSliding = player.velY > 0 && ((player.touchingLeft && wallAxis < 0) || (player.touchingRight && wallAxis > 0));
    }

    player.x = clamp(player.x, 0, this.level.levelWidth - player.width);
    if (player.y > VIEWPORT.height + 130) {
      this.takeDamage(player.maxHealth, { fatal: true });
      return;
    }

    this.updatePlayerAnimation(dt);
    this.updatePlayerTrail(dt);
  }

  tickPlayerTimers(dt) {
    const player = this.player;
    player.invulnerableTime = Math.max(0, player.invulnerableTime - dt);
    player.dashCooldown = Math.max(0, player.dashCooldown - dt);
    player.jumpBufferTimer = Math.max(0, player.jumpBufferTimer - dt);
    player.speedBoostTime = Math.max(0, player.speedBoostTime - dt);
    player.scoreBoostTime = Math.max(0, player.scoreBoostTime - dt);
    if (player.shieldTime > 0) {
      player.shieldTime = Math.max(0, player.shieldTime - dt);
      if (player.shieldTime === 0) player.shieldCharges = 0;
    }
  }

  startDash(axis) {
    const player = this.player;
    const direction = axis || (player.facing === 'right' ? 1 : -1);
    player.facing = direction < 0 ? 'left' : 'right';
    player.isDashing = true;
    player.dashTime = PLAYER_DEFAULTS.dashDuration;
    player.dashCooldown = PLAYER_DEFAULTS.dashCooldown;
    player.invulnerableTime = Math.max(player.invulnerableTime, PLAYER_DEFAULTS.dashDuration + 0.03);
    player.velX = direction * PLAYER_DEFAULTS.dashSpeed;
    player.velY = 0;
    this.audio.playEffect('fireball', 0.85);
    const centerX = player.x + player.width / 2;
    const centerY = player.y + player.height / 2;
    this.createParticles(centerX, centerY, 22, {
      speed: 275,
      life: 0.42,
      size: 7,
      endSize: 1,
      color: '#b25cff',
      glow: 9,
      angle: direction > 0 ? Math.PI : 0,
      spread: 1.2,
      inheritVelX: -direction * 100,
      sprite: 'speedStreak',
      gravity: 0,
      drag: 0.94
    });
    this.vfx?.emitSlash?.(centerX + direction * 22, centerY, direction);
    this.vfx?.emitRing?.(centerX, centerY, '#bd65ff', 58);
    this.vfx?.triggerDash?.();
    if (!this.settings.reducedMotion) this.camera.shake = Math.max(this.camera.shake, 3.5);
  }

  tryBufferedJump(wasGrounded) {
    const player = this.player;
    if (player.jumpBufferTimer <= 0) return;

    const wallDirection = player.touchingLeft ? 1 : (player.touchingRight ? -1 : 0);
    if (wallDirection && !wasGrounded) {
      player.velX = wallDirection * PLAYER_DEFAULTS.wallJumpVelocityX;
      player.velY = -PLAYER_DEFAULTS.wallJumpVelocityY;
      player.facing = wallDirection < 0 ? 'left' : 'right';
      player.jumpBufferTimer = 0;
      player.wallSliding = false;
      player.doubleJumpAvailable = true;
      this.onJump('#70e8ff', 14);
      return;
    }

    if (wasGrounded || player.coyoteTimer > 0) {
      player.velY = -PLAYER_DEFAULTS.jumpVelocity;
      player.grounded = false;
      player.groundedPlatformId = null;
      player.coyoteTimer = 0;
      player.jumpBufferTimer = 0;
      player.doubleJumpAvailable = true;
      this.onJump('#72ddff', 10);
      return;
    }

    if (player.doubleJumpAvailable) {
      player.velY = -PLAYER_DEFAULTS.doubleJumpVelocity;
      player.jumpBufferTimer = 0;
      player.doubleJumpAvailable = false;
      this.onJump('#d56dff', 18);
    }
  }

  onJump(color, count) {
    const player = this.player;
    this.audio.playEffect('jump', 0.8);
    this.createParticles(player.x + player.width / 2, player.y + player.height, count, {
      speed: 175,
      life: 0.38,
      size: 5,
      endSize: 1,
      color,
      upward: true,
      glow: 6,
      sprite: 'dust'
    });
    this.vfx?.emitRing?.(player.x + player.width / 2, player.y + player.height, color, 38);
  }

  getSolidPlatforms() {
    const crumble = this.level.crumblePlatforms.filter((platform) => platform.state !== 'gone');
    return [...this.level.platforms, ...this.level.movingPlatforms, ...crumble];
  }

  resolveHorizontalCollisions() {
    const player = this.player;
    for (const platform of this.getSolidPlatforms()) {
      if (!intersects(player, platform)) continue;
      const previousRight = player.previousX + player.width;
      const platformRight = platform.x + platform.width;
      if (player.velX > 0 && previousRight <= platform.x + 8) {
        player.x = platform.x - player.width;
        player.velX = 0;
        player.touchingRight = true;
        if (player.isDashing) player.isDashing = false;
      } else if (player.velX < 0 && player.previousX >= platformRight - 8) {
        player.x = platformRight;
        player.velX = 0;
        player.touchingLeft = true;
        if (player.isDashing) player.isDashing = false;
      }
    }
  }

  resolveVerticalCollisions() {
    const player = this.player;
    const previousBottom = player.previousY + player.height;

    if (player.velY >= 0) {
      for (const pad of this.level.bouncePads) {
        const horizontalOverlap = player.x + player.width > pad.x && player.x < pad.x + pad.width;
        const crossedTop = previousBottom <= pad.y + 9 && player.y + player.height >= pad.y;
        if (horizontalOverlap && crossedTop) {
          player.y = pad.y - player.height;
          player.velY = -pad.power;
          player.grounded = false;
          player.groundedPlatformId = null;
          player.doubleJumpAvailable = true;
          this.audio.playEffect('jump', 0.95);
          this.createParticles(player.x + player.width / 2, pad.y, 24, {
            speed: 230,
            life: 0.52,
            size: 5,
            color: '#43ffb2',
            upward: true,
            glow: 8
          });
          return;
        }
      }
    }

    const platforms = this.getSolidPlatforms();
    if (player.velY >= 0) {
      let landing = null;
      for (const platform of platforms) {
        const horizontalOverlap = player.x + player.width > platform.x && player.x < platform.x + platform.width;
        const crossedTop = previousBottom <= platform.y + 10 && player.y + player.height >= platform.y;
        if (horizontalOverlap && crossedTop && (!landing || platform.y < landing.y)) landing = platform;
      }
      if (landing) {
        const landingSpeed = player.preCollisionVelY;
        player.y = landing.y - player.height;
        player.velY = 0;
        player.grounded = true;
        player.groundedPlatformId = landing.id;
        if (landingSpeed > 260) {
          this.createParticles(player.x + player.width / 2, landing.y, 9, {
            speed: 105,
            life: 0.3,
            size: 5,
            endSize: 1,
            color: '#d8c4ff',
            upward: true,
            sprite: 'dust'
          });
          this.vfx?.emitRing?.(player.x + player.width / 2, landing.y, '#a98dff', Math.min(62, 34 + landingSpeed * 0.035));
        }
      }
    } else {
      let ceiling = null;
      for (const platform of platforms) {
        const horizontalOverlap = player.x + player.width > platform.x && player.x < platform.x + platform.width;
        const platformBottom = platform.y + platform.height;
        const crossedBottom = player.previousY >= platformBottom - 10 && player.y <= platformBottom;
        if (horizontalOverlap && crossedBottom && (!ceiling || platformBottom > ceiling.y + ceiling.height)) ceiling = platform;
      }
      if (ceiling) {
        player.y = ceiling.y + ceiling.height;
        player.velY = 0;
      }
    }
  }

  updatePlayerAnimation(dt) {
    const player = this.player;
    if (player.isDashing || !player.grounded) player.animationRow = 2;
    else if (Math.abs(player.velX) > 25) player.animationRow = 1;
    else player.animationRow = 0;

    const interval = player.animationRow === 1 ? 0.085 : 0.12;
    player.animationTimer += dt;
    if (player.animationTimer >= interval) {
      player.animationTimer -= interval;
      player.animationFrame = (player.animationFrame + 1) % 4;
    }
  }

  updatePlayerTrail(dt) {
    const player = this.player;
    player.trailTimer -= dt;
    if ((player.isDashing || player.speedBoostTime > 0) && player.trailTimer <= 0) {
      player.trailTimer = player.isDashing ? 0.025 : 0.07;
      player.trail.push({ x: player.x, y: player.y, alpha: player.isDashing ? 0.9 : 0.55 });
      if (player.trail.length > 16) player.trail.shift();
    }
    for (let index = player.trail.length - 1; index >= 0; index -= 1) {
      player.trail[index].alpha -= dt * 4.5;
      if (player.trail[index].alpha <= 0) player.trail.splice(index, 1);
    }
  }

  updateEnemies(dt) {
    const playerCenterX = this.player.x + this.player.width / 2;
    const playerCenterY = this.player.y + this.player.height / 2;

    for (const enemy of this.level.enemies) {
      if (enemy.dead) continue;
      enemy.previousX = enemy.x;
      enemy.previousY = enemy.y;
      enemy.alert = Math.max(0, Number(enemy.alert ?? 0) - dt * 1.8);

      if (enemy.type === 'stationary') {
        const dx = playerCenterX - (enemy.x + enemy.width / 2);
        if (Math.abs(dx) < 330 && Math.abs(playerCenterY - enemy.y) < 170) enemy.alert = 1;
        enemy.direction = dx < 0 ? -1 : 1;
        continue;
      }

      if (enemy.type === 'moving') {
        const speed = Math.max(70, Math.abs(enemy.moveSpeed) * 60);
        const min = Number.isFinite(enemy.patrolMin) ? enemy.patrolMin : enemy.startX - enemy.moveRange;
        const max = Number.isFinite(enemy.patrolMax) ? enemy.patrolMax : enemy.startX + enemy.moveRange;
        enemy.direction ||= 1;
        enemy.x += enemy.direction * speed * dt;
        if (enemy.x >= max) { enemy.x = max; enemy.direction = -1; }
        if (enemy.x <= min) { enemy.x = min; enemy.direction = 1; }
        continue;
      }

      if (enemy.type === 'chaser') {
        const dx = playerCenterX - (enemy.x + enemy.width / 2);
        const seesPlayer = Math.abs(dx) < (enemy.detectionRange ?? 420) && Math.abs(playerCenterY - (enemy.y + enemy.height / 2)) < 185;
        const min = Number.isFinite(enemy.patrolMin) ? enemy.patrolMin : enemy.startX - (enemy.moveRange ?? 90);
        const max = Number.isFinite(enemy.patrolMax) ? enemy.patrolMax : enemy.startX + (enemy.moveRange ?? 90);
        if (seesPlayer) {
          enemy.alert = 1;
          enemy.direction = dx < 0 ? -1 : 1;
          enemy.x += enemy.direction * (enemy.moveSpeed ?? 115) * dt;
        } else {
          enemy.direction ||= 1;
          enemy.x += enemy.direction * (enemy.moveSpeed ?? 115) * 0.42 * dt;
        }
        if (enemy.x <= min) { enemy.x = min; enemy.direction = 1; }
        if (enemy.x >= max) { enemy.x = max; enemy.direction = -1; }
        continue;
      }

      if (enemy.type === 'flyer') {
        const phase = Number(enemy.id.replace(/\D/g, '')) * 0.7;
        const speed = enemy.moveSpeed ?? 1.4;
        enemy.x = enemy.startX + Math.sin(this.levelTime * speed + phase) * (enemy.moveRange ?? 110);
        enemy.y = enemy.startY + Math.sin(this.levelTime * speed * 1.7 + phase) * (enemy.amplitude ?? 45);
        enemy.direction = Math.cos(this.levelTime * speed + phase) < 0 ? -1 : 1;
        const distance = Math.hypot(playerCenterX - enemy.x, playerCenterY - enemy.y);
        if (distance < (enemy.detectionRange ?? 360)) enemy.alert = 1;
        continue;
      }

      if (enemy.type === 'turret') {
        enemy.shootTimer = Math.max(0, Number(enemy.shootTimer ?? 0) - dt);
        const dx = playerCenterX - (enemy.x + enemy.width / 2);
        const dy = playerCenterY - (enemy.y + enemy.height / 2);
        const distance = Math.hypot(dx, dy);
        const detected = distance < (enemy.detectionRange ?? 680);
        enemy.direction = dx < 0 ? -1 : 1;
        enemy.aimX = playerCenterX;
        enemy.aimY = playerCenterY;

        if (!detected) {
          enemy.shootState = 'idle';
          enemy.chargeTimer = 0;
          continue;
        }

        enemy.alert = 1;
        if (enemy.shootState === 'charging') {
          enemy.chargeTimer = Math.max(0, Number(enemy.chargeTimer ?? 0) - dt);
          if (enemy.chargeTimer <= 0) {
            this.spawnEnemyProjectile(enemy);
            enemy.shootState = 'cooldown';
            enemy.shootTimer = (enemy.shootInterval ?? 2) * (this.settings.assistMode ? 1.35 : 1);
          }
        } else if (enemy.shootTimer <= 0) {
          enemy.shootState = 'charging';
          enemy.chargeTimer = this.settings.assistMode ? 0.72 : 0.56;
        } else {
          enemy.shootState = 'cooldown';
        }
      }
    }
  }

  spawnEnemyProjectile(enemy) {
    if (this.projectiles.length >= PROJECTILE_LIMIT) this.projectiles.shift();
    const originX = enemy.x + enemy.width / 2;
    const originY = enemy.y + enemy.height * 0.42;
    const targetX = this.player.x + this.player.width / 2;
    const targetY = this.player.y + this.player.height / 2;
    const dx = targetX - originX;
    const dy = targetY - originY;
    const length = Math.max(1, Math.hypot(dx, dy));
    const speed = this.settings.assistMode ? 235 : 285;
    this.projectiles.push({
      x: originX,
      y: originY,
      previousX: originX,
      previousY: originY,
      velX: (dx / length) * speed,
      velY: (dy / length) * speed,
      radius: 8,
      life: 5,
      trailTimer: 0,
      rotation: Math.atan2(dy, dx)
    });
    this.audio.playEffect('fireball', 0.42);
    this.vfx?.emitRing?.(originX, originY, '#ff4f75', 32);
  }

  updateProjectiles(dt) {
    const solids = this.getSolidPlatforms();
    for (let index = this.projectiles.length - 1; index >= 0; index -= 1) {
      const projectile = this.projectiles[index];
      projectile.previousX = projectile.x;
      projectile.previousY = projectile.y;
      projectile.x += projectile.velX * dt;
      projectile.y += projectile.velY * dt;
      projectile.life -= dt;
      projectile.trailTimer = Number(projectile.trailTimer ?? 0) - dt;
      if (projectile.trailTimer <= 0) {
        projectile.trailTimer = 0.065;
        this.vfx?.emitBurst?.(projectile.x, projectile.y, 1, {
          speed: 0, life: 0.22, size: 18, endSize: 4, gravity: 0, drag: 1,
          color: '#ff456d', sprite: 'glow-red', blend: 'lighter'
        }, this.performance?.particleScale ?? 0.7);
      }
      const rect = { x: projectile.x - projectile.radius, y: projectile.y - projectile.radius, width: projectile.radius * 2, height: projectile.radius * 2 };
      const hitPlatform = solids.some((platform) => intersects(rect, platform));
      const expired = projectile.life <= 0 || projectile.x < -80 || projectile.x > this.level.levelWidth + 80 || projectile.y < -80 || projectile.y > this.level.levelHeight + 180;
      if (hitPlatform || expired) {
        if (hitPlatform) this.vfx?.emitBurst?.(projectile.x, projectile.y, 7, {
          speed: 120, life: 0.28, size: 4, endSize: 1, gravity: 120,
          color: '#ff5b7c', sprite: 'spark', blend: 'lighter'
        }, this.performance?.particleScale ?? 0.7);
        this.projectiles.splice(index, 1);
      }
    }
  }

  checkDamageCollisions() {
    const player = this.player;
    if (player.invulnerableTime <= 0) {
      const spike = this.level.spikes.find((item) => intersects(player, item));
      if (spike) {
        this.takeDamage(1, { sourceX: spike.x + spike.width / 2 });
        if (!this.state.is(GAME_STATES.PLAYING)) return;
      }
    }

    if (player.invulnerableTime <= 0) {
      const laser = this.level.lasers.find((item) => item.active && intersects(player, item));
      if (laser) {
        this.takeDamage(1, { sourceX: laser.x + laser.width / 2 });
        if (!this.state.is(GAME_STATES.PLAYING)) return;
      }
    }

    for (let index = this.projectiles.length - 1; index >= 0; index -= 1) {
      const projectile = this.projectiles[index];
      const rect = { x: projectile.x - projectile.radius, y: projectile.y - projectile.radius, width: projectile.radius * 2, height: projectile.radius * 2 };
      if (intersects(player, rect)) {
        this.projectiles.splice(index, 1);
        this.takeDamage(1, { sourceX: projectile.x });
        if (!this.state.is(GAME_STATES.PLAYING)) return;
        break;
      }
    }

    for (const enemy of this.level.enemies) {
      if (enemy.dead || !intersects(player, enemy)) continue;
      const previousBottom = player.previousY + player.height;
      const stomped = player.preCollisionVelY > 100 && previousBottom <= enemy.y + 18;
      if (stomped) {
        this.killEnemy(enemy, 'stomp');
        player.y = enemy.y - player.height;
        player.velY = -PLAYER_DEFAULTS.jumpVelocity * 0.52;
        continue;
      }
      if (player.isDashing && player.canKillEnemies) {
        this.killEnemy(enemy, 'dash');
        continue;
      }
      if (player.invulnerableTime <= 0 && !player.isDashing) {
        this.takeDamage(1, { sourceX: enemy.x + enemy.width / 2 });
        if (!this.state.is(GAME_STATES.PLAYING)) return;
        break;
      }
    }
  }

  killEnemy(enemy, method) {
    enemy.dead = true;
    const points = method === 'dash' ? SCORE_VALUES.DASH_KILL : SCORE_VALUES.STOMP;
    this.awardScore(points);
    this.audio.playEffect('enemyKill', 0.9);
    const centerX = enemy.x + enemy.width / 2;
    const centerY = enemy.y + enemy.height / 2;
    this.createParticles(centerX, centerY, 30, {
      speed: 300,
      life: 0.72,
      size: 6,
      endSize: 1,
      color: method === 'dash' ? '#c45cff' : '#ff5aa8',
      glow: 9,
      sprite: 'impact'
    });
    this.vfx?.emitRing?.(centerX, centerY, method === 'dash' ? '#c45cff' : '#ff5aa8', 54);
    if (method === 'dash') this.vfx?.emitSlash?.(centerX, centerY, this.player.facing === 'right' ? 1 : -1);
  }

  checkCollectibles() {
    for (const orb of this.level.orbs) {
      if (orb.collected || !intersects(this.player, orb)) continue;
      orb.collected = true;
      this.awardScore(SCORE_VALUES.ORB);
      this.audio.playEffect('collect', 0.75);
      this.createParticles(orb.x + orb.width / 2, orb.y + orb.height / 2, 24, {
        speed: 245,
        life: 0.65,
        size: 5,
        color: '#ffd84a',
        glow: 10
      });
      this.vfx?.triggerPickup?.('#ffd84a');
      this.vfx?.emitRing?.(orb.x + orb.width / 2, orb.y + orb.height / 2, '#ffd84a', 48);
      this.progress = this.store.updateProgress({ totalOrbs: this.progress.totalOrbs + 1 });
      this.unlockAchievement(ACHIEVEMENTS.FIRST_ORB);
    }

    for (const prisoner of this.level.prisoners) {
      if (prisoner.rescued || !intersects(this.player, prisoner)) continue;
      prisoner.rescued = true;
      this.awardScore(prisoner.type === 'queen' ? SCORE_VALUES.QUEEN : SCORE_VALUES.PRISONER);
      this.audio.playEffect('collect', prisoner.type === 'queen' ? 1 : 0.85);
      this.createParticles(prisoner.x + prisoner.width / 2, prisoner.y + prisoner.height / 2, prisoner.type === 'queen' ? 72 : 38, {
        speed: prisoner.type === 'queen' ? 340 : 265,
        life: prisoner.type === 'queen' ? 1.1 : 0.8,
        size: prisoner.type === 'queen' ? 7 : 5,
        color: prisoner.type === 'queen' ? '#ff67ef' : '#46ffd1',
        glow: 12
      });
      this.vfx?.triggerPickup?.(prisoner.type === 'queen' ? '#ff67ef' : '#46ffd1');
      this.vfx?.emitRing?.(prisoner.x + prisoner.width / 2, prisoner.y + prisoner.height / 2, prisoner.type === 'queen' ? '#ff67ef' : '#46ffd1', prisoner.type === 'queen' ? 92 : 62);
      this.progress = this.store.updateProgress({ totalRescues: this.progress.totalRescues + 1 });
      this.unlockAchievement(ACHIEVEMENTS.FIRST_RESCUE);
      this.showToast(prisoner.type === 'queen' ? 'The queen is safe!' : 'Prisoner rescued', prisoner.type === 'queen' ? 'The final portal can now be unlocked.' : `+${SCORE_VALUES.PRISONER} score`, 'success');
    }

    for (const powerup of this.level.powerups) {
      if (powerup.collected || !intersects(this.player, powerup)) continue;
      powerup.collected = true;
      this.activatePowerup(powerup.type);
      this.audio.playEffect('collect', 0.9);
      this.createParticles(powerup.x + powerup.width / 2, powerup.y + powerup.height / 2, 34, {
        speed: 280,
        life: 0.82,
        size: 6,
        color: this.powerupColor(powerup.type),
        glow: 12
      });
    }
  }

  checkBreakables() {
    for (const item of this.level.breakables ?? []) {
      if (item.broken || !intersects(this.player, item)) continue;
      const stomped = this.player.preCollisionVelY > 180 && this.player.previousY + this.player.height <= item.y + 16;
      if (!this.player.isDashing && !stomped) continue;
      item.broken = true;
      item.hitFlash = 1;
      const points = this.awardScore(SCORE_VALUES.BREAKABLE);
      const centerX = item.x + item.width / 2;
      const centerY = item.y + item.height / 2;
      this.audio.playEffect('enemyKill', 0.58);
      this.createParticles(centerX, centerY, 22, {
        speed: 235, life: 0.62, size: 7, endSize: 2, gravity: 430,
        color: '#ffc45a', sprite: 'debris', spin: 8
      });
      this.vfx?.emitRing?.(centerX, centerY, '#ffc45a', 48);
      this.vfx?.triggerPickup?.('#ffc45a');

      if (item.loot === 'health') {
        this.player.health = Math.min(this.player.maxHealth, this.player.health + 1);
        this.showToast('Supply crate opened', `Health restored • +${points} score`, 'power');
      } else if (item.loot === 'speed') {
        this.player.speedBoostTime = Math.max(this.player.speedBoostTime, PLAYER_DEFAULTS.speedBoostDuration * 0.65);
        this.showToast('Velocity cache recovered', `Temporary speed boost • +${points} score`, 'power');
      } else if (item.loot === 'shield') {
        this.player.shieldCharges = Math.max(1, this.player.shieldCharges);
        this.player.shieldTime = PLAYER_DEFAULTS.shieldDuration;
        this.showToast('Shield cache recovered', `One hit protected • +${points} score`, 'power');
      } else {
        const bonus = this.awardScore(200);
        this.showToast('Data cache recovered', `+${points + bonus} score`, 'success');
      }
    }
  }

  checkSwitches() {
    for (const item of this.level.switches ?? []) {
      item.pulse = Math.max(0, Number(item.pulse ?? 0) - FIXED_STEP * 2.8);
      if (item.active || !intersects(this.player, item)) continue;
      item.active = true;
      item.pulse = 1;
      let disabled = 0;
      for (const laser of this.level.lasers ?? []) {
        if (!item.controls.includes(laser.id)) continue;
        laser.disabled = true;
        laser.active = false;
        laser.warning = false;
        disabled += 1;
      }
      const points = this.awardScore(SCORE_VALUES.SWITCH);
      this.audio.playEffect('portal', 0.62);
      this.createParticles(item.x + item.width / 2, item.y + item.height / 2, 26, {
        speed: 210, life: 0.65, size: 5, endSize: 1, gravity: 160,
        color: '#55ffbe', sprite: 'spark', blend: 'lighter'
      });
      this.vfx?.emitRing?.(item.x + item.width / 2, item.y + item.height / 2, '#55ffbe', 56);
      this.vfx?.triggerFlash?.('#55ffbe', 0.08, 0.35);
      this.showToast('Security terminal activated', `${disabled || 'Linked'} energy gate${disabled === 1 ? '' : 's'} disabled • +${points} score`, 'success');
    }
  }

  updateZones(_dt = 0, force = false) {
    if (!this.level?.zones?.length || !this.player) return;
    const centerX = this.player.x + this.player.width / 2;
    const zone = this.level.zones.find((item) => centerX >= item.startX && centerX < item.endX) ?? this.level.zones.at(-1);
    if (!zone || (!force && zone.id === this.currentZoneId)) return;
    this.currentZoneId = zone.id;
    const firstVisit = !this.visitedZones?.has(zone.id);
    this.visitedZones?.add(zone.id);
    if (force) {
      this.zoneBanner = null;
      return;
    }
    this.zoneBanner = {
      id: zone.id,
      title: zone.title,
      subtitle: zone.subtitle,
      timer: 2.0,
      maxTimer: 2.0,
      firstVisit
    };
  }

  updateAmbientVfx(dt) {
    if (this.settings.reducedMotion || !this.level?.props?.length) return;
    this.ambientClock = Number(this.ambientClock ?? 0) + dt;
    const density = (this.performance?.ambientScale ?? 0.65);
    const left = this.camera.x - 140;
    const right = this.camera.x + VIEWPORT.width + 140;
    for (const prop of this.level.props) {
      if (!prop.emitter || prop.x + prop.width < left || prop.x > right) continue;
      prop.emitterTimer = Number(prop.emitterTimer ?? 0) - dt;
      if (prop.emitterTimer > 0) continue;
      const seed = Number(prop.id.replace(/\D/g, '')) || 1;
      prop.emitterTimer = (prop.emitter === 'steam' ? 0.42 : 0.58) / Math.max(0.35, density) + (seed % 5) * 0.04;
      if (prop.emitter === 'steam') {
        this.vfx?.emitBurst?.(prop.x + prop.width * 0.72, prop.y + prop.height * 0.12, 2, {
          speed: 34, life: 1.05, size: 22, endSize: 42, gravity: -24,
          angle: -Math.PI / 2, spread: 0.7, color: '#c8eaff', sprite: 'smoke', alpha: 0.42, drag: 0.96
        }, density);
      } else {
        this.vfx?.emitBurst?.(prop.x + prop.width * 0.52, prop.y + prop.height * 0.32, 3, {
          speed: 125, life: 0.42, size: 4, endSize: 1, gravity: 240,
          angle: Math.PI / 2, spread: 1.8, color: '#79edff', sprite: 'spark', blend: 'lighter'
        }, density);
      }
    }
  }

  activatePowerup(type) {
    if (type === POWERUP_TYPES.SHIELD) {
      this.player.shieldCharges = 1;
      this.player.shieldTime = PLAYER_DEFAULTS.shieldDuration;
      this.showToast('Star shield acquired', 'Blocks the next hit for up to 18 seconds.', 'power');
    } else if (type === POWERUP_TYPES.SPEED) {
      this.player.speedBoostTime = PLAYER_DEFAULTS.speedBoostDuration;
      this.showToast('Velocity core acquired', 'Movement speed increased for 10 seconds.', 'power');
    } else if (type === POWERUP_TYPES.HEALTH) {
      this.player.health = Math.min(this.player.maxHealth, this.player.health + 1);
      this.showToast('Vitality restored', 'Recovered one health point.', 'power');
    } else if (type === POWERUP_TYPES.FIRST_AID) {
      this.player.health = Math.min(this.player.maxHealth, this.player.health + 2);
      this.showToast('First Aid Kit', 'Recovered two health points.', 'power');
    } else if (type === POWERUP_TYPES.SCORE) {
      this.player.scoreBoostTime = PLAYER_DEFAULTS.scoreBoostDuration;
      this.showToast('Starlight multiplier', 'Score rewards are doubled for 10 seconds.', 'power');
    }
    const color = this.powerupColor(type);
    this.vfx?.triggerPickup?.(color);
    this.vfx?.emitRing?.(this.player.x + this.player.width / 2, this.player.y + this.player.height / 2, color, 64);
  }

  powerupColor(type) {
    if (type === POWERUP_TYPES.SHIELD) return '#55d9ff';
    if (type === POWERUP_TYPES.SPEED) return '#67ff91';
    if (type === POWERUP_TYPES.HEALTH) return '#ff537a';
    if (type === POWERUP_TYPES.FIRST_AID) return '#ff3344';
    return '#ffd84a';
  }

  checkCheckpoints() {
    for (let index = 0; index < this.level.checkpoints.length; index += 1) {
      const checkpoint = this.level.checkpoints[index];
      if (checkpoint.active) continue;
      const activationZone = {
        x: checkpoint.x - 18,
        y: checkpoint.y - 12,
        width: checkpoint.width + 36,
        height: checkpoint.height + 24
      };
      if (!intersects(this.player, activationZone)) continue;
      for (let prior = 0; prior <= index; prior += 1) this.level.checkpoints[prior].active = true;
      this.awardScore(SCORE_VALUES.CHECKPOINT);
      this.checkpointSnapshot = this.captureCheckpoint(index);
      this.audio.playEffect('portal', 0.55);
      this.createParticles(checkpoint.x + checkpoint.width / 2, checkpoint.y + checkpoint.height / 2, 42, {
        speed: 250, life: 0.9, size: 6, endSize: 1,
        color: '#5fffc8', glow: 10, sprite: 'spark', blend: 'lighter'
      });
      this.vfx?.emitRing?.(checkpoint.x + checkpoint.width / 2, checkpoint.y + checkpoint.height / 2, '#5fffc8', 80);
      this.vfx?.triggerFlash?.('#5fffc8', 0.07, 0.3);
      this.showToast(`Checkpoint ${index + 1} activated`, 'Collected objectives and score are now protected on restart.', 'success');
    }
  }

  checkPortal() {
    const allOrbs = this.level.orbs.every((orb) => orb.collected);
    const allRescues = this.level.prisoners.every((prisoner) => prisoner.rescued);
    const active = allOrbs && allRescues;
    this.level.portal.active = active;

    if (active && !this.portalAnnounced) {
      this.portalAnnounced = true;
      this.audio.playEffect('portal', 0.8);
      this.showToast('Portal activated', 'Reach the portal to complete the level.', 'success');
      this.createParticles(this.level.portal.x + 40, this.level.portal.y + 50, 58, {
        speed: 280, life: 1, size: 7, endSize: 1,
        color: '#45dfff', glow: 12, sprite: 'glow-cyan', blend: 'lighter'
      });
      this.vfx?.emitRing?.(this.level.portal.x + 40, this.level.portal.y + 50, '#45dfff', 100);
      this.vfx?.triggerPortal?.();
    }

    if (active && intersects(this.player, this.level.portal)) this.completeLevel();
  }

  completeLevel() {
    if (!this.state.is(GAME_STATES.PLAYING)) return;
    const healthBonus = this.player.health * SCORE_VALUES.LEVEL_HEALTH_BONUS;
    const timeBonus = Math.max(0, Math.floor((this.level.targetTime - this.levelTime) * 10));
    const completionBonus = healthBonus + timeBonus;
    this.player.score += completionBonus;
    const levelScore = this.player.score - this.levelStartScore;
    const beatTargetTime = this.levelTime <= this.level.targetTime;
    const flawless = this.damageTakenThisLevel === 0;
    const stars = 1 + (beatTargetTime ? 1 : 0) + (flawless ? 1 : 0);
    this.lastLevelStars = stars;
    this.runStars += stars;
    this.store.recordLevelResult(this.currentLevel, levelScore, this.levelTime, stars);
    this.progress = this.store.getProgress();

    const unlockedLevel = Math.min(LEVELS.length, Math.max(this.progress.unlockedLevel, this.currentLevel + 1));
    this.progress = this.store.updateProgress({ unlockedLevel });
    if (flawless) this.unlockAchievement(ACHIEVEMENTS.UNTOUCHABLE);
    if (beatTargetTime) this.unlockAchievement(ACHIEVEMENTS.SPEED_RUNNER);

    this.state.transition(GAME_STATES.LEVEL_TRANSITION);
    this.transitionTimer = 0;
    this.transitionAlpha = 0;
    this.transitionLabel = `LEVEL ${this.currentLevel} COMPLETE  •  ${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}  •  +${completionBonus}`;
    this.pendingNextLevel = this.currentLevel >= LEVELS.length ? 'win' : this.currentLevel + 1;
    this.audio.playEffect('portal', 1);
    this.vfx?.triggerPortal?.();
    this.vfx?.emitRing?.(this.level.portal.x + 40, this.level.portal.y + 50, '#55ddff', 132);
    this.createParticles(this.level.portal.x + 40, this.level.portal.y + 50, 90, {
      speed: 390,
      life: 1.2,
      size: 8,
      color: '#55ddff',
      glow: 14
    });
    this.buildLevelSelect();
  }

  updateTransition(dt) {
    this.transitionTimer += dt;
    this.updateParticles(dt);
    const t = this.transitionTimer;
    if (t < 0.38) this.transitionAlpha = t / 0.38;
    else if (t < 1.05) this.transitionAlpha = 1;
    else this.transitionAlpha = clamp(1 - (t - 1.05) / 0.4, 0, 1);

    if (t < this.transitionDuration) return;
    const next = this.pendingNextLevel;
    this.transitionAlpha = 0;
    this.transitionLabel = '';
    this.pendingNextLevel = null;

    if (next === 'win') {
      this.finishRun();
      return;
    }

    const score = this.player.score;
    this.levelStartScore = score;
    this.loadLevel(Number(next), { score, levelStartScore: score });
    this.state.transition(GAME_STATES.PLAYING);
  }

  finishRun() {
    this.unlockAchievement(ACHIEVEMENTS.STAR_NINJA);
    this.state.transition(GAME_STATES.WIN);
    this.audio.pauseMusic();
    this.audio.playEffect('win', 1);
    if (this.ui.winSummary) {
      this.ui.winSummary.innerHTML = `
        <strong>Final score: ${Math.floor(this.player.score)}</strong><br />
        Total time: ${formatTime(this.runTime)} • Deaths: ${this.runDeaths}<br />
        Stars this run: ${this.runStars}/${(LEVELS.length - this.runStartLevel + 1) * 3}<br />
        The queen and every prisoner have been rescued.
      `;
    }
  }

  takeDamage(amount, options = {}) {
    const player = this.player;
    if (options.fatal) {
      player.health = 0;
      this.vfx?.triggerDamage?.();
      this.gameOver('Lost in the void');
      return;
    }
    if (player.invulnerableTime > 0) return;

    if (player.shieldCharges > 0) {
      player.shieldCharges -= 1;
      player.shieldTime = 0;
      player.invulnerableTime = 0.38;
      this.audio.playEffect('hit', 0.55);
      this.createParticles(player.x + player.width / 2, player.y + player.height / 2, 34, {
        speed: 310, life: 0.65, size: 6, endSize: 1,
        color: '#55d9ff', glow: 12, sprite: 'shieldHex', blend: 'lighter'
      });
      this.vfx?.emitRing?.(player.x + player.width / 2, player.y + player.height / 2, '#55d9ff', 76);
      this.vfx?.triggerFlash?.('#55d9ff', 0.08, 0.38);
      this.showToast('Shield absorbed the hit', 'Health was not reduced.', 'power');
      if (!this.settings.reducedMotion) this.camera.shake = 5;
      return;
    }

    player.health -= amount;
    this.damageTakenThisLevel += amount;
    player.invulnerableTime = PLAYER_DEFAULTS.hitInvulnerability;
    const sourceX = Number(options.sourceX ?? player.x - 1);
    const knockDirection = player.x + player.width / 2 < sourceX ? -1 : 1;
    player.velX = knockDirection * PLAYER_DEFAULTS.knockbackX;
    player.velY = -PLAYER_DEFAULTS.knockbackY;
    this.audio.playEffect('hit', 0.9);
    this.createParticles(player.x + player.width / 2, player.y + player.height / 2, 25, {
      speed: 290, life: 0.62, size: 6, endSize: 1,
      color: '#ff496f', glow: 9, sprite: 'impact', blend: 'lighter'
    });
    this.vfx?.emitRing?.(player.x + player.width / 2, player.y + player.height / 2, '#ff496f', 66);
    this.vfx?.triggerDamage?.();
    if (!this.settings.reducedMotion) this.camera.shake = 8;

    if (player.health <= 0) {
      player.health = 0;
      this.gameOver('Mission failed');
    }
  }

  gameOver(title) {
    if (this.state.is(GAME_STATES.GAME_OVER)) return;
    this.runDeaths += 1;
    this.progress = this.store.updateProgress({ totalDeaths: this.progress.totalDeaths + 1 });
    this.input.clear();
    this.state.transition(GAME_STATES.GAME_OVER);
    this.audio.pauseMusic();
    this.audio.playEffect('death', 1);
    if (this.ui.gameOverTitle) this.ui.gameOverTitle.textContent = title.toUpperCase();
    if (this.ui.gameOverSummary) {
      this.ui.gameOverSummary.innerHTML = `Score: <strong>${Math.floor(this.player.score)}</strong> • Time: <strong>${formatTime(this.levelTime)}</strong><br />${this.checkpointSnapshot ? 'Your latest checkpoint is ready.' : 'Restarting returns to the beginning of this level.'}`;
    }
    this.ui.restartButton.textContent = this.checkpointSnapshot ? 'RESTART FROM CHECKPOINT' : 'RESTART LEVEL';
  }

  awardScore(basePoints) {
    const multiplier = this.player.scoreBoostTime > 0 ? 2 : 1;
    this.player.score += basePoints * multiplier;
    return basePoints * multiplier;
  }

  unlockAchievement(achievement) {
    if (!achievement || !this.store.unlockAchievement(achievement.id)) return;
    this.progress = this.store.getProgress();
    this.showToast(`Achievement: ${achievement.title}`, achievement.description, 'achievement');
    this.updateProgressSummary();
  }

  updateParticles(dt) {
    this.vfx?.update?.(dt);
  }

  createParticles(x, y, count, options = {}) {
    const reducedScale = this.settings?.reducedMotion ? 0.32 : 1;
    const performanceScale = this.performance?.particleScale ?? 0.72;
    const density = reducedScale * performanceScale;
    this.vfx?.emitBurst?.(x, y, count, options, density);
  }

  updateCamera(dt) {
    const player = this.player;
    this.camera.previousX = this.camera.x;
    this.camera.previousY = this.camera.y;
    const velocityLook = clamp(player.velX * 0.28, -150, 150);
    const facingLook = (player.facing === 'right' ? 1 : -1) * 38;
    const targetX = clamp(
      player.x + player.width / 2 - VIEWPORT.width * 0.47 + velocityLook + facingLook,
      0,
      Math.max(0, this.level.levelWidth - VIEWPORT.width)
    );
    const verticalLook = clamp(player.velY * 0.06, -36, 62);
    const targetY = clamp(
      player.y + player.height / 2 - VIEWPORT.height * 0.54 + verticalLook,
      0,
      Math.max(0, this.level.levelHeight - VIEWPORT.height)
    );
    const smoothingX = 1 - Math.exp(-8.6 * dt);
    const smoothingY = 1 - Math.exp(-6.8 * dt);
    this.camera.x += (targetX - this.camera.x) * smoothingX;
    this.camera.y += (targetY - this.camera.y) * smoothingY;
    this.camera.shake = Math.max(0, this.camera.shake - dt * 22);
    this.camera.shakeSeed = Number(this.camera.shakeSeed ?? 0) + dt * 53;
  }

  showToast(title, message, type = 'info') {
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    const heading = document.createElement('strong');
    const body = document.createElement('span');
    heading.textContent = title;
    body.textContent = message;
    toast.append(heading, body);
    this.ui.toastContainer.append(toast);
    requestAnimationFrame(() => toast.classList.add('visible'));
    window.setTimeout(() => {
      toast.classList.remove('visible');
      window.setTimeout(() => toast.remove(), 280);
    }, this.settings.reducedMotion ? 2600 : 3800);
  }
}

let engineInstance = null;

export async function initializeGame() {
  if (engineInstance) return engineInstance;
  const canvas = /** @type {HTMLCanvasElement} */ (requireElement('gameCanvas'));
  engineInstance = new GameEngine(canvas);
  // Exposed for manual QA and debugging without coupling gameplay to globals.
  (/** @type {any} */ (window)).__ASTRONEKO__ = engineInstance;
  await engineInstance.initialize();
  return engineInstance;
}
