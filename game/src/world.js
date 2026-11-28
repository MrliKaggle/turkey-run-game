// The world: the scrolling farmyard, barn and kitchen, the obstacles and corn
// it throws at the turkey, and the collisions that cost feathers. Level
// generation is seeded, so the same seed always builds the same escape.

import {
  CORN,
  DECOY,
  ESCAPE_DISTANCE,
  FEATHERS,
  FIELD,
  KNIFE,
  OBSTACLES,
  PX_PER_METRE,
  REST,
  SPAWN,
  STAGES,
  TURKEY,
} from './config.js';
import { createRandom, pick, range } from './random.js';
import { Turkey } from './turkey.js';
import { Farmer } from './farmer.js';
import { endHideout, hideTurkeyInHaystack, tickHideout } from './hiding.js';
import { throwAcornDecoy, tickDecoy } from './decoy.js';
import { kitchenRestStop, restAndRecover } from './reststop.js';

export const EVENT_NONE = 0;
export const EVENT_HIT = 1;
export const EVENT_CORN = 2;
export const EVENT_WISHBONE = 4;
export const EVENT_PIE = 8;
export const EVENT_STAGE = 16;
export const EVENT_CAUGHT = 32;
export const EVENT_ESCAPED = 64;
export const EVENT_HIDE = 128;
export const EVENT_DECOY = 256;

export function stageFor(distance) {
  let stage = STAGES[0];
  for (const candidate of STAGES) {
    if (distance >= candidate.from) stage = candidate;
  }
  return stage;
}

export class World {
  constructor(seed = 1) {
    this.seed = seed;
    this.reset();
  }

  reset() {
    this.random = createRandom(this.seed);
    // Acorns roll on their own stream — spawns, bobs and sparkles — so
    // adding them never reshuffles the obstacle and corn layout the
    // earlier versions tuned.
    this.acornRandom = createRandom(this.seed * 31 + 7);
    // The rest stop's pie sparkles on its own stream too, for the same
    // reason: collecting the breather pie must not reshuffle later
    // obstacles either.
    this.restRandom = createRandom(this.seed * 101 + 13);
    this.turkey = new Turkey();
    this.farmer = new Farmer();
    this.distance = 0;
    this.score = 0;
    this.feathers = FEATHERS;
    this.cornStreak = 0;
    this.cornRows = 0;
    this.speed = TURKEY.runSpeed;
    this.obstacles = [];
    this.pickups = [];
    this.particles = [];
    this.floaters = [];
    this.nextSpawnAt = SPAWN.firstGap;
    this.stage = STAGES[0];
    this.stageFlash = 0;
    this.shake = 0;
    this.over = false;
    this.escaped = false;
    this.time = 0;
    this.best = 0;
    // Haystack hideouts: the turkey ducks into the hay (hiding), the
    // cooldown before the next one, and how many hideouts this run used.
    this.hiding = null;
    this.hideCooldown = 0;
    this.hidesUsed = 0;
    // Acorn decoys: how many the turkey carries, how many it has thrown,
    // the one lying on the ground right now, and the cooldown between throws.
    this.decoysCarried = 0;
    this.decoysUsed = 0;
    this.decoyActive = null;
    this.decoyCooldown = 0;
    this.firstHayAcornPlaced = false;
    // The kitchen-door rest stop: the pallet on screen right now, whether
    // it has been placed, whether the turkey has passed it, and the
    // banner clock for when it does.
    this.restStop = null;
    this.restStopPlaced = false;
    this.restStopPassed = false;
    this.restFlash = 0;
  }

  get inKitchen() {
    return this.stage.id === 'kitchen';
  }

  /** Pixels the world scrolls per second right now. */
  get scrollSpeed() {
    return this.turkey.dashingNow ? this.speed * TURKEY.dashMultiplier : this.speed;
  }

