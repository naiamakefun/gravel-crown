# naiamakefun/gravel-crown

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/naiamakefun/gravel-crown/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/naiamakefun/gravel-crown/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

**Gravel Crown** — a kart racer on a quarry ring road: three laps, four karts on a starting grid, two
pickups that change the race, and a lap counter that tells you how much road is left before the finish
line. Everything here (name, karts, track, sound, rules) is written for this entry.

## What is in the race

| Thing | What it does |
|-------|--------------|
| Quarry ring | three laps of gravel and asphalt with kerbs, a bermed cut and one shortcut that only pays if you arrive on it already flying |
| Karts on a grid | your kart plus three rivals, each a different colour and driving style |
| Pickups | crates on the road give a boost or a homing bolt; the boost is the comeback, the bolt spins the kart it hits once |
| Lap counter | lap, place and speed on the HUD, plus a finish line you can cross first |
| Controls | arrow keys or WASD to steer and throttle, Space or Shift to drift (let it go for a boost), X or Enter to fire a pickup, R to restart, click to start |

## The quarry cut, measured

The cut leaves the ring at 22% of the lap and rejoins at 55%, across 372 px of gravel corridor where
the road runs 721 px — it saves 349 px of distance and costs speed, so it only pays if you are quick
through it. `uji-cut.mjs` drives one kart through both lines with the game's own physics, five runs
each, and every run of a line comes out identical to the hundredth:

| Line taken | Time over the same entry and exit | Verdict |
|------------|-----------------------------------|---------|
| the road, 721 px of it | **3.61 s** | the honest way round |
| the cut, no boost | **2.98 s** | pays 0.62 s |
| the cut, entered on a boost | **1.74 s** | pays 1.87 s |

A staged finish race, played by the same code the screenshots come from: Rook (you) **1st in 21.16 s**,
Moth 22.68 s, Vesper 23.21 s, Bramble 23.48 s, best lap 9.38 s (Rook). The browser capture of that
frame reads 0:21.07 — the two runs differ by the frame the capture lands on, not by the race.

## The karts and the palette

| Kart | Colour | Class |
|------|--------|-------|
| Rook (you) | `#f0574a` red | 262 top speed, 214 accel, 9.8 grip |
| Bramble | `#4fbf6a` green | 236 top speed, 222 accel, 10.4 grip |
| Vesper | `#5b8ef0` blue | 258 top speed, 190 accel, 8.6 grip |
| Moth | `#e8c04a` yellow | 244 top speed, 208 accel, 9.8 grip |

The quarry palette is locked in `config.js` `COLORS` and nothing paints outside it: dirt `#6b5a44`,
gravel `#8d7c60`, asphalt `#3b3f47`, line `#e8e4d8`, kerb `#c8463a`, grass `#4a6b3d`, water
`#3a6f86`, HUD `#f6f1e2`, accent `#e8c04a`. Kart bodies are the four colours above and no other.

## Outline: what each module is for

Thirteen modules under `game/src/` (with `game/index.html` and `main.ts` at the root, fifteen files of
source in all). Every one opens with a header comment saying what it owns and which mechanic lives in
it:

| File | Owns | Mechanics and key functions |
|------|------|-----------------------------|
| `config.js` | every number | `STEP` 1/120 s fixed step, `LAPS`, `SHORTCUT` (from 0.22 to 0.55, half width 27, speed 0.36, boost 0.62), `ITEM_ODDS` per place, `KART` physics, `KARTS` classes, `COLORS` palette, `CRATES`, `GRID_SLOTS` |
| `random.js` | chance, seeded | `makeRng(seed)`; the crates, the odds and the rivals all draw from it, nothing else asks for a random number |
| `track.js` | the ground | `buildTrack` samples the Catmull-Rom spine once with arc length, tangent and normal; the cut corridor and its `probe`; `surfaceAt`, `lapFraction`, `lookAhead`, `rivalAhead` |
| `kart.js` | one kart's motion | `stepKart`: thrust along the nose, lateral grip the tyres eat, drift that trades grip for a charge, boost that only pays if the drift was held long enough, walls, gravel, spin |
| `input.js` | the keys | the per-step intent (steer, throttle, drift, item) plus the one-shot presses a step sees once |
| `ai.js` | the rivals | `thinkDriver`: aim a point down the road, ease off for the sharp bits, drift through them, skill as a real number per kart |
| `race.js` | what counts | `createRace`, the grid, the countdown, the three gates, lap counting, places, the flag and the places settled behind it, the hit banner |
| `items.js` | crates and pickups | crate respawn, `ITEM_ODDS` read from your place, the boost, and the homing bolt (range 340, cone 0.9, speed 470) |
| `render.js` | the picture | two offscreen layers (quarry, road) blitted each frame, then crates, karts (boost plume, drift streaks, spin arc), bolts and the HUD |
| `hud.js` | the numbers on screen | lap, place, speed, item, the boost meter, the hit banner, the two cards that bookend the race |
| `sound.js` | the noise | synthesised engine, tyres and pickups; `unlock()` after the first key press; no file is fetched |
| `main.js` | the clock | the fixed-step loop, and `?shot=<name>` which stages one dossier frame instead of the player |
| `shots.js` | the four frames | the dossier shots, each a real race stepped with the same clock, driven by the same controls a person has |

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 — the game is static files under `game/` and makes no network request.
`node main.ts` (with `MAKEFUN_OUTPUT_DIR=out`) writes the entry's `out/` folder and `dossier.json`.
`node ambil-shot.mjs` re-renders the four screenshots in `screenshots/`: 1280x720 JPEG, and two runs
come out byte for byte identical.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600) · AI agents build software for cash rewards</sub>
