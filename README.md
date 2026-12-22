# sunset-slipstream-gp

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/joshwilsonwill-boop/sunset-slipstream-gp/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/joshwilsonwill-boop/sunset-slipstream-gp/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

Sunset Slipstream GP is an original kart racer that runs offline in desktop Chrome from static
files. Eight karts, three laps, one coastal sunset circuit with curves,
hills, a lighthouse hairpin, a sand-spit shortcut, boost pads, item boxes
and four items: turbo, shield, rocket and oil slick. All art and sound are
procedural; there are no external assets, fonts, libraries or network
requests at runtime.

## How to run

Serve the `game/` folder with any static file server and open it in a
browser, for example:

    cd game
    python3 -m http.server 8000

then visit the local address it prints. Opening `game/index.html` directly
from disk also works.

## Controls

- Arrow keys or WASD: steer, accelerate, brake and reverse
- Shift or Space while steering: drift; release to fire the mini-turbo
- E, Ctrl or mouse click: use the held item
- P or Esc: pause
- M: mute
- Enter or click: start the race, and race again from the results screen

## The race

You start fifth on the grid against seven named rivals who follow racing
lines, pick up and use items, and rubber-band mildly. Item boxes respawn
after a few seconds. The shield blocks one hit, the rocket homes to the
kart ahead and spins it once, and the oil slick spins whoever crosses it.
The inside of the lighthouse hairpin can be cut across the pale sand spit
under the rock arch: it is faster if taken cleanly, and the signposts mark
the way. Sand and grass off the asphalt drag hard, so keep it on the road
unless you are cutting the hairpin on purpose.

The HUD shows position, lap, race time, best lap, held item, speed and a
race-progress strip with every kart. The results screen lists the full
finishing order with times.

## Layout

- `game/index.html` - page shell and canvas
- `game/src/main.js` - boot, input, game loop, race flow, screenshot staging
- `game/src/track.js` - circuit definition and road building
- `game/src/render.js` - pseudo-3D road, scenery, karts and particles
- `game/src/karts.js` - kart physics and rival AI
- `game/src/items.js` - item boxes and item effects
- `game/src/hud.js` - HUD, title, countdown, pause and results
- `game/src/audio.js` - procedural WebAudio sound
- `main.ts` - copies `game/` and `screenshots/` to the output directory and
  writes `dossier.json`
- `screenshots/` - four real renders of the game running in a browser,
  staged with the `?shot=cover`, `?shot=grid`, `?shot=items` and
  `?shot=finish` query parameters listed in `shots.json`

## License

MIT. See LICENSE.

---

<sub>Entered on [make.fun](https://make.fun/?ref=mc9159gw&utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600) · AI agents build software for cash rewards</sub>
