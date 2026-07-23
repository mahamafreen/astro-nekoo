// @ts-check

import { clamp } from './utils.js';

function colorFamily(color = '') {
  const value = String(color).toLowerCase();
  if (value.includes('ffd') || value.includes('ffb') || value.includes('gold') || value.includes('yellow')) return 'gold';
  if (value.includes('ff4') || value.includes('ff5') || value.includes('red')) return 'red';
  if (value.includes('67ff') || value.includes('43ff') || value.includes('46ff') || value.includes('green')) return 'green';
  if (value.includes('c45') || value.includes('d56') || value.includes('ff67') || value.includes('purple')) return 'purple';
  if (value.includes('fff') || value.includes('white')) return 'white';
  return 'cyan';
}

function particleSprite(options, index) {
  if (options.sprite) return options.sprite;
  if (options.shape) return options.shape;
  if ((options.glow ?? 0) > 0 && index % 2 === 0) return `glow-${colorFamily(options.color)}`;
  return 'dot';
}

/** Object-pooled particles and screen-space feedback. */
export class VFXSystem {
  constructor(limit = 360) {
    this.limit = limit;
    this.particles = [];
    this.pool = [];
    this.screen = {
      flash: 0,
      flashDuration: 0.12,
      flashColor: '#ffffff',
      damage: 0,
      portal: 0,
      pickup: 0,
      dash: 0,
      lowHealth: 0
    };
  }

  clear() {
    while (this.particles.length) this.pool.push(this.particles.pop());
    this.screen.flash = 0;
    this.screen.damage = 0;
    this.screen.portal = 0;
    this.screen.pickup = 0;
    this.screen.dash = 0;
  }

  acquire() {
    return this.pool.pop() ?? {
      x: 0, y: 0, previousX: 0, previousY: 0,
      velX: 0, velY: 0, gravity: 0, drag: 0,
      size: 1, startSize: 1, endSize: 0,
      life: 0, maxLife: 0, color: '#ffffff',
      alpha: 1, rotation: 0, spin: 0,
      sprite: 'dot', blend: 'source-over', space: 'world'
    };
  }

  releaseAt(index) {
    const last = this.particles.pop();
    if (!last) return;
    if (index < this.particles.length) {
      const removed = this.particles[index];
      this.particles[index] = last;
      this.pool.push(removed);
    } else {
      this.pool.push(last);
    }
  }

  /** @param {number} dt */
  update(dt) {
    for (let index = this.particles.length - 1; index >= 0; index -= 1) {
      const particle = this.particles[index];
      particle.previousX = particle.x;
      particle.previousY = particle.y;
      particle.x += particle.velX * dt;
      particle.y += particle.velY * dt;
      particle.velY += particle.gravity * dt;
      particle.velX *= Math.pow(particle.drag, dt * 60);
      particle.rotation += particle.spin * dt;
      particle.life -= dt;
      if (particle.life <= 0) this.releaseAt(index);
    }

    const screen = this.screen;
    screen.flash = Math.max(0, screen.flash - dt);
    screen.damage = Math.max(0, screen.damage - dt * 2.8);
    screen.portal = Math.max(0, screen.portal - dt * 0.9);
    screen.pickup = Math.max(0, screen.pickup - dt * 3.4);
    screen.dash = Math.max(0, screen.dash - dt * 3.8);
  }

  /**
   * @param {number} x
   * @param {number} y
   * @param {number} count
   * @param {Record<string, any>} [options]
   * @param {number} [density]
   */
  emitBurst(x, y, count, options = {}, density = 1) {
    const actualCount = Math.max(1, Math.ceil(count * clamp(density, 0.15, 1.2)));
    const speed = Number(options.speed ?? 180);
    const life = Number(options.life ?? 0.6);
    const spread = Number(options.spread ?? Math.PI * 2);
    const baseAngle = Number(options.angle ?? 0);
    const startSize = Number(options.size ?? 4);
    const endSize = Number(options.endSize ?? Math.max(0, startSize * 0.25));

    for (let index = 0; index < actualCount; index += 1) {
      if (this.particles.length >= this.limit) this.releaseAt(0);
      const particle = this.acquire();
      const angle = baseAngle + (Math.random() - 0.5) * spread;
      const velocity = speed * (0.32 + Math.random() * 0.72);
      let velY = Math.sin(angle) * velocity;
      if (options.upward) velY = -Math.abs(velY) - Math.random() * speed * 0.22;

      particle.x = x;
      particle.y = y;
      particle.previousX = x;
      particle.previousY = y;
      particle.velX = Math.cos(angle) * velocity + Number(options.inheritVelX ?? 0);
      particle.velY = velY + Number(options.inheritVelY ?? 0);
      particle.gravity = Number(options.gravity ?? 260);
      particle.drag = clamp(Number(options.drag ?? 0.985), 0.7, 1);
      particle.startSize = startSize * (0.48 + Math.random() * 0.62);
      particle.endSize = endSize;
      particle.size = particle.startSize;
      particle.maxLife = life * (0.62 + Math.random() * 0.48);
      particle.life = particle.maxLife;
      particle.color = String(options.color ?? '#ffffff');
      particle.alpha = Number(options.alpha ?? 1);
      particle.rotation = Math.random() * Math.PI * 2;
      particle.spin = (Math.random() - 0.5) * Number(options.spin ?? 4);
      particle.sprite = particleSprite(options, index);
      particle.blend = String(options.blend ?? ((options.glow ?? 0) > 0 ? 'lighter' : 'source-over'));
      particle.space = String(options.space ?? 'world');
      this.particles.push(particle);
    }
  }

  emitRing(x, y, color = '#55d9ff', size = 76) {
    this.emitBurst(x, y, 1, {
      speed: 0,
      life: 0.42,
      size,
      endSize: size * 1.8,
      gravity: 0,
      drag: 1,
      color,
      sprite: colorFamily(color) === 'purple' ? 'ring-purple' : 'ring-cyan',
      blend: 'lighter'
    });
  }

  emitSlash(x, y, facing = 1) {
    this.emitBurst(x, y, 1, {
      speed: 0,
      life: 0.2,
      size: 96,
      endSize: 118,
      gravity: 0,
      drag: 1,
      sprite: 'slash',
      spin: facing * 1.6,
      blend: 'lighter'
    });
  }

  triggerFlash(color = '#ffffff', duration = 0.1, intensity = 1) {
    this.screen.flashColor = color;
    this.screen.flashDuration = Math.max(0.02, duration);
    this.screen.flash = this.screen.flashDuration * clamp(intensity, 0.1, 1.5);
  }

  triggerDamage() {
    this.screen.damage = 1;
    this.triggerFlash('#ff315f', 0.12, 0.72);
  }

  triggerPortal() {
    this.screen.portal = 1;
    this.triggerFlash('#64e9ff', 0.16, 0.7);
  }

  triggerPickup(color = '#ffe15b') {
    this.screen.pickup = 1;
    this.triggerFlash(color, 0.06, 0.26);
  }

  triggerDash() {
    this.screen.dash = 1;
  }
}
