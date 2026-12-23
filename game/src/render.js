// Drawing only. The quarry, the ring road and the cut are painted once into two offscreen layers;
// every frame blits those and then draws what moves: crates, karts, bolts, sparks and the HUD. All
// the ground decoration comes from a seeded generator, so the same build paints the same pixels.

import { WORLD, COLORS } from './config.js';
import { makeRng } from './random.js';
import { drawCountdown, drawHud, drawResults, drawTitleCard } from './hud.js';

const FONT = '"DejaVu Sans", "Inter", system-ui, sans-serif';

export function createRenderer(canvas, track) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const terrain = document.createElement('canvas');
  const road = document.createElement('canvas');
  terrain.width = WORLD.width;
  terrain.height = WORLD.height;
  road.width = WORLD.width;
  road.height = WORLD.height;

  paintTerrain(terrain.getContext('2d'));
  paintRoad(road.getContext('2d'), track);

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / WORLD.width, height / WORLD.height);
    view.x = (width - WORLD.width * view.scale) / 2;
    view.y = (height - WORLD.height * view.scale) / 2;
  }

  function draw(race, screen) {
    const c = context;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = '#15120f';
    c.fillRect(0, 0, canvas.width, canvas.height);
    c.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    c.drawImage(terrain, 0, 0);
    c.drawImage(road, 0, 0);
    drawCrates(c, race.field);
    drawStartPlate(c, track);
    race.karts.slice().sort((a, b) => a.y - b.y).forEach((kart) => drawKart(c, kart, kart === race.player));
    drawBolts(c, race.field);
    drawPulses(c, race.field);
    if (screen === 'title') drawTitleCard(c);
    else if (screen === 'countdown') drawCountdown(c, race);
    else if (screen === 'results') drawResults(c, race);
    if (screen !== 'title') drawHud(c, race);
  }

  return { draw, resize, view };
}

// ---- the two static layers -------------------------------------------------------------------

function paintTerrain(c) {
  const rng = makeRng(0x9e3779b9);
  c.fillStyle = COLORS.dirt;
  c.fillRect(0, 0, WORLD.width, WORLD.height);

  // Trampled ground: soft patches first, then grit.
  for (let i = 0; i < 90; i += 1) {
    const x = rng.range(-40, WORLD.width + 40);
    const y = rng.range(-40, WORLD.height + 40);
    const r = rng.range(30, 120);
    c.fillStyle = rng.chance(0.5) ? 'rgba(74,60,44,0.5)' : 'rgba(122,105,80,0.28)';
    c.beginPath();
    c.ellipse(x, y, r, r * rng.range(0.5, 1), rng.range(0, 3.14), 0, Math.PI * 2);
    c.fill();
  }
  for (let i = 0; i < 3200; i += 1) {
    const x = rng.range(0, WORLD.width);
    const y = rng.range(0, WORLD.height);
    const s = rng.range(0.6, 2.2);
    c.fillStyle = rng.chance(0.6) ? 'rgba(150,134,108,0.35)' : 'rgba(38,30,22,0.45)';
    c.fillRect(x, y, s, s);
  }

  // The pond in the middle of the ring, with the quarry's benches stepping down to it.
  c.fillStyle = 'rgba(40,52,44,0.55)';
  c.beginPath();
  c.ellipse(646, 452, 190, 96, -0.08, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = COLORS.water;
  c.beginPath();
  c.ellipse(646, 452, 158, 74, -0.08, 0, Math.PI * 2);
  c.fill();
  for (let i = 0; i < 26; i += 1) {
    const x = 646 + rng.range(-140, 140);
    const y = 452 + rng.range(-60, 60);
    c.strokeStyle = 'rgba(180,214,226,0.25)';
    c.lineWidth = 1.4;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + rng.range(8, 26), y + rng.range(-2, 2));
    c.stroke();
  }

  // Rock piles: quarried blocks stacked where the ring is not.
  const piles = [
    [430, 330, 5], [700, 210, 4], [880, 420, 3], [520, 640, 4], [1120, 660, 5],
    [80, 300, 4], [1180, 200, 4], [300, 180, 3], [960, 640, 3], [150, 660, 3],
  ];
  piles.forEach(([cx, cy, count]) => {
    for (let i = 0; i < count; i += 1) {
      const x = cx + rng.range(-34, 34);
      const y = cy + rng.range(-20, 20);
      const w = rng.range(16, 34);
      const h = rng.range(12, 24);
      c.save();
      c.translate(x, y);
      c.rotate(rng.range(-0.5, 0.5));
      c.fillStyle = 'rgba(0,0,0,0.28)';
      c.fillRect(-w / 2 + 3, -h / 2 + 3, w, h);
      c.fillStyle = rng.chance(0.5) ? '#7d7365' : '#8c8172';
      c.beginPath();
      c.moveTo(-w / 2, h / 2);
      c.lineTo(-w / 2 + w * 0.18, -h / 2);
      c.lineTo(w / 2 - w * 0.22, -h / 2 + h * 0.16);
      c.lineTo(w / 2, h / 2);
      c.closePath();
      c.fill();
      c.strokeStyle = 'rgba(30,24,18,0.5)';
      c.lineWidth = 1;
      c.stroke();
      c.restore();
    }
  });

  // Tyre stacks as the ring's furniture.
  for (let i = 0; i < 12; i += 1) {
    const x = rng.range(60, WORLD.width - 60);
    const y = rng.range(60, WORLD.height - 60);
    for (let stack = 0; stack < rng.range(2, 4); stack += 1) {
      c.strokeStyle = '#26221e';
      c.lineWidth = 4;
      c.beginPath();
      c.ellipse(x, y - stack * 7, 11, 5.5, 0, 0, Math.PI * 2);
      c.stroke();
    }
  }

  // The quarry's own signage, painted into the ground so it reads as the same place in every frame.
  sign(c, 56, 140, 'QUARRY 3', 'bench four · ring road');
  sign(c, 272, 646, 'KEEP OFF', 'loose gravel');
}

