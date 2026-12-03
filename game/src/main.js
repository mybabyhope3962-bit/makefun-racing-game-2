// Dustline Circuit: the bootstrap and the screen flow. It builds the track
// once, then runs a fixed-step loop — title screen, countdown, the race
// itself, results — feeding the player's keys to one car and the rival
// drivers to the other five. With ?shot=title|race|finish it instead stages
// one deterministic frame for the maker's screenshots and holds it. Dust,
// smoke and boost flames are spawned each step from what the cars are doing,
// and the skid hiss follows the player's tyres.

import { STEP } from './config.js';
import { LAUNCH } from './config.js';
import { makeRecords, drawRecordsPanel } from './records.js';
import { buildTrack, buildDecorations, buildCornerNames, buildBoostPads } from './track.js';
import { makeRace, stepRace, playerPosition, isFinalLap, PHASE_FINISHED } from './race.js';
import { PHASE_RACING } from './race.js';
import { driverControls, DRIVERS } from './ai.js';
import { bindInput, playerControls, wasPressed, mouseState } from './input.js';
import { unlockAudio, engineSound, skidSound, countdownBeep, lapChime, finishArpeggio, boostSound, bumpSound, setMuted, isMuted } from './audio.js';
import { paintWorld, makeSkidLayer, burnSkids, drawRace, drawTitle, drawResults, titleButton, resultsButton } from './render.js';
import { makeParticles, spawnDust, spawnSmoke, spawnBoost, stepParticles } from './particles.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed') ?? 20261202) || 20261202;
const shot = params.get('shot');

const track = buildTrack();
const worldCanvas = paintWorld(track, buildDecorations(track, seed), buildCornerNames(track), buildBoostPads(track));
const skidCanvas = makeSkidLayer();
const particles = makeParticles();

const SCREEN_TITLE = 'title';
const SCREEN_RACE = 'race';
const SCREEN_RESULTS = 'results';

let screen = SCREEN_TITLE;
let race = makeRace(track);
const records = makeRecords();
let paused = false;
let finishCelebration = 0;

function startRace() {
  race = makeRace(track);
  race.records = records;
  race.launchArmed = true;
  // Clear the skid layer and the dust for the new race.
  skidCanvas.getContext('2d').clearRect(0, 0, skidCanvas.width, skidCanvas.height);
  particles.length = 0;
  paused = false;
  finishCelebration = 0;
  screen = SCREEN_RACE;
}

function controlsFor(car, index) {
  if (index === 0) return playerControls();
  return driverControls(track, car, DRIVERS[index - 1], race.cars[0].totalDist, isFinalLap(race));
}

function pointIn(rect, mouse) {
  return mouse.x >= rect.x && mouse.x <= rect.x + rect.w && mouse.y >= rect.y && mouse.y <= rect.y + rect.h;
}

function announce(text) {
  const status = document.getElementById('status');
  if (status) status.textContent = text;
}

/** A small gold note across the top while the launch profiles are live. */
function drawLaunchNote() {
  const profile = LAUNCH.profiles[0];
  ctx.fillStyle = 'rgb(255, 210, 62)';
  ctx.font = '700 22px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`Launch: ${profile.label} — keep the throttle pinned`, canvas.width / 2, 64);
  ctx.textAlign = 'start';
}

/** Dust, smoke and flames for one car after one step, from what it just did. */
function spawnCarParticles(car) {
  const speed = Math.hypot(car.vx, car.vy);
  if (car.boostTime > 0) spawnBoost(particles, car.x, car.y, car.angle);
  if (car.skidding && speed > 90) {
    const cos = Math.cos(car.angle);
    const sin = Math.sin(car.angle);
    spawnSmoke(particles, car.x - cos * 18, car.y - sin * 18, car.vx, car.vy);
  } else if (car.offroad && speed > 80) {
    spawnDust(particles, car.x, car.y, car.vx, car.vy, true);
  }
}

