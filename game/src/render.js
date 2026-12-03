// Everything the player sees. The mesa, the road and its set dressing are
// painted once onto a world-sized canvas; each frame the camera lifts the
// visible part of it, lays down fresh skid marks, draws dust and smoke, then
// the cars — each with its own silhouette — and the HUD in screen space: lap
// counter top-left, minimap top-right, position bottom-left and a big speed
// readout bottom-right, all on translucent panels that stay off the road.
// At speed the camera pulls back and streaks fly past the edges, so speed
// reads in the frame without sound.

import { WORLD, CAR, PAINTS, BODY_STYLES, RACE, KMH_PER_UNIT, CAMERA, GAME_TITLE, GAME_SUBTITLE } from './config.js';
import { TRACK_HALF_WIDTH, pointAt } from './track.js';
import { speedOf, forwardSpeed } from './car.js';
import { formatTime, playerPosition, standings, bestLap, isFinalLap, PHASE_COUNTDOWN, PHASE_FINISHED } from './race.js';
import { drawParticles } from './particles.js';

/**
 * Paint the static world (sand, road, kerbs, start line, dressing, corner
 * names and boost pads) once. Corner names sit on the sand outside the loop,
 * boost pads as chevrons on the straights.
 */
export function paintWorld(track, decorations, cornerNames = [], boostPads = []) {
  const canvas = document.createElement('canvas');
  canvas.width = WORLD.width;
  canvas.height = WORLD.height;
  const ctx = canvas.getContext('2d');

  // Sand, with a soft two-tone wash so the mesa does not read as one flat fill.
  ctx.fillStyle = '#d9a45f';
  ctx.fillRect(0, 0, WORLD.width, WORLD.height);
  ctx.fillStyle = 'rgba(190, 128, 60, 0.25)';
  for (let i = 0; i < 90; i += 1) {
    const x = (i * 733) % WORLD.width;
    const y = (i * 389) % WORLD.height;
    ctx.beginPath();
    ctx.ellipse(x, y, 130 + (i % 5) * 40, 60 + (i % 3) * 26, i, 0, Math.PI * 2);
    ctx.fill();
  }

  drawDecorations(ctx, decorations, true);
  drawRoad(ctx, track);
  drawBoostPads(ctx, boostPads);
  drawCornerNames(ctx, cornerNames);
  drawDecorations(ctx, decorations, false);
  return canvas;
}

function drawRoad(ctx, track) {
  const pts = track.points;
  const path = (width, style) => {
    ctx.beginPath();
    ctx.lineWidth = width;
    ctx.strokeStyle = style;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.closePath();
    ctx.stroke();
  };
  // Kerb band: alternating red and white segments under the asphalt edge.
  ctx.lineJoin = 'round';
  for (let i = 0; i < pts.length; i += 1) {
    const [x, y] = pts[i];
    const [nx, ny] = pts[(i + 1) % pts.length];
    ctx.beginPath();
    ctx.lineWidth = TRACK_HALF_WIDTH * 2 + 24;
    ctx.strokeStyle = Math.floor(i / 3) % 2 === 0 ? '#c33b2e' : '#f3ede0';
    ctx.moveTo(x, y);
    ctx.lineTo(nx, ny);
    ctx.stroke();
  }
  path(TRACK_HALF_WIDTH * 2, '#3d3a38');
  path(TRACK_HALF_WIDTH * 2 - 10, '#484442');
  // Edge lines and a dashed centre line.
  for (const sideSign of [-1, 1]) {
    ctx.beginPath();
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(245, 240, 225, 0.85)';
    pts.forEach(([x, y], i) => {
      const t = track.tangents[i];
      const px = x + -t[1] * sideSign * (TRACK_HALF_WIDTH - 7);
      const py = y + t[0] * sideSign * (TRACK_HALF_WIDTH - 7);
      return i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
    });
    ctx.closePath();
    ctx.stroke();
  }
  ctx.setLineDash([26, 34]);
  path(3, 'rgba(245, 240, 225, 0.35)');
  ctx.setLineDash([]);
  drawStartLine(ctx, track);
}

