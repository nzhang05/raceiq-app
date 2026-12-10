import { heatPenalty, simulateHistoricalWeather, isNetworkBlockedError } from "./weather.js";
import { runningCostMultiplier, cyclingCostMultiplier, hasElevationData } from "./pace.js";
import { fuelingBenchmarks, personalizeFueling } from "./fueling.js";
import { buildCarryPlan, buildPacingSections, buildRoutePoints, sanitizeAidStations, totalStopMinutes, DEFAULT_POINT_LABELS } from "./aidStations.js";
import { buildSchedule } from "./schedule.js";
import { gatherLimiterPatterns } from "./analysis.js";
import { parseClockToMinutes } from "./time.js";
import { splitIntervalKm } from "./gpx.js";
import { isCyclingSport } from "../constants.js";
import { fmtClock } from "./clock.js";

export function minutesToClock(min) {
  return fmtClock(min);
}

export async function forecastWeather(lat, lon, dateStr) {
  try {
    // sunrise/sunset ride along on the daily call we already make — they cost no
    // extra request and drive the darkness markers in the ultra schedule.
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&daily=temperature_2m_max,temperature_2m_min,windspeed_10m_max,sunrise,sunset&timezone=auto&start_date=${dateStr}&end_date=${dateStr}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error("forecast API error");
    const data = await res.json();
    const d = data.daily;
    const tempC = Math.round(((d.temperature_2m_max[0] + d.temperature_2m_min[0]) / 2) * 10) / 10;
    const wind = d.windspeed_10m_max?.[0] != null ? Math.round(d.windspeed_10m_max[0]) : null;
    // "2026-08-29T06:41" → "06:41". Null when absent, which makes the schedule
    // omit darkness rather than guess at it.
    const clockPart = (v) => (typeof v === "string" && v.includes("T") ? v.split("T")[1].slice(0, 5) : null);
    return {
      tempC,
      humidity: null,
      wind,
      sunrise: clockPart(d.sunrise?.[0]),
      sunset: clockPart(d.sunset?.[0]),
      simulated: false,
    };
  } catch (err) {
    if (isNetworkBlockedError(err)) {
      return { ...simulateHistoricalWeather(lat, lon, Date.now(), Date.now()), simulated: true };
    }
    throw err;
  }
}

// Same-sport races with a usable finish time: the reference pool for estimates.
function referencePool(sport, allRaces) {
  return allRaces.filter((r) => r.sport === sport && r.finishTime && r.distanceKm > 0 && parseClockToMinutes(r.finishTime) > 0);
}

/*
  Effort distance: how far a course "really" is once climbing and descending
  are counted (spec, section 6.1).

  With per-split elevation, each split's length is weighted by the energy
  cost of its grade, the same curve grade-adjusted pace uses (Minetti 2002,
  anchored to Strava's model: runningCostMultiplier). The first split is
  measured from the start at flat cost, since its starting elevation isn't
  known. Without elevation detail, it falls back to ITRA's km-effort: one
  extra km per 100 m of climbing. A reference race and the course are always
  measured the same way, so the ratio between them is fair: if either lacks
  per-split elevation, or their splits are spaced very differently, both use
  km-effort.
*/
export function effortKm(entity, sport, method = null) {
  const splits = entity.splits ?? [];
  const distanceKm = entity.distanceKm || 0;
  const canGrade = splits.length > 1 && hasElevationData(splits);
  if ((method ?? (canGrade ? "grade" : "kmEffort")) === "grade" && canGrade) {
    const cost = isCyclingSport(sport) ? cyclingCostMultiplier : runningCostMultiplier;
    let km = splits[0].km > 0 ? splits[0].km : 0;
    for (let i = 1; i < splits.length; i++) {
      const seg = splits[i].km - splits[i - 1].km;
      if (!(seg > 0)) continue;
      const rise = (Number(splits[i].elevM) || 0) - (Number(splits[i - 1].elevM) || 0);
      km += seg * cost((rise / (seg * 1000)) * 100);
    }
    // Splits may stop short of the official distance; count the rest as flat.
    const covered = splits[splits.length - 1].km;
    if (distanceKm > covered) km += distanceKm - covered;
    return { km, method: "grade" };
  }
  return { km: distanceKm + (entity.elevationM || 0) / 100, method: "kmEffort" };
}

