// Gobble & Go! — the game loop, the screens, and the wiring between input,
// world, sound and rendering. `?shot=<name>&seed=<n>` stages a deterministic
// screenshot scene instead of the title screen (see shots.js).

import { BEST_DISTANCE_KEY, BEST_KEY, FIELD, STEP } from './config.js';
import { SoundBank } from './audio.js';
import { Input } from './input.js';
import { World, EVENT_CAUGHT, EVENT_CORN, EVENT_DECOY, EVENT_ESCAPED, EVENT_HIDE, EVENT_HIT, EVENT_PIE, EVENT_STAGE, EVENT_WISHBONE } from './world.js';
import { endHideout, hideTurkeyInHaystack } from './hiding.js';
import {
  SCREEN_OVER,
  SCREEN_PLAY,
  SCREEN_TITLE,
  drawButton,
  drawEnd,
  drawHUD,
  drawPaused,
  drawTitle,
  drawWorld,
} from './render.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const sound = new SoundBank();
const input = new Input(canvas);
const ui = { buttons: {} };

function readBest() {
  try {
    return Number(window.localStorage.getItem(BEST_KEY)) || 0;
  } catch {
    return 0;
  }
}

function saveBest(score) {
  try {
    window.localStorage.setItem(BEST_KEY, String(Math.floor(score)));
  } catch {
    /* best score is a nicety, never a failure */
  }
}

function readBestDistance() {
  try {
    return Number(window.localStorage.getItem(BEST_DISTANCE_KEY)) || 0;
  } catch {
    return 0;
  }
}

function saveBestDistance(distance) {
  try {
    window.localStorage.setItem(BEST_DISTANCE_KEY, String(Math.floor(distance)));
  } catch {
    /* best distance is a nicety, never a failure */
  }
}

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seed = Number(params.get('seed')) || 1;

const world = new World(seed);
world.best = readBest();
world.storedBest = world.best; // the stored best, untouched by staged shots
world.bestDistance = readBestDistance();

let screen = SCREEN_TITLE;
let paused = false;
let shotMode = false;
let accumulator = 0;
let lastTime = performance.now();
// When the end screen appeared: Space/click restarts are ignored for the
// first 0.8 s, so a key still held from the run cannot instantly restart.
let overAt = 0;

if (shotName) {
  // Screenshot mode: stage the named scene and hold it still.
  shotMode = true;
  const staged = stageShot(shotName, world);
  screen = staged.screen;
  world.best = Math.max(world.best, Math.floor(world.score));
  world.bestDistance = Math.max(world.bestDistance, Math.floor(world.distance));
}

/** Start a fresh run. */
function startGame() {
  world.reset();
  world.best = readBest();
  world.storedBest = world.best;
  world.bestDistance = readBestDistance();
  screen = SCREEN_PLAY;
  paused = false;
  sound.unlock();
  sound.startMusic();
  sound.gobble();
}

function handleAction(action) {
  sound.unlock();
  if (action === 'mute') {
    sound.muted = sound.toggleMute();
    return;
  }
  if (screen === SCREEN_TITLE) {
    if (action === 'start' || action === 'jump') startGame();
    return;
  }
  if (screen === SCREEN_OVER) {
    // R restarts at once; Space/Enter wait 0.8 s so a stray press from the
    // run just lost cannot instantly throw the end screen away.
    if (action === 'restart') startGame();
    else if ((action === 'jump' || action === 'start') && performance.now() - overAt >= 800) startGame();
    return;
  }
  if (action === 'pause') {
    paused = !paused;
    if (paused) sound.stopMusic();
    else sound.startMusic();
    return;
  }
  // jump / slide / dash are movement: they stay queued and the frame loop
  // applies (and sounds) them, so one key press is exactly one move.
}

input.onAction = handleAction;
input.onPoint = (x, y) => {
  sound.unlock();
  for (const button of Object.values(ui.buttons)) {
    if (x >= button.x && x <= button.x + button.width && y >= button.y && y <= button.y + button.height) {
      if (screen === SCREEN_TITLE) startGame();
      else if (screen === SCREEN_OVER) startGame();
      else if (paused) paused = false;
      return;
    }
  }
  if (screen === SCREEN_TITLE || screen === SCREEN_OVER) {
    // A click on the end screen restarts too — but not in the first 0.8 s
    // (the button above still works at once).
    if (screen === SCREEN_OVER && performance.now() - overAt < 800) return;
    startGame();
    return;
  }
  if (paused) {
    paused = false;
    return;
  }
  if (world.turkey.jump()) sound.jump();
};

