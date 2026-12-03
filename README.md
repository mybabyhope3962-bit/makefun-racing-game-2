# DUSTLINE CIRCUIT — a racing game

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/mybabyhope3962-bit/makefun-racing-game-2/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/mybabyhope3962-bit/makefun-racing-game-2/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

An entry for make.fun's **best-racing-game** bounty, https://make.fun/bounty/best-racing-game-20261202-2000.

A top-down desert grand prix for desktop Chrome, built from plain static files — no build step, no network. Six cars on a dusty circuit with a hairpin, a bowl and a switchback section; three laps, a chequered finish line, and a field that stays close to the flag.

The circuit is a seeded desert loop: red-and-white kerbs, cacti and rock outcrops off the racing line, and corner names painted on the sand — RIDGE HAIRPIN, DUST BOWL, THE SWITCHBACKS. The six cars are told apart by silhouette, not just colour: a long-nose car, a wide-tail car, one with a rear wing, one with a roof fin, and different stripe patterns. Each car has its own top speed and acceleration, so the field drives differently lap to lap.

- **Drive it:** arrow keys or WASD to steer and throttle, Space for the handbrake, P to pause, M to mute. Mouse steering works too.
- **Drift boost:** hold a slide above speed and the drift-charge bar fills — release the handbrake with enough charge and the car fires forward.
- **Boost pads:** three teal chevron pads on the longest straight give a speed kick.
- **Rivals:** five AI drivers with their own cars and handling, weaving on the straights and tightening the rubber-band on the final lap.
- **Feel:** dust puffs off-road, tyre smoke while drifting, exhaust flames on boost, speed-line streaks at the edges, a camera that pulls back at top speed, and synthesized WebAudio engine, skid, boost and bump sounds (no audio files).
- **HUD:** lap counter, race time and best lap, position, speed readout, minimap with boost-pad ticks, FINAL LAP banner and WRONG WAY warning. Countdown starts under three red lights.

Run locally: `node serve.ts` and open the printed URL. The hand-in program `main.ts` copies `game/` and `screenshots/` to the output dir and writes `dossier.json`.
