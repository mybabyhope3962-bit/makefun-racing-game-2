// Dustline Circuit: every shared tuning number lives here, so the other files
// can talk about the game in names instead of magic values.

export const GAME_TITLE = 'DUSTLINE CIRCUIT';
export const GAME_SUBTITLE = 'A desert grand prix in your browser';

/** World size in game units; the whole mesa fits in this rectangle. */
export const WORLD = { width: 2600, height: 2000 };

/** The race itself: 3 laps against five rivals. */
export const RACE = {
  laps: 3,
  rivals: 5,
  countdownSeconds: 3,
};

/** Car geometry and handling, in units and units per second. */
export const CAR = {
  length: 46,
  width: 23,
  radius: 21,
  maxSpeed: 445,
  maxReverse: 120,
  accel: 275,
  brake: 460,
  drag: 0.55,
  rollingDrag: 26,
  offroadDrag: 2.4,
  steerRate: 2.75,
  grip: 9.5,
  driftGrip: 2.1,
  driftSteerBonus: 0.55,
};

/**
 * One handling character per car on the grid, player first. No two cars feel
 * the same: some carry more speed down the straight, others launch harder
 * out of a corner. Multipliers on CAR.maxSpeed and CAR.accel.
 */
export const HANDLING = [
  { top: 1.0, accel: 1.0, name: 'You' }, // balanced works car
  { top: 1.03, accel: 0.95, name: 'Vex' }, // fastest on the straight
  { top: 0.97, accel: 1.06, name: 'Marlowe' }, // launches out of corners
  { top: 1.01, accel: 0.98, name: 'Ilsa' }, // steady all-rounder
  { top: 0.96, accel: 1.09, name: 'Onyema' }, // punchy off the line
  { top: 1.04, accel: 0.93, name: 'Dario' }, // top-speed merchant
];

/**
 * One silhouette per car, player first: nose length, tail width, rear wing
 * and roof fin, so the field is told apart by shape at a glance, not only
 * by paint. Nose/tail are multipliers on the base body.
 */
export const BODY_STYLES = [
  { nose: 1.12, tail: 0.94, spoiler: true, fin: false, stripe: 'centre' },
  { nose: 1.28, tail: 0.9, spoiler: true, fin: true, stripe: 'double' },
  { nose: 0.94, tail: 1.06, spoiler: false, fin: false, stripe: 'centre' },
  { nose: 1.05, tail: 1.0, spoiler: true, fin: false, stripe: 'none' },
  { nose: 0.9, tail: 1.12, spoiler: false, fin: true, stripe: 'double' },
  { nose: 1.18, tail: 0.88, spoiler: true, fin: true, stripe: 'centre' },
];

/** Boost pads painted on the straights: a burst of speed for holding a line. */
export const BOOST = {
  pads: 3,
  minStraight: 260,
  speedKick: 150,
  duration: 0.9,
  cooldown: 2.5,
  triggerRadius: 52,
};

/**
 * Drift boost: hold a slide above 200 units/s and the tyres bank charge; let
 * go of the handbrake with a full charge and the car fires out of the corner.
 */
export const DRIFT = {
  chargeRate: 0.55,
  minSpeed: 200,
  minCharge: 0.55,
  kick: 110,
  duration: 0.7,
};

/** Dust and smoke kicked up by tyres, in world units. */
export const PARTICLES = {
  max: 420,
  dustLife: 0.9,
  smokeLife: 0.6,
  boostLife: 0.5,
};

/** Camera: pulls back a little as speed rises, so speed reads in the frame. */
export const CAMERA = {
  baseHeight: 940,
  zoomOut: 0.14,
  lookAhead: 0.34,
};

/** How fast the speedometer pretends the car is going: units/s -> km/h. */
export const KMH_PER_UNIT = 0.55;

/** The six paint jobs on the grid, player first. Silhouettes differ by index. */
export const PAINTS = [
  { body: '#e8452c', trim: '#ffd23e', name: 'You' },
  { body: '#2c7be8', trim: '#eaf4ff', name: 'Vex' },
  { body: '#39c26b', trim: '#10331d', name: 'Marlowe' },
  { body: '#f2f2f2', trim: '#c22f2f', name: 'Ilsa' },
  { body: '#8b46d9', trim: '#ffd23e', name: 'Onyema' },
  { body: '#22262e', trim: '#ff8c1a', name: 'Dario' },
];

/** Fixed-step simulation: the same step the screenshots stage with. */
export const STEP = 1 / 60;

/**
 * Launch profiles: how each car leaves the line when the lights go out,
 * player first. `kick` is a one-off shove the instant the race starts;
 * `ramp` is extra acceleration banked over the opening seconds. A big kick
 * with a flat ramp is a rocket that fades; a small kick with a steep ramp
 * is the steady starter that reels the rockets back in.
 */
export const LAUNCH = {
  windowSeconds: 2.5,
  profiles: [
    { kick: 55, ramp: 0.25, label: 'Balanced getaway' },
    { kick: 95, ramp: 0.1, label: 'Rocket launch' },
    { kick: 30, ramp: 0.45, label: 'Steady surge' },
    { kick: 70, ramp: 0.2, label: 'Smooth pull-away' },
    { kick: 105, ramp: 0.05, label: 'Standing-start rocket' },
    { kick: 40, ramp: 0.35, label: 'Patient charger' },
  ],
};
