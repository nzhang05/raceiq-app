import { effortKm, predictFromRace, MAX_BAND } from "../utils/racePlan.js";
import { heatPenalty } from "../utils/weather.js";
import { parseClockToMinutes } from "../utils/time.js";
import { REGISTRY } from "./registry.js";
import { fuelingBenchmarks, personalizeFueling, MAX_PROVEN_CARBS, FLUID_RANGE_ML, CAFFEINE_MAX_MG_PER_KG } from "../utils/fueling.js";
import { fmtClock } from "../utils/clock.js";

/*
  What the engine prepares for Claude's finish-time estimate (spec, section
  6.1), and the bounds the check holds it to (section 6.3). Pure; the API and
  the tests both use it.

  For each selected same-sport race: its numbers, its effort distance, and
  what it alone predicts for this course. For the course: its effort
  distance and the forecast's heat cost. The check window is ±15% around the
  median prediction; the range shown is at most ±7% around the estimate.

  The window was ±10% until the owner saw an AI estimate rejected that was
  closer to their real time than the engine's (1 December 2026). It's a
  guardrail against an answer that's badly off, not a judge of which
  estimate is better: the backtest (npm run eval:prediction) is that.
*/

export const ESTIMATE_CHECK_BAND = 0.15;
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

/*
  What the engine prepares for Claude's nutrition plan (spec, section 7):
  the duration band, the athlete's own logged rates race by race (with
  whether that race met its own band), the engine's fallback plan, and the
  bounds the check holds Claude to. Sodium stays with the engine until the
  sweat test (phase 2, part 4).
*/
export const NUTRITION_EVIDENCE = ["jeukendrup2014", "gssi2024", "tiller2019", "viribay2020", "miall2018", "hewbutler2015", "acsm2007", "guest2021"];

export function prepareNutrition({ targetMinutes, tempC, races, bodyMassKg = null, sweatRateMlHr = null }) {
  if (!(targetMinutes > 0)) return null;
  const band = fuelingBenchmarks(fmtClock(targetMinutes));
  const history = (races ?? [])
    .filter((r) => r?.fueling && parseClockToMinutes(r.finishTime) > 0)
    .map((r) => {
      const b = fuelingBenchmarks(r.finishTime);
      const f = r.fueling;
      return {
        id: r.id, name: r.name, date: r.date ?? null, sport: r.sport,
        minutes: Math.round(parseClockToMinutes(r.finishTime)),
        tempC: Number.isFinite(r.tempC) ? r.tempC : null,
        carbsPerHr: f.carbsPerHr ?? null, fluidsPerHr: f.fluidsPerHr ?? null, caffeineMg: f.caffeine ?? null,
        band: b.carbsLabel,
        metBand: b.needsCarbs && f.carbsPerHr != null ? f.carbsPerHr >= b.carbsLow : null,
      };
    });
  const sweat = sweatRateMlHr > 0 ? Math.round(sweatRateMlHr) : null;
  const engine = personalizeFueling({ benchmark: band, history: races ?? [], targetMinutes, tempC: tempC ?? 18, bodyMassKg, sweatRateMlHr: sweat });
  const proven = Math.max(0, ...history.filter((h) => h.metBand).map((h) => h.carbsPerHr ?? 0));
  const carbsMax = proven > band.carbsHigh ? Math.min(MAX_PROVEN_CARBS, proven) : band.carbsHigh;
  const ownFluids = history.map((h) => h.fluidsPerHr).filter((n) => n > 0);
  return {
    targetMinutes,
    tempC: Number.isFinite(tempC) ? tempC : null,
    bodyMassKg: bodyMassKg > 0 ? bodyMassKg : null,
    sweatRateMlHr: sweat,
    band,
    history,
    engine: { carbsPerHr: engine.carbsTargetNum, fluidsMlHr: engine.fluidsMlHr, fluidsSource: engine.sources.fluids, caffeineMgPerKg: engine.caffeineMgPerKg },
    bounds: {
      carbs: [band.needsCarbs ? band.carbsLow : 0, carbsMax],
      fluids: FLUID_RANGE_ML,
      // A measured sweat rate caps any fluid plan (acsm2007).
      sweatMl: sweat,
      // The athlete's own logged rate is allowed even outside the range.
      ownFluidsMl: ownFluids.length ? Math.round(ownFluids.reduce((a, b) => a + b, 0) / ownFluids.length) : null,
      caffeineMgPerKg: [0, CAFFEINE_MAX_MG_PER_KG],
    },
    evidence: NUTRITION_EVIDENCE.filter((id) => REGISTRY[id]),
  };
}
