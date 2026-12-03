// The screenshot scenes behind ?shot=title|race|finish. Each one builds a
// real race on the seeded track and plays it forward with the rival drivers
// (the player's car driven by the autopilot), so the frame is what an actual
// race looks like at that moment, and the same seed always stages the same
// frame for the maker's screenshots.

import { STEP } from './config.js';
import { makeRace, stepRace, PHASE_RACING } from './race.js';
import { driverControls, DRIVERS, AUTOPILOT } from './ai.js';

function controlsFor(race) {
  return (car, index) => {
    const driver = index === 0 ? AUTOPILOT : DRIVERS[index - 1];
    return driverControls(race.track, car, driver, race.cars[0].totalDist);
  };
}

/** Play a staged race forward by `seconds` of fixed-step simulation. */
function playForward(race, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) stepRace(race, controlsFor(race), STEP);
}

/**
 * Stage the named scene on a fresh race and return it, frozen at the frame
 * the screenshot should show. Unknown names stage the title.
 */
export function stageShot(name, track) {
  const race = makeRace(track);
  if (name === 'race') {
    race.phase = PHASE_RACING;
    playForward(race, 34);
    return race;
  }
  if (name === 'finish') {
    race.phase = PHASE_RACING;
    // Run the whole grand prix: at most ten minutes of simulated time.
    for (let i = 0; i < 600 / STEP && !race.cars[0].finished; i += 1) {
      stepRace(race, controlsFor(race), STEP);
    }
    return race;
  }
  // Title: the grid, engines off, the field waiting for the lights.
  race.phase = PHASE_RACING;
  race.time = 5;
  return race;
}
