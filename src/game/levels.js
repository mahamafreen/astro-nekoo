// @ts-check

import { POWERUP_TYPES } from './constants.js';
import { deepClone } from './utils.js';

/**
 * The five original level blueprints are kept verbatim. Enhancements are added
 * in separate fields so the original platforms, enemies, collectibles,
 * prisoners, spikes, portals, and level dimensions remain auditable.
 */
export const ORIGINAL_LEVEL_BLUEPRINTS = Object.freeze([
  {
    platforms: [[0, 600, 300, 100], [400, 550, 200, 20], [700, 500, 200, 20], [1000, 450, 200, 20], [1300, 600, 300, 100], [1700, 500, 200, 20], [2100, 600, 400, 100]],
    enemies: [[450, 500, 50, 50, 'stationary', 450], [1050, 400, 50, 50, 'moving', 1050, 100, 2]],
    orbs: [[500, 520], [800, 470], [1100, 420]],
    spikes: [],
    prisoners: [[2200, 550]],
    portalX: 2300,
    portalY: 450,
    levelWidth: 2500,
    canKillEnemies: false
  },
  {
    platforms: [[0, 600, 300, 100], [350, 550, 150, 20], [550, 500, 150, 20], [750, 450, 150, 20], [950, 400, 150, 20], [1200, 500, 200, 20], [1500, 450, 150, 20], [1700, 400, 150, 20], [1900, 350, 150, 20], [2200, 600, 400, 100]],
    enemies: [[400, 500, 50, 50, 'stationary', 400], [800, 400, 50, 50, 'moving', 800, 100, 2], [1300, 450, 50, 50, 'stationary', 1300], [1950, 300, 50, 50, 'moving', 1950, 100, 3]],
    orbs: [[425, 520], [625, 470], [825, 420], [1025, 370], [1300, 470]],
    spikes: [[600, 530, 30, 20], [900, 380, 30, 20], [1600, 430, 30, 20], [1800, 380, 30, 20]],
    prisoners: [[1300, 450], [2300, 550]],
    portalX: 2400,
    portalY: 450,
    levelWidth: 2800,
    canKillEnemies: true
  },
  {
    platforms: [[0, 600, 300, 100], [350, 550, 100, 20], [500, 500, 100, 20], [650, 450, 100, 20], [800, 400, 100, 20], [950, 350, 100, 20], [1100, 400, 100, 20], [1250, 450, 100, 20], [1400, 500, 100, 20], [1550, 550, 100, 20], [1700, 500, 100, 20], [1850, 450, 100, 20], [2000, 400, 100, 20], [2150, 350, 100, 20], [2300, 600, 400, 100]],
    enemies: [[400, 500, 50, 50, 'stationary', 400], [700, 400, 50, 50, 'moving', 700, 100, 2], [1000, 300, 50, 50, 'stationary', 1000], [1300, 400, 50, 50, 'moving', 1300, 100, 3], [1600, 500, 50, 50, 'stationary', 1600], [1900, 350, 50, 50, 'moving', 1900, 100, 4]],
    orbs: [[400, 520], [550, 470], [700, 420], [850, 370], [1000, 320], [1150, 370], [1300, 420]],
    spikes: [[600, 530, 30, 20], [900, 380, 30, 20], [1200, 330, 30, 20], [1500, 480, 30, 20], [1750, 430, 30, 20], [2050, 330, 30, 20]],
    prisoners: [[850, 350], [1450, 450], [2400, 550]],
    portalX: 2500,
    portalY: 450,
    levelWidth: 3000,
    canKillEnemies: true
  },
  {
    platforms: [[0, 600, 300, 100], [350, 550, 100, 20], [500, 500, 100, 20], [650, 450, 100, 20], [800, 400, 100, 20], [950, 350, 100, 20], [1100, 300, 100, 20], [1250, 350, 100, 20], [1400, 400, 100, 20], [1550, 450, 100, 20], [1700, 500, 100, 20], [1850, 550, 100, 20], [2000, 500, 100, 20], [2150, 450, 100, 20], [2300, 400, 100, 20], [2450, 350, 100, 20], [2600, 600, 400, 100]],
    enemies: [[400, 500, 50, 50, 'stationary', 400], [700, 400, 50, 50, 'moving', 700, 100, 2], [1000, 300, 50, 50, 'stationary', 1000], [1300, 300, 50, 50, 'moving', 1300, 100, 3], [1600, 400, 50, 50, 'stationary', 1600], [1900, 400, 50, 50, 'moving', 1900, 100, 4], [2200, 350, 50, 50, 'stationary', 2200], [2500, 300, 50, 50, 'moving', 2500, 100, 5]],
    orbs: [[400, 520], [550, 470], [700, 420], [850, 370], [1000, 320], [1200, 270], [1300, 320], [1450, 370], [1600, 420]],
    spikes: [[600, 530, 30, 20], [900, 380, 30, 20], [1200, 280, 30, 20], [1500, 380, 30, 20], [1800, 480, 30, 20], [2100, 330, 30, 20], [2400, 280, 30, 20]],
    prisoners: [[400, 500], [1150, 250], [1650, 400], [2150, 400]],
    portalX: 2800,
    portalY: 450,
    levelWidth: 3200,
    canKillEnemies: true
  },
  {
    platforms: [[0, 600, 300, 100], [350, 550, 100, 20], [500, 500, 100, 20], [650, 450, 100, 20], [800, 400, 100, 20], [950, 350, 100, 20], [1100, 300, 100, 20], [1250, 250, 100, 20], [1400, 200, 100, 20], [1550, 250, 100, 20], [1700, 300, 100, 20], [1850, 350, 100, 20], [2000, 400, 100, 20], [2150, 450, 100, 20], [2300, 500, 100, 20], [2450, 550, 100, 20], [2600, 500, 100, 20], [2750, 450, 100, 20], [2900, 400, 100, 20], [3050, 350, 100, 20], [3200, 600, 400, 100]],
    enemies: [[400, 500, 50, 50, 'stationary', 400], [700, 400, 50, 50, 'moving', 700, 100, 2], [1000, 300, 50, 50, 'stationary', 1000], [1300, 200, 50, 50, 'moving', 1300, 100, 3], [1600, 200, 50, 50, 'stationary', 1600], [1900, 350, 50, 50, 'moving', 1900, 100, 4], [2200, 400, 50, 50, 'stationary', 2200], [2500, 450, 50, 50, 'moving', 2500, 100, 5], [2800, 350, 50, 50, 'stationary', 2800], [3100, 300, 50, 50, 'moving', 3100, 100, 6]],
    orbs: [[400, 520], [550, 470], [700, 420], [850, 370], [1000, 320], [1150, 270], [1300, 220], [1450, 170], [1600, 220], [1800, 320], [2050, 370]],
    spikes: [[600, 530, 30, 20], [900, 380, 30, 20], [1200, 280, 30, 20], [1500, 180, 30, 20], [1800, 330, 30, 20], [2100, 380, 30, 20], [2400, 430, 30, 20], [2700, 330, 30, 20], [3000, 280, 30, 20]],
    prisoners: [[850, 350], [1450, 150], [2050, 350], [2800, 400], [3300, 550, 'queen']],
    portalX: 3400,
    portalY: 450,
    levelWidth: 3600,
    canKillEnemies: true
  }
]);

