import { effortKm, predictFromRace, MAX_BAND } from "../utils/racePlan.js";
import { heatPenalty } from "../utils/weather.js";
import { parseClockToMinutes } from "../utils/time.js";
import { REGISTRY } from "./registry.js";

/*
  What the engine prepares for Claude's finish-time estimate (spec, section
  6.1), and the bounds the check holds it to (section 6.3). Pure; the API and
  the tests both use it.

  For each selected same-sport race: its numbers, its effort distance, and
  what it alone predicts for this course. For the course: its effort
  distance and the forecast's heat cost. The check window is ±10% around the
  median prediction; the range shown is at most ±7% around the estimate.
*/

export const ESTIMATE_CHECK_BAND = 0.10;
export const RANGE_MIN_BAND = 0.02;
export { MAX_BAND as RANGE_MAX_BAND };

export const ESTIMATE_EVIDENCE = ["riegel1981", "vickers2016", "blythe2016", "minetti2002", "itra", "crowell2021", "mantzios2022", "ely2007"];

const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

export function prepareEstimate({ course, sport, tempC, races }) {
  const pool = (races ?? []).filter((r) => r.sport === sport && r.distanceKm > 0 && parseClockToMinutes(r.finishTime) > 0);
  const references = pool
    .map((r) => {
      const minutes = predictFromRace(course, sport, r, tempC);
      return Number.isFinite(minutes)
        ? {
            id: r.id,
            name: r.name,
            date: r.date ?? null,
            distanceKm: r.distanceKm,
            elevationM: r.elevationM ?? 0,
            finishTime: r.finishTime,
            tempC: Number.isFinite(r.tempC) ? r.tempC : null,
            effortKm: Math.round(effortKm(r, sport).km * 10) / 10,
            predictedMinutes: Math.round(minutes),
          }
        : null;
    })
    .filter(Boolean)
    .sort((a, b) => String(a.date).localeCompare(String(b.date)));

  if (!references.length) return null;
  const mid = Math.round(median(references.map((r) => r.predictedMinutes)));
  return {
    sport,
    course: {
      name: course.name ?? null,
      distanceKm: course.distanceKm,
      elevationM: course.elevationM ?? 0,
      effortKm: Math.round(effortKm(course, sport).km * 10) / 10,
      tempC: Number.isFinite(tempC) ? tempC : null,
      heatPct: Math.round(heatPenalty(tempC) * 1000) / 10,
    },
    references,
    medianMinutes: mid,
    window: [Math.round(mid * (1 - ESTIMATE_CHECK_BAND)), Math.round(mid * (1 + ESTIMATE_CHECK_BAND))],
    evidence: ESTIMATE_EVIDENCE.filter((id) => REGISTRY[id]),
  };
}