// The same method for both, so their ratio is like for like. Grade cost needs
// elevation on both and similar split spacing: over a long split, ups and
// downs cancel out and climbing is undercounted, so an 8 km-split race can't
// be compared by grade with a 1 km-split course.
function splitSpacing(x) {
  const s = x.splits;
  return (s[s.length - 1].km - (s[0].km > 0 ? 0 : s[0].km)) / (s[0].km > 0 ? s.length : s.length - 1);
}
function sharedMethod(a, b) {
  const g = (x) => (x.splits?.length ?? 0) > 1 && hasElevationData(x.splits);
  if (!g(a) || !g(b)) return "kmEffort";
  const ratio = splitSpacing(a) / splitSpacing(b);
  return ratio <= 1.5 && ratio >= 1 / 1.5 ? "grade" : "kmEffort";
}

/*
  What one reference race says this course would take (spec, section 6.1).
  Its time is first brought back to ideal conditions (removing the heat
  penalty of its own temperature), then scaled by effort distance with
  Riegel's exponent (1.06 for runs; linear for rides), then the forecast's
  heat penalty is applied. Riegel is calibrated up to the half marathon and
  runs fast beyond it (Vickers 2016); the phase 2 backtest will measure how
  far off this is for each athlete.
*/
export function predictFromRace(gpxData, sport, ref, plannedTempC = null) {
  const refMin = parseClockToMinutes(ref.finishTime);
  const method = sharedMethod(ref, gpxData);
  const refEffort = effortKm(ref, sport, method).km;
  const courseEffort = effortKm(gpxData, sport, method).km;
  if (!(refMin > 0) || !(refEffort > 0) || !(courseEffort > 0)) return null;
  const ideal = refMin / (1 + heatPenalty(ref.tempC));
  const exponent = isCyclingSport(sport) ? 1 : 1.06;
  const scaled = ideal * Math.pow(courseEffort / refEffort, exponent);
  return scaled * (1 + (plannedTempC != null ? heatPenalty(plannedTempC) : 0));
}