const ENHANCEMENTS = Object.freeze([
  {
    name: 'First Orbit',
    subtitle: 'Learn the way of the star ninja',
    targetTime: 58,
    accent: '#7c5cff',
    secondary: '#45dfff',
    theme: 'trainingDeck',
    zones: [
      [0, 820, 'AIRLOCK 07', 'Movement calibration'],
      [820, 1700, 'TRANSIT SPINE', 'Dash and traversal training'],
      [1700, 2500, 'RESCUE DOCK', 'Free the captive and open the portal']
    ],
    checkpoints: [[1360, 520]],
    powerups: [[1755, 450, POWERUP_TYPES.SHIELD], [750, 450, POWERUP_TYPES.FIRST_AID], [1850, 450, POWERUP_TYPES.FIRST_AID]],
    bouncePads: [[1450, 580, 56, 20, 880]],
    movingPlatforms: [],
    crumblePlatforms: [],
    lasers: [],
    switches: [],
    breakables: [[720, 450, 'score'], [1810, 450, 'health']],
    props: [
      ['airlock', 26, 380, 146, 208, 'back', 'The starting airlock establishes the training-deck setting.'],
      ['holoArrow', 292, 485, 112, 68, 'back', 'Points toward the first jump route.'],
      ['terminal', 214, 522, 62, 78, 'back', 'A safe starting console introduces the training deck before the first jump.'],
      ['vent', 618, 508, 84, 62, 'back', 'A steam vent visually marks the gap before the first dash crate.', { emitter: 'steam' }],
      ['starMap', 1220, 395, 86, 86, 'back', 'A navigation display announces the transition into the transit spine.'],
      ['cargoPod', 1930, 482, 108, 72, 'back', 'Cargo identifies the rescue dock as a working bay.'],
      ['controlPanel', 2108, 522, 72, 70, 'back', 'Rescue controls visually connect to the captive chamber.']
    ],
    hints: [
      [130, 505, 'MOVE  A / D  or  ← / →'],
      [455, 445, 'JUMP  W / ↑   •   AIR JUMP AVAILABLE'],
      [770, 405, 'DASH  SPACE / SHIFT']
    ]
  },
  {
    name: 'Meteor Run',
    subtitle: 'Master movement and timing',
    targetTime: 74,
    accent: '#00d4ff',
    secondary: '#ff8b4a',
    theme: 'cargoRun',
    zones: [
      [0, 900, 'CARGO LIFT', 'Navigate the loading decks'],
      [900, 1850, 'METEOR CONVEYOR', 'Time moving machinery and patrols'],
      [1850, 2800, 'EVACUATION DOCK', 'Clear the final security lane']
    ],
    checkpoints: [[1230, 430]],
    powerups: [[1555, 395, POWERUP_TYPES.SPEED], [600, 450, POWERUP_TYPES.FIRST_AID], [1950, 300, POWERUP_TYPES.FIRST_AID]],
    bouncePads: [[2260, 580, 56, 20, 900]],
    movingPlatforms: [[1090, 455, 110, 18, 'y', 70, 0.85, 0.2]],
    crumblePlatforms: [],
    lasers: [],
    switches: [],
    breakables: [[1260, 450, 'score'], [1750, 350, 'speed']],
    props: [
      ['cargoPod', 355, 0, 104, 74, 'back', 'Cargo pods explain the narrow loading platforms.', { snap: true }],
      ['beacon', 690, 0, 56, 86, 'back', 'A route beacon highlights the first spike sequence.', { snap: true }],
      ['pipeNode', 965, 0, 84, 84, 'back', 'Mechanical junction supports the moving-platform section.', { snap: true }],
      ['cargoPod', 1495, 0, 118, 78, 'back', 'Freight creates a readable landmark around the speed core.', { snap: true }],
      ['debris', 1890, 0, 96, 70, 'back', 'Meteor damage explains broken cargo near the upper route.', { snap: true }],
      ['airlock', 2250, 352, 160, 238, 'back', 'The evacuation airlock frames the level exit sector.']
    ],
    bonusEnemies: [
      { x: 1745, y: 350, width: 50, height: 50, type: 'chaser', startX: 1745, moveRange: 75, moveSpeed: 95, detectionRange: 380 }
    ],
    hints: [[1510, 350, 'VELOCITY CORE: speed boost']]
  },
  {
    name: 'Nebula Foundry',
    subtitle: 'Restore the foundry and disable its security gate',
    targetTime: 88,
    accent: '#ff5ec4',
    secondary: '#45e6ff',
    theme: 'foundry',
    zones: [
      [0, 980, 'MATERIAL INTAKE', 'Climb through the ore-handling line'],
      [980, 2050, 'REACTOR FOUNDRY', 'Avoid hunters and unstable machinery'],
      [2050, 3000, 'SECURITY GATE', 'Use the terminal or time the energy beam']
    ],
    checkpoints: [[1270, 385], [2315, 520]],
    powerups: [[1725, 445, POWERUP_TYPES.HEALTH], [530, 450, POWERUP_TYPES.FIRST_AID], [2030, 350, POWERUP_TYPES.FIRST_AID]],
    bouncePads: [],
    movingPlatforms: [[2185, 455, 105, 18, 'y', 92, 0.88, 0.65]],
    crumblePlatforms: [],
    lasers: [[2225, 345, 16, 255, 3.4, 0.9, 0.8]],
    switches: [[2050, 350, ['laser-0']]],
    breakables: [[1110, 350, 'score'], [1865, 400, 'health']],
    props: [
      ['steamPipe', 335, 0, 118, 104, 'back', 'Steam lines establish the industrial intake area.', { snap: true, emitter: 'steam' }],
      ['reactor', 1395, 0, 118, 130, 'back', 'The foundry reactor anchors the central arena.', { snap: true, emitter: 'sparks' }],
      ['pipeNode', 1610, 0, 92, 92, 'back', 'Power conduits visually feed the reactor and gate.', { snap: true }],
      ['brokenConsole', 1840, 0, 98, 86, 'back', 'A damaged console supports the hazardous foundry story.', { snap: true, emitter: 'sparks' }],
      ['forcefieldNode', 2150, 0, 74, 96, 'back', 'A field regulator identifies the laser-gate system.', { snap: true }],
      ['controlPanel', 2350, 0, 94, 80, 'back', 'Security controls protect the final rescue platform.', { snap: true }]
    ],
    bonusEnemies: [
      { x: 1540, y: 275, width: 48, height: 48, type: 'flyer', startX: 1540, startY: 275, moveRange: 110, amplitude: 42, moveSpeed: 1.1 },
      { x: 2360, y: 550, width: 50, height: 50, type: 'turret', startX: 2360, shootInterval: 2.5, detectionRange: 580 }
    ],
    hints: [
      [1985, 290, 'SECURITY TERMINAL disables the gate'],
      [2160, 275, 'ENERGY GATE: cross while beam is offline']
    ]
  },
  {
    name: 'Void Citadel',
    subtitle: 'Break through the detention grid',
    targetTime: 104,
    accent: '#ff7a45',
    secondary: '#9f6cff',
    theme: 'citadel',
    zones: [
      [0, 1050, 'OUTER WALL', 'Scale the citadel approach'],
      [1050, 2150, 'DETENTION GRID', 'Disable barriers and free captives'],
      [2150, 3200, 'SENTRY SPIRE', 'Survive automated defenses']
    ],
    checkpoints: [[1115, 235], [2015, 435]],
    powerups: [[2050, 445, POWERUP_TYPES.SHIELD], [680, 400, POWERUP_TYPES.FIRST_AID], [2330, 350, POWERUP_TYPES.FIRST_AID]],
    bouncePads: [],
    movingPlatforms: [[1180, 385, 90, 18, 'y', 85, 1.0, 0.4]],
    crumblePlatforms: [[1795, 510, 70, 18, 0.7, 2.8]],
    lasers: [[1215, 275, 16, 325, 3.2, 0.9, 0.25], [2475, 340, 16, 260, 3.8, 1.0, 1.5]],
    switches: [[1110, 250, ['laser-0']], [2290, 350, ['laser-1']]],
    breakables: [[1450, 350, 'score'], [2250, 350, 'shield']],
    props: [
      ['sensorCamera', 520, 0, 76, 62, 'back', 'Security cameras establish active surveillance.', { snap: true }],
      ['royalBanner', 935, 0, 68, 112, 'back', 'Citadel insignia marks the outer wall.', { snap: true }],
      ['forcefieldNode', 1190, 0, 72, 92, 'back', 'Barrier hardware explains the first laser gate.', { snap: true }],
      ['prisonCell', 1550, 0, 108, 108, 'back', 'Detention architecture gives the rescue route context.', { snap: true }],
      ['brokenConsole', 1760, 0, 100, 88, 'back', 'Broken equipment foreshadows the crumbling platform.', { snap: true, emitter: 'sparks' }],
      ['sensorCamera', 2300, 0, 78, 62, 'back', 'A second camera marks the sentry-spire approach.', { snap: true }],
      ['antenna', 2635, 0, 62, 96, 'back', 'Communications hardware frames the turret sector.', { snap: true }]
    ],
    bonusEnemies: [
      { x: 1440, y: 255, width: 48, height: 48, type: 'flyer', startX: 1440, startY: 255, moveRange: 100, amplitude: 38, moveSpeed: 1.2 },
      { x: 2045, y: 450, width: 50, height: 50, type: 'chaser', startX: 2045, moveRange: 80, moveSpeed: 108, detectionRange: 400 },
      { x: 2660, y: 550, width: 50, height: 50, type: 'turret', startX: 2660, shootInterval: 2.2, detectionRange: 620 }
    ],
    hints: [
      [1015, 190, 'TERMINAL permanently disables the gate'],
      [1740, 445, 'UNSTABLE PLATFORM: keep moving']
    ]
  },
  {
    name: 'Queen of the Stars',
    subtitle: 'Enter the royal core and rescue the queen',
    targetTime: 124,
    accent: '#ffd447',
    secondary: '#ff67ef',
    theme: 'royalCore',
    zones: [
      [0, 1450, 'ASCENSION STAIR', 'Climb toward the royal core'],
      [1450, 2750, 'THRONE CONDUIT', 'Break the blockade and restore power'],
      [2750, 3600, "QUEEN'S VAULT", 'Defeat the final guard and rescue the queen']
    ],
    checkpoints: [[1430, 125], [2620, 430]],
    powerups: [[1450, 135, POWERUP_TYPES.SCORE], [2550, 495, POWERUP_TYPES.HEALTH], [3060, 300, POWERUP_TYPES.SHIELD], [830, 350, POWERUP_TYPES.FIRST_AID], [2030, 350, POWERUP_TYPES.FIRST_AID]],
    bouncePads: [[3240, 580, 58, 20, 940]],
    movingPlatforms: [[1500, 305, 105, 18, 'x', 65, 0.95, 0.5]],
    crumblePlatforms: [[2550, 510, 75, 18, 0.65, 2.6]],
    lasers: [[1510, 175, 16, 425, 3.1, 0.95, 0.4], [3000, 295, 16, 305, 3.55, 1.05, 1.35]],
    switches: [[1410, 150, ['laser-0']], [2910, 350, ['laser-1']]],
    breakables: [[1810, 300, 'score'], [2450, 500, 'health'], [3060, 300, 'shield']],
    props: [
      ['royalBanner', 390, 0, 72, 118, 'back', 'Royal banners establish the ascension route.', { snap: true }],
      ['starMap', 925, 0, 96, 96, 'back', 'A star map gives the upper stair a ceremonial landmark.', { snap: true }],
      ['royalPlinth', 1375, 0, 102, 116, 'back', 'The score core sits on a royal energy plinth.', { snap: true, emitter: 'sparks' }],
      ['cableBundle', 1710, 0, 118, 62, 'back', 'Conduits connect the royal power network.', { snap: true }],
      ['reactor', 2250, 0, 116, 128, 'back', 'The throne conduit reactor anchors the middle arena.', { snap: true, emitter: 'sparks' }],
      ['royalBanner', 2755, 0, 70, 116, 'back', 'Vault banners announce the final section.', { snap: true }],
      ['rescueBeacon', 3260, 0, 74, 100, 'back', 'The queen rescue beacon marks the final objective.', { snap: true }],
      ['antenna', 3420, 0, 64, 104, 'back', 'The final communications mast frames the portal. ', { snap: true }]
    ],
    bonusEnemies: [
      { x: 1790, y: 245, width: 48, height: 48, type: 'flyer', startX: 1790, startY: 245, moveRange: 120, amplitude: 50, moveSpeed: 1.35 },
      { x: 2745, y: 400, width: 50, height: 50, type: 'chaser', startX: 2745, moveRange: 85, moveSpeed: 118, detectionRange: 430 },
      { x: 3290, y: 550, width: 50, height: 50, type: 'turret', startX: 3290, shootInterval: 2.0, detectionRange: 660 }
    ],
    hints: [
      [1320, 92, 'ROYAL TERMINAL: disable the first blockade'],
      [3220, 500, 'RESCUE THE QUEEN, THEN ENTER THE PORTAL']
    ]
  }
]);

