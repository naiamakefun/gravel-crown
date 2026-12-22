// The four frames the dossier shows. Each one is a real race, stepped with the same fixed clock the
// game runs on: nothing here paints a picture the player could not reach. A shot is staged by
// driving until the race happens to be in the state we want, then handing the canvas over.

import { STEP } from './config.js';
import { createRace } from './race.js';
import { createDriver, thinkDriver } from './ai.js';
import { makeRng } from './random.js';
import { lapFraction } from './track.js';

export const SHOTS = ['cover', 'grid', 'cut', 'finish'];

const NEUTRAL = { throttle: 0, steer: 0, drift: false, driftReleased: false, item: false };
const SEED = 0x0c0ffee;

function selfDriver(race) {
  const driver = createDriver(race.player, makeRng(0x51f15e), { skill: 0.93, line: 0.2, patience: 0.6 });
  driver.field = race.field;
  return driver;
}

function wrapAngle(a) {
  let d = a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function steerTo(kart, x, y) {
  const delta = wrapAngle(Math.atan2(y - kart.y, x - kart.x) - kart.heading);
  return Math.max(-1, Math.min(1, delta * 2.4));
}

function control(race, driver, controls) {
  race.step(STEP, race.player.finished ? NEUTRAL : controls ?? thinkDriver(driver, race.track, race.karts, STEP, race.events));
  race.events.length = 0;
}

/** Steps the race with a self-driver until `done(race)` is true, or gives up after `limit` steps. */
function until(race, driver, done, limit) {
  for (let i = 0; i < limit; i += 1) {
    if (done(race)) return true;
    control(race, driver);
  }
  return done(race);
}

/** Drives at the cut: a drift charged on the way in, let go at the mouth, then down the corridor. */
function driveIntoCut(race, fancy) {
  const cut = race.track.cut;
  let released = false;
  for (let i = 0; i < 120 * 90; i += 1) {
    const kart = race.player;
    const fraction = lapFraction(race.track, kart);
    const inside = cut.probe(kart.x, kart.y);
    let controls;
    if (inside) {
      const target = cut.pointAt(Math.min(0.92, inside.along + 0.3));
      controls = { throttle: 1, steer: steerTo(kart, target.x, target.y), drift: false, driftReleased: false, item: false };
      if (inside.along > 0.32) break;
    } else if (fancy && fraction > 0.1 && fraction < 0.2 && kart.charge < 0.9) {
      const mouth = cut.pointAt(0.06);
      controls = { throttle: 1, steer: steerTo(kart, mouth.x, mouth.y) + 0.75, drift: true, driftReleased: false, item: false };
    } else if (fancy && fraction >= 0.2 && !released) {
      const mouth = cut.pointAt(0.1);
      controls = { throttle: 1, steer: steerTo(kart, mouth.x, mouth.y), drift: false, driftReleased: true, item: false };
      released = true;
    } else {
      const mouth = cut.pointAt(0.1);
      const aim = fraction > 0.08 ? mouth : race.track.at(kart.proj.dist + 90);
      controls = { throttle: 1, steer: steerTo(kart, aim.x, aim.y), drift: false, driftReleased: false, item: false };
    }
    race.step(STEP, controls);
    race.events.length = 0;
  }
  return race;
}

export function stageShot(name, track) {
  if (name === 'grid') {
    // The moment the lights go up: four karts on the grid, three on the counter.
    const race = createRace(track, SEED);
    until(race, selfDriver(race), (r) => r.countdown <= 2.62, 200);
    return { race, screen: 'countdown' };
  }

  if (name === 'cover') {
    // Second lap, the pack still close, an item in hand and the line in sight.
    const race = createRace(track, SEED);
    const driver = selfDriver(race);
    until(race, driver, (r) => r.player.laps >= 1 && lapFraction(r.track, r.player) > 0.52 && r.player.place <= 3, 120 * 90);
    until(race, driver, (r) => Boolean(r.player.item), 120 * 25);
    return { race, screen: 'racing' };
  }

  if (name === 'cut') {
    // The cut the way it is meant to be taken. If the drift never pays off, the plain entry is
    // still a true frame of the same mechanic, so take that one instead of faking a boost.
    const brave = driveIntoCut(createRace(track, SEED), true);
    if (brave.player.boost > 0) return { race: brave, screen: 'racing' };
    return { race: driveIntoCut(createRace(track, SEED), false), screen: 'racing' };
  }

  // finish: run the whole race out and stand on the results card.
  const race = createRace(track, SEED);
  until(race, selfDriver(race), (r) => r.state === 'done', 120 * 200);
  return { race, screen: 'results' };
}
