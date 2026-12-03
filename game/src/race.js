// The race as a state machine, with no drawing in it: the grid, the
// countdown, lap and position bookkeeping for all six cars, and the finish.
// Progress is measured along the centreline — each car carries an unwrapped
// distance, so crossing the start line is just the distance rolling past a
// multiple of the lap length, and positions are simply distances compared.
// Boost pads on the straights and the drift boost live here too: a car that
// crosses a pad, or releases a full drift, gets a burst of speed, and a
// driver pointed the wrong way is flagged for the HUD.

import { RACE, WORLD, BOOST } from './config.js';
import { makeCar, stepCar, collideCars, forwardSpeed } from './car.js';
import { armLaunch } from './car.js';
import { noteLap, noteRaceFinished } from './records.js';
import { pointAt, locate, buildBoostPads } from './track.js';

/** Keep a knocked car on the mesa; the desert ends at the world's edge. */
function keepInWorld(car) {
  car.x = Math.max(30, Math.min(WORLD.width - 30, car.x));
  car.y = Math.max(30, Math.min(WORLD.height - 30, car.y));
}

export const PHASE_COUNTDOWN = 'countdown';
export const PHASE_RACING = 'racing';
export const PHASE_FINISHED = 'finished';

/** Place the six cars on the grid behind the start line, two by two. */
export function makeRace(track) {
  const cars = [];
  for (let i = 0; i < RACE.rivals + 1; i += 1) {
    const row = Math.floor(i / 2);
    const col = i % 2 === 0 ? -1 : 1;
    const dist = -64 - row * 58;
    const at = pointAt(track, dist);
    const x = at.x + -at.ty * col * 36;
    const y = at.y + at.tx * col * 36;
    const car = makeCar(x, y, Math.atan2(at.ty, at.tx), i);
    const found = locate(track, x, y, at.index);
    car.segIndex = found.index;
    car.lapDist = found.dist;
    car.totalDist = dist;
    cars.push(car);
  }
  return {
    track,
    cars,
    boostPads: buildBoostPads(track),
    phase: PHASE_COUNTDOWN,
    countdown: RACE.countdownSeconds,
    lastTick: RACE.countdownSeconds + 1,
    time: 0,
    playerLapTimes: [],
    lapStartedAt: 0,
    lapClocks: [0, 0, 0, 0, 0, 0],
    records: null,
    launchArmed: false,
    wrongWay: false,
    wrongWayTimer: 0,
    events: { tick: 0, go: false, playerLap: false, playerFinished: false, boost: false, bump: false },
  };
}

/** The player's car is always cars[0]. */
export function playerCar(race) {
  return race.cars[0];
}

/** Cars ranked by race distance, furthest first; returns indices into cars. */
export function standings(race) {
  return race.cars
    .map((car, index) => [car.totalDist, index])
    .sort((a, b) => b[0] - a[0])
    .map(([, index]) => index);
}

/** The player's current position, 1-based. */
export function playerPosition(race) {
  return standings(race).indexOf(0) + 1;
}

/** True while the player is on the last lap of the race. */
export function isFinalLap(race) {
  return race.phase === PHASE_RACING && playerCar(race).lap >= RACE.laps;
}

/** Update one car's lap bookkeeping after it has moved. */
function updateProgress(race, car) {
  const track = race.track;
  const found = locate(track, car.x, car.y, car.segIndex);
  car.segIndex = found.index;
  let delta = found.dist - car.lapDist;
  if (delta < -track.totalLength / 2) delta += track.totalLength;
  else if (delta > track.totalLength / 2) delta -= track.totalLength;
  car.totalDist += delta;
  car.lapDist = found.dist;
  car.onRoad = !found.offroad;
  // The grid sits behind the line, so a car starts with a negative distance:
  // it is on lap 1 from there until it first completes a full lap length.
  const lap = car.totalDist < 0 ? 1 : Math.floor(car.totalDist / track.totalLength) + 1;
  if (lap !== car.lap) {
    const lapBefore = car.lap;
    const driverIndex = race.cars.indexOf(car);
    car.lap = lap;
    if (car === playerCar(race) && race.phase === PHASE_RACING) {
      race.playerLapTimes.push(race.time - race.lapStartedAt);
      race.lapStartedAt = race.time;
      race.events.playerLap = true;
    }
    // The book of honour: a lap that actually advanced the race counts
    // towards that driver's quickest, but only while a book is attached.
    if (race.phase === PHASE_RACING && lap > lapBefore) {
      const lapTime = race.time - race.lapClocks[driverIndex];
      race.lapClocks[driverIndex] = race.time;
      if (race.records && lapTime > 0.5) noteLap(race.records, driverIndex, lapTime);
    }
  }
  if (!car.finished && car.totalDist >= RACE.laps * track.totalLength) {
    car.finished = true;
    car.finishTime = race.time;
    if (car === playerCar(race)) race.events.playerFinished = true;
  }
}