function sign(c, x, y, title, sub) {
  c.save();
  c.fillStyle = 'rgba(0,0,0,0.3)';
  c.fillRect(x + 4, y + 4, 150, 46);
  c.fillStyle = '#2b2822';
  c.fillRect(x, y, 150, 46);
  c.strokeStyle = 'rgba(232,192,74,0.55)';
  c.lineWidth = 2;
  c.strokeRect(x + 4, y + 4, 142, 38);
  c.fillStyle = '#e8c04a';
  c.font = `bold 17px ${FONT}`;
  c.textAlign = 'left';
  c.fillText(title, x + 12, y + 22);
  c.fillStyle = 'rgba(246,241,226,0.7)';
  c.font = `12px ${FONT}`;
  c.fillText(sub, x + 12, y + 36);
  c.restore();
}

function paintRoad(c, track) {
  const spine = () => {
    c.beginPath();
    for (let i = 0; i <= track.n; i += 1) {
      const a = i % track.n;
      const x = track.x[a];
      const y = track.y[a];
      if (i === 0) c.moveTo(x, y);
      else c.lineTo(x, y);
    }
    c.closePath();
  };

  // Shoulder, asphalt, edge line and kerbs, widest first.
  c.lineJoin = 'round';
  spine();
  c.strokeStyle = 'rgba(58,48,36,0.9)';
  c.lineWidth = 2 * 52;
  c.stroke();

  c.strokeStyle = COLORS.asphaltDark;
  c.lineWidth = 2 * 49;
  c.stroke();

  spine();
  c.strokeStyle = COLORS.asphalt;
  c.lineWidth = 2 * 45;
  c.stroke();

  // Asphalt grain.
  const rng = makeRng(0x1b873593);
  for (let i = 0; i < 1800; i += 1) {
    const a = track.at(rng.range(0, track.length), rng.range(-44, 44));
    c.fillStyle = rng.chance(0.5) ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.10)';
    c.fillRect(a.x, a.y, 1.6, 1.6);
  }

  // Kerbs: red and white dashes just outside the edge line.
  for (const side of [-1, 1]) {
    c.setLineDash([16, 16]);
    c.lineWidth = 6;
    c.strokeStyle = COLORS.kerb;
    c.beginPath();
    for (let i = 0; i <= track.n; i += 1) {
      const a = i % track.n;
      const hw = track.half[a] + 3;
      const nx = Math.sin(Math.atan2(track.y[(a + 1) % track.n] - track.y[a], track.x[(a + 1) % track.n] - track.x[a]));
      const ny = -Math.cos(Math.atan2(track.y[(a + 1) % track.n] - track.y[a], track.x[(a + 1) % track.n] - track.x[a]));
      const px = track.x[a] + nx * hw * side;
      const py = track.y[a] + ny * hw * side;
      if (i === 0) c.moveTo(px, py);
      else c.lineTo(px, py);
    }
    c.stroke();
    c.setLineDash([]);
    c.lineWidth = 3;
    c.strokeStyle = 'rgba(232,228,216,0.55)';
    c.beginPath();
    for (let i = 0; i <= track.n; i += 1) {
      const a = i % track.n;
      const hw = track.half[a] + 0.5;
      const nx = Math.sin(Math.atan2(track.y[(a + 1) % track.n] - track.y[a], track.x[(a + 1) % track.n] - track.x[a]));
      const ny = -Math.cos(Math.atan2(track.y[(a + 1) % track.n] - track.y[a], track.x[(a + 1) % track.n] - track.x[a]));
      const px = track.x[a] + nx * hw * side;
      const py = track.y[a] + ny * hw * side;
      if (i === 0) c.moveTo(px, py);
      else c.lineTo(px, py);
    }
    c.stroke();
  }

  // The quarry cut: gravel bed, ruts, and a scatter of stones at its mouth.
  const cut = track.cut;
  c.lineCap = 'round';
  c.strokeStyle = 'rgba(74,62,46,0.95)';
  c.lineWidth = cut.halfWidth * 2 + 12;
  c.beginPath();
  c.moveTo(cut.ax, cut.ay);
  c.lineTo(cut.bx, cut.by);
  c.stroke();
  c.strokeStyle = COLORS.gravel;
  c.lineWidth = cut.halfWidth * 2;
  c.beginPath();
  c.moveTo(cut.ax, cut.ay);
  c.lineTo(cut.bx, cut.by);
  c.stroke();

  const perp = { x: Math.sin(cut.heading + Math.PI / 2), y: -Math.cos(cut.heading + Math.PI / 2) };
  for (const offset of [-9, 0, 9]) {
    c.strokeStyle = 'rgba(88,74,56,0.65)';
    c.lineWidth = 3;
    c.setLineDash([12, 9]);
    c.beginPath();
    c.moveTo(cut.ax + perp.x * offset, cut.ay + perp.y * offset);
    c.lineTo(cut.bx + perp.x * offset, cut.by + perp.y * offset);
    c.stroke();
  }
  c.setLineDash([]);
  const stone = makeRng(0x77d1a3);
  for (let i = 0; i < 90; i += 1) {
    const along = stone.range(0, 1);
    const across = stone.range(-cut.halfWidth, cut.halfWidth);
    const x = cut.ax + (cut.bx - cut.ax) * along + perp.x * across;
    const y = cut.ay + (cut.by - cut.ay) * along + perp.y * across;
    c.fillStyle = stone.chance(0.5) ? 'rgba(196,182,158,0.55)' : 'rgba(74,62,46,0.6)';
    c.fillRect(x, y, stone.range(1.5, 3.5), stone.range(1.5, 3.5));
  }
  c.fillStyle = 'rgba(232,192,74,0.9)';
  c.font = `bold 13px ${FONT}`;
  c.save();
  c.translate((cut.ax + cut.bx) / 2, (cut.ay + cut.by) / 2);
  c.rotate(cut.heading);
  c.textAlign = 'center';
  c.fillText('CUT', 0, -cut.halfWidth - 8);
  c.restore();

  // Start line and its gantry.
  const line = track.at(0);
  c.save();
  c.translate(line.x, line.y);
  c.rotate(line.heading);
  const squares = 8;
  const cell = (line.halfWidth * 2) / squares;
  for (let row = 0; row < 2; row += 1) {
    for (let col = 0; col < squares; col += 1) {
      c.fillStyle = (row + col) % 2 === 0 ? '#f2eee2' : '#1b1917';
      c.fillRect(-cell, -line.halfWidth + col * cell, cell, cell);
    }
  }
  c.restore();

  c.save();
  c.translate(line.x, line.y);
  c.rotate(line.heading);
  c.fillStyle = '#2b2822';
  c.fillRect(-3, -line.halfWidth - 14, 6, line.halfWidth * 2 + 28);
  c.fillStyle = '#e8c04a';
  c.fillRect(-3, -line.halfWidth - 14, 6, 6);
  c.fillRect(-3, line.halfWidth + 8, 6, 6);
  c.restore();

  // Gate markers: thin posts at each checkpoint, so a player can see where a lap is measured.
  track.checkpointDists.forEach((dist, index) => {
    const a = track.at(dist);
    for (const side of [-1, 1]) {
      const x = a.x + a.nx * (a.halfWidth + 6) * side;
      const y = a.y + a.ny * (a.halfWidth + 6) * side;
      c.fillStyle = '#e8c04a';
      c.fillRect(x - 2, y - 2, 4, 4);
      c.fillStyle = 'rgba(246,241,226,0.5)';
      c.font = `11px ${FONT}`;
      c.textAlign = 'center';
      c.fillText(String(index + 1), x, y - 6);
    }
  });

  // The gantry beam, drawn after the road so it sits over it. Its lettering lives in the moving
  // layer, so a crate on the line can never hide it.
  c.save();
  c.translate(line.x, line.y);
  c.rotate(line.heading);
  c.fillStyle = '#332f28';
  c.fillRect(-16, -line.halfWidth - 26, 32, 10);
  c.fillStyle = '#e8c04a';
  c.fillRect(-16, -line.halfWidth - 26, 32, 3);
  c.restore();
}

