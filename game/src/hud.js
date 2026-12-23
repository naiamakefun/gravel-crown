// The HUD: the lap counter, the places, the speed, the item in hand and the two cards that bookend
// the race. Everything is drawn in the 1280x720 world so a screenshot at any window size reads the
// same, and the numbers are rebuilt only when they change.

import { LAPS, COLORS, TITLE } from './config.js';

const PANEL = 'rgba(20,17,14,0.78)';
const PANEL_EDGE = 'rgba(246,241,226,0.16)';
const FONT = '"DejaVu Sans", "Inter", system-ui, sans-serif';
const MONO = '"DejaVu Sans Mono", ui-monospace, monospace';

function box(context, x, y, w, h, radius = 8) {
  context.beginPath();
  context.moveTo(x + radius, y);
  context.arcTo(x + w, y, x + w, y + h, radius);
  context.arcTo(x + w, y + h, x, y + h, radius);
  context.arcTo(x, y + h, x, y, radius);
  context.arcTo(x, y, x + w, y, radius);
  context.closePath();
  context.fillStyle = PANEL;
  context.fill();
  context.strokeStyle = PANEL_EDGE;
  context.lineWidth = 2;
  context.stroke();
}

function label(context, value, x, y, size, color, align = 'left', font = FONT) {
  context.font = `${size}px ${font}`;
  context.fillStyle = color;
  context.textAlign = align;
  context.textBaseline = 'alphabetic';
  context.fillText(value, x, y);
}

/** m:ss.cc */
export function raceTime(seconds) {
  if (!isFinite(seconds) || seconds <= 0) return '0:00.00';
  const minutes = Math.floor(seconds / 60);
  const rest = seconds - minutes * 60;
  return `${minutes}:${rest < 10 ? '0' : ''}${rest.toFixed(2)}`;
}

function placeWord(place) {
  return place === 1 ? 'ST' : place === 2 ? 'ND' : place === 3 ? 'RD' : 'TH';
}

function drawItemIcon(context, item, x, y, size, tint) {
  context.save();
  context.translate(x, y);
  context.strokeStyle = tint;
  context.fillStyle = tint;
  context.lineWidth = 3;
  context.lineJoin = 'round';
  if (item === 'boost') {
    for (let i = 0; i < 2; i += 1) {
      context.beginPath();
      context.moveTo(-size * 0.34 + i * size * 0.34, -size * 0.32);
      context.lineTo(size * 0.06 + i * size * 0.34, 0);
      context.lineTo(-size * 0.34 + i * size * 0.34, size * 0.32);
      context.stroke();
    }
  } else if (item === 'bolt') {
    context.beginPath();
    context.moveTo(size * 0.1, -size * 0.42);
    context.lineTo(-size * 0.24, size * 0.06);
    context.lineTo(size * 0.02, size * 0.06);
    context.lineTo(-size * 0.1, size * 0.44);
    context.lineTo(size * 0.3, -size * 0.08);
    context.lineTo(size * 0.02, -size * 0.08);
    context.closePath();
    context.fill();
  }
  context.restore();
}

export function drawHud(context, race, info = {}) {
  const player = race.player;
  const lap = Math.min(LAPS, player.laps + 1);
  const showLap = player.finished ? LAPS : lap;

  // Lap counter and lap times, top left.
  box(context, 18, 16, 236, 100);
  label(context, 'LAP', 34, 44, 17, COLORS.hudDim);
  label(context, `${showLap}/${LAPS}`, 34, 92, 42, COLORS.hud);
  label(context, `LAP ${raceTime(player.lapTime)}`, 150, 52, 17, COLORS.hud);
  label(context, `BEST ${raceTime(race.bestLap)}`, 150, 78, 17, race.bestLapKart === player ? COLORS.accent : COLORS.hudDim);
  label(context, raceTime(race.raceClock), 150, 104, 15, COLORS.hudDim, 'left', MONO);

  // Place, top right, with the running order under it.
  box(context, 1014, 16, 248, 150);
  label(context, `${player.place}`, 1030, 76, 46, COLORS.hud);
  label(context, placeWord(player.place), 1030 + 34, 52, 18, COLORS.hudDim);
  label(context, `/ ${race.karts.length}`, 1096, 76, 22, COLORS.hudDim);
  race.places.forEach((kart, index) => {
    const y = 104 + index * 20;
    context.fillStyle = kart.color;
    context.fillRect(1030, y - 9, 12, 12);
    label(context, `${index + 1}. ${kart.name}`, 1050, y, 15, kart === player ? COLORS.hud : COLORS.hudDim);
  });

  // Speed and drift charge, bottom left.
  box(context, 18, 640, 220, 64);
  label(context, 'SPEED', 34, 664, 15, COLORS.hudDim);
  label(context, `${Math.round(Math.abs(player.speed) * 0.42)}`, 34, 694, 32, COLORS.hud);
  label(context, 'km/h', 108, 694, 15, COLORS.hudDim);
  const charge = Math.min(1, player.charge / 1.4);
  context.fillStyle = 'rgba(246,241,226,0.14)';
  context.fillRect(150, 672, 74, 10);
  context.fillStyle = player.charge >= 0.34 ? COLORS.accent : '#8fb7d6';
  context.fillRect(150, 672, 74 * charge, 10);
  label(context, player.drifting ? 'DRIFT' : 'CHARGE', 150, 694, 12, COLORS.hudDim);

  // A boost in hand and burning: the flame is in the world, this is the number that says how long.
  if (player.boost > 0) {
    box(context, 18, 596, 220, 36);
    label(context, 'BOOST', 34, 621, 16, COLORS.accent);
    context.fillStyle = 'rgba(246,241,226,0.14)';
    context.fillRect(106, 609, 84, 10);
    context.fillStyle = '#8fd0ff';
    context.fillRect(106, 609, 84 * Math.min(1, player.boost / 2.1), 10);
    label(context, `${player.boost.toFixed(1)}s`, 222, 621, 14, COLORS.hud, 'right');
  }

  // Item slot, bottom centre.
  box(context, 588, 636, 104, 68);
  label(context, 'ITEM', 640, 658, 13, COLORS.hudDim, 'center');
  if (player.item) drawItemIconSlot(context, player.item);

  // Name plate, bottom right.
  label(context, TITLE, 1262, 690, 22, 'rgba(246,241,226,0.55)', 'right');
  label(context, info.hint ?? 'W A S D drive · SPACE drift · X item · R restart', 1262, 666, 13, 'rgba(246,241,226,0.5)', 'right');

  // What just happened to someone else, when it was our bolt that did it.
  if (race.banner && race.banner.life > 0) {
    box(context, 424, 16, 432, 46, 10);
    label(context, race.banner.text, 640, 46, 19, COLORS.accent, 'center');
  }
}