/** A car crossing a boost pad gets a kick along its nose, once per pad. */
function checkBoostPads(race, car) {
  if (car.padCooldown > 0 || car.finished) return false;
  for (const pad of race.boostPads) {
    const dx = car.x - pad.x;
    const dy = car.y - pad.y;
    if (dx * dx + dy * dy > BOOST.triggerRadius * BOOST.triggerRadius) continue;
    // Only a car travelling with the road earns the pad, not one cutting back.
    const along = dx * Math.cos(pad.angle) + dy * Math.sin(pad.angle);
    if (Math.abs(along) > BOOST.triggerRadius) continue;
    const cos = Math.cos(car.angle);
    const sin = Math.sin(car.angle);
    car.vx += cos * BOOST.speedKick;
    car.vy += sin * BOOST.speedKick;
    car.boostTime = BOOST.duration;
    car.padCooldown = BOOST.cooldown;
    return true;
  }
  return false;
}

/**
 * Advance the whole race by dt. `controlsFor(car, index)` supplies each car's
 * controls; during the countdown the cars are held on the grid whatever it
 * returns. Events (countdown ticks, the go, the player's laps and finish)
 * land on race.events for the caller to make noise about.
 */
export function stepRace(race, controlsFor, dt) {
  race.events.tick = 0;
  race.events.go = false;
  race.events.playerLap = false;
  race.events.playerFinished = false;
  race.events.boost = false;
  race.events.bump = false;

  if (race.phase === PHASE_COUNTDOWN) {
    race.countdown -= dt;
    const whole = Math.ceil(race.countdown);
    if (whole < race.lastTick && whole >= 1) {
      race.lastTick = whole;
      race.events.tick = whole;
    }
    if (race.countdown <= 0) {
      race.phase = PHASE_RACING;
      race.events.go = true;
      race.lapStartedAt = 0;
      // A real start from the title screen lights every car's launch
      // profile; staged races leave launchArmed off and launch identically.
      if (race.launchArmed) for (const car of race.cars) armLaunch(car);
    }
    return;
  }

  race.time += dt;
  const cars = race.cars;
  for (let i = 0; i < cars.length; i += 1) {
    const car = cars[i];
    const driftBoost = stepCar(car, controlsFor(car, i), dt, car.onRoad !== false);
    keepInWorld(car);
    updateProgress(race, car);
    if (checkBoostPads(race, car) || driftBoost) {
      if (car === playerCar(race)) race.events.boost = true;
    }
  }
  for (let i = 0; i < cars.length; i += 1) {
    for (let j = i + 1; j < cars.length; j += 1) {
      if (collideCars(cars[i], cars[j]) && (i === 0 || j === 0)) race.events.bump = true;
    }
  }
  // Wrong way: the player rolling backwards for more than a second, with the
  // lap distance shrinking, is pointed at the field instead of the road.
  const player = playerCar(race);
  if (race.phase === PHASE_RACING && !player.finished && forwardSpeed(player) < -25) {
    race.wrongWayTimer += dt;
  } else {
    race.wrongWayTimer = Math.max(0, race.wrongWayTimer - dt * 2);
  }
  race.wrongWay = race.wrongWayTimer > 1;
  if (player.finished && race.phase === PHASE_RACING) {
    race.phase = PHASE_FINISHED;
    if (race.records) noteRaceFinished(race.records, race);
  }
}

/** The player's best lap in seconds, or 0 while no lap is complete. */
export function bestLap(race) {
  if (race.playerLapTimes.length === 0) return 0;
  return Math.min(...race.playerLapTimes);
}

/** Format a time in seconds as m:ss.t, for the HUD and the results. */
export function formatTime(seconds) {
  if (!seconds || seconds <= 0) return '--:--.-';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s < 10 ? '0' : ''}${s.toFixed(1)}`;
}
