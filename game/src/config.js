// Gobble & Go! — every tuning number and colour in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to
// the window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720, groundY: 620 };

/** The simulation's fixed step, in seconds: 60 updates a second. */
export const STEP = 1 / 60;

/** How many pixels of run make one metre of escape. */
export const PX_PER_METRE = 50;

/** Distance, in metres, where the turkey is finally free. */
export const ESCAPE_DISTANCE = 850;

export const TURKEY = {
  x: 280,
  width: 86,
  height: 62,
  runSpeed: 380,
  maxSpeed: 560,
  speedPerMetre: 0.15,
  jumpVelocity: -880,
  doubleJumpVelocity: -760,
  gravity: 2600,
  // Slide lasts 0.8 s: the window for sliding under a beam or the carving
  // knife is generous, so a slide started a beat early still covers the
  // whole danger zone.
  slideSeconds: 0.8,
  dashSeconds: 0.4,
  dashMultiplier: 1.6,
  dashCooldown: 2.0,
  invulnerableSeconds: 1.5,
};

export const FEATHERS = 4; // lives, shown as feathers in the HUD

/** Haystack hideouts: duck into a haystack and the farmer loses the
 * trail. A hideout lasts 2.5 s at most, then a 6 s cooldown before the
 * turkey can hide again; each hide pushes the farmer back 80 px. */
export const HIDE = {
  seconds: 2.5,
  cooldown: 6,
  fallBack: 80,
  searchSeconds: 1.5,
};

/** Acorn decoys: pick up an acorn in the farmyard or the barn and the
 * turkey carries one; when the farmer closes within triggerRange it is
 * tossed over the shoulder on its own — the farmer chases the acorn and
 * searches for distractSeconds while the turkey runs on. One carried at
 * a time, cooldown seconds between throws. */
export const DECOY = {
  triggerRange: 330,
  distractSeconds: 2,
  cooldown: 5,
  maxCarried: 1,
  fallBack: 120,
};

/** The kitchen-door rest stop: a safe pallet with two pumpkin pies at
 * 510 m, just before the kitchen door (the kitchen starts at 550 m), so
 * a run that has been losing feathers gets some back before the hardest
 * stretch. Both pies sit on the pallet, one at its middle and one at
 * its far end, so a turkey running the pallet on the ground collects
 * both. Fixed distance, fixed offset — no random numbers, so placing it
 * never reshuffles the obstacle layout behind it. */
export const REST = {
  at: 510,
  offsetX: 240, // clear of an obstacle spawning in the same step
  width: 170,
};

/** The farmer's gap behind the turkey, in pixels, by feathers lost. He
 * starts well off the left edge (gap 320 puts him out of sight), so the
 * opening reads as a head start, not a chase already lost. */
export const FARMER = {
  gapFull: 320,
  gapPerFeatherLost: 75,
  lungeSeconds: 0.5,
};

/** The carving knife's swing: a gentler arc than the farmyard's hazards,
 * so the blade's sweep stays readable and a slide covers the whole zone. */
export const KNIFE = {
  swing: 0.55, // radians each way from straight down
  rate: 1.8, // radians per second
  pivotY: 330,
  length: 260,
};

/** Stages of the escape: farmyard, barn, kitchen, then the woods. */
export const STAGES = [
  {
    id: 'farmyard',
    name: 'THE FARMYARD',
    from: 0,
    skyTop: '#ffbe63',
    skyMid: '#ffd98a',
    skyBottom: '#ffefd0',
    sun: '#ff9d2e',
    hillFar: '#c2d184',
    hillNear: '#8fb45a',
    ground: '#a86f35',
    groundDark: '#7d5023',
    accent: '#7a9e3f',
    tip: 'Jump the hay, dodge the pumpkins!',
    obstacles: ['hay', 'fence', 'puddle', 'pumpkin'],
  },
  {
    id: 'barn',
    name: 'THE BARN',
    from: 250,
    skyTop: '#dd7439',
    skyMid: '#f2a95c',
    skyBottom: '#f8d08a',
    sun: '#ff6b35',
    hillFar: '#cf9250',
    hillNear: '#a86f35',
    ground: '#8a5a30',
    groundDark: '#6f4523',
    accent: '#c98f2e',
    tip: 'Slide under the beams!',
    obstacles: ['hay', 'fence', 'beam', 'pumpkin', 'puddle'],
  },
  {
    id: 'kitchen',
    name: 'THE KITCHEN',
    from: 550,
    skyTop: '#2e2138',
    skyMid: '#4a2f4d',
    skyBottom: '#6b3f5e',
    sun: '#f5e6c8',
    hillFar: '#4a2f4d',
    hillNear: '#3a2438',
    ground: '#6b4a33',
    groundDark: '#4e3423',
    accent: '#d94f30',
    tip: 'Dodge the oven and the carving knife!',
    obstacles: ['ovenvent', 'knife', 'pot', 'rollingpin'],
  },
  {
    id: 'woods',
    name: 'THE WOODS — FREEDOM!',
    from: 850,
    skyTop: '#5da24e',
    skyMid: '#a8d68a',
    skyBottom: '#dff0b8',
    sun: '#fff3b0',
    hillFar: '#7fae62',
    hillNear: '#5d8a3c',
    ground: '#5d7a3a',
    groundDark: '#48602c',
    accent: '#2e7d32',
    tip: 'Almost free — keep running!',
    obstacles: [],
  },
];

