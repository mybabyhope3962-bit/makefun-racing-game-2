// One car and the arcade physics that move it: throttle and brake along the
// nose, steering that bites harder the faster you go (up to a point), a grip
// model that bleeds sideways velocity away, and a handbrake that loosens the
// rear so the car yaws into a drift. Dirt off the road drags hard, which is
// what makes braking for corners worth it. Each car carries its own handling
// from HANDLING, so no two cars on the grid feel the same, and a held drift
// banks charge that fires the car out of the corner when the handbrake lifts.

import { CAR, HANDLING, DRIFT } from './config.js';
import { LAUNCH } from './config.js';

/** A fresh car at a place and heading. Controls are filled in each step. */
export function makeCar(x, y, angle, paintIndex) {
  const handling = HANDLING[paintIndex] || HANDLING[0];
  return {
    x, y, angle,
    vx: 0, vy: 0,
    paintIndex,
    topSpeed: CAR.maxSpeed * handling.top,
    accel: CAR.accel * handling.accel,
    steer: 0,
    throttle: 0,
    brake: 0,
    drift: false,
    offroad: false,
    skidding: false,
    // Drift boost: charge banked while sliding, spent on release.
    driftCharge: 0,
    boostTime: 0,
    padCooldown: 0,
    // Race bookkeeping, owned by race.js.
    segIndex: 0,
    lapDist: 0,
    totalDist: 0,
    lap: 1,
    finished: false,
    finishTime: 0,
    // Launch profile: armed at the green light, spent in the first seconds.
    launchLeft: 0,
    launchRamp: 0,
  };
}

/** Speed along the nose, signed (negative rolling backwards). */
export function forwardSpeed(car) {
  return car.vx * Math.cos(car.angle) + car.vy * Math.sin(car.angle);
}

/**
 * Arm a car's launch profile at the green light: a one-off shove along the
 * nose from its kick, plus a ramp of extra acceleration that stepCar spends
 * over the opening seconds. Each car on the grid launches its own way.
 */
export function armLaunch(car) {
  const profile = LAUNCH.profiles[car.paintIndex] || LAUNCH.profiles[0];
  const cos = Math.cos(car.angle);
  const sin = Math.sin(car.angle);
  car.vx += cos * profile.kick;
  car.vy += sin * profile.kick;
  car.launchRamp = profile.ramp;
  car.launchLeft = LAUNCH.windowSeconds;
  return profile;
}

/** Total speed, for the speedometer and the engine note. */
export function speedOf(car) {
  return Math.hypot(car.vx, car.vy);
}

/**
 * Advance one car by dt with the given controls:
 * { steer: -1..1, throttle: 0..1, brake: 0..1, drift: bool }.
 * `onRoad` says whether the car is on the asphalt this step.
 * Returns true on the step a drift boost fires, so the caller can make noise.
 */
export function stepCar(car, controls, dt, onRoad) {
  const cos = Math.cos(car.angle);
  const sin = Math.sin(car.angle);
  let fwd = car.vx * cos + car.vy * sin;
  let lat = -car.vx * sin + car.vy * cos;
  let driftBoostFired = false;

  // Steering: yaw rate grows with speed, fades at the very top end, and the
  // handbrake adds extra yaw while the rear is loose.
  const speedFactor = Math.min(1, Math.abs(fwd) / 120) * (1 - 0.25 * Math.min(1, Math.abs(fwd) / car.topSpeed));
  const steerAuthority = CAR.steerRate * speedFactor * (controls.drift ? 1 + CAR.driftSteerBonus : 1);
  car.angle += controls.steer * steerAuthority * dt * (fwd < 0 ? -1 : 1);
  car.steer = controls.steer;

  // Grip: sideways velocity dies fast on asphalt with the handbrake off,
  // slowly while drifting or on dirt.
  const grip = controls.drift ? CAR.driftGrip : onRoad ? CAR.grip : CAR.grip * 0.55;
  const latBefore = lat;
  lat -= lat * Math.min(1, grip * dt);
  car.skidding = Math.abs(latBefore) > 55 && onRoad;

  // Drift boost: sliding fast banks charge; releasing the handbrake with a
  // full charge fires the car forward. A short slide banks nothing.
  if (controls.drift && Math.abs(fwd) > DRIFT.minSpeed && onRoad) {
    car.driftCharge = Math.min(1, car.driftCharge + DRIFT.chargeRate * dt);
  } else if (!controls.drift && car.driftCharge >= DRIFT.minCharge && Math.abs(fwd) > 60) {
    fwd += DRIFT.kick * car.driftCharge;
    car.boostTime = DRIFT.duration;
    car.driftCharge = 0;
    driftBoostFired = true;
  } else if (!controls.drift) {
    car.driftCharge = 0;
  }
  if (car.boostTime > 0) car.boostTime -= dt;
  if (car.padCooldown > 0) car.padCooldown -= dt;

  // Throttle, brake and reverse share one pedal axis, arcade style: brake
  // while rolling back is reverse.
  if (controls.throttle > 0) fwd += car.accel * controls.throttle * dt;
  if (controls.brake > 0) {
    if (fwd > 8) fwd -= CAR.brake * controls.brake * dt;
    else fwd = Math.max(-CAR.maxReverse, fwd - car.accel * 0.62 * controls.brake * dt);
  }
  car.throttle = controls.throttle;
  car.brake = controls.brake;
  car.drift = controls.drift;

  // Launch ramp: for the first seconds after the green light the car gets
  // extra shove from its launch profile, then the profile is spent.
  if (car.launchLeft > 0) {
    car.launchLeft -= dt;
    fwd += car.accel * car.launchRamp * dt;
  }

  // Drag: aerodynamic, rolling, and the heavy drag of dirt and scrub. A
  // boost lets the car run past its own top speed until it bleeds off.
  fwd -= fwd * CAR.drag * dt * (Math.abs(fwd) / car.topSpeed);
  fwd -= Math.sign(fwd) * Math.min(Math.abs(fwd), CAR.rollingDrag * dt);
  if (!onRoad) {
    fwd -= fwd * CAR.offroadDrag * dt;
    lat -= lat * 1.6 * dt;
  }
  if (fwd > car.topSpeed && car.boostTime <= 0) fwd = car.topSpeed;

  const ncos = Math.cos(car.angle);
  const nsin = Math.sin(car.angle);
  car.vx = ncos * fwd - nsin * lat;
  car.vy = nsin * fwd + ncos * lat;
  car.x += car.vx * dt;
  car.y += car.vy * dt;
  car.offroad = !onRoad;
  return driftBoostFired;
}

/** Push two cars apart when they overlap; neither may pass through the other. */
export function collideCars(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  const min = CAR.radius * 2 - 6;
  if (dist === 0 || dist >= min) return false;
  const push = (min - dist) / 2;
  const ux = dx / dist;
  const uy = dy / dist;
  a.x -= ux * push;
  a.y -= uy * push;
  b.x += ux * push;
  b.y += uy * push;
  // Trade a little velocity along the contact so a shunt costs speed.
  const rel = (b.vx - a.vx) * ux + (b.vy - a.vy) * uy;
  if (rel < 0) {
    const impulse = -rel * 0.35;
    a.vx -= ux * impulse;
    a.vy -= uy * impulse;
    b.vx += ux * impulse;
    b.vy += uy * impulse;
  }
  return true;
}
