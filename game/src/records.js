// Session records for Dustline Circuit: the little book of honour kept
// across the races of one sitting. It remembers who won each grand prix and
// the quickest lap every driver managed, and paints that table over the
// results screen once at least one race is in the books. Nothing here is
// written to disk — close the tab and the book starts blank again, which is
// also why a staged screenshot frame, taken on a fresh page with no races
// behind it, never shows the panel at all.

import { PAINTS } from './config.js';

const DRIVERS = 6;

/** A blank book: no races, no wins, no laps yet. */
export function makeRecords() {
  const book = { races: 0, wins: [], quickest: [], lastWinner: -1 };
  for (let i = 0; i < DRIVERS; i += 1) {
    book.wins.push(0);
    book.quickest.push(Infinity);
  }
  return book;
}

/** True once at least one grand prix has been written into the book. */
export function hasRecords(records) {
  return Boolean(records) && records.races > 0;
}

/** Wipe the book back to blank, as if the tab had just been opened. */
export function resetRecords(records) {
  if (!records) return;
  records.races = 0;
  records.lastWinner = -1;
  for (let i = 0; i < DRIVERS; i += 1) {
    records.wins[i] = 0;
    records.quickest[i] = Infinity;
  }
}

/** Note one completed lap for a driver, keeping only their quickest. */
export function noteLap(records, carIndex, seconds) {
  if (!records || carIndex < 0 || carIndex >= DRIVERS) return;
  if (!Number.isFinite(seconds) || seconds <= 0) return;
  if (seconds < records.quickest[carIndex]) records.quickest[carIndex] = seconds;
}

/** Note a finished grand prix: the first car home takes a win. */
export function noteRaceFinished(records, race) {
  if (!records || !race || !Array.isArray(race.cars)) return;
  let winner = -1;
  let quickestFinish = Infinity;
  race.cars.forEach((car, index) => {
    if (!car.finished) return;
    if (car.finishTime < quickestFinish) {
      quickestFinish = car.finishTime;
      winner = index;
    }
  });
  if (winner < 0) return;
  records.races += 1;
  records.wins[winner] += 1;
  records.lastWinner = winner;
}

/** A lap time as m:ss.t, or a dash while a driver has no lap on record. */
export function formatLapTime(seconds) {
  if (!Number.isFinite(seconds) || seconds <= 0) return '--:--.-';
  const minutes = Math.floor(seconds / 60);
  const rest = seconds - minutes * 60;
  const padded = rest < 10 ? `0${rest.toFixed(1)}` : rest.toFixed(1);
  return `${minutes}:${padded}`;
}

/** The wins line: "You 2 · Vex 1", only drivers who have actually won. */
function winsLine(records) {
  const parts = [];
  records.wins.forEach((count, index) => {
    if (count > 0) parts.push(`${PAINTS[index].name} ${count}`);
  });
  return parts.length > 0 ? parts.join('  ·  ') : 'No wins yet';
}

/** Who leads the book: the driver with the most wins, or nobody yet. */
function bookLeader(records) {
  let leader = -1;
  let most = 0;
  records.wins.forEach((count, index) => {
    if (count > most) {
      most = count;
      leader = index;
    }
  });
  if (leader < 0) return 'No leader yet';
  return `${PAINTS[leader].name} leads the book with ${most} win${most === 1 ? '' : 's'}`;
}

/** A plain summary of the book, handy for logging and for tests. */
export function recordsSummary(records) {
  const laps = {};
  records.quickest.forEach((time, index) => {
    if (Number.isFinite(time)) laps[PAINTS[index].name] = formatLapTime(time);
  });
  const summary = {
    races: records.races,
    wins: records.wins.slice(),
    quickestLaps: laps,
    lastWinner: records.lastWinner < 0 ? null : PAINTS[records.lastWinner].name,
    leader: bookLeader(records),
  };
  return summary;
}

/** Paint the book over the results screen; draws nothing with no races yet. */
export function drawRecordsPanel(ctx, canvas, records) {
  if (!records || records.races === 0) return;
  const panelX = 16;
  const panelWidth = 340;
  const lapRows = records.quickest.filter((time) => Number.isFinite(time)).length;
  const panelHeight = 148 + lapRows * 24;
  const panelY = canvas.height - panelHeight - 16;
  ctx.fillStyle = 'rgba(16,18,24,0.66)';
  ctx.fillRect(panelX, panelY, panelWidth, panelHeight);
  ctx.textAlign = 'start';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = 'rgb(255, 210, 62)';
  ctx.font = '800 19px system-ui, sans-serif';
  ctx.fillText('SESSION RECORDS', panelX + 16, panelY + 30);
  ctx.fillStyle = 'rgb(245, 242, 232)';
  ctx.font = '500 16px system-ui, sans-serif';
  ctx.fillText(`Races run: ${records.races}`, panelX + 16, panelY + 58);
  ctx.fillStyle = 'rgb(207, 212, 221)';
  ctx.fillText(`Wins: ${winsLine(records)}`, panelX + 16, panelY + 82);
  ctx.fillText(bookLeader(records), panelX + 16, panelY + 106);
  let rowY = panelY + 132;
  records.quickest.forEach((time, index) => {
    if (!Number.isFinite(time)) return;
    ctx.fillStyle = index === 0 ? 'rgb(255, 210, 62)' : 'rgb(230, 221, 200)';
    ctx.fillText(`Quickest lap — ${PAINTS[index].name}: ${formatLapTime(time)}`, panelX + 16, rowY);
    rowY += 24;
  });
}
