// The Dustline Circuit itself: a closed loop of desert road defined by a ring
// of control points, smoothed with a Catmull-Rom spline and sampled into
// short segments. Everything that needs to know where the road is — physics,
// the rival drivers, lap counting, the renderer — reads the samples here.

import { WORLD } from './config.js';
import { makeRandom, between } from './random.js';

/** Half the road width in units; cars outside this are on the dirt. */
export const TRACK_HALF_WIDTH = 72;

/** Metres of world per sample along the centreline, roughly. */
const SAMPLE_SPACING = 9;

/**
 * The circuit's shape, as control points the spline threads through. Read in
 * order it is: the start straight, a fast climb, a hairpin over the ridge,
 * switchbacks down, a dusty bowl and one last tightening corner home. The
 * start/finish line sits on the first point.
 */
const CONTROL_POINTS = [
  [520, 1600], [1120, 1660], [1720, 1585], [2160, 1355], [2260, 1005],
  [2060, 705], [2260, 425], [1810, 300], [1410, 520], [1060, 320],
  [660, 425], [425, 755], [605, 1060], [385, 1305],
];

/** One point on the closed Catmull-Rom spline through the control points. */
function splinePoint(points, index, t) {
  const n = points.length;
  const p0 = points[(index - 1 + n) % n];
  const p1 = points[index % n];
  const p2 = points[(index + 1) % n];
  const p3 = points[(index + 2) % n];
  const t2 = t * t;
  const t3 = t2 * t;
  const axis = (a, b, c, d) =>
    0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
  return [axis(p0[0], p1[0], p2[0], p3[0]), axis(p0[1], p1[1], p2[1], p3[1])];
}

/**
 * Build the sampled centreline: points, unit tangents, cumulative distance
 * along the lap and a curvature estimate at each sample (how sharply the road
 * turns there, used by the drivers to brake in time).
 */
