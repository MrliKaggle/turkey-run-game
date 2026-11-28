// The screenshot scenes behind ?shot=title|farm|kitchen|escaped|caught.
// Each one plays the real rules forward from a fresh world for a fixed number
// of steps, steered by a simple autopilot (jump the tall things, slide under
// the beams, dash through the gravy), so every frame is what a real game
// looks like and the same seed always gives the same frame.

import { OBSTACLES, STEP } from './config.js';
import { EVENT_CAUGHT, EVENT_ESCAPED } from './world.js';
import { haystackHideoutReady } from './hiding.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const SAMPLE = 1 / 30;

/** The next obstacle the turkey is about to meet, if any. An obstacle counts
 * until its right edge has passed the turkey's hit box, not the turkey's
 * left edge, so a passed obstacle never steals a jump. */
function nextObstacle(world) {
  const hitLeft = world.turkey.x + 14;
  let best = null;
  for (const obstacle of world.obstacles) {
    if (obstacle.x + obstacle.width < hitLeft) continue;
    if (best === null || obstacle.x < best.x) best = obstacle;
  }
  return best;
}

/** The obstacle after `first`, if one is already on screen. */
function obstacleAfter(world, first) {
  const hitLeft = world.turkey.x + 14;
  let best = null;
  for (const obstacle of world.obstacles) {
    if (obstacle === first || obstacle.x + obstacle.width < hitLeft) continue;
    if (obstacle.x < first.x) continue;
    if (best === null || obstacle.x < best.x) best = obstacle;
  }
  return best;
}

/** Seconds until the turkey lands, from its current height and velocity. */
function timeToLand(turkey) {
  const a = 1300;
  const b = turkey.vy;
  const c = turkey.y - 558;
  const disc = b * b - 4 * a * c;
  if (disc < 0) return 0;
  return (-b + Math.sqrt(disc)) / (2 * a);
}

/**
 * What a decent player would do right now: jump tall things in good time,
 * slide under beams, dash through gravy, and time the kitchen's knife and
 * oven vent. Returns 'jump', 'slide', 'dash' or null.
 */
export function autopilotAction(world) {
  const turkey = world.turkey;
  if (turkey.dashingNow) return null;
  const obstacle = nextObstacle(world);
  if (!obstacle) return null;
  const gap = obstacle.x - (turkey.x + turkey.width);
  const closing = world.scrollSpeed;
  const secondsToReach = gap / Math.max(1, closing);

  // Airborne and sinking: spend the double jump only if the turkey would
  // land on the obstacle — work out where the obstacle will be when the
  // turkey comes down. The oven vent is wider than one jump's airtime, so
  // the turkey spends its second jump over a vent once the vent is close.
  // The carving knife never gets one (jumping into its swing is worse),
  // and neither does a beam.
  if (!turkey.onGround && turkey.jumpsUsed < 2 && turkey.vy > 50) {
    if (obstacle.kind === 'ovenvent' && gap < 120) return 'jump';
    const jumpable = OBSTACLES[obstacle.kind].beat === 'jump';
    if (jumpable) {
      const landIn = timeToLand(turkey);
      const leftAtLand = obstacle.x - closing * landIn;
      const rightAtLand = leftAtLand + obstacle.width;
      const wouldLandOnIt = leftAtLand < turkey.x + turkey.width - 14 && rightAtLand > turkey.x + 14;
      if (wouldLandOnIt) {
        const follower = obstacleAfter(world, obstacle);
        if (follower && follower.x - obstacle.x < 260) return null;
        return 'jump';
      }
    }
    return null;
  }
  if (!turkey.onGround) return null;

  // An obstacle already passing the turkey is not jumped for: the turkey
  // is either over it or about to be hit, and a fresh jump only wastes the
  // double jump the next obstacle needs.
  if (secondsToReach < 0) return null;

  if (obstacle.kind === 'beam') {
    if (secondsToReach < 0.5 && turkey.onGround) return 'slide';
    return null;
  }
  if (obstacle.kind === 'puddle') {
    // Dash late, so the burst still covers the turkey while it crosses the
    // puddle; the dash alone carries it 218 px, the puddle needs ~210 px.
    if (secondsToReach < 0.17 && turkey.dashReady) return 'dash';
    // A late jump: the turkey must still be airborne when the puddle ends.
    if (secondsToReach < 0.14 && turkey.onGround) return 'jump';
    return null;
  }
  if (obstacle.kind === 'knife') {
    // The blade sweeps down to the floor when it hangs straight, so the
    // turkey slides under it — a jump would carry it into the blade.
    if (secondsToReach < 0.35 && turkey.onGround) return 'slide';
    return null;
  }
  if (obstacle.kind === 'ovenvent') {
    // Jump late, then spend the double jump on the way down: the vent is
    // wider than one jump's airtime and its flame reaches high.
    if (secondsToReach < 0.3 && turkey.onGround) return 'jump';
    return null;
  }
  // Hay, fence, pumpkin, pot, rolling pin: jump late, so the turkey is still
  // rising as it meets the obstacle and lands past it.
  if (secondsToReach < 0.2 && turkey.onGround) return 'jump';
  return null;
}

