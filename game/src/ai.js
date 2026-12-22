// The three rivals. Each one reads the road ahead the way a person does: pick a point a little way
// down the road, steer at it, ease off for the sharp bits, drift through them, and decide at the top
// of the lap whether the quarry cut is worth taking. Skill is a real number, so Rook drives better
// than Moth and neither of them drives like the player.

import { ITEMS } from './config.js';
import { rivalAhead } from './track.js';
import { useItem } from './items.js';

export function createDriver(kart, rng, style) {
  return {
    kart,
    rng,
    skill: style.skill,
    line: style.line,
    patience: style.patience,
    cutThisLap: false,
    decidedThisLap: -1,
    driftHeld: false,
    stuckFor: 0,
    reverseFor: 0,
    wobble: rng.range(0, 6.28),
    controls: { throttle: 1, steer: 0, drift: false, driftReleased: false, item: false },
  };
}

const wrapAngle = (a) => {
  let d = a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
};

/** Where this driver is trying to put its nose this step: a point down the ring, held to its own line. */
function aimPoint(driver, track, kart) {
  const dist = kart.proj.dist;
  const speed = Math.abs(kart.speed);
  const look = 58 + speed * 0.34;
  const target = track.at(dist + look, driver.line * track.at(dist + look).halfWidth * 0.62);
  return target;
}

export function thinkDriver(driver, track, karts, dt, events) {
  const kart = driver.kart;
  const controls = driver.controls;
  controls.driftReleased = false;
  controls.item = false;

  const dist = kart.proj.dist;
  const target = aimPoint(driver, track, kart);
  const want = Math.atan2(target.y - kart.y, target.x - kart.x);
  let delta = wrapAngle(want - kart.heading);
  if (kart.speed < -4) delta = -delta;
  const steer = Math.max(-1, Math.min(1, delta * 2.6));
  controls.steer = steer;

  // How sharp is the road just ahead: the sharper it is, the less of the throttle a good driver uses.
  const near = track.at(dist + 34);
  const far = track.at(dist + 150);
  let bend = Math.abs(wrapAngle(far.heading - near.heading));
  if (kart.surface.kind === 'cut') bend = 0;
  const speedRatio = Math.abs(kart.speed) / kart.spec.maxSpeed;
  let throttle = 1;
  if (bend > 0.55 && speedRatio > 0.72) throttle = 0.55 + driver.patience * 0.25;
  else if (bend > 0.9 && speedRatio > 0.85) throttle = 0.4 + driver.patience * 0.2;
  if (Math.abs(delta) > 1.9) throttle = 0.35;
  if (kart.spin > 0) throttle = 0;
  controls.throttle = throttle;

  // Drift through the sharp ones when there is speed to spend.
  const wantsDrift = bend > 0.6 && speedRatio > 0.5 && Math.abs(steer) > 0.3 && kart.spin <= 0;
  if (driver.driftHeld && !wantsDrift) controls.driftReleased = true;
  driver.driftHeld = wantsDrift;
  controls.drift = wantsDrift;

  // A kart that has stopped moving is a kart that hit something: back off it.
  if (Math.abs(kart.speed) < 18 && kart.spin <= 0) driver.stuckFor += dt;
  else driver.stuckFor = Math.max(0, driver.stuckFor - dt * 2);
  if (driver.stuckFor > 0.9 && driver.reverseFor <= 0) driver.reverseFor = 0.7;
  if (driver.reverseFor > 0) {
    driver.reverseFor -= dt;
    controls.throttle = -1;
    controls.steer = -controls.steer;
    controls.drift = false;
  }

  // Spend what the crate gave, when there is someone to spend it on.
  if (kart.item && kart.spin <= 0) {
    if (kart.item === 'bolt') {
      const mark = rivalAhead(karts, kart, ITEMS.bolt.homingRange, 0.55);
      if (mark) controls.item = true;
    } else if (kart.item === 'boost') {
      if (bend < 0.4 && speedRatio > 0.55) controls.item = true;
    }
  }

  if (controls.item) useItem(driver.field, kart, karts, events);
  return controls;
}
