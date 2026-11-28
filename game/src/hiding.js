// Haystack hideouts: the turkey's stealth escape. Press DOWN beside a
// haystack and the turkey ducks into the hay instead of sliding; the
// farmer loses the trail, falls back and searches where he last saw the
// bird, while the turkey rides the haystack past whatever is coming.
// A hideout lasts HIDE.seconds at most, then a cooldown before the next
// one. It only works in the farmyard and the barn — the kitchen has no
// hay, so the hardest stretch stays hard. Jump or dash ends a hideout.

import { HIDE } from './config.js';

/** The nearest obstacle the turkey is about to meet, if any. */
function nearestObstacleAhead(world) {
  const hitLeft = world.turkey.x + 14;
  let best = null;
  for (const obstacle of world.obstacles) {
    if (obstacle.x + obstacle.width < hitLeft) continue;
    if (best === null || obstacle.x < best.x) best = obstacle;
  }
  return best;
}

/**
 * The haystack the turkey can hide in right now, or null: the turkey must
 * be on the ground, the hideout must be off cooldown, and the nearest
 * obstacle ahead must be the haystack itself, close enough to duck into —
 * at most 140 px ahead of the turkey's nose, so DOWN works on approach
 * instead of demanding a pixel-perfect overlap no human could time.
 * (A slide meant for a beam or the carving knife is never stolen by a
 * haystack standing nearby, because the nearest obstacle must be the hay.)
 */
export function haystackHideoutReady(world) {
  if (world.over || world.hiding || world.hideCooldown > 0) return null;
  if (!world.turkey.onGround) return null;
  const next = nearestObstacleAhead(world);
  if (!next || next.kind !== 'hay') return null;
  const nose = world.turkey.x + world.turkey.width - 14;
  return next.x - nose <= 140 ? next : null;
}

/** The farmer's trail went cold: he loses ground and searches where he
 * last saw the bird. */
export function farmerSearchesLastSeen(farmer) {
  farmer.loseTrail();
}

/**
 * Duck into the haystack. Returns true when a hideout started (the
 * caller plays the rustle); false when there is no haystack to hide in.
 */
export function hideTurkeyInHaystack(world) {
  const hay = haystackHideoutReady(world);
  if (!hay) return false;
  hay.shelter = true;
  world.hiding = { obstacle: hay, left: HIDE.seconds };
  world.hidesUsed += 1;
  world.hideCooldown = HIDE.cooldown;
  farmerSearchesLastSeen(world.farmer);
  world.addFloater(world.turkey.x + 40, 300, 'HIDDEN! The farmer lost your trail!', '#8be28b');
  return true;
}

/** End the hideout: the flattened haystack is spent and scrolls away
 * harmless, so the turkey never pops out onto a live obstacle. */
export function endHideout(world) {
  if (!world.hiding) return;
  const hay = world.hiding.obstacle;
  hay.shelter = false;
  hay.spent = true;
  world.hiding = null;
}

/** Advance the hideout clock: the cooldown always ticks, and a hideout
 * rides its haystack with the turkey until its time runs out. */
export function tickHideout(world, dt) {
  if (world.hideCooldown > 0) world.hideCooldown -= dt;
  if (!world.hiding) return;
  world.hiding.left -= dt;
  world.hiding.obstacle.x = world.turkey.x + 4;
  if (world.hiding.left <= 0) endHideout(world);
}