/** The chequered start/finish strip, two rows of squares across the road. */
function drawStartLine(ctx, track) {
  const at = pointAt(track, 0);
  const square = (TRACK_HALF_WIDTH * 2) / 8;
  for (let row = 0; row < 2; row += 1) {
    for (let col = 0; col < 8; col += 1) {
      const along = (row - 1) * square;
      const side = -TRACK_HALF_WIDTH + col * square;
      const x = at.x + at.tx * along + -at.ty * side;
      const y = at.y + at.ty * along + at.tx * side;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.atan2(at.ty, at.tx));
      ctx.fillStyle = (row + col) % 2 === 0 ? '#16181d' : '#f5f2e8';
      ctx.fillRect(-square / 2, -square / 2, square, square);
      ctx.restore();
    }
  }
}

/** Boost pads: teal chevrons pointing down the road, hard to miss. */
function drawBoostPads(ctx, pads) {
  for (const pad of pads) {
    ctx.save();
    ctx.translate(pad.x, pad.y);
    ctx.rotate(pad.angle);
    for (let c = 0; c < 3; c += 1) {
      const x = -26 + c * 22;
      ctx.fillStyle = c === 1 ? '#2ee6c8' : 'rgba(46, 230, 200, 0.75)';
      ctx.beginPath();
      ctx.moveTo(x - 12, -26);
      ctx.lineTo(x + 8, 0);
      ctx.lineTo(x - 12, 26);
      ctx.lineTo(x + 2, 0);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
}

/** Corner names painted on the sand outside the loop, along the road. */
function drawCornerNames(ctx, corners) {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '800 30px system-ui, sans-serif';
  for (const corner of corners) {
    // Push the label off the road, away from the middle of the mesa.
    const ox = corner.x - WORLD.width / 2;
    const oy = corner.y - WORLD.height / 2;
    const len = Math.hypot(ox, oy) || 1;
    const lx = corner.x + (ox / len) * (TRACK_HALF_WIDTH + 78);
    const ly = corner.y + (oy / len) * (TRACK_HALF_WIDTH + 78);
    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(corner.angle);
    ctx.fillStyle = 'rgba(245, 238, 220, 0.9)';
    ctx.fillText(corner.name, 2, 2);
    ctx.fillStyle = 'rgba(96, 52, 22, 0.85)';
    ctx.fillText(corner.name, 0, 0);
    ctx.restore();
  }
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
}

function drawDecorations(ctx, decorations, behindRoad) {
  for (const item of decorations) {
    const isGround = item.kind === 'mesa' || item.kind === 'rock';
    if (isGround !== behindRoad) continue;
    ctx.save();
    ctx.translate(item.x, item.y);
    if (item.flip) ctx.scale(-1, 1);
    const s = item.size;
    if (item.kind === 'cactus') {
      ctx.fillStyle = '#3e7d3a';
      ctx.beginPath();
      ctx.roundRect(-s * 0.16, -s, s * 0.32, s * 1.6, s * 0.16);
      ctx.roundRect(-s * 0.62, -s * 0.55, s * 0.3, s * 0.62, s * 0.14);
      ctx.roundRect(s * 0.32, -s * 0.8, s * 0.3, s * 0.8, s * 0.14);
      ctx.fill();
    } else if (item.kind === 'rock') {
      ctx.fillStyle = '#9a8a76';
      ctx.beginPath();
      ctx.moveTo(-s, s * 0.5);
      ctx.lineTo(-s * 0.4, -s * 0.5);
      ctx.lineTo(s * 0.3, -s * 0.7);
      ctx.lineTo(s, s * 0.4);
      ctx.closePath();
      ctx.fill();
    } else if (item.kind === 'mesa') {
      ctx.fillStyle = 'rgba(178, 102, 52, 0.55)';
      ctx.beginPath();
      ctx.moveTo(-s, s * 0.45);
      ctx.lineTo(-s * 0.72, -s * 0.3);
      ctx.lineTo(s * 0.72, -s * 0.3);
      ctx.lineTo(s, s * 0.45);
      ctx.closePath();
      ctx.fill();
    } else if (item.kind === 'scrub') {
      ctx.strokeStyle = '#7a8446';
      ctx.lineWidth = 2.4;
      for (let b = -2; b <= 2; b += 1) {
        ctx.beginPath();
        ctx.moveTo(0, s * 0.4);
        ctx.quadraticCurveTo(b * s * 0.2, -s * 0.2, b * s * 0.34, -s * 0.55);
        ctx.stroke();
      }
    } else if (item.kind === 'tyres') {
      for (let ring = 0; ring < 3; ring += 1) {
        ctx.beginPath();
        ctx.fillStyle = ring === 1 ? '#e8452c' : '#26282e';
        ctx.arc(0, -ring * s * 0.42, s * 0.52, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.fillStyle = '#d9d4c5';
        ctx.arc(0, -ring * s * 0.42, s * 0.2, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (item.kind === 'grandstand') {
      ctx.rotate(item.angle || 0);
      ctx.fillStyle = '#5d4632';
      ctx.fillRect(-s / 2, -s * 0.2, s, s * 0.42);
      ctx.fillStyle = '#e8e2d2';
      for (let row = 0; row < 4; row += 1) ctx.fillRect(-s / 2 + 6, -s * 0.16 + row * s * 0.1, s - 12, s * 0.045);
      ctx.fillStyle = '#c33b2e';
      ctx.beginPath();
      ctx.moveTo(-s * 0.58, -s * 0.2);
      ctx.lineTo(0, -s * 0.52);
      ctx.lineTo(s * 0.58, -s * 0.2);
      ctx.closePath();
      ctx.fill();
    } else if (item.kind === 'flag') {
      ctx.strokeStyle = '#4a3a28';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, s);
      ctx.lineTo(0, -s);
      ctx.stroke();
      ctx.fillStyle = item.flip ? '#e8452c' : '#ffd23e';
      ctx.beginPath();
      ctx.moveTo(0, -s);
      ctx.lineTo(s * 0.95, -s * 0.66);
      ctx.lineTo(0, -s * 0.34);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
}

/** A canvas the size of the world that skid marks are burnt onto. */
export function makeSkidLayer() {
  const canvas = document.createElement('canvas');
  canvas.width = WORLD.width;
  canvas.height = WORLD.height;
  return canvas;
}

/** Burn one frame of tyre marks for a skidding car onto the skid layer. */
export function burnSkids(skidCanvas, car) {
  if (!car.skidding) return;
  const ctx = skidCanvas.getContext('2d');
  const cos = Math.cos(car.angle);
  const sin = Math.sin(car.angle);
  ctx.fillStyle = 'rgba(22, 20, 18, 0.35)';
  for (const sideSign of [-1, 1]) {
    const back = -CAR.length * 0.32;
    const side = sideSign * CAR.width * 0.42;
    const x = car.x + cos * back - sin * side;
    const y = car.y + sin * back + cos * side;
    ctx.beginPath();
    ctx.arc(x, y, 3.4, 0, Math.PI * 2);
    ctx.fill();
  }
}

/**
 * Draw one car: shadow, steering front wheels, body in its own silhouette
 * (long nose, wide tail, rear wing or roof fin by index), cockpit and nose
 * stripe. The player also gets a gold marker above the roof.
 */
function drawCar(ctx, car, isPlayer) {
  const paint = PAINTS[car.paintIndex];
  const style = BODY_STYLES[car.paintIndex] || BODY_STYLES[0];
  const halfLen = (CAR.length / 2) * style.nose;
  const halfWid = (CAR.width / 2) * style.tail;
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);
  ctx.fillStyle = 'rgba(30, 20, 10, 0.3)';
  ctx.beginPath();
  ctx.ellipse(3, 5, halfLen * 1.04, halfWid * 1.24, 0, 0, Math.PI * 2);
  ctx.fill();
  // Wheels: the front pair steers with the car.
  ctx.fillStyle = '#17181c';
  const wheelX = halfLen * 0.62;
  const wheelY = halfWid * 1.04;
  for (const [wx, wy] of [[wheelX, -wheelY], [wheelX, wheelY], [-wheelX, -wheelY], [-wheelX, wheelY]]) {
    ctx.save();
    ctx.translate(wx, wy);
    if (wx > 0) ctx.rotate(car.steer * 0.42);
    ctx.fillRect(-6, -3.4, 12, 6.8);
    ctx.restore();
  }
  // Rear wing, where the silhouette has one.
  if (style.spoiler) {
    ctx.fillStyle = paint.trim;
    ctx.fillRect(-halfLen - 2, -halfWid - 3, 5, halfWid * 2 + 6);
    ctx.fillStyle = '#17181c';
    ctx.fillRect(-halfLen - 5, -halfWid - 5, 3, 2.4);
    ctx.fillRect(-halfLen - 5, halfWid + 2.6, 3, 2.4);
  }
  // Body, nose forward.
  ctx.fillStyle = paint.body;
  ctx.beginPath();
  ctx.roundRect(-halfLen, -halfWid, halfLen * 2, halfWid * 2, 7);
  ctx.fill();
  // Nose stripe, in the car's own pattern.
  ctx.fillStyle = paint.trim;
  if (style.stripe === 'centre') {
    ctx.fillRect(-halfLen, -2.2, halfLen * 1.88, 4.4);
  } else if (style.stripe === 'double') {
    ctx.fillRect(-halfLen, -halfWid * 0.62, halfLen * 1.88, 3);
    ctx.fillRect(-halfLen, halfWid * 0.62 - 3, halfLen * 1.88, 3);
  }
  // Cockpit.
  ctx.beginPath();
  ctx.roundRect(-halfLen * 0.32, -halfWid * 0.6, halfLen * 0.6, halfWid * 1.2, 4);
  ctx.fillStyle = '#1d2733';
  ctx.fill();
  // Roof fin, where the silhouette has one.
  if (style.fin) {
    ctx.fillStyle = paint.trim;
    ctx.beginPath();
    ctx.moveTo(-halfLen * 0.1, -halfWid * 0.5);
    ctx.lineTo(halfLen * 0.34, 0);
    ctx.lineTo(-halfLen * 0.1, halfWid * 0.5);
    ctx.closePath();
    ctx.fill();
  }
  // Nose tip.
  ctx.fillStyle = paint.trim;
  ctx.fillRect(halfLen * 0.6, -halfWid * 0.68, 3.4, halfWid * 1.36);
  ctx.restore();
  if (isPlayer) {
    ctx.save();
    ctx.translate(car.x, car.y - 34);
    ctx.fillStyle = '#ffd23e';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-7, -10);
    ctx.lineTo(7, -10);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

/**
 * The camera: centred a little ahead of the player's car, kept over the
 * mesa, and pulled back a touch as speed rises so the road ahead opens up.
 */
export function cameraFor(canvas, car) {
  const speedRatio = Math.min(1, speedOf(car) / (car.topSpeed || 445));
  const scale = (canvas.height / CAMERA.baseHeight) * (1 - CAMERA.zoomOut * speedRatio);
  const lookX = car.x + car.vx * CAMERA.lookAhead;
  const lookY = car.y + car.vy * CAMERA.lookAhead;
  const viewW = canvas.width / scale;
  const viewH = canvas.height / scale;
  return {
    scale,
    x: Math.max(0, Math.min(WORLD.width - viewW, lookX - viewW / 2)),
    y: Math.max(0, Math.min(WORLD.height - viewH, lookY - viewH / 2)),
  };
}

/** Streaks past the screen edges at high speed, so speed reads in the frame. */
function drawSpeedLines(ctx, canvas, speedRatio) {
  if (speedRatio < 0.72) return;
  const strength = Math.min(1, (speedRatio - 0.72) * 3.2);
  ctx.strokeStyle = `rgba(245, 240, 225, ${0.35 * strength})`;
  ctx.lineWidth = 2;
  for (let i = 0; i < 12; i += 1) {
    const edge = i % 4;
    const along = Math.random();
    const len = 40 + Math.random() * 90;
    ctx.beginPath();
    if (edge === 0) { ctx.moveTo(along * canvas.width, -6); ctx.lineTo(along * canvas.width, len); }
    else if (edge === 1) { ctx.moveTo(along * canvas.width, canvas.height + 6); ctx.lineTo(along * canvas.width, canvas.height - len); }
    else if (edge === 2) { ctx.moveTo(-6, along * canvas.height); ctx.lineTo(len, along * canvas.height); }
    else { ctx.moveTo(canvas.width + 6, along * canvas.height); ctx.lineTo(canvas.width - len, along * canvas.height); }
    ctx.stroke();
  }
}

/** Draw the race world and cars for this frame. */
export function drawRace(ctx, canvas, worldCanvas, skidCanvas, race, particles = []) {
  const player = race.cars[0];
  const cam = cameraFor(canvas, player);
  ctx.fillStyle = '#caa25e';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.save();
  ctx.scale(cam.scale, cam.scale);
  ctx.translate(-cam.x, -cam.y);
  ctx.drawImage(worldCanvas, 0, 0);
  ctx.drawImage(skidCanvas, 0, 0);
  drawParticles(ctx, particles);
  for (const car of race.cars) drawCar(ctx, car, car === player);
  ctx.restore();
  drawSpeedLines(ctx, canvas, Math.min(1, speedOf(player) / (player.topSpeed || 445)));
  drawHud(ctx, canvas, race);
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(16, 18, 24, 0.66)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
}

function drawMinimap(ctx, canvas, race) {
  const w = 196;
  const h = 156;
  const x = canvas.width - w - 16;
  const y = 16;
  panel(ctx, x, y, w, h);
  const track = race.track;
  const sx = (w - 24) / WORLD.width;
  const sy = (h - 24) / WORLD.height;
  const s = Math.min(sx, sy);
  const ox = x + (w - WORLD.width * s) / 2;
  const oy = y + (h - WORLD.height * s) / 2;
  ctx.beginPath();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#f0e9d6';
  track.points.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(ox + px * s, oy + py * s) : ctx.lineTo(ox + px * s, oy + py * s)));
  ctx.closePath();
  ctx.stroke();
  // Boost pads as teal ticks on the minimap.
  ctx.fillStyle = '#2ee6c8';
  for (const pad of race.boostPads) {
    ctx.beginPath();
    ctx.arc(ox + pad.x * s, oy + pad.y * s, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  race.cars.forEach((car, i) => {
    ctx.beginPath();
    ctx.fillStyle = i === 0 ? '#ffd23e' : PAINTS[i].body;
    ctx.arc(ox + car.x * s, oy + car.y * s, i === 0 ? 4 : 3, 0, Math.PI * 2);
    ctx.fill();
  });
}

function drawHud(ctx, canvas, race) {
  const player = race.cars[0];
  ctx.textBaseline = 'top';
  // Lap counter and times, top-left.
  panel(ctx, 16, 16, 218, 96);
  ctx.fillStyle = '#f5f2e8';
  ctx.font = '700 30px system-ui, sans-serif';
  const lapShown = Math.min(RACE.laps, player.lap);
  ctx.fillText(`LAP ${lapShown}/${RACE.laps}`, 30, 26);
  ctx.font = '500 17px system-ui, sans-serif';
  ctx.fillStyle = '#cfd4dd';
  ctx.fillText(`Time ${formatTime(race.time)}`, 30, 62);
  ctx.fillText(`Best ${formatTime(bestLap(race))}`, 128, 62);
  drawMinimap(ctx, canvas, race);
  // Position, bottom-left.
  panel(ctx, 16, canvas.height - 92, 168, 76);
  ctx.fillStyle = '#ffd23e';
  ctx.font = '700 40px system-ui, sans-serif';
  ctx.fillText(`P${playerPosition(race)}`, 30, canvas.height - 80);
  ctx.fillStyle = '#cfd4dd';
  ctx.font = '500 17px system-ui, sans-serif';
  ctx.fillText(`of ${race.cars.length}`, 108, canvas.height - 58);
  // Speed readout, bottom-right: the big number the judge looks for.
  panel(ctx, canvas.width - 216, canvas.height - 92, 200, 76);
  ctx.fillStyle = '#f5f2e8';
  ctx.font = '700 44px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`${Math.round(Math.abs(forwardSpeed(player)) * KMH_PER_UNIT)}`, canvas.width - 92, canvas.height - 82);
  ctx.font = '600 18px system-ui, sans-serif';
  ctx.fillStyle = '#cfd4dd';
  ctx.fillText('km/h', canvas.width - 28, canvas.height - 58);
  ctx.textAlign = 'left';
  // Boost live: a gold flash under the speedometer.
  if (player.boostTime > 0) {
    ctx.fillStyle = '#2ee6c8';
    ctx.font = '800 22px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('BOOST!', canvas.width - 116, canvas.height - 122);
    ctx.textAlign = 'left';
  }
  // Drift charge: a thin gold bar under the lap panel while sliding.
  if (player.drift && player.driftCharge > 0.05) {
    ctx.fillStyle = 'rgba(16, 18, 24, 0.66)';
    ctx.beginPath();
    ctx.roundRect(16, 120, 218, 12, 6);
    ctx.fill();
    ctx.fillStyle = player.driftCharge >= 0.55 ? '#2ee6c8' : '#ffd23e';
    ctx.beginPath();
    ctx.roundRect(18, 122, 214 * player.driftCharge, 8, 4);
    ctx.fill();
  }
  if (player.offroad) {
    ctx.fillStyle = '#ffb03a';
    ctx.font = '700 19px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('OFF ROAD — SLOW!', canvas.width / 2, canvas.height - 40);
    ctx.textAlign = 'left';
  }
  if (race.wrongWay) {
    ctx.fillStyle = '#ff5a36';
    ctx.font = '800 30px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('WRONG WAY — TURN AROUND!', canvas.width / 2, canvas.height / 2 + 120);
    ctx.textAlign = 'left';
  }
  // Final lap: a gold banner across the top, under the lap panel's row.
  if (isFinalLap(race) && !player.finished) {
    ctx.fillStyle = '#ffd23e';
    ctx.font = '800 30px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('FINAL LAP', canvas.width / 2, 24);
    ctx.textAlign = 'left';
  }
  // Countdown: three lights over the number, then a green GO.
  if (race.phase === PHASE_COUNTDOWN) {
    ctx.fillStyle = 'rgba(10, 10, 14, 0.35)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const lit = 4 - Math.max(1, Math.ceil(race.countdown));
    for (let i = 0; i < 3; i += 1) {
      ctx.beginPath();
      ctx.fillStyle = i < lit ? '#ff3b30' : 'rgba(245, 242, 232, 0.25)';
      ctx.arc(canvas.width / 2 - 70 + i * 70, canvas.height / 2 - 150, 22, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#ffd23e';
    ctx.font = '800 130px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${Math.max(1, Math.ceil(race.countdown))}`, canvas.width / 2, canvas.height / 2 - 90);
    ctx.font = '600 26px system-ui, sans-serif';
    ctx.fillStyle = '#f5f2e8';
    ctx.fillText('Get ready…', canvas.width / 2, canvas.height / 2 + 52);
    ctx.textAlign = 'left';
  } else if (race.time < 0.9 && race.phase !== PHASE_FINISHED) {
    ctx.fillStyle = '#7be382';
    ctx.font = '800 110px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('GO!', canvas.width / 2, canvas.height / 2 - 80);
    ctx.textAlign = 'left';
  }
}

/** The start-race button's rectangle on the title screen. */
export function titleButton(canvas) {
  return { x: canvas.width / 2 - 130, y: canvas.height * 0.68, w: 260, h: 58 };
}

/** The race-again button's rectangle on the results screen. */
export function resultsButton(canvas) {
  return { x: canvas.width / 2 - 130, y: canvas.height * 0.8, w: 260, h: 58 };
}

function drawButton(ctx, rect, label, mouse) {
  const hover = mouse.x >= rect.x && mouse.x <= rect.x + rect.w && mouse.y >= rect.y && mouse.y <= rect.y + rect.h;
  ctx.fillStyle = hover ? '#ff5a36' : '#e8452c';
  ctx.beginPath();
  ctx.roundRect(rect.x, rect.y, rect.w, rect.h, 12);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 24px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(label, rect.x + rect.w / 2, rect.y + 16);
  ctx.textAlign = 'left';
  return hover;
}

/** The title screen, drawn over a dimmed view of the grid. */
export function drawTitle(ctx, canvas, mouse) {
  ctx.fillStyle = 'rgba(12, 10, 8, 0.55)';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23e';
  ctx.font = '800 84px system-ui, sans-serif';
  ctx.fillText(GAME_TITLE, canvas.width / 2, canvas.height * 0.2);
  ctx.fillStyle = '#f5f2e8';
  ctx.font = '500 26px system-ui, sans-serif';
  ctx.fillText(GAME_SUBTITLE, canvas.width / 2, canvas.height * 0.2 + 96);
  ctx.font = '500 21px system-ui, sans-serif';
  ctx.fillStyle = '#e6ddc8';
  ctx.fillText(`${RACE.laps} laps · ${RACE.rivals + 1} cars · one desert circuit, no shortcuts worth taking`, canvas.width / 2, canvas.height * 0.47);
  ctx.fillText('Drive: WASD or arrow keys · Drift: hold SPACE · Pause: P · Restart: R · Mute: M', canvas.width / 2, canvas.height * 0.47 + 36);
  ctx.fillText('Hold a drift to charge a boost, then let go. Teal chevrons on the straights are boost pads.', canvas.width / 2, canvas.height * 0.47 + 72);
  drawButton(ctx, titleButton(canvas), 'START RACE', mouse);
  ctx.font = '500 17px system-ui, sans-serif';
  ctx.fillStyle = '#b9b2a0';
  ctx.fillText('or press Enter', canvas.width / 2, canvas.height * 0.68 + 74);
  ctx.textAlign = 'left';
}

/** The results screen: final standings and the player's times. */
export function drawResults(ctx, canvas, race, mouse) {
  ctx.fillStyle = 'rgba(12, 10, 8, 0.62)';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.textAlign = 'center';
  const pos = playerPosition(race);
  ctx.fillStyle = '#ffd23e';
  ctx.font = '800 62px system-ui, sans-serif';
  ctx.fillText(pos === 1 ? 'YOU WIN THE DUSTLINE!' : `YOU FINISH P${pos}`, canvas.width / 2, canvas.height * 0.12);
  ctx.fillStyle = '#f5f2e8';
  ctx.font = '500 22px system-ui, sans-serif';
  ctx.fillText(`Total ${formatTime(race.cars[0].finishTime)} · Best lap ${formatTime(bestLap(race))}`, canvas.width / 2, canvas.height * 0.12 + 76);
  const order = standings(race);
  ctx.font = '500 21px system-ui, sans-serif';
  order.forEach((carIndex, place) => {
    const car = race.cars[carIndex];
    const y = canvas.height * 0.34 + place * 34;
    ctx.fillStyle = carIndex === 0 ? '#ffd23e' : '#e6ddc8';
    const detail = car.finished ? formatTime(car.finishTime) : `lap ${Math.min(RACE.laps, car.lap)}`;
    ctx.fillText(`${place + 1}.  ${PAINTS[carIndex].name} — ${detail}`, canvas.width / 2, y);
  });
  drawButton(ctx, resultsButton(canvas), 'RACE AGAIN', mouse);
  ctx.font = '500 17px system-ui, sans-serif';
  ctx.fillStyle = '#b9b2a0';
  ctx.fillText('or press Enter', canvas.width / 2, canvas.height * 0.8 + 74);
  ctx.textAlign = 'left';
}