  spawnObstacle(x) {
    let kind = pick(this.random, this.stage.obstacles);
    // No gravy before 100 m: the first puddle waits until the player has
    // found their feet.
    if (this.distance < 100 && kind === 'puddle') {
      const safe = this.stage.obstacles.filter((k) => k !== 'puddle');
      kind = pick(this.random, safe);
    }
    const def = OBSTACLES[kind];
    const obstacle = {
      kind,
      x,
      y: FIELD.groundY - def.height,
      width: def.width,
      height: def.height,
      phase: this.random() * Math.PI * 2,
      passed: false,
      hit: false,
    };
    if (kind === 'beam') obstacle.y = FIELD.groundY - def.height - def.top;
    if (kind === 'knife') obstacle.y = 0;
    this.obstacles.push(obstacle);
    // Corn tempts the player over (or under) the danger.
    if (this.random() < SPAWN.cornChance) this.spawnCornRow(obstacle);
    // Acorns tempt the player too: one lying on the ground in the
    // farmyard or the barn, free for the running. The first haystack of
    // a run always has one just past it, so the farmyard's hideout and
    // its first decoy are both on screen together; the rest are a
    // chance per obstacle. (The woods are never run in — the escape
    // ends where they begin — so no acorn spawns there.)
    if (this.stage.id === 'farmyard' || this.stage.id === 'barn') {
      const firstHay = kind === 'hay' && this.stage.id === 'farmyard' && !this.firstHayAcornPlaced;
      if (firstHay) this.firstHayAcornPlaced = true;
      if (firstHay || this.acornRandom() < SPAWN.acornChance) {
        this.pickups.push({
          kind: 'acorn',
          x: obstacle.x + obstacle.width + 70,
          y: FIELD.groundY - 28,
          size: CORN.size,
          taken: false,
          bob: this.acornRandom() * Math.PI * 2,
        });
      }
    }
    return obstacle;
  }

  spawnCornRow(obstacle) {
    this.cornRows += 1;
    const wishbone = this.cornRows % SPAWN.wishboneEvery === 0;
    const pie = !wishbone && this.random() < SPAWN.pieChance;
    const kind = wishbone ? 'wishbone' : pie ? 'pie' : 'corn';
    const count = kind === 'corn' ? 3 : 1;
    // Corn tempts the player over (or under) the danger: low for the knife
    // and the beam, high for everything jumped over.
    const baseY = obstacle.kind === 'beam' || obstacle.kind === 'knife'
      ? FIELD.groundY - 30
      : FIELD.groundY - OBSTACLES[obstacle.kind].height - 90;
    for (let i = 0; i < count; i += 1) {
      this.pickups.push({
        kind,
        x: obstacle.x + obstacle.width / 2 - ((count - 1) * 44) / 2 + i * 44,
        y: baseY + (kind === 'corn' ? Math.abs(i - 1) * -18 : 0),
        size: CORN.size,
        taken: false,
        bob: this.random() * Math.PI * 2,
      });
    }
  }

  spawnParticles(x, y, count, color, rng = this.random) {
    for (let i = 0; i < count; i += 1) {
      this.particles.push({
        x,
        y,
        vx: range(rng, -160, 60),
        vy: range(rng, -260, -40),
        life: range(rng, 0.4, 0.9),
        maxLife: 0.9,
        size: range(rng, 4, 10),
        color,
        spin: range(rng, -6, 6),
        angle: rng() * Math.PI * 2,
      });
    }
  }

  spawnDust(x, y) {
    // Low, slow puffs for a landing or a running footfall.
    for (let i = 0; i < 5; i += 1) {
      this.particles.push({
        x: x + range(this.random, -14, 14),
        y: y + range(this.random, -4, 2),
        vx: range(this.random, -70, 30),
        vy: range(this.random, -50, -5),
        life: range(this.random, 0.25, 0.55),
        maxLife: 0.55,
        size: range(this.random, 4, 9),
        color: '#e8dcc8',
        spin: range(this.random, -2, 2),
        angle: this.random() * Math.PI * 2,
      });
    }
  }