function median(xs) {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/*
  The engine's estimate: the median of what every selected same-sport race
  predicts (spec, section 6). The median, rather than the best race, so one
  great or terrible day doesn't decide it. With no same-sport race, a generic
  pace over the effort distance. Returns each race's prediction too, for the
  note in the form and, in phase 2, for Claude and the check.
*/
export function estimateTargetTime(gpxData, sport, plannedWeather, allRaces) {
  const tempC = plannedWeather?.tempC ?? null;
  const predictions = referencePool(sport, allRaces)
    .map((race) => ({ race, minutes: predictFromRace(gpxData, sport, race, tempC) }))
    .filter((p) => Number.isFinite(p.minutes));
  let minutes;
  if (predictions.length) {
    minutes = Math.round(median(predictions.map((p) => p.minutes)));
  } else {
    const genericPace = isCyclingSport(sport) ? 60 / 25 : 5.0;
    minutes = Math.round(genericPace * effortKm(gpxData, sport).km * (1 + (tempC != null ? heatPenalty(tempC) : 0)));
  }
  return { minutes, clock: minutesToClock(minutes), predictions, method: predictions.length ? "median" : "generic" };
}

/*
  The goal range (issue #22, docs/design-goal-range.md): a conservative and an
  aggressive goal either side of the target.

  With three or more same-sport races, each race predicts this course on its
  own, and the spread of those predictions is the uncertainty: aggressive sits
  where the fastest quarter of them sits (25th percentile), conservative where
  the slowest quarter does (75th), each as a ratio to the median prediction.
  Those ratios are applied to the target, so the range follows the time the
  athlete actually plans for (typed, AI or engine) rather than a second
  estimate. With fewer races there is no spread to read, and a stated default
  band is used instead: ±4% on the road, ±7% on trail and gravel.

  The band is at least ±2%, so it never collapses or inverts:
  aggressive < target < conservative, whole minutes.
*/
export const RANGE_MIN_RACES = 3;
const DEFAULT_BAND = { road: 0.04, offRoad: 0.07 };
const MIN_BAND = 0.02;
// The widest range an athlete is shown (owner's decision; spec, section 6.3).
export const MAX_BAND = 0.07;

export const isOffRoad = (sport) => sport === "Trail Running" || sport === "Gravel Cycling";

// Default on for 21 km and longer, and off road at any distance.
export const rangeOnByDefault = (sport, distanceKm) => isOffRoad(sport) || (distanceKm ?? 0) >= 21;

function quantile(sorted, q) {
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos), hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

export function estimateGoalRange(gpxData, sport, targetMinutes, allRaces) {
  if (!gpxData?.distanceKm || !(targetMinutes > 0)) return null;
  const pool = referencePool(sport, allRaces);
  // Heat scales every prediction by the same factor, so it drops out of the ratios.
  const preds = pool.map((r) => predictFromRace(gpxData, sport, r)).filter(Number.isFinite).sort((a, b) => a - b);
  let fast, slow, source;
  if (preds.length >= RANGE_MIN_RACES) {
    const mid = quantile(preds, 0.5);
    fast = quantile(preds, 0.25) / mid;
    slow = quantile(preds, 0.75) / mid;
    source = "races";
  } else {
    const band = isOffRoad(sport) ? DEFAULT_BAND.offRoad : DEFAULT_BAND.road;
    fast = 1 - band;
    slow = 1 + band;
    source = "default";
  }
  fast = Math.max(1 - MAX_BAND, Math.min(fast, 1 - MIN_BAND));
  slow = Math.min(1 + MAX_BAND, Math.max(slow, 1 + MIN_BAND));
  return {
    aggressiveMinutes: Math.round(targetMinutes * fast),
    conservativeMinutes: Math.round(targetMinutes * slow),
    source,
    raceCount: preds.length,
  };
}

// The pieces of a plan that change with the target: what a range end keeps.
const VARIANT_FIELDS = ["targetMinutes", "targetClock", "stopMinutes", "appliedStopMinutes", "movingMinutes", "movingClock", "stopBudgetExceeded", "pacing", "pacingSections", "nutrition", "carryPlan", "schedule"];

/*
  `options` carries everything past the core five: aid stations, carry capacity,
  manual fuelling overrides, the rendered point labels, and the ultra additions
  (`startTimeOfDay` for wall-clock ETAs).

  Time model — see docs/design-ultra-planning.md §4. `targetMinutes` is the
  athlete's total *elapsed* finish time, which is what they type in and what
  every reference race records. Time planned at aid stations is subtracted from
  it before pacing is solved, so the plan doesn't quietly assume you teleport
  through every checkpoint. With no stop times set the subtraction is zero and
  the output is identical to a pre-ultra plan.
*/
export function buildRacePlan(gpxData, sport, weather, targetMinutes, allRaces, options = {}) {
  const {
    aidStations = [],
    carryCapacityMl = null,
    manualFueling = {},
    pointLabels = DEFAULT_POINT_LABELS,
    startTimeOfDay = null,
    // Optional, from the profile: turns caffeine's mg/kg into a total.
    bodyMassKg = null,
    // A checked AI nutrition plan (handleNutrition), or null.
    aiNutrition = null,
    // Optional, from a weigh-in: the plan never drinks more than this.
    sweatRateMlHr = null,
    // { aggressiveMinutes, conservativeMinutes, source, raceCount } from
    // estimateGoalRange (or the athlete's own times): each end gets a full plan.
    range = null,
  } = options;

  const isCycling = isCyclingSport(sport);
  const costFn = isCycling ? cyclingCostMultiplier : runningCostMultiplier;

  const stopMinutes = totalStopMinutes(aidStations, gpxData.distanceKm, pointLabels);
  // Guard: a stop budget over half the target time would produce an absurd
  // moving pace. Clamp and tell the athlete rather than emitting nonsense.
  const stopBudgetExceeded = stopMinutes > targetMinutes * 0.5;
  const appliedStopMinutes = stopBudgetExceeded ? targetMinutes * 0.5 : stopMinutes;
  const movingMinutes = targetMinutes - appliedStopMinutes;

  // Pacing splits
  const splits = gpxData.splits ?? [];
  const pacing = [];

  if (splits.length > 1) {
    // Solve from km 0. A GPX's first split usually ends at km 1, and solving
    // from there left the first stretch out: the paces summed to the moving
    // time over km 1 to the finish, while the carry plan, the schedule and the
    // pacing sections all measure from km 0, so every one of them ran long
    // (3:30 for a 3:22 plan on a 29 km course). The stretch to the first
    // split has no elevation at km 0, so it's paced as flat.
    const from = splits[0].km > 0 ? [{ km: 0, elevM: splits[0].elevM ?? null }, ...splits] : splits;
    let totalWeightedCost = 0;
    const segCosts = [];
    for (let i = 1; i < from.length; i++) {
      const prev = from[i - 1];
      const curr = from[i];
      const segKm = curr.km - prev.km;
      const elevDiff = (curr.elevM ?? 0) - (prev.elevM ?? 0);
      const distM = segKm * 1000;
      const gradePct = distM > 0 ? (elevDiff / distM) * 100 : 0;
      const cost = costFn(gradePct);
      segCosts.push({ curr, segKm, gradePct, cost });
      totalWeightedCost += segKm * cost;
    }

    const baseMinPerKm = totalWeightedCost > 0 ? movingMinutes / totalWeightedCost : movingMinutes / gpxData.distanceKm;

    for (const { curr, gradePct, cost } of segCosts) {
      const suggestedPace = baseMinPerKm * cost;
      let label = "FLAT";
      if (gradePct > 4) label = "CLIMB";
      else if (gradePct < -4) label = "DESCENT";
      pacing.push({ km: curr.km, elevM: curr.elevM, gradePct: Math.round(gradePct * 10) / 10, suggestedPace, label });
    }
  } else {
    const pacePerKm = movingMinutes / gpxData.distanceKm;
    const interval = splitIntervalKm(sport);
    for (let km = interval; km <= gpxData.distanceKm + 0.01; km += interval) {
      pacing.push({ km: Math.min(Math.round(km * 10) / 10, gpxData.distanceKm), elevM: null, gradePct: 0, suggestedPace: pacePerKm, label: "FLAT" });
    }
  }

  // Nutrition — personalised from the athlete's actual fueling in the reference races
  // and any manual known-good rates, falling back to the research benchmark. See
  // personalizeFueling for the per-metric precedence.
  const benchmark = fuelingBenchmarks(minutesToClock(targetMinutes));
  const tempC = weather?.tempC ?? 18;
  const heatExtra = Math.max(0, tempC - 15);
  const nutrition = personalizeFueling({
    benchmark,
    history: allRaces,
    targetMinutes,
    tempC,
    manual: manualFueling,
    bodyMassKg,
    ai: aiNutrition,
    sweatRateMlHr,
  });

  // Aid-station carry plan — how much to carry between refill points (null when
  // no stations were provided).
  const carryPlan = buildCarryPlan(pacing, nutrition, aidStations, gpxData.distanceKm, movingMinutes, carryCapacityMl, pointLabels);

  // Section-delimited pacing (one row per leg between aid stations); null when no
  // stations were set, so the view falls back to the per-km pacing table.
  const pacingSections = buildPacingSections(pacing, aidStations, gpxData.distanceKm, pointLabels);

  // Wall-clock schedule. Needs a start time-of-day to anchor to; without one
  // every clock-dependent piece of UI stays hidden. The leg moving-times come
  // from whichever section view exists so the two can't drift apart.
  const routePoints = buildRoutePoints(aidStations, gpxData.distanceKm, pointLabels);
  const legMinutes = (pacingSections ?? carryPlan?.legs)?.map((l) => l.minutes) ?? [movingMinutes];
  const schedule = buildSchedule(routePoints, legMinutes, {
    startTimeOfDay,
    targetMinutes,
    sunrise: weather?.sunrise ?? null,
    sunset: weather?.sunset ?? null,
  });

  // Recommendations
  const { hotLimiters = [], underFueled = [] } = gatherLimiterPatterns(allRaces);
  const recs = [];
  if (hotLimiters.length > 0) recs.push({ key: "rec.heatStart" });
  if (underFueled.length > 0) recs.push({ key: "rec.fuelEarly" });
  if (tempC > 24) {
    recs.push({
      key: "rec.preCool",
      values: { extraMl: Math.round(heatExtra * 30), tempC, penaltyPct: Math.round(heatPenalty(tempC) * 100) },
    });
  }
  if ((gpxData.elevationM || 0) > 500) {
    recs.push({
      key: "rec.climbByEffort",
      values: { elevationM: gpxData.elevationM },
    });
  }
  recs.push({ key: "rec.evenStart" });

  const sameSportRaces = allRaces.filter((r) => r.sport === sport && r.finishTime);
  const referenceRace = sameSportRaces.sort((a, b) => b.percentile - a.percentile)[0] ?? null;
  // Every race the estimate drew on (the median of their predictions), for the
  // "Based on" card and the coach.
  const referenceRaces = referencePool(sport, allRaces).map(({ id, name, finishTime, distanceKm, elevationM, date }) => ({ id, name, finishTime, distanceKm, elevationM, date }));

  // Each end of the goal range is the same plan solved for a different target.
  // Only what changes with the target is kept, so the course isn't stored three times.
  let goalRange = null;
  if (range && range.aggressiveMinutes > 0 && range.conservativeMinutes > 0) {
    const variant = (mins) => {
      const p = buildRacePlan(gpxData, sport, weather, mins, allRaces, { ...options, range: null });
      return Object.fromEntries(VARIANT_FIELDS.map((k) => [k, p[k]]));
    };
    goalRange = {
      source: range.source ?? "custom",
      raceCount: range.raceCount ?? null,
      aggressive: variant(range.aggressiveMinutes),
      conservative: variant(range.conservativeMinutes),
    };
  }

  return {
    // `path` and `splits` ride along so the plan view can draw the course map
    // and elevation profile without re-reading the original GPX (which the
    // athlete no longer has open by this point).
    course: {
      name: gpxData.name,
      distanceKm: gpxData.distanceKm,
      elevationM: gpxData.elevationM,
      path: gpxData.path ?? [],
      // Smoothed elevation every 50 m, for scrubbing (courseGrade.js). Absent
      // on plans built before it was kept.
      elevations: gpxData.elevations ?? [],
      splits: splits,
      stations: sanitizeAidStations(aidStations, gpxData.distanceKm, pointLabels),
    },
    targetMinutes,
    targetClock: minutesToClock(targetMinutes),
    // The elapsed/moving split. `stopMinutes` is what the athlete planned;
    // `appliedStopMinutes` is what the pace solver could honour.
    stopMinutes,
    appliedStopMinutes,
    movingMinutes,
    movingClock: minutesToClock(movingMinutes),
    stopBudgetExceeded,
    startTimeOfDay,
    schedule,
    // The cleaned station list, so the view and the crew sheet read the same
    // stations the planning modules did rather than re-sanitizing raw input.
    stations: sanitizeAidStations(aidStations, gpxData.distanceKm, pointLabels),
    pacing,
    pacingSections,
    nutrition,
    carryPlan,
    recommendations: recs,
    referenceRace,
    referenceRaces,
    weather,
    range: goalRange,
  };
}
