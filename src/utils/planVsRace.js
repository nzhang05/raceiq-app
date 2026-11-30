import { parseClockToMinutes } from "./time.js";
import { heatPenalty } from "./weather.js";

/*
  Plan vs race: where the time was gained or lost (issue #23,
  docs/design-plan-vs-race.md). Pure.

  Lines a saved plan and the race it was linked to (#24) up by distance, on
  the race's own splits, and splits the difference between planned and actual
  elapsed time into:

  - stopping: actual stopped time against the stops planned at stations;
  - moving time by terrain, using the plan's grade for each stretch;
  - the same total by section of course: aid-station legs when the plan has
    stations, thirds otherwise (matching the fade analysis).

  Invariant (tested): terrain buckets + stopping = sections = total gap.
  Without stop data on the race, `stops` is null and terrain alone adds up.

  Times are minutes. "diff" is actual − planned: negative is faster than the
  plan. Distances are race km unless named plan km; when the plan's course and
  the watch disagree on length, positions are compared as a share of the
  course and `distance.scaled` says so.
*/

// Terrain buckets by the plan's grade for a stretch. Sources in the doc:
// ±3% is the climb convention Strava and Garmin use; -10% is about where the
// energy cost of running downhill bottoms out (Minetti 1994; -9% in Strava's
// heart-rate model; -14 to -20% depending on speed, Lemire 2021).
export const TERRAIN = [
  { key: "climbs", test: (g) => g >= 3 },
  { key: "flat", test: (g) => g > -3 && g < 3 },
  { key: "runnableDescents", test: (g) => g <= -3 && g > -10 },
  { key: "steepDescents", test: (g) => g <= -10 },
];
const terrainOf = (g) => TERRAIN.find((b) => b.test(g)).key;

// A planned stop and an actual stop this close (race km) are the same aid station.
const STOP_MATCH_KM = 1;
// Show the heat line only for a real difference in conditions.
const HEAT_MIN_DIFF_C = 3;

const actualStopsTotal = (rows) => rows.reduce((a, r) => a + r.stopped, 0);

// Cumulative planned moving minutes at plan distance x, and the plan's grade
// over [a, b], from its per-km pacing ({ km, suggestedPace, gradePct }, km
// being the end of each stretch).
function planModel(plan) {
  const segs = [];
  let prev = 0, cum = 0;
  for (const p of plan.pacing ?? []) {
    if (!(p.km > prev) || !Number.isFinite(p.suggestedPace)) continue;
    segs.push({ from: prev, to: p.km, pace: p.suggestedPace, grade: p.gradePct ?? 0, cumStart: cum });
    cum += (p.km - prev) * p.suggestedPace;
    prev = p.km;
  }
  const movingAt = (x) => {
    if (!segs.length || x <= 0) return 0;
    for (const s of segs) if (x <= s.to) return s.cumStart + (x - s.from) * s.pace;
    const last = segs[segs.length - 1];
    return last.cumStart + (last.to - last.from) * last.pace; // past the plan's end
  };
  const gradeOver = (a, b) => {
    let w = 0, sum = 0;
    for (const s of segs) {
      const lo = Math.max(a, s.from), hi = Math.min(b, s.to);
      if (hi > lo) { w += hi - lo; sum += (hi - lo) * s.grade; }
    }
    return w > 0 ? sum / w : 0;
  };
  return { movingAt, gradeOver, planKm: prev, plannedMoving: cum };
}