function makeRect(tuple, idPrefix, index, defaultHeight = 20) {
  const [x, y, width, height = defaultHeight] = tuple;
  return { id: `${idPrefix}-${index}`, x, y, width, height };
}

function makeEnemy(enemy, index, original = false) {
  const base = {
    width: 50,
    height: 50,
    type: 'stationary',
    moveRange: 0,
    moveSpeed: 0,
    direction: 1,
    dead: false,
    original,
    shootTimer: 0,
    shootState: 'idle',
    chargeTimer: 0,
    alert: 0,
    supportPlatformId: null,
    patrolMin: null,
    patrolMax: null
  };

  if (Array.isArray(enemy)) {
    const [x, y, width, height, type, startX, moveRange = 0, moveSpeed = 0] = enemy;
    return {
      ...base,
      id: `enemy-original-${index}`,
      x,
      y,
      previousX: x,
      previousY: y,
      width,
      height,
      type,
      startX: startX ?? x,
      startY: y,
      moveRange,
      moveSpeed,
      direction: moveSpeed < 0 ? -1 : 1,
      original: true
    };
  }

  return {
    ...base,
    id: `enemy-bonus-${index}`,
    startX: enemy.x,
    startY: enemy.y,
    ...enemy,
    previousX: enemy.x,
    previousY: enemy.y
  };
}

