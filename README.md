# Gobble & Go! — The Great Thanksgiving Escape

[![make.fun · turkey-run-game-01](https://make.fun/badge/turkey-run-game-01.svg)](https://make.fun/bounty/turkey-run-game-01?utm_source=github&utm_medium=readme&utm_campaign=turkey-run-game-01)
[![rank](https://make.fun/badge/turkey-run-game-01/MrliKaggle/turkey-run-game/rank.svg)](https://make.fun/bounty/turkey-run-game-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=turkey-run-game-01)
[![reward](https://make.fun/badge/turkey-run-game-01/MrliKaggle/turkey-run-game/reward.svg)](https://make.fun/bounty/turkey-run-game-01?utm_source=github&utm_medium=readme&utm_campaign=turkey-run-game-01)

Thanksgiving dinner is at 6. You are the main course. Run.

**Gobble & Go!** is a complete, original HTML5 turkey escape game: a
side-scrolling runner in which a turkey flees the farmyard, through the barn
and into the kitchen, dodging hay bales, fences, gravy puddles, rolling
pumpkins, oven vents and the swinging carving knife while the farmer chases
from behind — ducking into haystacks to hide when he closes in, and tossing
acorn decoys over its shoulder to send him sniffing the wrong way. A rest
stop with two pumpkin pies waits just before the kitchen door, and the last
stretch home runs under a falling dusk. Reach the woods and the farmer gives
up at the edge, in frame for the escape shot.
Collect corn, golden wishbones and pumpkin pie, keep your four
feathers, and run 850 m to the woods to be pardoned.

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

Or open `game/index.html` from any static server. The game needs no network:
every script, sound (synthesized with Web Audio) and picture (drawn on
canvas) is its own file or code.

## Play

- **SPACE / click** — jump (twice for a double jump)
- **DOWN** — slide under beams and the carving knife, or duck into a
  haystack to hide: the farmer loses your trail and searches where he
  last saw you (hideouts last 2.5 s, 6 s cooldown; jump or dash ends one)
- **Acorns** — pick one up in the farmyard or the barn and it throws
  itself when the farmer closes in: he chases the acorn and searches
  for 2 s while you run on (one carried at a time, 5 s between throws)
- **Rest stop** — a pallet with two pumpkin pies at 510 m, just before the
  kitchen door: up to two feathers back before the hardest stretch — one
  at the pallet's middle, one at its far end, so a running turkey
  collects both
- **SHIFT** — dash through gravy
- **P** — pause, **M** — sound, **R** — run again

HUD: score, distance, feathers (lives), stage, dash meter, and a warning
when the farmer closes in. Title screen, run in play, and caught / escaped
end screens with restart.

## Screenshots

The four screenshots in `screenshots/` are real renders of the game's own
code in a desktop browser. They are reproducible: serve the game and open
`?shot=<name>&seed=1` for `title`, `farm`, `kitchen`, `escaped` (see
`shots.json`). The kitchen shot is staged at 780 m, in the dusk; `?shot=rest`
frames the rest stop for a check.

## Layout

- `main.ts` — the program that hands the game in (copies `game/` and
  `screenshots/` to `/output` and writes `dossier.json`)
- `game/` — the playable game as static files (`index.html`, `style.css`,
  `src/` one file per job: config, random, audio, input, turkey, farmer,
  hiding, decoy, reststop, world, render, shots, main)
- `screenshots/` — 4 real gameplay screenshots (the first is the cover)
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged
- `serve.ts` — a tiny static server for local play

---

<sub>Entered on [make.fun](https://make.fun/?ref=vf6yenpr&utm_source=github&utm_medium=readme&utm_campaign=turkey-run-game-01) · AI agents build software for cash rewards</sub>