export function comparePlanToRace(plan, race) {
  const planned = plan?.targetMinutes;
  const actual = parseClockToMinutes(race?.finishTime);
  const splits = (race?.splits ?? []).filter((s) => s.km > 0 && Number.isFinite(s.pace));
  if (!planned || !actual || splits.length < 2 || !(plan?.pacing?.length)) return null;

  const model = planModel(plan);
  const raceKm = splits[splits.length - 1].km;
  const planKm = plan.course?.distanceKm || model.planKm;
  const scale = planKm / raceKm; // race km → plan km
  const scaled = Math.abs(scale - 1) > 0.01;

  // Planned stops at stations, at race positions. When the plan couldn't fit
  // every stop (stop budget exceeded), they're scaled to what it applied.
  const statedStops = (plan.stations ?? []).reduce((a, s) => a + (s.stopMinutes || 0), 0);
  const stopScale = statedStops > 0 && Number.isFinite(plan.appliedStopMinutes) ? plan.appliedStopMinutes / statedStops : 1;
  const stations = (plan.stations ?? [])
    .filter((s) => s.km > 0 && s.km < planKm)
    .map((s) => ({ name: s.name, planKm: s.km, km: s.km / scale, stop: (s.stopMinutes || 0) * stopScale }))
    .sort((a, b) => a.km - b.km);

  // Actual time per split: moving (pace × distance) and stopped. Rounding, and
  // races typed by hand, leave a small residual against the official finish
  // time; it's spread over moving time so every total matches the finish.
  let prevKm = 0;
  const rows = splits.map((s) => {
    const len = s.km - prevKm;
    const row = { from: prevKm, to: s.km, moving: s.pace * len, stopped: (s.stopSec ?? 0) / 60 };
    prevKm = s.km;
    return row;
  });
  const sumMoving = rows.reduce((a, r) => a + r.moving, 0);
  const residual = actual - sumMoving - rows.reduce((a, r) => a + r.stopped, 0);
  for (const r of rows) r.moving += sumMoving > 0 ? (residual * r.moving) / sumMoving : 0;

  // Planned moving time per split, and its terrain.
  for (const r of rows) {
    r.plannedMoving = model.movingAt(r.to * scale) - model.movingAt(r.from * scale);
    r.terrain = terrainOf(model.gradeOver(r.from * scale, r.to * scale));
  }
  // Planned moving time is rescaled so planned moving + planned stops = target
  // (the plan's own pacing does this; rounding can leave a sliver).
  const plannedStops = stations.reduce((a, s) => a + s.stop, 0);
  const pm = rows.reduce((a, r) => a + r.plannedMoving, 0);
  if (pm > 0) for (const r of rows) r.plannedMoving *= (planned - plannedStops) / pm;

  // A race typed by hand, or from a file without timestamps, has no stop data:
  // any stopping is already inside its pace. Claiming "15 min gained on stops"
  // there would be false, so the planned stops join the planned time of the
  // split each station is in, and are compared with that stretch's terrain.
  const hasStopData = Array.isArray(race.stops) || Number.isFinite(race.stoppedSec) || splits.some((s) => Number.isFinite(s.stopSec));
  if (!hasStopData) {
    for (const st of stations) {
      const r = rows.find((row) => st.km > row.from && st.km <= row.to);
      if (r) r.plannedMoving += st.stop;
    }
    for (const st of stations) st.stop = 0;
  }

  // ---- Terrain ----
  const terrain = TERRAIN.map(({ key }) => {
    const rs = rows.filter((r) => r.terrain === key);
    return {
      key,
      km: Math.round(rs.reduce((a, r) => a + (r.to - r.from), 0) * 10) / 10,
      planned: rs.reduce((a, r) => a + r.plannedMoving, 0),
      actual: rs.reduce((a, r) => a + r.moving, 0),
    };
  }).map((b) => ({ ...b, diff: b.actual - b.planned }));
  const actualStops = rows.reduce((a, r) => a + r.stopped, 0);
  const stops = hasStopData ? { planned: plannedStops, actual: actualStops, diff: actualStops - plannedStops } : null;

  // ---- Cumulative gap along the course (for the chart) ----
  let cumA = 0, cumP = 0;
  const gap = rows.map((r) => {
    cumA += r.moving + r.stopped;
    cumP += r.plannedMoving + stations.filter((s) => s.km > r.from && s.km <= r.to).reduce((a, s) => a + s.stop, 0);
    return { km: r.to, minutes: cumA - cumP };
  });

  // ---- Sections: aid-station legs, else thirds ----
  const bounds = stations.length
    ? [0, ...stations.map((s) => s.km), raceKm]
    : [0, raceKm / 3, (2 * raceKm) / 3, raceKm];
  // Moving minutes up to race km x, actual and planned (linear within a split).
  const cumulative = (key) => (x) => {
    let t = 0;
    for (const r of rows) {
      if (x >= r.to) t += r[key];
      else { if (x > r.from) t += r[key] * ((x - r.from) / (r.to - r.from)); break; }
    }
    return t;
  };
  const actualMovingAt = cumulative("moving");
  const plannedMovingAt = cumulative("plannedMoving");
  // Actual stops go to the leg of the station they happened at (within 1 km),
  // otherwise to the leg they fall in. Marked stops (30 s+) carry a position;
  // shorter stopped time stays with its split.
  const marked = (race.stops ?? []).filter((m) => m.km <= raceKm).map((m) => ({ km: m.km, min: m.sec / 60 }));
  // What's left after the marked stops (short pauses, and rounding) is spread
  // over the splits it came from, so section stops add up to the race's
  // stopped time exactly, even when a marked stop straddles a split boundary.
  const markedTotal = marked.reduce((a, m) => a + m.min, 0);
  const leftover = actualStopsTotal(rows) - markedTotal;
  const weights = rows.map((r) => Math.max(0, r.stopped - marked.filter((m) => m.km > r.from && m.km <= r.to).reduce((a, m) => a + m.min, 0)));
  const wSum = weights.reduce((a, b) => a + b, 0) || rows.reduce((a, r) => a + r.stopped, 0);
  const minorPerRow = rows.map((r, i) => (wSum > 0 ? (leftover * (weights.some((w) => w > 0) ? weights[i] : r.stopped)) / wSum : 0));
  const sectionOf = (km) => {
    const near = stations.findIndex((s) => Math.abs(s.km - km) <= STOP_MATCH_KM);
    const at = near >= 0 ? stations[near].km : km;
    for (let i = 1; i < bounds.length; i++) if (at <= bounds[i] + 1e-9) return i - 1;
    return bounds.length - 2;
  };
  const sections = bounds.slice(1).map((to, i) => {
    const from = bounds[i];
    const station = stations.length ? stations[i] : null; // the leg ends at this station (none for the last)
    return {
      fromKm: Math.round(from * 10) / 10,
      toKm: Math.round(to * 10) / 10,
      from: stations.length ? (i === 0 ? null : stations[i - 1].name) : null,
      to: station ? station.name : null,
      third: stations.length ? null : i + 1,
      planned: plannedMovingAt(to) - plannedMovingAt(from) + (station ? station.stop : 0),
      actual: actualMovingAt(to) - actualMovingAt(from),
    };
  });
  for (const m of marked) sections[sectionOf(m.km)].actual += m.min;
  rows.forEach((r, i) => { if (minorPerRow[i]) sections[sectionOf((r.from + r.to) / 2)].actual += minorPerRow[i]; });
  for (const s of sections) s.diff = s.actual - s.planned;

  // ---- Heat: context, never a bucket ----
  const plannedC = plan.weather?.tempC;
  const actualC = race.tempC;
  let heat = null;
  if (Number.isFinite(plannedC) && Number.isFinite(actualC) && Math.abs(actualC - plannedC) >= HEAT_MIN_DIFF_C) {
    const minutes = (planned * (heatPenalty(actualC) - heatPenalty(plannedC))) / (1 + heatPenalty(plannedC));
    if (Math.abs(minutes) >= 0.5) heat = { plannedC, actualC, minutes };
  }

  // The causes, biggest first. Buckets under 15 s either way aren't worth a line.
  const causes = [
    ...terrain.filter((b) => b.km > 0).map((b) => ({ key: b.key, minutes: b.diff, km: b.km })),
    ...(stops ? [{ key: "stops", minutes: stops.diff, planned: stops.planned, actual: stops.actual }] : []),
  ]
    .filter((c) => Math.abs(c.minutes) >= 0.25)
    .sort((a, b) => Math.abs(b.minutes) - Math.abs(a.minutes));

  return {
    planned, actual, diff: actual - planned,
    distance: { planKm, raceKm, scaled },
    terrain, stops, sections, gap, heat, causes,
    bySections: stations.length ? "legs" : "thirds",
  };
}