function makeProp(tuple, index) {
  const [type, x, y, width, height, layer = 'back', purpose = '', options = {}] = tuple;
  return {
    id: `prop-manual-${index}`,
    type,
    x,
    y,
    width,
    height,
    layer,
    purpose,
    opacity: 1,
    snap: false,
    emitter: null,
    emitterTimer: 0,
    flipX: false,
    ...options
  };
}

function makeZone(tuple, index) {
  const [startX, endX, title, subtitle] = tuple;
  return { id: `zone-${index}`, startX, endX, title, subtitle };
}

function makeSwitch(tuple, index) {
  const [x, y, controls] = tuple;
  return {
    id: `switch-${index}`,
    x,
    y,
    width: 44,
    height: 58,
    controls: [...controls],
    active: false,
    pulse: 0
  };
}

function makeBreakable(tuple, index) {
  const [x, y, loot = 'score'] = tuple;
  return {
    id: `breakable-${index}`,
    x,
    y,
    width: 52,
    height: 52,
    loot,
    broken: false,
    hitFlash: 0
  };
}

function automaticEnvironment(level) {
  const props = [];
  let next = 0;
  const add = (type, x, y, width, height, layer, purpose, options = {}) => {
    props.push({
      id: `prop-auto-${next++}`,
      type, x, y, width, height, layer, purpose,
      opacity: 1,
      emitter: null,
      emitterTimer: 0,
      flipX: false,
      ...options
    });
  };

  // Elevated platforms receive structural supports instead of floating in
  // empty space. Supports are decorative and never alter collision geometry.
  level.platforms.forEach((platform, index) => {
    if (index === 0 || platform.y >= 575) return;
    if (index % 2 !== 0 && platform.width < 150) return;
    const height = Math.max(52, 600 - (platform.y + platform.height));
    add(
      'supportPillar',
      platform.x + platform.width / 2 - 25,
      platform.y + platform.height,
      50,
      height,
      'back',
      'Structural support visually connects an elevated platform to the ship deck.'
    );
  });

  // Group nearby spikes and place one readable warning marker before each run.
  const spikes = [...level.spikes].sort((a, b) => a.x - b.x);
  const groups = [];
  for (const spike of spikes) {
    const group = groups.at(-1);
    if (!group || spike.x - group.at(-1).x > 180) groups.push([spike]);
    else group.push(spike);
  }
  groups.forEach((group) => {
    const first = group[0];
    add('warning', first.x - 58, first.y - 64, 48, 48, 'front', 'Warns the player before a spike sequence.', {
      anchorCollection: 'spikes',
      anchorId: first.id,
      offsetX: -58,
      offsetY: -64
    });
  });

  level.checkpoints.forEach((checkpoint) => {
    add('terminal', checkpoint.x - 52, checkpoint.y + 4, 52, 72, 'back', 'Checkpoint terminal communicates saved mission progress.', {
      anchorCollection: 'checkpoints',
      anchorId: checkpoint.id,
      offsetX: -52,
      offsetY: 6
    });
  });

  level.prisoners.forEach((prisoner) => {
    add(
      prisoner.type === 'queen' ? 'royalPlinth' : 'prisonCell',
      prisoner.x - 30,
      prisoner.y - 44,
      prisoner.type === 'queen' ? 108 : 104,
      prisoner.type === 'queen' ? 112 : 104,
      'back',
      prisoner.type === 'queen'
        ? 'Royal plinth visually identifies the queen as the final rescue objective.'
        : 'A detention cell gives each rescue objective an environmental reason to exist.',
      {
        anchorCollection: 'prisoners',
        anchorId: prisoner.id,
        offsetX: -29,
        offsetY: -43,
        opacity: prisoner.type === 'queen' ? 0.94 : 0.72
      }
    );
  });

  add('portalFrame', level.portal.x - 28, level.portal.y - 18, 136, 136, 'back', 'Mechanical portal housing connects the exit to the starship environment.', {
    anchorCollection: 'portal',
    anchorId: level.portal.id,
    offsetX: -28,
    offsetY: -18
  });

  level.lasers.forEach((laser) => {
    add('laserEmitter', laser.x - 32, laser.y - 34, 80, 80, 'front', 'Emitter hardware explains the origin of the energy gate.', {
      anchorCollection: 'lasers', anchorId: laser.id, offsetX: -32, offsetY: -34
    });
    add('laserEmitter', laser.x - 32, laser.y + laser.height - 46, 80, 80, 'front', 'Receiver hardware completes the energy-gate assembly.', {
      anchorCollection: 'lasers', anchorId: laser.id, offsetX: -32, offsetY: laser.height - 46, flipY: true
    });
  });

  level.enemies.filter((enemy) => enemy.type === 'turret').forEach((enemy) => {
    add('turretBase', enemy.x - 18, enemy.y - 18, 88, 88, 'back', 'A mounted base makes the turret placement physically believable.', {
      anchorCollection: 'enemies', anchorId: enemy.id, offsetX: -18, offsetY: -18
    });
  });

  // Wide deck sections receive sparse lighting so the environment feels built,
  // but the gameplay silhouettes remain easy to read.
  level.platforms.forEach((platform, index) => {
    if (platform.width < 280 || index === 0) return;
    add('lamp', platform.x + 48, platform.y - 88, 54, 82, 'back', 'Deck lighting marks safe, walkable floor.', { opacity: 0.72 });
  });

  return props;
}

