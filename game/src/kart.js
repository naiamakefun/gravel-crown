// One kart's motion, and the rules of feel that make it a kart rather than a dot: thrust along the
// nose, sideways slide that the tyres eat, a drift that trades grip for a charge, and a boost that
// only pays back if the drift was held long enough. Wall and gravel are the same query to the track.

import { KART } from './config.js';
import { surfaceAt } from './track.js';

export function createKart(spec, id) {
  return {
    id,
    name: spec.name,
    color: spec.color,
    dark: spec.dark,
    spec,
    x: 0,
    y: 0,
    heading: 0,
    vx: 0,
    vy: 0,
    speed: 0,
    lateral: 0,
    spin: 0,
    spinDir: 1,
    boost: 0,
    drift: false,
    charge: 0,
    heldDrift: false,
    drifting: false,
    boostFlash: 0,
    proj: null,
    surface: { kind: 'road', grip: 1, speed: 1 },
    hint: -1,
    laps: 0,
    lapRaw: 0,
    crossings: 0,
    cpNext: 0,
    progress: 0,
    lapStart: 0,
    finished: false,
    finishTime: 0,
    place: 1,
    hitFlash: 0,
    wrongWay: 0,
    enginePitch: 0,
  };
}

/** Puts a kart on its grid slot, nose down the road, everything else cleared. */
export function placeOnGrid(kart, track, slot) {
  const start = track.at(track.dist(0) - slot.back, slot.offset);
  kart.x = start.x;
  kart.y = start.y;
  kart.heading = start.heading;
  kart.vx = 0;
  kart.vy = 0;
  kart.speed = 0;
  kart.lateral = 0;
  kart.spin = 0;
  kart.boost = 0;
  kart.drift = false;
  kart.drifting = false;
  kart.charge = 0;
  kart.heldDrift = false;
  kart.laps = 0;
  kart.lapRaw = 0;
  kart.crossings = 0;
  kart.cpNext = 0;
  kart.finished = false;
  kart.finishTime = 0;
  kart.hitFlash = 0;
  kart.hint = -1;
  kart.proj = track.project(kart.x, kart.y);
  kart.hint = kart.proj.index;
  kart.progress = kart.proj.dist;
  kart.lapStart = 0;
  return kart;
}

const wrapAngle = (a) => {
  let d = a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
};

/**
 * Advances one kart by one fixed step. `controls` is what a driver asked for this step, whether a
 * person on the keys or a rival's plan; the ground and the kart's own state decide the rest.
 */
export function stepKart(kart, track, controls, dt, events) {
  const spec = kart.spec;
  let throttle = controls.throttle;
  let steer = controls.steer;

  if (kart.spin > 0) {
    kart.spin -= dt;
    kart.heading += kart.spinDir * 13 * dt;
    throttle = 0;
    steer = 0;
    if (kart.spin <= 0) {
      kart.spin = 0;
      kart.charge = 0;
      events.push({ type: 'recover', kart });
    }
  }

  kart.proj = track.project(kart.x, kart.y, kart.hint);
  kart.hint = kart.proj.index;
  const surface = surfaceAt(track, kart);
  kart.surface = surface;

  const fx = Math.cos(kart.heading);
  const fy = Math.sin(kart.heading);
  let forward = kart.vx * fx + kart.vy * fy;
  let side = -kart.vx * fy + kart.vy * fx;
  const speedRatio = Math.min(1.4, Math.abs(forward) / KART.maxSpeed);

  // Steering bites less the faster you go, more while drifting, none while spun.
  const grip = (kart.drifting ? KART.gripDrift : KART.gripRoad) * (surface.kind === 'road' ? 1 : 0.62);
  const turn = spec.turn * (1 - KART.turnAtSpeed * Math.min(1, speedRatio)) * (kart.drifting ? KART.driftTurn : 1);
  if (kart.spin <= 0) kart.heading += steer * turn * dt * (forward < -2 ? -1 : 1);

  // Thrust, brake and drag along the new nose.
  const boosting = kart.boost > 0;
  const limit = Math.min(KART.boostSpeed, spec.maxSpeed * (boosting ? 1.2 : 1)) * surface.speed;
  let thrust = 0;
  if (throttle > 0.01) {
    thrust = spec.accel * throttle * (1 - Math.min(1, Math.max(0, forward) / limit)) * (boosting ? 1.55 : 1);
    if (forward < -4) thrust *= 2.2;
  } else if (throttle < -0.01) {
    thrust = forward > 4 ? -KART.brake : -spec.accel * 0.55;
  }
  forward += thrust * dt;
  if (kart.drifting) forward *= Math.exp(-0.18 * dt);
  if (Math.abs(throttle) < 0.01) forward *= Math.exp(-(surface.kind === 'road' ? 0.55 : 1.5) * dt);
  if (forward > limit) forward += (limit - forward) * Math.min(1, 2.2 * dt);
  if (forward < -limit * 0.4) forward = -limit * 0.4;

  // Sideways slide is what a tyre eats; a drift lets it live long enough to steer with.
  side *= Math.exp(-grip * dt);

  // Drift: hold the key through a corner, and the slide itself fills the charge.
  const wantsDrift = controls.drift && kart.spin <= 0 && Math.abs(steer) > 0.25 && speedRatio > 0.35;
  if (wantsDrift) {
    if (!kart.drifting && kart.charge === 0) events.push({ type: 'drift', kart });
    kart.drifting = true;
    const bite = Math.min(1, Math.abs(side) / 60 + 0.35);
    kart.charge = Math.min(1.4, kart.charge + KART.driftCharge * dt * bite * (0.55 + 0.45 * speedRatio));
  } else if (kart.drifting) {
    kart.drifting = false;
    if (kart.charge >= KART.boostMin && controls.driftReleased) {
      const seconds = KART.boostMax * Math.min(1, (kart.charge - KART.boostMin) / (1.4 - KART.boostMin)) + 0.35;
      startBoost(kart, seconds);
      events.push({ type: 'boost', kart, power: kart.charge });
    }
    if (!controls.drift) kart.charge = 0;
  }
  if (kart.boost > 0) kart.boost = Math.max(0, kart.boost - dt);

  // Recompose and move.
  const nfx = Math.cos(kart.heading);
  const nfy = Math.sin(kart.heading);
  kart.vx = nfx * forward - nfy * side;
  kart.vy = nfy * forward + nfx * side;
  kart.x += kart.vx * dt;
  kart.y += kart.vy * dt;
  kart.speed = forward;
  kart.lateral = side;

  keepOnGround(kart, track, events, dt);

  kart.enginePitch = Math.min(1, Math.max(0, Math.abs(forward) / KART.boostSpeed));
  if (kart.hitFlash > 0) kart.hitFlash -= dt;
  if (kart.boostFlash > 0) kart.boostFlash -= dt;
  return kart;
}

