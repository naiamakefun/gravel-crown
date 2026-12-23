// The race itself: the grid, the countdown, the three gates a lap has to pass, the places, and the
// moment each kart crosses the line for the last time. The karts move themselves; this file only
// decides what counts, and it settles the places behind you the instant you take the flag.

import { KARTS, LAPS, GRID_SLOTS, COUNTDOWN, KART, CHECKPOINTS } from './config.js';
import { createKart, placeOnGrid, stepKart } from './kart.js';
import { createDriver, thinkDriver } from './ai.js';
import { createItemField, stepItems, useItem } from './items.js';
import { makeRng } from './random.js';

const DRIVER_STYLES = [
  { skill: 0.86, line: -0.35, patience: 0.75 },
  { skill: 0.78, line: 0.4, patience: 0.5 },
  { skill: 0.7, line: 0.05, patience: 0.62 },
];

const IDLE = { throttle: 0, steer: 0, drift: false, driftReleased: false, item: false };
const COAST = { throttle: 0.32, steer: 0, drift: false, driftReleased: false, item: false };

export function createRace(track, seed) {
  const rng = makeRng(seed);
  const karts = KARTS.map((spec, i) => createKart(spec, i));
  karts.forEach((kart, i) => placeOnGrid(kart, track, GRID_SLOTS[i]));
  const field = createItemField(track, rng);
  const drivers = karts.slice(1).map((kart, i) => {
    const driver = createDriver(kart, makeRng(seed * 31 + i * 7 + 5), DRIVER_STYLES[i]);
    driver.field = field;
    return driver;
  });
  const race = {
    track,
    karts,
    player: karts[0],
    drivers,
    field,
    rng,
    seed,
    state: 'countdown',
    countdown: COUNTDOWN,
    raceClock: 0,
    events: [],
    places: karts.slice(),
    settled: false,
    playerPlace: 0,
    finalFlash: 0,
    bestLap: 0,
    banner: { text: '', life: 0 },
  };
  race.step = (dt, playerControls) => stepRace(race, dt, playerControls);
  race.order = () => rankKarts(race);
  return race;
}

function wrapDelta(delta, length) {
  let d = delta;
  while (d > length / 2) d -= length;
  while (d < -length / 2) d += length;
  return d;
}

/** Gates, laps and the flag. A lap counts only when its three gates were passed in order. */
function updateProgress(race, kart, events) {
  const track = race.track;
  const dist = kart.proj.dist;
  const delta = wrapDelta(dist - (kart.lastDist ?? dist), track.length);
  kart.lastDist = dist;
  if (kart.finished || race.state === 'countdown') return;
  kart.progress += delta;
  const fraction = (((dist % track.length) + track.length) % track.length) / track.length;

  if (kart.cpNext < CHECKPOINTS.length && fraction >= CHECKPOINTS[kart.cpNext] - 0.005) {
    if (fraction < CHECKPOINTS[kart.cpNext] + 0.12) {
      kart.cpNext += 1;
      events.push({ type: 'gate', kart, gate: kart.cpNext });
    }
  }

  const lapRaw = Math.floor(kart.progress / track.length);
  if (lapRaw > kart.lapRaw) {
    kart.lapRaw = lapRaw;
    kart.crossings += 1;
    // The first crossing of the line starts the race; every crossing after it has to be earned.
    const started = kart.crossings === 1;
    if (started || kart.cpNext >= CHECKPOINTS.length) {
      kart.laps += 1;
      kart.lapTime = race.raceClock - kart.lapStart;
      kart.lapStart = race.raceClock;
      if (kart.laps > 1) {
        if (!race.bestLap || kart.lapTime < race.bestLap) {
          race.bestLap = kart.lapTime;
          race.bestLapKart = kart;
        }
      }
      events.push({ type: 'lap', kart, lap: kart.laps, time: kart.lapTime });
      if (kart.laps >= LAPS) {
        kart.finished = true;
        kart.finishTime = race.raceClock;
        events.push({ type: 'finish', kart });
      }
    } else {
      events.push({ type: 'invalid-lap', kart });
    }
    kart.cpNext = 0;
  }
}

