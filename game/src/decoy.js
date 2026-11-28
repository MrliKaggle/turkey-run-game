// Acorn decoys: the turkey's emergency escape. Pick up an acorn in the
// farmyard or the barn and the turkey carries one; when the farmer
// closes within DECOY.triggerRange it is tossed over the shoulder on its
// own — no new key, no decision in the middle of a jump. The farmer
// chases the acorn, loses ground and searches where it landed while the
// turkey runs on. One carried at a time, a cooldown between throws.

import { DECOY, FIELD } from './config.js';
import { FARMER_STATE } from './farmer.js';

/** True when the turkey is carrying an acorn that can be thrown. */
export function decoyReady(world) {
  return world.decoysCarried > 0 && world.decoyCooldown <= 0;
}

/** The farmer is fooled: he chases the acorn, loses ground and stops to
 * search where it landed, while the turkey runs on. */
export function farmerDistractedByDecoy(farmer) {
  farmer.fallBack(DECOY.fallBack);
  farmer.searchTimer = DECOY.distractSeconds;
  farmer.state = FARMER_STATE.SEARCH;
  farmer.stateTime = 0;
  farmer.searching = true;
}

/**
 * Throw the carried acorn. Returns true when a decoy was thrown: the
 * farmer must be close, the turkey must be carrying one, it must be off
 * cooldown, and it never fires while hidden in the hay or after the run
 * is over.
 */
export function throwAcornDecoy(world) {
  if (world.over || world.hiding) return false;
  if (world.decoysCarried <= 0 || world.decoyCooldown > 0) return false;
  if (world.farmer.distanceToTurkey >= DECOY.triggerRange) return false;
  world.decoysCarried -= 1;
  world.decoysUsed += 1;
  world.decoyCooldown = DECOY.cooldown;
  // Tossed over the shoulder: it lands on the ground behind the turkey,
  // between the bird and the farmer, and stays there while he sniffs it.
  world.decoyActive = { x: world.turkey.x - 100, left: DECOY.distractSeconds };
  farmerDistractedByDecoy(world.farmer);
  world.addFloater(world.turkey.x + 40, 280, 'DECOY! The farmer chases the acorn!', '#c98f2e');
  world.spawnParticles(world.decoyActive.x, FIELD.groundY - 10, 8, '#c98f2e', world.acornRandom);
  return true;
}

/** Advance the thrown decoy: it scrolls with the ground, sparkling,
 * until the farmer gives up on it. The cooldown always ticks. */
export function tickDecoy(world, dt) {
  if (world.decoyCooldown > 0) world.decoyCooldown -= dt;
  if (!world.decoyActive) return;
  world.decoyActive.x -= world.scrollSpeed * dt;
  world.decoyActive.left -= dt;
  if (world.decoyActive.left <= 0 || world.decoyActive.x < -60) world.decoyActive = null;
}