/** Run the world forward `seconds`, steered by the autopilot. */
function playForward(world, seconds) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const events = world.step(STEP, autopilotAction(world));
    if (events & EVENT_CAUGHT || events & EVENT_ESCAPED) break;
  }
}

/** Run the world forward until `test` is true, at most `maxSeconds`. */
function playUntil(world, test, maxSeconds) {
  const steps = Math.floor(maxSeconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const events = world.step(STEP, autopilotAction(world));
    if (test(world)) break;
    if (events & EVENT_CAUGHT || events & EVENT_ESCAPED) break;
  }
}

/**
 * Set `world` to the named scene (title, farm, kitchen, escaped or caught;
 * any other name is title) and return the screen to draw over it.
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'title') {
    // A few seconds of the farmyard rolling behind the title card.
    playForward(world, 4);
    return { screen: SCREEN_TITLE };
  }
  if (name === 'farm') {
    // Play until the turkey can duck into a haystack, hide for a beat and
    // hold the frame: the farm shot shows the hideout, not just the run.
    playUntil(world, (w) => haystackHideoutReady(w) !== null, 30);
    if (haystackHideoutReady(world)) {
      world.step(STEP, 'slide');
      // Hold still while hidden: null steps keep the turkey in the hay
      // (the autopilot would jump and end the hideout early).
      for (let i = 0; i < 60 && world.hiding; i += 1) {
        const events = world.step(STEP, null);
        if (events & EVENT_CAUGHT || events & EVENT_ESCAPED) break;
      }
    } else {
      playForward(world, 14);
    }
    return { screen: SCREEN_PLAY };
  }
  if (name === 'kitchen') {
    // Play a real escape from the start into the late kitchen, so the
    // frame shows the kitchen at dusk — the window warmed to amber and
    // fireflies in the evening air. Then step until the turkey is back
    // on the ground: a frame caught mid-jump reads as if the bird were
    // running on the counter top, while the farmer stands on the floor
    // below.
    playUntil(world, (w) => w.distance >= 780, 200);
    for (let i = 0; i < 90 && !world.turkey.onGround; i += 1) {
      const events = world.step(STEP, autopilotAction(world));
      if (events & EVENT_CAUGHT || events & EVENT_ESCAPED) break;
    }
    return { screen: SCREEN_PLAY };
  }
  if (name === 'rest') {
    // Frame the kitchen-door rest stop: play until the pallet is
    // mid-screen, hold a beat, then step until the turkey is back on
    // the ground. (A check-only scene, not one of the four screenshots.)
    playUntil(world, (w) => w.restStop && w.restStop.x < 1000, 200);
    playForward(world, 1.0);
    for (let i = 0; i < 90 && !world.turkey.onGround; i += 1) {
      const events = world.step(STEP, autopilotAction(world));
      if (events & EVENT_CAUGHT || events & EVENT_ESCAPED) break;
    }
    return { screen: SCREEN_PLAY };
  }
  if (name === 'escaped') {
    // A whole real escape, from the farmyard to the woods.
    playUntil(world, (w) => w.escaped, 220);
    return { screen: SCREEN_OVER };
  }
  // Caught: a careless pilot that never jumps, so the farmer gets his bird.
  for (let i = 0; i < 600 / STEP; i += 1) {
    const events = world.step(STEP, null);
    if (events & EVENT_CAUGHT) break;
  }
  return { screen: SCREEN_OVER };
}
