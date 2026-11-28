// The kitchen-door rest stop: a safe pallet with two pumpkin pies,
// placed at a fixed distance just before the kitchen door, so a run
// that has been losing feathers gets some back before the hardest
// stretch. It uses no random numbers at all — fixed distance, fixed
// offset — so placing it never reshuffles the obstacle layout the
// earlier versions tuned. (Each pie's own sparkle burst rolls on the
// rest stream, never the main one, for the same reason: collecting one
// must not reshuffle later obstacles.)

import { CORN, FIELD, REST } from './config.js';

/** Place the rest stop the first time the run reaches REST.at. Both
 * pies sit on the pallet, one at its middle and one at its far end, so
 * a turkey running the pallet on the ground collects both — two
 * feathers back, which is what the binding case needs: the seed that
 * dies in the kitchen runs the pallet on the ground and never reaches
 * a pie raised for jumpers, while the jumpers that fly over the pies
 * escape anyway. Both are marked restStop so their pickup bursts use
 * the rest stream; the platform itself is only scenery, never an
 * obstacle. */
export function kitchenRestStop(world) {
  if (world.restStopPlaced || world.distance < REST.at) return false;
  world.restStopPlaced = true;
  world.restStop = { x: FIELD.width + 80 + REST.offsetX, width: REST.width };
  world.pickups.push({
    kind: 'pie',
    x: world.restStop.x + REST.width / 2,
    y: FIELD.groundY - 48,
    size: CORN.size,
    taken: false,
    bob: 0,
    restStop: true,
  });
  world.pickups.push({
    kind: 'pie',
    x: world.restStop.x + REST.width - 28,
    y: FIELD.groundY - 48,
    size: CORN.size,
    taken: false,
    bob: 0,
    restStop: true,
  });
  return true;
}

/** Scroll the rest stop with the world, flash the REST banner as it
 * passes the turkey, and retire it once it has scrolled away. */
export function restAndRecover(world, dt) {
  if (world.restFlash > 0) world.restFlash -= dt;
  const stop = world.restStop;
  if (!stop) return;
  stop.x -= world.scrollSpeed * dt;
  if (!world.restStopPassed && stop.x + stop.width < world.turkey.x) {
    world.restStopPassed = true;
    world.restFlash = 2.2;
    world.addFloater(world.turkey.x + 40, 300, 'REST — catch your breath!', '#ffd94a');
  }
  if (stop.x + stop.width < -160) world.restStop = null;
}