function buildLevel(original, extras, index) {
  const originalEnemies = original.enemies.map((enemy, enemyIndex) => makeEnemy(enemy, enemyIndex, true));
  const bonusEnemies = (extras.bonusEnemies ?? []).map((enemy, enemyIndex) => makeEnemy(enemy, enemyIndex, false));

  const level = {
    id: index + 1,
    name: extras.name,
    subtitle: extras.subtitle,
    targetTime: extras.targetTime,
    accent: extras.accent,
    secondary: extras.secondary,
    theme: extras.theme,
    levelWidth: original.levelWidth,
    levelHeight: 700,
    canKillEnemies: original.canKillEnemies,
    originalCounts: {
      platforms: original.platforms.length,
      enemies: original.enemies.length,
      orbs: original.orbs.length,
      spikes: original.spikes.length,
      prisoners: original.prisoners.length
    },
    zones: extras.zones.map(makeZone),
    platforms: original.platforms.map((platform, platformIndex) => makeRect(platform, 'platform', platformIndex, 20)),
    enemies: [...originalEnemies, ...bonusEnemies],
    orbs: original.orbs.map(([x, y], orbIndex) => ({ id: `orb-${orbIndex}`, x, y, width: 32, height: 32, collected: false })),
    spikes: original.spikes.map((spike, spikeIndex) => makeRect(spike, 'spike', spikeIndex, 20)),
    prisoners: original.prisoners.map(([x, y, type = 'normal'], prisonerIndex) => ({
      id: `prisoner-${prisonerIndex}`,
      x,
      y,
      width: 48,
      height: 48,
      rescued: false,
      type
    })),
    portal: { id: 'portal', x: original.portalX, y: original.portalY, width: 80, height: 100, active: false },
    checkpoints: extras.checkpoints.map(([x, y], checkpointIndex) => ({ id: `checkpoint-${checkpointIndex}`, x, y, width: 36, height: 80, active: false })),
    powerups: extras.powerups.map(([x, y, type], powerupIndex) => ({ id: `powerup-${powerupIndex}`, x, y, width: 38, height: 38, type, collected: false })),
    bouncePads: extras.bouncePads.map(([x, y, width, height, power], padIndex) => ({ id: `bounce-${padIndex}`, x, y, width, height, power })),
    movingPlatforms: extras.movingPlatforms.map(([x, y, width, height, axis, range, speed, phase], platformIndex) => ({
      id: `moving-platform-${platformIndex}`,
      x, y, width, height,
      originX: x,
      originY: y,
      previousX: x,
      previousY: y,
      deltaX: 0,
      deltaY: 0,
      axis, range, speed, phase
    })),
    crumblePlatforms: extras.crumblePlatforms.map(([x, y, width, height, delay, resetDelay], platformIndex) => ({
      id: `crumble-platform-${platformIndex}`,
      x, y, width, height,
      originX: x,
      originY: y,
      previousX: x,
      previousY: y,
      deltaX: 0,
      deltaY: 0,
      state: 'stable',
      timer: 0,
      delay,
      resetDelay,
      fallSpeed: 0
    })),
    lasers: extras.lasers.map(([x, y, width, height, period, activeDuration, phase], laserIndex) => ({
      id: `laser-${laserIndex}`,
      x, y, width, height, period, activeDuration, phase,
      active: false,
      warning: false,
      disabled: false
    })),
    switches: extras.switches.map(makeSwitch),
    breakables: extras.breakables.map(makeBreakable),
    props: extras.props.map(makeProp),
    hints: extras.hints.map(([x, y, text], hintIndex) => ({ id: `hint-${hintIndex}`, x, y, text }))
  };

  level.props.push(...automaticEnvironment(level));
  return level;
}

export const LEVELS = Object.freeze(
  ORIGINAL_LEVEL_BLUEPRINTS.map((original, index) => buildLevel(original, ENHANCEMENTS[index], index))
);

/** Returns a fresh, mutable runtime copy of a level. */
export function createLevelRuntime(levelNumber) {
  const template = LEVELS[levelNumber - 1];
  if (!template) throw new RangeError(`Unknown level ${levelNumber}`);
  return deepClone(template);
}

export function getLevelSummary(levelNumber) {
  const level = LEVELS[levelNumber - 1];
  if (!level) return null;
  return {
    id: level.id,
    name: level.name,
    subtitle: level.subtitle,
    targetTime: level.targetTime,
    orbs: level.orbs.length,
    prisoners: level.prisoners.length,
    accent: level.accent
  };
}