function drawItemIconSlot(context, item) {
  context.fillStyle = 'rgba(246,241,226,0.06)';
  context.fillRect(596, 662, 88, 34);
  drawItemIcon(context, item, 640, 679, 34, item === 'boost' ? '#8fd0ff' : COLORS.accent);
}

export function drawCountdown(context, race) {
  const seconds = Math.max(0, race.countdown);
  const whole = Math.ceil(seconds);
  const text = whole > 0 ? String(whole) : 'GO';
  const pulse = 1 - (seconds - Math.floor(seconds));
  const size = 128 + pulse * 26;
  context.save();
  context.globalAlpha = 0.9;
  label(context, text, 640, 380, size, COLORS.hud, 'center');
  label(context, 'HOLD THE LINE', 640, 430, 24, COLORS.hudDim, 'center');
  context.restore();
}

export function drawTitleCard(context) {
  box(context, 330, 250, 620, 210, 14);
  label(context, TITLE, 640, 330, 62, COLORS.hud, 'center');
  label(context, 'Three laps of the quarry ring, four karts, one crown.', 640, 368, 20, COLORS.hudDim, 'center');
  label(context, 'Crates on the ring hand out a boost or a bolt.', 640, 396, 17, COLORS.hudDim, 'center');
  label(context, 'Drift to charge a boost. The gravel cut pays only if you arrive flying.', 640, 420, 17, COLORS.hudDim, 'center');
  label(context, 'PRESS SPACE TO RACE', 640, 452, 22, COLORS.accent, 'center');
}

export function drawResults(context, race) {
  box(context, 290, 120, 700, 470, 16);
  label(context, race.player.place === 1 ? 'CROWNED' : 'FINISHED', 640, 180, 46, race.player.place === 1 ? COLORS.accent : COLORS.hud, 'center');
  label(context, `${race.player.place}${placeWord(race.player.place)} OF ${race.karts.length}`, 640, 216, 22, COLORS.hudDim, 'center');
  race.places.forEach((kart, index) => {
    const y = 268 + index * 46;
    if (kart === race.player) {
      context.fillStyle = 'rgba(232,192,74,0.12)';
      context.fillRect(340, y - 30, 650, 38);
      context.fillStyle = COLORS.accent;
      context.fillRect(340, y - 30, 4, 38);
    }
    context.fillStyle = kart.color;
    context.fillRect(360, y - 22, 18, 18);
    label(context, `${index + 1}`, 400, y, 24, COLORS.hud);
    label(context, kart.name, 436, y, 26, kart === race.player ? COLORS.hud : COLORS.hudDim);
    const time = kart.finished ? raceTime(kart.finishTime) : 'DNF';
    label(context, time, 830, y, 26, COLORS.hud, 'right', MONO);
    if (kart.lapTime > 0) label(context, `lap ${raceTime(kart.lapTime)}`, 956, y, 16, COLORS.hudDim, 'right', MONO);
  });
  label(context, `BEST LAP ${raceTime(race.bestLap)}${race.bestLapKart ? ` — ${race.bestLapKart.name}` : ''}`, 640, 480, 18, COLORS.hudDim, 'center');
  label(context, 'PRESS R TO RACE AGAIN', 640, 550, 22, COLORS.accent, 'center');
}