// ---- what moves ------------------------------------------------------------------------------

function drawCrates(c, field) {
  for (const crate of field.crates) {
    if (!crate.active) {
      c.fillStyle = 'rgba(246,241,226,0.08)';
      c.beginPath();
      c.arc(crate.x, crate.y, 10, 0, Math.PI * 2);
      c.fill();
      continue;
    }
    c.save();
    c.translate(crate.x, crate.y);
    c.fillStyle = 'rgba(0,0,0,0.3)';
    c.beginPath();
    c.ellipse(2, 9, 12, 5, 0, 0, Math.PI * 2);
    c.fill();
    c.rotate(crate.spin * 0.35);
    const size = 13 + Math.sin(crate.spin * 2) * 1.2;
    c.fillStyle = '#b58a4b';
    c.fillRect(-size, -size, size * 2, size * 2);
    c.strokeStyle = '#6d4f28';
    c.lineWidth = 2;
    c.strokeRect(-size, -size, size * 2, size * 2);
    c.beginPath();
    c.moveTo(-size, -size);
    c.lineTo(size, size);
    c.moveTo(size, -size);
    c.lineTo(-size, size);
    c.stroke();
    c.fillStyle = 'rgba(232,192,74,0.9)';
    c.fillRect(-3, -3, 6, 6);
    c.restore();
  }
}

