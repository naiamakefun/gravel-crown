// The crates on the ring and what they hand out, the two pickups themselves, and the bolt in flight.
// The odds are read from the kart's place, not from its luck alone (ITEM_ODDS in config.js: index 0,
// the leader, gets a boost 30% of the time; the last place gets one 85% of the time), so a race can
// still be won from fourth. The bolt homes inside 340 px and a 0.9 rad cone for 1.5 s.

import { ITEMS, ITEM_ODDS, CRATES, CRATE_OFFSET, KART } from './config.js';
import { startBoost, spinKart } from './kart.js';
import { rivalAhead } from './track.js';

export function createItemField(track, rng) {
  const crates = [];
  CRATES.forEach((fraction, i) => {
    const at = track.dist(fraction);
    // Nothing on the grid: a crate under a kart at the lights is a free item, not a pickup.
    if (at > track.length - 240 || at < 200) return;
    const lateral = track.at(at).halfWidth * CRATE_OFFSET[i % CRATE_OFFSET.length];
    const spot = track.at(at, lateral);
    crates.push({ x: spot.x, y: spot.y, at, active: true, timer: 0, spin: rng.range(0, Math.PI * 2) });
  });
  return { crates, bolts: [], rng, pulses: [] };
}

/** What a crate gives the kart that just took it, by the place it is running in. */
export function rollItem(field, place, karts) {
  const odds = ITEM_ODDS[Math.min(ITEM_ODDS.length - 1, Math.max(0, place - 1))];
  const roll = field.rng.next();
  if (karts.length <= 2) return roll < 0.5 ? 'boost' : 'bolt';
  return roll < odds.boost ? 'boost' : 'bolt';
}

export function stepItems(field, karts, dt, events) {
  for (const crate of field.crates) {
    crate.spin += dt * 2.4;
    if (!crate.active) {
      crate.timer -= dt;
      if (crate.timer <= 0) {
        crate.active = true;
        field.pulses.push({ x: crate.x, y: crate.y, life: 0.5, max: 0.5 });
      }
      continue;
    }
    for (const kart of karts) {
      if (kart.finished) continue;
      const d = Math.hypot(kart.x - crate.x, kart.y - crate.y);
      if (d > ITEMS.crateRadius + 12) continue;
      if (kart.item) continue;
      crate.active = false;
      crate.timer = ITEMS.crateRespawn;
      kart.item = rollItem(field, kart.place, karts);
      events.push({ type: 'pickup', kart, item: kart.item });
      field.pulses.push({ x: crate.x, y: crate.y, life: 0.45, max: 0.45 });
      break;
    }
  }

  for (let i = field.bolts.length - 1; i >= 0; i -= 1) {
    const bolt = field.bolts[i];
    bolt.life -= dt;
    let heading = bolt.heading;
    if (bolt.target && !bolt.target.finished) {
      const want = Math.atan2(bolt.target.y - bolt.y, bolt.target.x - bolt.x);
      let delta = want - heading;
      while (delta > Math.PI) delta -= Math.PI * 2;
      while (delta < -Math.PI) delta += Math.PI * 2;
      heading += Math.max(-3.4 * dt, Math.min(3.4 * dt, delta));
      bolt.heading = heading;
    }
    bolt.x += Math.cos(heading) * ITEMS.bolt.speed * dt;
    bolt.y += Math.sin(heading) * ITEMS.bolt.speed * dt;
    bolt.spin += dt * 12;
    let gone = bolt.life <= 0;
    if (!gone) {
      for (const kart of karts) {
        if (kart === bolt.owner || kart.finished) continue;
        if (Math.hypot(kart.x - bolt.x, kart.y - bolt.y) > ITEMS.bolt.radius + 12) continue;
        spinKart(kart, KART.spinSeconds, bolt.spinDir);
        kart.hitFlash = 0.5;
        events.push({ type: 'hit', kart, by: bolt.owner });
        field.pulses.push({ x: bolt.x, y: bolt.y, life: 0.5, max: 0.5 });
        gone = true;
        break;
      }
    }
    if (gone) field.bolts.splice(i, 1);
  }

  for (let i = field.pulses.length - 1; i >= 0; i -= 1) {
    field.pulses[i].life -= dt;
    if (field.pulses[i].life <= 0) field.pulses.splice(i, 1);
  }
}

/** Spends whatever the kart is carrying. Returns true when something left the kart. */
export function useItem(field, kart, karts, events) {
  if (!kart.item || kart.finished) return false;
  if (kart.item === 'boost') {
    startBoost(kart, ITEMS.boost.seconds);
    kart.charge = 0;
    events.push({ type: 'use-boost', kart });
  } else {
    const target = rivalAhead(karts, kart, ITEMS.bolt.homingRange * 1.6, ITEMS.bolt.homingCone);
    field.bolts.push({
      x: kart.x + Math.cos(kart.heading) * 16,
      y: kart.y + Math.sin(kart.heading) * 16,
      heading: kart.heading,
      spin: 0,
      life: ITEMS.bolt.life,
      owner: kart,
      target,
      spinDir: kart.id % 2 === 0 ? 1 : -1,
    });
    events.push({ type: 'use-bolt', kart });
  }
  kart.item = null;
  return true;
}
