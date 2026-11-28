// The turkey: a runaway bird with a jump, a double jump, a slide and a dash.
// Physics are deliberately forgiving — a narrow escape should feel fair.

import { FIELD, TURKEY } from './config.js';

export class Turkey {
  constructor() {
    this.reset();
  }

  reset() {
    this.x = TURKEY.x;
    this.y = FIELD.groundY - TURKEY.height;
    this.vy = 0;
    this.width = TURKEY.width;
    this.height = TURKEY.height;
    this.onGround = true;
    this.jumpsUsed = 0;
    this.sliding = 0;
    this.dashTime = 0;
    this.dashCooldown = 0;
    this.invulnerable = 0;
    this.runCycle = 0;
    this.dead = false;
    // Squash & stretch: squash spikes to 1 on landing, stretch to 1 on
    // take-off; both decay back to 0 and the renderer turns them into a
    // scale. `landed` is a one-frame flag the world reads to puff dust.
    this.squash = 0;
    this.stretch = 0;
    this.landed = false;
  }

  get slidingNow() {
    return this.sliding > 0;
  }

  get dashingNow() {
    return this.dashTime > 0;
  }

  get dashReady() {
    return this.dashCooldown <= 0;
  }

  get displayHeight() {
    return this.slidingNow ? TURKEY.height * 0.55 : TURKEY.height;
  }

  jump() {
    if (this.dead) return false;
    if (this.onGround) {
      this.vy = TURKEY.jumpVelocity;
      this.onGround = false;
      this.jumpsUsed = 1;
      this.sliding = 0;
      this.stretch = 1;
      this.squash = 0;
      return true;
    }
    if (this.jumpsUsed < 2) {
      this.vy = TURKEY.doubleJumpVelocity;
      this.jumpsUsed = 2;
      this.stretch = 0.8;
      return true;
    }
    return false;
  }

  slide() {
    if (this.dead || !this.onGround) return false;
    this.sliding = TURKEY.slideSeconds;
    return true;
  }

  dash() {
    if (this.dead || !this.dashReady) return false;
    this.dashTime = TURKEY.dashSeconds;
    this.dashCooldown = TURKEY.dashCooldown;
    return true;
  }

  /** Advance physics by `dt` seconds; `speed` is the world's scroll speed. */
  step(dt, speed) {
    if (this.dead) return;
    this.runCycle += dt * (speed / 40);
    if (this.sliding > 0) this.sliding -= dt;
    if (this.dashTime > 0) this.dashTime -= dt;
    if (this.dashCooldown > 0) this.dashCooldown -= dt;
    if (this.invulnerable > 0) this.invulnerable -= dt;
    if (this.squash > 0) this.squash = Math.max(0, this.squash - dt * 5);
    if (this.stretch > 0) this.stretch = Math.max(0, this.stretch - dt * 4);

    if (!this.onGround) {
      this.vy += TURKEY.gravity * dt;
      this.y += this.vy * dt;
      if (this.y >= FIELD.groundY - this.height) {
        this.y = FIELD.groundY - this.height;
        this.vy = 0;
        this.onGround = true;
        this.jumpsUsed = 0;
        this.squash = 1;
        this.stretch = 0;
        this.landed = true;
      }
    }
  }

  /** The turkey's hit box, shrunk a little so near misses feel fair. */
  hitBox() {
    const h = this.displayHeight;
    return {
      x: this.x + 14,
      y: this.y + (this.height - h) + 6,
      width: this.width - 28,
      height: h - 8,
    };
  }
}
