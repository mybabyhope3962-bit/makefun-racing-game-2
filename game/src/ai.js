// The rival drivers. Each one steers for a point on the centreline ahead of
// the car, aims off to its own line through corners, and lifts or brakes when
// the road ahead bends harder than its nerve allows. Skill, nerve and line
// differ per driver, and a gentle rubber-band keeps the field close: a rival
// far behind the player gains a whisper of pace, one far ahead loses it, so
// a race stays a race to the last lap. On the final lap the band pulls
// tighter still, and every driver weaves a little on the straights — nobody
// drives a perfect line twice.

import { pointAt, curvatureAhead } from './track.js';

/** Personalities for the five rivals, in grid order. */
export const DRIVERS = [
  { skill: 0.965, nerve: 0.92, line: -14, aggression: 0.6, weave: 6 },
  { skill: 0.94, nerve: 1.0, line: 10, aggression: 0.4, weave: 9 },
  { skill: 0.925, nerve: 0.85, line: 0, aggression: 0.8, weave: 4 },
  { skill: 0.905, nerve: 0.95, line: -6, aggression: 0.3, weave: 11 },
  { skill: 0.885, nerve: 0.9, line: 16, aggression: 0.5, weave: 7 },
];

/** A driver for the player's car when a screenshot scene stages a race. */
export const AUTOPILOT = { skill: 0.95, nerve: 0.93, line: 0, aggression: 0.5, weave: 0 };

/**
 * The controls a driver picks for this step. `playerDist` is the race
 * distance of the human's car, for the rubber-band; pass the car's own
 * distance to disable it. `finalLap` tightens the band for a close finish.
 */
export function driverControls(track, car, driver, playerDist, finalLap = false) {
  const speed = Math.hypot(car.vx, car.vy);
  // Aim at a point ahead that grows with speed, offset to the driver's line,
  // with a slow weave so the line is never the same twice.
  const look = 46 + speed * 0.42;
  const target = pointAt(track, car.lapDist + look);
  const weave = driver.weave ? Math.sin(car.totalDist * 0.004 + driver.line) * driver.weave : 0;
  const tx = target.x + -target.ty * (driver.line + weave);
  const ty = target.y + target.tx * (driver.line + weave);
  const dx = tx - car.x;
  const dy = ty - car.y;
  const wanted = Math.atan2(dy, dx);
  let turn = wanted - car.angle;
  while (turn > Math.PI) turn -= Math.PI * 2;
  while (turn < -Math.PI) turn += Math.PI * 2;
  const steer = Math.max(-1, Math.min(1, turn * 2.4));

  // Brake for the bend ahead: the sharper the curvature coming up, the lower
  // the speed the driver is willing to carry into it. A nervous driver lifts
  // early; a brave one carries speed and pays for it on the dirt sometimes.
  const bend = curvatureAhead(track, car.lapDist, 130 + speed * 0.75);
  const cornerSpeed = car.topSpeed * Math.max(0.34, 1.06 - bend * 2.35) * driver.nerve;
  let rubber = 1;
  const gap = playerDist - car.totalDist;
  const near = finalLap ? 200 : 260;
  const pull = finalLap ? 0.06 : 0.045;
  if (gap > near) rubber = 1 + pull;
  else if (gap < -near) rubber = 1 - pull;
  const topSpeed = car.topSpeed * driver.skill * rubber;

  let throttle = 0;
  let brake = 0;
  if (speed < Math.min(topSpeed, cornerSpeed)) throttle = 1;
  else if (speed > cornerSpeed + 26) brake = 0.85;
  else if (speed > cornerSpeed + 6) brake = 0.3;

  // Off the road: point back at the centreline and keep the throttle honest.
  if (car.offroad) {
    throttle = Math.min(throttle, 0.8);
    brake = 0;
  }
  const drift = Math.abs(turn) > 0.62 && speed > 250 && driver.aggression > 0.55;
  return { steer, throttle, brake, drift };
}
