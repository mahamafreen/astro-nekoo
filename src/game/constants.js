// @ts-check

/** Logical canvas dimensions. CSS scales the canvas responsively. */
export const VIEWPORT = Object.freeze({ width: 1200, height: 700 });

/** Fixed simulation step used to keep physics consistent across refresh rates. */
export const FIXED_STEP = 1 / 60;
export const MAX_FRAME_TIME = 0.1;
export const MAX_STEPS_PER_FRAME = 5;
export const MENU_RENDER_INTERVAL = 1 / 30;

export const GAME_STATES = Object.freeze({
  LOADING: 'loading',
  START: 'start',
  LEVEL_SELECT: 'levelSelect',
  SETTINGS: 'settings',
  PLAYING: 'playing',
  PAUSED: 'paused',
  LEVEL_TRANSITION: 'levelTransition',
  GAME_OVER: 'gameOver',
  WIN: 'win'
});

export const PLAYER_DEFAULTS = Object.freeze({
  width: 64,
  height: 85,
  maxHealth: 3,
  assistMaxHealth: 5,
  moveSpeed: 250,
  accelerationGround: 2450,
  accelerationAir: 1700,
  frictionGround: 2600,
  frictionAir: 500,
  gravity: 1950,
  maxFallSpeed: 1050,
  jumpVelocity: 690,
  doubleJumpVelocity: 650,
  jumpCutMultiplier: 0.52,
  coyoteTime: 0.11,
  assistCoyoteTime: 0.18,
  jumpBufferTime: 0.13,
  wallSlideSpeed: 170,
  wallJumpVelocityX: 430,
  wallJumpVelocityY: 650,
  dashSpeed: 680,
  dashDuration: 0.17,
  dashCooldown: 1.15,
  hitInvulnerability: 1,
  knockbackX: 290,
  knockbackY: 430,
  shieldDuration: 18,
  speedBoostDuration: 10,
  scoreBoostDuration: 10
});

export const POWERUP_TYPES = Object.freeze({
  SHIELD: 'shield',
  SPEED: 'speed',
  HEALTH: 'health',
  SCORE: 'score',
  FIRST_AID: 'first_aid'
});

export const SCORE_VALUES = Object.freeze({
  ORB: 100,
  PRISONER: 500,
  QUEEN: 1000,
  STOMP: 100,
  DASH_KILL: 200,
  CHECKPOINT: 150,
  LEVEL_HEALTH_BONUS: 250,
  BREAKABLE: 150,
  SWITCH: 100
});

export const PARTICLE_LIMIT = 160;
export const PROJECTILE_LIMIT = 80;

export const STORAGE_KEY = 'astroneko-save-v2';
export const SAVE_VERSION = 3;

export const DEFAULT_SETTINGS = Object.freeze({
  volume: 0.35,
  muted: false,
  reducedMotion: false,
  highContrast: false,
  assistMode: false,
  touchControls: true,
  effectsQuality: 'auto'
});

export const DEFAULT_PROGRESS = Object.freeze({
  unlockedLevel: 1,
  highScores: {},
  bestTimes: {},
  bestStars: {},
  achievements: {},
  totalDeaths: 0,
  totalOrbs: 0,
  totalRescues: 0
});

export const ACHIEVEMENTS = Object.freeze({
  FIRST_ORB: {
    id: 'firstOrb',
    title: 'Starlight Found',
    description: 'Collect your first energy orb.'
  },
  FIRST_RESCUE: {
    id: 'firstRescue',
    title: 'No Neko Left Behind',
    description: 'Rescue your first prisoner.'
  },
  UNTOUCHABLE: {
    id: 'untouchable',
    title: 'Untouchable',
    description: 'Finish a level without taking damage.'
  },
  SPEED_RUNNER: {
    id: 'speedRunner',
    title: 'Warp Speed',
    description: 'Beat a level under its target time.'
  },
  STAR_NINJA: {
    id: 'starNinja',
    title: 'Star Ninja',
    description: 'Rescue the queen and complete the game.'
  }
});