/** Obstacle shapes. `kind` decides how the turkey beats it. */
export const OBSTACLES = {
  hay: { width: 76, height: 56, beat: 'jump', points: 5 },
  fence: { width: 26, height: 48, beat: 'jump', points: 5 },
  puddle: { width: 90, height: 16, beat: 'jump', slip: true, points: 5 },
  pumpkin: { width: 54, height: 50, beat: 'jump', rolls: true, points: 5 },
  beam: { width: 90, height: 26, top: 44, beat: 'slide', points: 10 },
  ovenvent: { width: 80, height: 22, beat: 'time', flame: true, points: 10,
    // A flame shorter than this is simmering embers: it looks hot but does
    // not burn, so the vent has a real safe window every breath.
    dangerMin: 32 },
  knife: { width: 30, height: 260, beat: 'slide', swing: true, points: 15 },
  pot: { width: 74, height: 62, beat: 'jump', points: 10 },
  rollingpin: { width: 66, height: 26, beat: 'jump', rolls: true, points: 10 },
};

export const CORN = { size: 26, points: 10, wishbonePoints: 50, piePoints: 25 };

export const SPAWN = {
  firstGap: 500,
  minGap: 520,
  maxGap: 820,
  // The first 100 m are gentler: wider gaps while the player finds the
  // rhythm, before the normal spacing takes over.
  earlyMinGap: 720,
  earlyMaxGap: 1060,
  // The kitchen is gentler too: wider gaps between the knife, the vents
  // and the pots, so a mistimed move has room to recover.
  kitchenMinGap: 700,
  kitchenMaxGap: 1050,
  cornChance: 0.55,
  wishboneEvery: 7, // every 7th corn row is a golden wishbone instead
  pieChance: 0.12,
  acornChance: 0.18, // an acorn lying on the ground, free for the running
};

export const PALETTE = {
  turkey: '#8a5230',
  turkeyDark: '#6b3d22',
  turkeyLight: '#b5773a',
  tail: ['#a0522d', '#d2691e', '#e8a33c', '#c96a2e', '#8a4b2a'],
  head: '#e8dcc8',
  wattle: '#e5534b',
  beak: '#f2a541',
  farmerShirt: '#c0392b',
  farmerOveralls: '#3a5a8c',
  farmerSkin: '#e8b98a',
  farmerHat: '#d9b36a',
  knifeBlade: '#d7dde6',
  knifeHandle: '#5b3a1e',
  corn: '#f2c94c',
  cornHusk: '#7a9e3f',
  // Gravy: dark rich base against the dirt, bright gold surface and rim,
  // so a puddle reads from far away instead of melting into the ground.
  gravyDeep: '#3d1e05',
  gravySurface: '#c97b1e',
  gravyRim: '#ffd94a',
  panel: 'rgba(43, 24, 12, 0.93)',
  text: '#fff8ec',
  muted: '#d8c9a8',
  danger: '#ff5a3c',
  gold: '#ffd94a',
};

export const FONT = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';

/** Where the best escape is kept between visits (this browser only). */
export const BEST_KEY = 'gobble-and-go.best';

/** Where the best distance is kept between visits (this browser only). */
export const BEST_DISTANCE_KEY = 'gobble-and-go.best-distance';