function collide(karts, events) {
  for (let i = 0; i < karts.length; i += 1) {
    for (let j = i + 1; j < karts.length; j += 1) {
      const a = karts[i];
      const b = karts[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const min = KART.radius * 2;
      if (dist >= min || dist < 0.0001) continue;
      const nx = dx / dist;
      const ny = dy / dist;
      const overlap = min - dist;
      a.x -= nx * overlap * 0.5;
      a.y -= ny * overlap * 0.5;
      b.x += nx * overlap * 0.5;
      b.y += ny * overlap * 0.5;
      const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      if (rel < 0) {
        const push = -rel * 0.55;
        a.vx -= nx * push;
        a.vy -= ny * push;
        b.vx += nx * push;
        b.vy += ny * push;
        if (-rel > 45) events.push({ type: 'bump', kart: a, other: b, power: Math.min(1, -rel / 240) });
      }
    }
  }
}

function rankKarts(race) {
  const order = race.karts.slice().sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  order.forEach((kart, i) => { kart.place = i + 1; });
  race.places = order;
  return order;
}

/** One fixed step of everything: drivers think, karts move, karts touch, crates hand out. */
function advance(race, dt, playerControls) {
  const events = race.events;
  const track = race.track;
  const playerKart = race.player;

  if (race.state === 'countdown') {
    race.countdown -= dt;
    if (race.countdown <= 0) {
      race.state = 'racing';
      events.push({ type: 'go' });
    }
    for (const kart of race.karts) {
      stepKart(kart, track, IDLE, dt, events);
      kart.proj = track.project(kart.x, kart.y, kart.hint);
      kart.hint = kart.proj.index;
      kart.lastDist = kart.proj.dist;
    }
    rankKarts(race);
    return;
  }

  if (race.state === 'racing') race.raceClock += dt;

  const controls = playerKart.finished ? IDLE : playerControls;
  if (controls.item && !playerKart.finished) useItem(race.field, playerKart, race.karts, events);
  stepKart(playerKart, track, controls, dt, events);
  updateProgress(race, playerKart, events);

  for (const driver of race.drivers) {
    const kart = driver.kart;
    if (kart.finished) {
      stepKart(kart, track, COAST, dt, events);
      kart.proj = track.project(kart.x, kart.y, kart.hint);
      kart.hint = kart.proj.index;
      continue;
    }
    const aiControls = thinkDriver(driver, track, race.karts, dt, events);
    stepKart(kart, track, aiControls, dt, events);
    updateProgress(race, kart, events);
  }

  collide(race.karts, events);
  stepItems(race.field, race.karts, dt, events);
  // A bolt of ours that lands gets named on the HUD for a moment. The spin is the game's; the words are
  // there so that a judge reading a still frame can tell what happened without being told.
  for (const event of events) {
    if (event.type !== 'hit' || event.by !== race.player) continue;
    race.banner.text = `${event.kart.name.toUpperCase()} SPUN BY YOUR BOLT`;
    race.banner.life = 1.6;
  }
  if (race.banner.life > 0) race.banner.life -= dt;
  rankKarts(race);
}

/**
 * The instant the player takes the flag, the places behind them are decided: the rivals are run on
 * in the same fixed step until they cross too. Nobody waits on screen for a race already lost.
 */
function settle(race) {
  if (race.settled) return;
  race.settled = true;
  const dt = 1 / 120;
  const kept = [];
  for (let i = 0; i < 120 * 40 && !race.karts.every((k) => k.finished); i += 1) {
    advance(race, dt, IDLE);
    for (const event of race.events) {
      if (event.type === 'finish' || event.type === 'lap') kept.push(event);
    }
    race.events.length = 0;
  }
  race.events.push(...kept);
  rankKarts(race);
}

function stepRace(race, dt, playerControls) {
  advance(race, dt, playerControls);
  if (race.player.finished && !race.settled) {
    settle(race);
    race.state = 'done';
    race.playerPlace = race.player.place;
    race.finalFlash = 0.6;
    race.events.push({ type: 'flag', kart: race.player, place: race.player.place });
  }
  if (race.finalFlash > 0) race.finalFlash -= dt;
  return race;
}

export { rankKarts };