  addFloater(x, y, text, color) {
    this.floaters.push({ x, y, text, color, life: 1 });
  }

  static overlaps(a, b) {
    return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
  }

  /** The knife's blade right now: it swings from a rail above the turkey,
   * so its danger moves. When it hangs straight down its tip sweeps the
   * floor; swung to the side, the turkey slides safely underneath. */
  knifeBox(obstacle, time) {
    const swing = Math.sin(time * KNIFE.rate + obstacle.phase) * KNIFE.swing;
    const swingVel = Math.cos(time * KNIFE.rate + obstacle.phase) * KNIFE.swing * KNIFE.rate;
    const pivotX = obstacle.x + obstacle.width / 2;
    const pivotY = KNIFE.pivotY;
    const length = KNIFE.length;
    const tipX = pivotX + Math.sin(swing) * length;
    const tipY = pivotY + Math.cos(swing) * length;
    return {
      x: Math.min(pivotX, tipX) - 12,
      y: pivotY,
      width: Math.abs(tipX - pivotX) + 24,
      height: tipY - pivotY,
      swing,
      swingVel,
      tipX,
      tipY,
      pivotX,
      pivotY,
    };
  }

  /** The oven vent's flame height right now: it breathes, low then high.
   * The rise is slow at the bottom and steep at the top, so the vent
   * lingers low (readable) before it roars. */
  flameHeight(obstacle, time) {
    const cycle = (Math.sin(time * 1.6 + obstacle.phase) + 1) / 2;
    return 20 + Math.pow(cycle, 1.5) * 50;
  }

  /** The flame height that burns: below the vent's danger line the flame
   * is simmering embers and cannot cost a feather. */
  ventDangerHeight(obstacle, time) {
    const flame = this.flameHeight(obstacle, time);
    return flame >= OBSTACLES.ovenvent.dangerMin ? flame : 0;
  }

  /** True while the vent is simmering but its flame will cross the danger
   * line within half a second: the moment to warn the player. */
  ventCharging(obstacle, time) {
    return (
      this.flameHeight(obstacle, time) < OBSTACLES.ovenvent.dangerMin &&
      this.flameHeight(obstacle, time + 0.5) >= OBSTACLES.ovenvent.dangerMin
    );
  }