/** The berm, the quarry wall and the cut's own edges: whatever the kart is standing on holds it in. */
function keepOnGround(kart, track, events, dt) {
  const cut = track.cut.probe(kart.x, kart.y);
  const r = KART.radius;
  if (cut) {
    // The cut's berm is soft: it takes the sideways push and lets the kart slide on along it.
    if (cut.offset <= track.cut.halfWidth - r * 0.4) return;
    const p = track.cut.pointAt(cut.along, 0);
    const nx = Math.sin(p.heading + Math.PI / 2);
    const ny = -Math.cos(p.heading + Math.PI / 2);
    const sign = Math.sign((kart.x - p.x) * nx + (kart.y - p.y) * ny) || 1;
    const over = cut.offset - (track.cut.halfWidth - r * 0.4);
    kart.x -= sign * nx * over;
    kart.y -= sign * ny * over;
    const vn = kart.vx * nx * sign + kart.vy * ny * sign;
    if (vn > 0) {
      kart.vx -= vn * nx * sign;
      kart.vy -= vn * ny * sign;
      if (vn > 70) events.push({ type: 'scrape', kart, power: vn / 320 });
    }
    return;
  }
  const proj = kart.proj;
  const limit = proj.halfWidth - r;
  if (Math.abs(proj.offset) <= limit) return;
  const sign = Math.sign(proj.offset) || 1;
  const nx = Math.sin(proj.heading) * sign;
  const ny = -Math.cos(proj.heading) * sign;
  const over = Math.abs(proj.offset) - limit;
  kart.x -= nx * over;
  kart.y -= ny * over;
  const vn = kart.vx * nx + kart.vy * ny;
  if (vn > 0) {
    kart.vx -= 1.25 * vn * nx;
    kart.vy -= 1.25 * vn * ny;
    kart.speed *= 0.86;
    if (vn > 55) events.push({ type: 'scrape', kart, power: Math.min(1, vn / 320) });
  }
  kart.hint = proj.index;
}

/** A boost from a drift or a crate: the same boost, wherever it came from. */
export function startBoost(kart, seconds) {
  kart.boost = Math.max(kart.boost, seconds);
  kart.boostFlash = 0.25;
  kart.charge = 0;
}

/** A bolt landing: one spin, one direction, and the kart keeps its speed going into it. */
export function spinKart(kart, seconds = KART.spinSeconds, direction = 1) {
  if (kart.spin > 0) return false;
  kart.spin = seconds;
  kart.spinDir = direction;
  kart.vx *= 0.55;
  kart.vy *= 0.55;
  kart.charge = 0;
  kart.drifting = false;
  kart.hitFlash = 0.45;
  return true;
}

export { wrapAngle };