function drawBolts(c, field) {
  for (const bolt of field.bolts) {
    c.save();
    c.translate(bolt.x, bolt.y);
    c.rotate(bolt.spin);
    c.fillStyle = '#e8c04a';
    c.beginPath();
    c.moveTo(0, -11);
    c.lineTo(-7, 2);
    c.lineTo(0, 2);
    c.lineTo(-3, 11);
    c.lineTo(8, -3);
    c.lineTo(1, -3);
    c.closePath();
    c.fill();
    c.strokeStyle = '#7d5f10';
    c.lineWidth = 1.5;
    c.stroke();
    c.restore();
  }
}

/** The board over the start line: drawn last of the static furniture so a crate cannot hide it. */
function drawStartPlate(c, track) {
  const line = track.at(0);
  const x = line.x - 54;
  const y = line.y + line.halfWidth + 16;
  c.fillStyle = 'rgba(0,0,0,0.35)';
  c.fillRect(x + 3, y + 3, 108, 22);
  c.fillStyle = '#2b2822';
  c.fillRect(x, y, 108, 22);
  c.strokeStyle = 'rgba(232,192,74,0.7)';
  c.lineWidth = 1.5;
  c.strokeRect(x + 2, y + 2, 104, 18);
  c.fillStyle = '#e8c04a';
  c.font = `bold 12px ${FONT}`;
  c.textAlign = 'center';
  c.textBaseline = 'alphabetic';
  c.fillText('START · FINISH', x + 54, y + 16);
}

function drawPulses(c, field) {
  for (const pulse of field.pulses) {
    const t = 1 - pulse.life / pulse.max;
    c.strokeStyle = `rgba(232,192,74,${0.5 * (1 - t)})`;
    c.lineWidth = 3;
    c.beginPath();
    c.arc(pulse.x, pulse.y, 10 + t * 34, 0, Math.PI * 2);
    c.stroke();
  }
}