  step(dt, action) {
    if (this.over) return EVENT_NONE;
    this.time += dt;
    let events = EVENT_NONE;
    tickHideout(this, dt);
    tickDecoy(this, dt);

    // Acorn decoys throw themselves: when the farmer closes in and the
    // turkey carries an acorn, it goes over the shoulder on its own —
    // no new key, no decision in the middle of a jump.
    if (throwAcornDecoy(this)) events |= EVENT_DECOY;

    // Hideouts: a slide beside a haystack ducks into the hay instead of
    // sliding; jump or dash ends a hideout instead of acting. (The
    // browser's frame loop does the same check first, so a key press is
    // never spent twice.)
    if (this.hiding) {
      if (action === 'jump' || action === 'dash') {
        endHideout(this);
        action = null;
      } else if (action === 'slide') {
        action = null;
      }
    } else if (action === 'slide' && hideTurkeyInHaystack(this)) {
      events |= EVENT_HIDE;
      action = null;
    }

    // Player actions.
    if (action === 'jump') this.turkey.jump();
    if (action === 'slide') this.turkey.slide();
    if (action === 'dash') this.turkey.dash();

    const speed = this.scrollSpeed;
    this.speed = Math.min(
      TURKEY.maxSpeed,
      TURKEY.runSpeed + this.distance * TURKEY.speedPerMetre,
    );
    this.distance += (speed * dt) / PX_PER_METRE;
    this.score += speed * dt * 0.02;

    // Stage changes.
    const stage = stageFor(this.distance);
    if (stage.id !== this.stage.id) {
      this.stage = stage;
      this.stageFlash = 2.2;
      this.score += 100;
      this.addFloater(this.turkey.x + 40, 300, `${stage.name}  +100`, '#ffd94a');
      events |= EVENT_STAGE;
    }
    if (this.stageFlash > 0) this.stageFlash -= dt;
    if (this.shake > 0) this.shake -= dt * 3;

    // The kitchen-door rest stop: placed once at a fixed distance, then
    // it scrolls with the world and flashes its banner as it passes.
    kitchenRestStop(this);
    restAndRecover(this, dt);

    // Spawn ahead of the screen (the woods, once free, throw nothing).
    // The first 100 m use wider gaps while the player finds the rhythm;
    // the kitchen uses wider gaps too, so a mistimed move has room.
    this.nextSpawnAt -= speed * dt;
    if (this.nextSpawnAt <= 0 && this.stage.obstacles.length > 0) {
      this.spawnObstacle(FIELD.width + 80);
      const early = this.distance < 100;
      const kitchen = this.stage.id === 'kitchen';
      const [lo, hi] = kitchen
        ? [SPAWN.kitchenMinGap, SPAWN.kitchenMaxGap]
        : early
          ? [SPAWN.earlyMinGap, SPAWN.earlyMaxGap]
          : [SPAWN.minGap, SPAWN.maxGap];
      this.nextSpawnAt = range(this.random, lo, hi);
    }

    // Move and cull obstacles; rolling ones close in a little faster. A
    // shelter haystack rides with the hidden turkey instead of scrolling.
    for (const obstacle of this.obstacles) {
      if (obstacle.shelter) continue;
      obstacle.x -= speed * dt;
      if (OBSTACLES[obstacle.kind].rolls) obstacle.x -= speed * dt * 0.15;
      if (!obstacle.passed && obstacle.x + obstacle.width < this.turkey.x) {
        obstacle.passed = true;
        this.score += OBSTACLES[obstacle.kind].points;
      }
    }
    this.obstacles = this.obstacles.filter((o) => o.x + o.width > -160);

    // Pickups drift left and bob.
    for (const pickup of this.pickups) {
      pickup.x -= speed * dt;
      pickup.bob += dt * 4;
    }
    this.pickups = this.pickups.filter((p) => !p.taken && p.x > -60);

    // Collisions with pickups — none while hidden in the hay.
    const turkeyBox = this.turkey.hitBox();
    if (!this.hiding) {
      for (const pickup of this.pickups) {
      const box = { x: pickup.x - 14, y: pickup.y - 14, width: 28, height: 28 };
      if (!pickup.taken && World.overlaps(turkeyBox, box)) {
        pickup.taken = true;
        this.cornStreak += 1;
        // The sparkle burst rolls on the acorn stream for acorns and on
        // the rest stream for the rest-stop pie, so picking one up never
        // reshuffles the obstacle layout behind it.
        this.spawnParticles(pickup.x, pickup.y, 6, '#ffd94a', pickup.kind === 'acorn' ? this.acornRandom : pickup.restStop ? this.restRandom : this.random);
        if (pickup.kind === 'corn') {
          this.score += CORN.points;
          this.addFloater(pickup.x, pickup.y - 20, `+${CORN.points}`, '#ffd94a');
          events |= EVENT_CORN;
        } else if (pickup.kind === 'wishbone') {
          this.score += CORN.wishbonePoints;
          this.addFloater(pickup.x, pickup.y - 20, `WISHBONE +${CORN.wishbonePoints}`, '#ffd94a');
          events |= EVENT_WISHBONE;
        } else if (pickup.kind === 'acorn') {
          // An acorn is a decoy to carry, not points: one at a time,
          // a spare is just worth corn points.
          if (this.decoysCarried < DECOY.maxCarried) {
            this.decoysCarried += 1;
            this.addFloater(pickup.x, pickup.y - 20, 'ACORN! Auto-decoy ready', '#c98f2e');
          } else {
            this.score += CORN.points;
            this.addFloater(pickup.x, pickup.y - 20, `ACORN +${CORN.points}`, '#c98f2e');
          }
          events |= EVENT_CORN;
        } else {
          this.score += CORN.piePoints;
          this.feathers = Math.min(FEATHERS, this.feathers + 1);
          this.addFloater(pickup.x, pickup.y - 20, `PIE +${CORN.piePoints}  +1 FEATHER`, '#ff9d7a');
          events |= EVENT_PIE;
        }
        if (this.cornStreak > 0 && this.cornStreak % 5 === 0) {
          this.farmer.fallBack();
          this.addFloater(this.turkey.x + 40, 260, 'GOBBLE STREAK! Farmer falls back!', '#8be28b');
        }
      }
    }
    }

    // Collisions with obstacles — none while hidden in the hay.
    if (this.turkey.invulnerable <= 0 && !this.hiding) {
      for (const obstacle of this.obstacles) {
        if (obstacle.hit || obstacle.spent) continue;
        let box;
        if (obstacle.kind === 'knife') {
          box = this.knifeBox(obstacle, this.time);
        } else if (obstacle.kind === 'ovenvent') {
          // A simmering vent cannot burn: only a roaring flame has a hit
          // box, and it is narrower than the vent itself, so clipping the
          // vent's edge is a near miss, not a hit.
          const flame = this.ventDangerHeight(obstacle, this.time);
          if (flame <= 0) continue;
          box = { x: obstacle.x + 18, y: FIELD.groundY - flame, width: obstacle.width - 36, height: flame };
        } else if (obstacle.kind === 'beam') {
          box = { x: obstacle.x, y: obstacle.y, width: obstacle.width, height: obstacle.height };
        } else {
          box = { x: obstacle.x + 6, y: obstacle.y + 6, width: obstacle.width - 12, height: obstacle.height - 6 };
        }
        if (World.overlaps(turkeyBox, box)) {
          // Gravy only burns on ground contact: jumped clean over, or
          // dashed through, it is safe; landing on it still costs a
          // feather. (A dash already carried the turkey through.)
          if (obstacle.kind === 'puddle' && (!this.turkey.onGround || this.turkey.dashingNow)) continue;
          obstacle.hit = true;
          this.feathers -= 1;
          this.cornStreak = 0;
          this.turkey.invulnerable = TURKEY.invulnerableSeconds;
          this.farmer.stumble();
          this.shake = 0.9;
          this.spawnParticles(this.turkey.x + 40, this.turkey.y + 20, 14, '#e8dcc8');
          this.spawnParticles(this.turkey.x + 40, this.turkey.y + 20, 8, '#a0522d');
          events |= EVENT_HIT;
          if (this.feathers <= 0) {
            this.feathers = 0;
            this.over = true;
            this.escaped = false;
            this.turkey.dead = true;
            this.farmer.grab();
            events |= EVENT_CAUGHT;
          }
          break;
        }
      }
    }

    // Escape!
    if (!this.over && this.distance >= ESCAPE_DISTANCE) {
      this.over = true;
      this.escaped = true;
      this.score += 500;
      this.farmer.giveUp();
      this.spawnParticles(this.turkey.x + 40, this.turkey.y, 24, '#ffd94a');
      events |= EVENT_ESCAPED;
    }

    // Particles and floaters.
    for (const particle of this.particles) {
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.vy += 500 * dt;
      particle.angle += particle.spin * dt;
      particle.life -= dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
    for (const floater of this.floaters) {
      floater.y -= 40 * dt;
      floater.life -= dt * 0.7;
    }
    this.floaters = this.floaters.filter((f) => f.life > 0);

    this.turkey.step(dt, speed);
    if (this.turkey.landed) {
      this.turkey.landed = false;
      this.spawnDust(this.turkey.x + 40, FIELD.groundY - 2);
    }
    this.farmer.step(dt, speed, this.inKitchen, this.turkey.dead);
    return events;
  }
}
