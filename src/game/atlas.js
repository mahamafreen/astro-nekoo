// @ts-check

export const ATLAS_CELL = 128;

function frame(index, columns = 8) {
  return Object.freeze({
    x: (index % columns) * ATLAS_CELL,
    y: Math.floor(index / columns) * ATLAS_CELL,
    width: ATLAS_CELL,
    height: ATLAS_CELL
  });
}

export const ENVIRONMENT_SPRITES = Object.freeze({
  crate: frame(0),
  terminal: frame(1),
  beacon: frame(2),
  vent: frame(3),
  reactor: frame(4),
  pipeNode: frame(5),
  airlock: frame(6),
  prisonCell: frame(7),
  royalBanner: frame(8),
  warning: frame(9),
  switchOff: frame(10),
  switchOn: frame(11),
  laserEmitter: frame(12),
  turretBase: frame(13),
  debris: frame(14),
  lamp: frame(15),
  holoArrow: frame(16),
  cargoPod: frame(17),
  controlPanel: frame(18),
  royalPlinth: frame(19),
  supportPillar: frame(20),
  steamPipe: frame(21),
  brokenConsole: frame(22),
  portalFrame: frame(23),
  rescueBeacon: frame(24),
  starMap: frame(25),
  hazardStripe: frame(26),
  sensorCamera: frame(27),
  forcefieldNode: frame(28),
  batteryCell: frame(29),
  cableBundle: frame(30),
  antenna: frame(31)
});

export const FX_SPRITES = Object.freeze({
  glowCyan: frame(0),
  glowGold: frame(1),
  glowRed: frame(2),
  glowGreen: frame(3),
  glowPurple: frame(4),
  glowWhite: frame(5),
  smoke: frame(6),
  spark: frame(7),
  ringCyan: frame(8),
  ringPurple: frame(9),
  slash: frame(10),
  speedStreak: frame(11),
  dust: frame(12),
  projectile: frame(13),
  shieldHex: frame(14),
  impact: frame(15)
});

export const FX_FRAME_BY_COLOR = Object.freeze({
  cyan: FX_SPRITES.glowCyan,
  gold: FX_SPRITES.glowGold,
  red: FX_SPRITES.glowRed,
  green: FX_SPRITES.glowGreen,
  purple: FX_SPRITES.glowPurple,
  white: FX_SPRITES.glowWhite
});

/** Draws a sprite from an atlas without allocating a temporary canvas. */
export function drawAtlasFrame(ctx, image, source, x, y, width, height) {
  if (!image || !source) return;
  ctx.drawImage(
    image,
    source.x,
    source.y,
    source.width,
    source.height,
    x,
    y,
    width,
    height
  );
}