/** One kart from above: wheels, body, driver, and whatever the kart is doing right now. */
function drawKart(c, kart, isPlayer) {
  const { x, y, heading } = kart;
  c.save();
  c.translate(x, y);

  c.fillStyle = 'rgba(0,0,0,0.32)';
  c.beginPath();
  c.ellipse(2, 4, 17, 12, 0, 0, Math.PI * 2);
  c.fill();

  c.rotate(heading);

  if (kart.boost > 0) {
    const flick = 0.6 + 0.4 * Math.sin(kart.boost * 46);
    // A soft glow first, so the tail reads as fire and not as a smudge at 1280x720.
    c.fillStyle = 'rgba(255,150,60,0.22)';
    c.beginPath();
    c.ellipse(-34 - 16 * flick, 0, 42 + 14 * flick, 20, 0, 0, Math.PI * 2);
    c.fill();
    for (const side of [-7, 7]) {
      c.fillStyle = `rgba(255,${140 + 60 * flick},60,0.95)`;
      c.beginPath();
      c.moveTo(-16, side);
      c.lineTo(-16 - 46 * flick - 14, side * 0.4);
      c.lineTo(-16, side + 5);
      c.closePath();
      c.fill();
    }
    // A white-hot core at the nozzle, so the plume has a source.
    c.fillStyle = 'rgba(255,246,214,0.9)';
    c.beginPath();
    c.ellipse(-20, 0, 7, 6, 0, 0, Math.PI * 2);
    c.fill();
  }

  // Wheels.
  c.fillStyle = '#1a1a1c';
  for (const [wx, wy] of [[-10, -12], [10, -12], [-10, 12], [10, 12]]) {
    c.save();
    c.translate(wx, wy);
    c.rotate(0);
    c.fillRect(-5, -3.4, 10, 6.8);
    c.restore();
  }

  // Body.
  c.fillStyle = kart.color;
  roundRect(c, -16, -10, 32, 20, 6);
  c.fill();
  c.strokeStyle = kart.dark;
  c.lineWidth = 2;
  c.stroke();

  // Nose and spoiler.
  c.fillStyle = kart.dark;
  c.beginPath();
  c.moveTo(16, -7);
  c.lineTo(23, 0);
  c.lineTo(16, 7);
  c.closePath();
  c.fill();
  c.fillRect(-19, -11, 4, 22);

  // Cockpit and helmet.
  c.fillStyle = 'rgba(20,18,16,0.75)';
  roundRect(c, -6, -6.5, 13, 13, 4);
  c.fill();
  c.fillStyle = '#f2eee2';
  c.beginPath();
  c.arc(-1, 0, 5.2, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = kart.dark;
  c.beginPath();
  c.arc(-1, 0, 2.6, 0, Math.PI * 2);
  c.fill();

  // Drift marks: two streaks burnt into the road behind the rear tyres, hotter the harder the slide.
  if (kart.drifting || kart.hitFlash > 0) {
    const heat = kart.hitFlash > 0 ? 1 : Math.min(1, kart.charge / 1.4);
    const length = 8 + 14 * heat;
    for (const side of [-1, 1]) {
      const wob = Math.sin(kart.charge * 40 + side) * 2;
      const y = side * 12 + wob;
      c.fillStyle = 'rgba(22,20,18,0.55)';
      c.beginPath();
      c.moveTo(-18, y - 3);
      c.lineTo(-18 - length, y - 1.6);
      c.lineTo(-18 - length, y + 1.6);
      c.lineTo(-18, y + 3);
      c.closePath();
      c.fill();
      c.fillStyle = heat > 0.66 ? 'rgba(255,196,80,0.95)' : 'rgba(255,240,200,0.8)';
      c.fillRect(-18 - length, y - 1.7, 3.5, 3.4);
    }
  }

  if (kart.spin > 0) {
    c.rotate(kart.spin * 9);
    c.strokeStyle = 'rgba(246,241,226,0.7)';
    c.lineWidth = 2;
    c.beginPath();
    c.arc(0, 0, 24, 0, Math.PI * 1.4);
    c.stroke();
  }
  c.restore();

  if (isPlayer) {
    c.strokeStyle = 'rgba(232,192,74,0.9)';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(x, y - 24);
    c.lineTo(x - 6, y - 32);
    c.lineTo(x + 6, y - 32);
    c.closePath();
    c.fillStyle = 'rgba(232,192,74,0.9)';
    c.fill();
    c.stroke();
  }
}

function roundRect(c, x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}
