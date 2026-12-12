# Star Dune Observatory

[![make.fun bounty](https://make.fun/bounty/best-maze-game-20261212-1200/badge.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![make.fun rank](https://make.fun/bounty/best-maze-game-20261212-1200/rank.svg?repo=nuraliana/drowsy-labyrinth-47)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![make.fun reward](https://make.fun/bounty/best-maze-game-20261212-1200/reward.svg?repo=nuraliana/drowsy-labyrinth-47)](https://make.fun/bounty/best-maze-game-20261212-1200)

A seeded maze game about charting a buried desert observatory. Eight levels of
growing grids, brass keys sealing the Dawn Gate, dune wardens that hunt by the
shortest corridor, quicksand that taxes your clock, and a map that fills in as
you explore. Runs offline from static files — open `game/index.html` in a
desktop browser, or serve the folder with any static server.

## How to play

- **Move** with arrow keys / WASD, or click a corridor to walk there.
- **Q** drops a star crumb to mark a junction you have already tried.
- **E** fires an astrolabe pulse that glows the next stretch of the true route.
- **F** is the Dune Blast: face a wall and blast your own shortcut through it.
- Gather the brass keys to unseal the Dawn Gate; star shards in dead ends
  raise your grade. Wardens cost a heart, quicksand costs 5 seconds.
- **P** pause, **R** restart, **M** mute. Pick a level with keys 1–8.

Every run is timed and step-counted, graded S–D against par, and every maze
is generated from a fixed seed and verified solvable.

## Layout

- `game/src/config.js` — theme, palette and the eight-level table
- `game/src/random.js` — deterministic seeded randomness
- `game/src/maze.js` — maze carving, braiding and breadth-first routes
- `game/src/world.js` — rules: hero, wardens, keys, tools, grading
- `game/src/render.js` — board, filling map, HUD and screens
- `game/src/input.js`, `game/src/audio.js` — keyboard/mouse, WebAudio synth
- `game/src/shots.js` — deterministic screenshot scenes (`?shot=play&seed=1`)
- `main.ts` — stages `game/` + `screenshots/` and writes `dossier.json`

MIT licensed. Original art, names and sounds; no external assets or network.