export function buildTrack() {
  const raw = [];
  const perSpan = 26;
  for (let i = 0; i < CONTROL_POINTS.length; i += 1) {
    for (let j = 0; j < perSpan; j += 1) raw.push(splinePoint(CONTROL_POINTS, i, j / perSpan));
  }
  // Resample evenly by arc length so distances mean the same everywhere.
  const points = [];
  let carry = 0;
  for (let i = 0; i < raw.length; i += 1) {
    const a = raw[i];
    const b = raw[(i + 1) % raw.length];
    const segLen = Math.hypot(b[0] - a[0], b[1] - a[1]);
    let offset = SAMPLE_SPACING - carry;
    while (offset < segLen) {
      const f = offset / segLen;
      points.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
      offset += SAMPLE_SPACING;
    }
    carry = (carry + segLen) % SAMPLE_SPACING;
  }
  const count = points.length;
  const tangents = [];
  const cumDist = [0];
  for (let i = 0; i < count; i += 1) {
    const prev = points[(i - 1 + count) % count];
    const next = points[(i + 1) % count];
    const dx = next[0] - prev[0];
    const dy = next[1] - prev[1];
    const len = Math.hypot(dx, dy) || 1;
    tangents.push([dx / len, dy / len]);
    if (i > 0) {
      const back = points[i - 1];
      cumDist.push(cumDist[i - 1] + Math.hypot(points[i][0] - back[0], points[i][1] - back[1]));
    }
  }
  const totalLength = cumDist[count - 1] + Math.hypot(points[0][0] - points[count - 1][0], points[0][1] - points[count - 1][1]);
  const curvature = [];
  for (let i = 0; i < count; i += 1) {
    const a = tangents[(i - 2 + count) % count];
    const b = tangents[(i + 2) % count];
    curvature.push(Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  return { points, tangents, cumDist, totalLength, curvature, count };
}

/** Position and heading at a distance along the lap (wraps around). */
export function pointAt(track, dist) {
  const total = track.totalLength;
  let d = ((dist % total) + total) % total;
  // Binary search the sample at or before d.
  let lo = 0;
  let hi = track.count - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (track.cumDist[mid] <= d) lo = mid;
    else hi = mid - 1;
  }
  const i = lo;
  const next = (i + 1) % track.count;
  const segEnd = next === 0 ? total : track.cumDist[next];
  const span = segEnd - track.cumDist[i] || 1;
  const f = Math.min(1, Math.max(0, (d - track.cumDist[i]) / span));
  const p = track.points[i];
  const q = track.points[next];
  return {
    x: p[0] + (q[0] - p[0]) * f,
    y: p[1] + (q[1] - p[1]) * f,
    tx: track.tangents[i][0],
    ty: track.tangents[i][1],
    index: i,
  };
}

/**
 * Find a car's progress: the centreline sample nearest to (x, y), searching
 * around the sample it was nearest to last step. Returns the unwrapped
 * distance along the lap relative to the car's own lap counter in race.js,
 * plus how far sideways from the centreline the car sits (positive = left).
 */
export function locate(track, x, y, nearIndex) {
  const count = track.count;
  let best = nearIndex;
  let bestSq = Infinity;
  for (let step = -14; step <= 14; step += 1) {
    const i = (nearIndex + step + count) % count;
    const p = track.points[i];
    const sq = (p[0] - x) * (p[0] - x) + (p[1] - y) * (p[1] - y);
    if (sq < bestSq) {
      bestSq = sq;
      best = i;
    }
  }
  const p = track.points[best];
  const t = track.tangents[best];
  // Project the offset onto the tangent for a fractional distance.
  const along = (x - p[0]) * t[0] + (y - p[1]) * t[1];
  const side = (x - p[0]) * -t[1] + (y - p[1]) * t[0];
  return { index: best, dist: track.cumDist[best] + along, side, offroad: Math.abs(side) > TRACK_HALF_WIDTH - 8 };
}

/** The sharpest curvature within `ahead` units in front of a distance. */
export function curvatureAhead(track, dist, ahead) {
  const from = pointAt(track, dist).index;
  const samples = Math.ceil(ahead / SAMPLE_SPACING);
  let worst = 0;
  for (let s = 0; s <= samples; s += 1) {
    const c = track.curvature[(from + s) % track.count];
    if (c > worst) worst = c;
  }
  return worst;
}

/**
 * Set dressing placed once from the seed: cacti, rocks and scrub off the
 * road, a grandstand and banner line at the start, and tyre stacks guarding
 * the hairpin and the bowl. Positions are world coordinates with a size.
 */
export function buildDecorations(track, seed) {
  const random = makeRandom(seed);
  const items = [];
  let guard = 0;
  while (items.length < 240 && guard < 4000) {
    guard += 1;
    const x = between(random, 60, WORLD.width - 60);
    const y = between(random, 60, WORLD.height - 60);
    const near = locate(track, x, y, Math.floor(random() * track.count));
    // Keep dressing clear of the asphalt and its run-off.
    let clear = true;
    for (let s = -30; s <= 30; s += 6) {
      const p = track.points[(near.index + s + track.count) % track.count];
      if (Math.hypot(p[0] - x, p[1] - y) < TRACK_HALF_WIDTH + 46) { clear = false; break; }
    }
    if (!clear) continue;
    const kindRoll = random();
    const kind = kindRoll < 0.34 ? 'cactus' : kindRoll < 0.62 ? 'rock' : kindRoll < 0.86 ? 'scrub' : 'mesa';
    items.push({ kind, x, y, size: between(random, 10, kind === 'mesa' ? 90 : 26), flip: random() < 0.5 });
  }
  // Tyre stacks on the outside of the two sharpest corners.
  const corners = track.curvature
    .map((c, i) => [c, i])
    .sort((a, b) => b[0] - a[0])
    .filter(([, i], pos, arr) => arr.every(([ , j], k) => k >= pos || Math.abs(j - i) > 40))
    .slice(0, 3);
  for (const [, i] of corners) {
    const p = track.points[i];
    const t = track.tangents[i];
    for (const sideSign of [-1, 1]) {
      items.push({
        kind: 'tyres', x: p[0] + -t[1] * sideSign * (TRACK_HALF_WIDTH + 16), y: p[1] + t[0] * sideSign * (TRACK_HALF_WIDTH + 16),
        size: 13, flip: false,
      });
    }
  }
  // The start straight gets a grandstand and a row of flags.
  const start = pointAt(track, 130);
  const nx = -start.ty;
  const ny = start.tx;
  items.push({ kind: 'grandstand', x: start.x + nx * (TRACK_HALF_WIDTH + 95), y: start.y + ny * (TRACK_HALF_WIDTH + 95), size: 150, flip: false, angle: Math.atan2(start.ty, start.tx) });
  for (let f = 0; f < 7; f += 1) {
    const at = pointAt(track, 40 + f * 34);
    items.push({ kind: 'flag', x: at.x - nx * (TRACK_HALF_WIDTH + 22), y: at.y - ny * (TRACK_HALF_WIDTH + 22), size: 15, flip: f % 2 === 0 });
  }
  return items;
}

/**
 * The corners with names, so the circuit has a shape you remember: the
 * three sharpest bends, spread apart, each with its own name and a place on
 * the road for the renderer to paint it.
 */
export function buildCornerNames(track) {
  const names = ['RIDGE HAIRPIN', 'DUST BOWL', 'THE SWITCHBACKS'];
  const peaks = track.curvature
    .map((c, i) => [c, i])
    .sort((a, b) => b[0] - a[0])
    .filter(([, i], pos, arr) => arr.every(([, j], k) => k >= pos || Math.abs(j - i) > 60))
    .slice(0, names.length);
  return peaks.map(([, i], n) => {
    const at = pointAt(track, track.cumDist[i]);
    return { x: at.x, y: at.y, angle: Math.atan2(at.ty, at.tx), name: names[n] };
  });
}

/**
 * Boost pads on the straights: runs of road with almost no bend in them,
 * long enough to be worth aiming for. One pad per straight, at most three,
 * each sitting on the centreline with the road's heading at that point.
 */
export function buildBoostPads(track) {
  const pads = [];
  const count = track.count;
  let run = 0;
  let runStart = 0;
  const straights = [];
  for (let i = 0; i < count; i += 1) {
    if (track.curvature[i] < 0.02) {
      if (run === 0) runStart = i;
      run += 1;
    } else {
      if (run * SAMPLE_SPACING >= 260) straights.push([runStart, run]);
      run = 0;
    }
  }
  if (run * SAMPLE_SPACING >= 260) straights.push([runStart, run]);
  // Longest straights first; a long straight holds more than one pad, spaced
  // out, but never near the start line, where the grid sits.
  straights.sort((a, b) => b[1] - a[1]);
  const nearStart = (dist) => {
    const d = ((dist % track.totalLength) + track.totalLength) % track.totalLength;
    return d < 260 || d > track.totalLength - 260;
  };
  for (const [start, len] of straights) {
    if (pads.length >= 3) break;
    const slots = Math.max(1, Math.floor((len * SAMPLE_SPACING) / 260));
    for (let s = 0; s < slots && pads.length < 3; s += 1) {
      const mid = (start + Math.floor(len * (s + 0.5) / slots)) % count;
      const dist = track.cumDist[mid];
      if (nearStart(dist)) continue;
      const at = pointAt(track, dist);
      pads.push({ x: at.x, y: at.y, angle: Math.atan2(at.ty, at.tx), dist });
    }
  }
  return pads;
}