function handleEvents(events) {
  if (events & EVENT_CORN) sound.pickup();
  if (events & EVENT_WISHBONE) sound.wishbone();
  if (events & EVENT_PIE) sound.pickup();
  if (events & EVENT_HIDE) sound.hide();
  if (events & EVENT_DECOY) sound.decoy();
  if (events & EVENT_HIT) {
    sound.thud();
    if (world.farmer.distanceToTurkey < 200) sound.alarm();
  }
  if (events & EVENT_STAGE) sound.gobble();
  if (events & EVENT_CAUGHT) {
    sound.stopMusic();
    sound.sting();
    screen = SCREEN_OVER;
    overAt = performance.now();
    if (world.score > world.best) {
      world.best = Math.floor(world.score);
      saveBest(world.best);
    }
    if (Math.floor(world.distance) > world.bestDistance) {
      world.bestDistance = Math.floor(world.distance);
      saveBestDistance(world.bestDistance);
    }
  }
  if (events & EVENT_ESCAPED) {
    sound.stopMusic();
    sound.fanfare();
    screen = SCREEN_OVER;
    overAt = performance.now();
    if (world.score > world.best) {
      world.best = Math.floor(world.score);
      saveBest(world.best);
    }
    if (Math.floor(world.distance) > world.bestDistance) {
      world.bestDistance = Math.floor(world.distance);
      saveBestDistance(world.bestDistance);
    }
  }
}

function frame(now) {
  const dt = Math.min(0.1, (now - lastTime) / 1000);
  lastTime = now;
  ui.buttons = {};

  if (!shotMode && screen === SCREEN_PLAY && !paused) {
    accumulator += dt;
    while (accumulator >= STEP) {
      accumulator -= STEP;
      const actions = input.drain();
      let action = actions.length > 0 ? actions[actions.length - 1] : null;
      // A slide beside a haystack is a hideout, not a slide; jump or dash
      // ends one instead of acting. (world.step does the same check, so
      // the staged shots and the autopilot hide the same way.)
      if (action === 'slide' && hideTurkeyInHaystack(world)) {
        sound.hide();
        action = null;
      } else if (action === 'slide' && world.hiding) {
        action = null;
      } else if ((action === 'jump' || action === 'dash') && world.hiding) {
        endHideout(world);
        action = null;
      }
      // Apply movement here (and sound it) so one press is one move.
      if (action === 'jump') {
        if (world.turkey.jump()) sound.jump();
        action = null;
      } else if (action === 'slide') {
        if (world.turkey.slide()) sound.slide();
        action = null;
      } else if (action === 'dash') {
        if (world.turkey.dash()) sound.dash();
        action = null;
      }
      const events = world.step(STEP, action);
      handleEvents(events);
      if (screen !== SCREEN_PLAY) break;
    }
    // Oven-vent warning: a vent whose flame is about to roar hisses once,
    // so the player hears the flare-up coming before it can burn.
    if (screen === SCREEN_PLAY) {
      for (const obstacle of world.obstacles) {
        if (obstacle.kind !== 'ovenvent') continue;
        if (world.ventCharging(obstacle, world.time)) {
          if (!obstacle.warned) {
            obstacle.warned = true;
            sound.hiss();
          }
        } else {
          obstacle.warned = false;
        }
      }
    }
    if (screen === SCREEN_PLAY) input.drain();
  } else {
    input.drain();
  }

  // Draw.
  ctx.clearRect(0, 0, FIELD.width, FIELD.height);
  drawWorld(ctx, world, now / 1000);
  if (screen === SCREEN_PLAY) {
    drawHUD(ctx, world, sound.muted);
    if (paused) drawPaused(ctx, sound.muted);
  } else if (screen === SCREEN_TITLE) {
    drawTitle(ctx, world, ui, now / 1000);
  } else if (screen === SCREEN_OVER) {
    drawHUD(ctx, world, sound.muted);
    drawEnd(ctx, world, ui, now / 1000);
  }

  if (!shotMode) requestAnimationFrame(frame);
}

// In screenshot mode, draw once and stop: the frame is deterministic.
if (shotMode) {
  ui.buttons = {};
  ctx.clearRect(0, 0, FIELD.width, FIELD.height);
  drawWorld(ctx, world, 1.0);
  if (screen === SCREEN_PLAY) drawHUD(ctx, world, true);
  else if (screen === SCREEN_TITLE) drawTitle(ctx, world, ui, 1.0);
  else if (screen === SCREEN_OVER) {
    drawHUD(ctx, world, true);
    drawEnd(ctx, world, ui, 1.0);
  }
  document.title = `Gobble & Go! — shot ${shotName}`;
} else {
  requestAnimationFrame(frame);
}
