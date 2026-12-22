// Boot and the frame clock. The simulation always moves in whole steps of STEP seconds, so a slow
// frame runs the same physics twice rather than running it faster; only the painting follows the
// screen. `?shot=<name>` skips the player entirely and stages one of the dossier frames instead.

import { STEP } from './config.js';
import { buildTrack } from './track.js';
import { createRace } from './race.js';
import { createRenderer } from './render.js';
import { createInput, ACT_START, ACT_ITEM, ACT_RESTART } from './input.js';
import { createSound } from './sound.js';
import { SHOTS, stageShot } from './shots.js';

const SEED = 0x0c0ffee;

const canvas = document.getElementById('game');
const track = buildTrack();
const renderer = createRenderer(canvas, track);
const input = createInput(canvas);
const sound = createSound();

let race = createRace(track, SEED);
let screen = 'title';
let lastCount = 4;

function startRace() {
  race = createRace(track, SEED);
  window.__race = race;
  screen = 'racing';
  lastCount = 4;
  input.clear();
}

function playEvents() {
  const events = race.events;
  for (const event of events) {
    switch (event.type) {
      case 'drift': sound.event('drift'); break;
      case 'boost':
      case 'use-boost': sound.event('boost'); break;
      case 'use-bolt': sound.event('bolt'); break;
      case 'pickup': sound.event('pickup'); break;
      case 'hit': sound.event('hit'); break;
      case 'scrape': sound.event('scrape', event.power); break;
      case 'bump': sound.event('bump', event.power); break;
      case 'lap': if (event.kart === race.player) sound.event('lap'); break;
      case 'gate': if (event.kart === race.player) sound.event('gate'); break;
      case 'invalid-lap': if (event.kart === race.player) sound.event('invalid'); break;
      case 'go': sound.event('go'); break;
      case 'flag': sound.event('flag'); break;
      default: break;
    }
  }
  events.length = 0;
}

function tick() {
  const actions = input.takeActions();
  if (screen === 'title') {
    if (actions & ACT_START) {
      sound.unlock();
      startRace();
    }
    return;
  }
  if (actions & ACT_RESTART) {
    startRace();
    return;
  }
  if (screen === 'results' && (actions & ACT_START)) {
    startRace();
    return;
  }
  const controls = input.sample();
  if (actions & ACT_ITEM) controls.item = true;
  race.step(STEP, controls);
  if (race.state === 'countdown') {
    const count = Math.ceil(race.countdown);
    if (count !== lastCount && count > 0) {
      lastCount = count;
      sound.event('count');
    }
  }
  if (race.state === 'done') screen = 'results';
  playEvents();
}

function screenName() {
  if (screen === 'title') return 'title';
  if (screen === 'results' || race.state === 'done') return 'results';
  if (race.state === 'countdown') return 'countdown';
  return 'racing';
}

function frame(now) {
  window.requestAnimationFrame(frame);
  if (last === 0) last = now;
  let elapsed = (now - last) / 1000;
  last = now;
  if (elapsed > 0.25) elapsed = 0.25;
  accumulator += elapsed;
  let steps = 0;
  while (accumulator >= STEP && steps < 12) {
    tick();
    accumulator -= STEP;
    steps += 1;
  }
  renderer.draw(race, screenName());
  const player = race.player;
  sound.drive(Math.abs(player.speed) / 240, player.drifting, player.charge, player.surface.kind);
}

let last = 0;
let accumulator = 0;

window.addEventListener('resize', () => renderer.resize());
window.addEventListener('keydown', () => sound.unlock());
window.addEventListener('pointerdown', () => sound.unlock());

renderer.resize();

const shotName = new URLSearchParams(window.location.search).get('shot');
if (shotName && SHOTS.includes(shotName)) {
  const staged = stageShot(shotName, track);
  race = staged.race;
  screen = staged.screen === 'results' ? 'results' : 'racing';
  renderer.draw(race, staged.screen);
  window.__race = race;
  window.__shotReady = true;
  window.__shotName = shotName;
} else {
  window.requestAnimationFrame(frame);
}
