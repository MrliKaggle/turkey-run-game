// The farmer: he chases the turkey from behind, lunges when the turkey
// stumbles, falls back when the turkey strings corn together, and in the
// kitchen he stops to search — his one moment of doubt, and the player's
// breathing room. He never catches the turkey on his own; feathers decide it.

import { FARMER, HIDE, TURKEY } from './config.js';

export const FARMER_STATE = {
  CHASE: 'chase',
  LUNGE: 'lunge',
  SEARCH: 'search',
  GRAB: 'grab',
  IDLE: 'idle',
};

export class Farmer {
  constructor() {
    this.reset();
  }

  reset() {
    this.gap = FARMER.gapFull;
    this.state = FARMER_STATE.CHASE;
    this.stateTime = 0;
    this.runCycle = 0;
    this.searching = false;
    this.lungeTimer = 0;
    this.searchTimer = 0;
  }

  get x() {
    return TURKEY.x - this.gap - 70;
  }

  /** Where the farmer is drawn: he may start off the left edge (gap 320
   * puts him out of sight), so the opening reads as a head start. */
  get displayX() {
    return Math.max(-100, this.x);
  }

  /** Real distance, in pixels, between the farmer and the turkey — the
   * number the warning, the turkey's panic eye and the alarm all use, so
   * what the player sees and what the game warns about agree. */
  get distanceToTurkey() {
    return TURKEY.x - this.x;
  }

  /** The turkey stumbled: the farmer lunges closer. */
  stumble() {
    this.gap = Math.max(60, this.gap - FARMER.gapPerFeatherLost);
    this.state = FARMER_STATE.LUNGE;
    this.stateTime = 0;
    this.lungeTimer = FARMER.lungeSeconds;
  }

  /** A corn streak: the farmer loses ground. */
  fallBack(amount = 40) {
    this.gap = Math.min(FARMER.gapFull + 30, this.gap + amount);
  }

  /** The trail went cold (the turkey hid in a haystack): the farmer
   * loses ground and stops to search where he last saw the bird. */
  loseTrail() {
    this.gap = Math.min(FARMER.gapFull + 30, this.gap + HIDE.fallBack);
    this.searchTimer = HIDE.searchSeconds;
    this.state = FARMER_STATE.SEARCH;
    this.stateTime = 0;
    this.searching = true;
  }
  grab() {
    this.state = FARMER_STATE.GRAB;
    this.stateTime = 0;
  }

  /** The turkey escaped: the farmer gives up and stops — and steps
   * into frame at the edge of the woods, so the escape shot shows him
   * beaten instead of an empty field. Gap 140 puts him at displayX 70
   * (in frame, clear of the end-screen panel) while keeping the turkey
   * calm: distanceToTurkey 210 stays past the 200 px panic line. */
  giveUp() {
    this.state = FARMER_STATE.IDLE;
    this.stateTime = 0;
    this.gap = 140;
  }

  step(dt, speed, inKitchen, turkeyDead) {
    this.runCycle += dt * (speed / 40);
    if (this.stateTime !== undefined) this.stateTime += dt;
    if (this.lungeTimer > 0) {
      this.lungeTimer -= dt;
      if (this.lungeTimer <= 0 && this.state === FARMER_STATE.LUNGE) {
        this.state = FARMER_STATE.CHASE;
      }
    }
    // The trail went cold: keep searching until the timer runs out, in
    // any stage — a lost trail outranks the kitchen's own searching.
    if (this.searchTimer > 0) {
      this.searchTimer -= dt;
      this.state = FARMER_STATE.SEARCH;
      this.searching = true;
    } else if (inKitchen && !turkeyDead && this.state === FARMER_STATE.CHASE) {
      // In the kitchen the farmer sometimes stops to search the pantry shelves,
      // peering around while the turkey slips past.
      this.searching = (this.runCycle % 9) < 1.6;
      this.state = this.searching ? FARMER_STATE.SEARCH : FARMER_STATE.CHASE;
    } else if (!inKitchen) {
      this.searching = false;
      if (this.state === FARMER_STATE.SEARCH) this.state = FARMER_STATE.CHASE;
    }
    if (this.state === FARMER_STATE.SEARCH) this.stateTime += dt;
  }
}