let lastStamp = 0;
let accumulator = 0;
let lastBumpAt = -10;

function frame(stamp) {
  requestAnimationFrame(frame);
  const mouse = mouseState();
  if (shot) {
    // A staged frame, held: draw the same scene every tick.
    drawRace(ctx, canvas, worldCanvas, skidCanvas, race, particles);
    if (shot === 'title') drawTitle(ctx, canvas, { x: -1, y: -1 });
    if (shot === 'finish') drawResults(ctx, canvas, race, { x: -1, y: -1 });
    return;
  }

  const elapsed = Math.min(0.1, (stamp - lastStamp) / 1000 || 0);
  lastStamp = stamp;

  if (wasPressed('m')) setMuted(!isMuted());
  if (screen === SCREEN_TITLE) {
    if (wasPressed('enter') || (mouse.clicked && pointIn(titleButton(canvas), mouse))) {
      unlockAudio();
      startRace();
    }
  } else if (screen === SCREEN_RESULTS) {
    if (wasPressed('enter') || wasPressed('r') || (mouse.clicked && pointIn(resultsButton(canvas), mouse))) {
      unlockAudio();
      startRace();
    }
  } else {
    if (wasPressed('p') || wasPressed('escape')) paused = !paused;
    if (wasPressed('r')) startRace();
  }

  if (screen === SCREEN_RACE && !paused) {
    accumulator += elapsed;
    while (accumulator >= STEP) {
      accumulator -= STEP;
      stepRace(race, controlsFor, STEP);
      for (const car of race.cars) {
        burnSkids(skidCanvas, car);
        spawnCarParticles(car);
      }
      stepParticles(particles, STEP);
      if (race.events.tick) countdownBeep(false);
      if (race.events.go) {
        countdownBeep(true);
        announce('Go! Lap 1 of 3.');
      }
      if (race.events.boost) boostSound();
      // A shunt is one thud, not one per step while the cars stay touching.
      if (race.events.bump && race.time - lastBumpAt > 0.5) {
        bumpSound();
        lastBumpAt = race.time;
      }
      if (race.events.playerLap) {
        lapChime();
        announce(`Lap ${Math.min(3, race.cars[0].lap)} of 3. Position ${playerPosition(race)}.`);
      }
      if (race.events.playerFinished) {
        finishArpeggio();
        finishCelebration = 1.4;
        announce(`Finished! Position ${playerPosition(race)}.`);
      }
    }
    if (race.phase === PHASE_FINISHED && finishCelebration > 0) {
      finishCelebration -= elapsed;
      if (finishCelebration <= 0) screen = SCREEN_RESULTS;
    }
  }

  const player = race.cars[0];
  engineSound(Math.min(1, Math.hypot(player.vx, player.vy) / 445), screen === SCREEN_RACE && !paused);
  skidSound(screen === SCREEN_RACE && !paused && player.skidding && Math.hypot(player.vx, player.vy) > 90);

  drawRace(ctx, canvas, worldCanvas, skidCanvas, race, particles);
  if (screen === SCREEN_TITLE) drawTitle(ctx, canvas, mouse);
  if (screen === SCREEN_RESULTS) drawResults(ctx, canvas, race, mouse);
  if (screen === SCREEN_RESULTS) drawRecordsPanel(ctx, canvas, records);
  if (screen === SCREEN_RACE && race.launchArmed && race.phase === PHASE_RACING && race.time < LAUNCH.windowSeconds) drawLaunchNote();
  if (paused && screen === SCREEN_RACE) {
    ctx.fillStyle = 'rgba(10, 10, 14, 0.5)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#f5f2e8';
    ctx.font = '800 64px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED', canvas.width / 2, canvas.height / 2 - 30);
    ctx.textAlign = 'left';
  }
}

if (shot) {
  race = stageShot(shot, track);
  document.body.dataset.shotReady = shot;
}
bindInput(canvas);
canvas.addEventListener('mousedown', unlockAudio);
requestAnimationFrame(frame);
