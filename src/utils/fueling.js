import { parseClockToMinutes } from "./time.js";

/*
  Carbohydrate during a race, by expected duration (registry: jeukendrup2014,
  gssi2024, tiller2019):

    under 30 min    none needed
    30–75 min       small amounts or a mouth rinse (up to 30 g/h, optional)
    1–2 h           up to 30 g/h; 20 g/h is enough for a benefit
    2–2.5 h         up to 60 g/h, a single source is fine
    2.5–6 h         up to 90 g/h, as a glucose:fructose mix
    6 h and longer  30–90 g/h: the ISSN ultra stand's practical 30–50 g/h
                    to Jeukendrup's ~90 g/h for ultra-endurance

  `carbsLow` is the floor below which a race counts as under-fuelled;
  `carbsHigh` is the published ceiling. A higher target is only ever set from
  the athlete's own proven rate (personalizeFueling).
*/
function band(needsCarbs, carbsLow, carbsHigh, rationaleKey) {
  const carbsLabel = carbsHigh === 0 ? "none" : `${carbsLow}–${carbsHigh}g/hr`;
  return { needsCarbs, carbsLow, carbsHigh, carbsLabel, rationaleKey };
}

export function fuelingBenchmarks(finishTime) {
  const d = parseClockToMinutes(finishTime);
  if (d < 30) return band(false, 0, 0, "fuelRationale.under30");
  if (d < 75) return band(false, 0, 30, "fuelRationale.under75");
  if (d < 120) return band(true, 20, 30, "fuelRationale.under120");
  if (d < 150) return band(true, 30, 60, "fuelRationale.under150");
  if (d < 360) return band(true, 60, 90, "fuelRationale.under360");
  return band(true, 30, 90, "fuelRationale.over360");
}

// The most RaceIQ will plan from an athlete's own proven rate: the highest
// intake studied in the field (registry: viribay2020), and only for someone
// who has already taken more than the published ceiling in a race.
export const MAX_PROVEN_CARBS = 120;

// Fluids (registry: tiller2019, acsm2007, hewbutler2015). The advice is to
// drink to thirst; 450–750 ml/h is the range for long races. Without the
// athlete's own rate, the plan's carry maths use the middle of that range.
export const FLUID_RANGE_ML = [450, 750];
const FLUID_PLANNING_ML = 600;

// Caffeine (registry: guest2021): 3–6 mg per kg of body mass; RaceIQ suggests
// the low end. A milligram total needs body mass, which is optional.
export const CAFFEINE_MG_PER_KG = 3;
export const CAFFEINE_MAX_MG_PER_KG = 6;

// Gentle heat slopes used to nudge sodium/fluid targets for the temperature *delta*
// between the athlete's historical races and the planned conditions. Because the base
// comes from real history rather than a formula, these only touch the marginal delta,
// so they stay far tamer than the whole-cloth generic slopes below.
const SODIUM_DELTA_PER_DEG = 40; // mg/hr per °C above the historical baseline

// Whole-cloth generic slopes — the original heuristic, kept as the no-history fallback.
const SODIUM_GENERIC_PER_DEG = 50;

function numOrNull(v) {
  const n = typeof v === "string" ? parseFloat(v) : v;
  return typeof n === "number" && !isNaN(n) ? n : null;
}

function mean(nums) {
  const v = nums.filter((n) => typeof n === "number" && !isNaN(n));
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
}

// Blend the generic duration benchmark with the athlete's actual fueling history and
// any manual "known-good" overrides they typed. Precedence per metric:
//   1. manual input (what the athlete says works for them)
//   2. their history (averaged from the reference races)
//   3. the research benchmark / heat formula (backstop)
// Carbs are special: history *informs* but the research range still bounds the target,
// since carb need scales with duration and a short race can't vouch for a long one.
// `ai` is a nutrition plan Claude produced that passed the engine's checks
// (src/evidence/checks.js): { carbsPerHr, fluidsMlPerHr, caffeineMgPerKg,
// reasons, sources }. It ranks below the athlete's own input and above their
// averaged history, and its reasons and sources travel with the plan.
export function personalizeFueling({ benchmark, history = [], targetMinutes, tempC = 18, manual = {}, bodyMassKg = null, ai = null }) {
  const withFuel = history.filter((r) => r && r.fueling);
  const sources = {};
  const notes = [];
  const heatExtra = Math.max(0, tempC - 15);
  const histTemp = mean(withFuel.map((r) => r.tempC)) ?? 15;
  const tempDelta = heatExtra - Math.max(0, histTemp - 15);

  // --- Sodium (mg/hr) ---
  let sodiumMgHr;
  const manualSodium = numOrNull(manual.sodiumPerHr);
  const histSodium = mean(withFuel.map((r) => r.fueling.sodiumPerHr).filter((n) => n > 0));
  if (manualSodium != null) {
    sodiumMgHr = Math.round(manualSodium);
    sources.sodium = "manual";
  } else if (histSodium != null) {
    sodiumMgHr = Math.max(200, Math.round(histSodium + tempDelta * SODIUM_DELTA_PER_DEG));
    sources.sodium = "history";
  } else {
    sodiumMgHr = Math.round(500 + heatExtra * SODIUM_GENERIC_PER_DEG);
    sources.sodium = "generic";
  }

  // --- Fluids (ml/hr) ---
  let fluidsMlHr;
  const manualFluids = numOrNull(manual.fluidsPerHr);
  const histFluids = mean(withFuel.map((r) => r.fueling.fluidsPerHr).filter((n) => n > 0));
  if (manualFluids != null) {
    fluidsMlHr = Math.round(manualFluids);
    sources.fluids = "manual";
  } else if (ai && ai.fluidsMlPerHr != null) {
    fluidsMlHr = ai.fluidsMlPerHr;
    sources.fluids = "ai";
  } else if (ai) {
    // Claude chose "drink to thirst": the plan shows that, and the carry maths
    // use the athlete's own rate or the middle of the range.
    fluidsMlHr = histFluids != null ? Math.round(histFluids) : FLUID_PLANNING_ML;
    sources.fluids = "generic";
  } else if (histFluids != null) {
    // What the athlete actually drank. No temperature slope: there's no
    // evidence for one, and drinking to a formula is what causes hyponatremia.
    fluidsMlHr = Math.round(histFluids);
    sources.fluids = "history";
  } else {
    fluidsMlHr = FLUID_PLANNING_ML;
    sources.fluids = "generic";
  }
  // Every plan says it: thirst first, never a quota (hewbutler2015).
  notes.push({ key: "fuelNote.drinkToThirst", values: { low: FLUID_RANGE_ML[0], high: FLUID_RANGE_ML[1] } });
  if (fluidsMlHr > FLUID_RANGE_ML[1]) {
    notes.push({ key: "fuelNote.fluidsAboveRange", values: { rate: fluidsMlHr, high: FLUID_RANGE_ML[1] } });
  }

  // --- Carbs (g/hr numeric target for carry math; label still shows the research range) ---
  let carbsTargetNum;
  const manualCarbs = numOrNull(manual.carbsPerHr);
  if (manualCarbs != null) {
    carbsTargetNum = Math.round(manualCarbs);
    sources.carbs = "manual";
    if (benchmark.needsCarbs && manualCarbs < benchmark.carbsLow) {
      notes.push({ key: "fuelNote.manualBelowRange", values: { target: carbsTargetNum, low: benchmark.carbsLow, high: benchmark.carbsHigh } });
    }
  } else if (ai && Number.isFinite(ai.carbsPerHr)) {
    carbsTargetNum = ai.carbsPerHr;
    sources.carbs = "ai";
  } else if (!benchmark.needsCarbs) {
    carbsTargetNum = Math.round((benchmark.carbsLow + benchmark.carbsHigh) / 2);
    sources.carbs = "generic";
  } else {
    // Proven tolerance: the highest carb rate the athlete sustained in a race whose own
    // duration benchmark it met — evidence they took that much without under-fueling.
    const provenRates = withFuel
      .filter((r) => {
        const b = fuelingBenchmarks(r.finishTime);
        return b.needsCarbs && r.fueling.carbsPerHr >= b.carbsLow;
      })
      .map((r) => r.fueling.carbsPerHr);
    const proven = provenRates.length ? Math.max(...provenRates) : 0;
    const typical = mean(withFuel.map((r) => r.fueling.carbsPerHr).filter((n) => n > 0));
    if (proven > 0) {
      // Within the band, the proven rate; above the published ceiling only
      // because the athlete has done it, up to the highest rate studied.
      carbsTargetNum = Math.round(Math.min(MAX_PROVEN_CARBS, Math.max(benchmark.carbsLow, proven)));
      sources.carbs = "history";
      if (proven > benchmark.carbsHigh) {
        notes.push({ key: "fuelNote.provenAboveCeiling", values: { proven: carbsTargetNum, high: benchmark.carbsHigh } });
      } else if (proven >= benchmark.carbsHigh) {
        notes.push({ key: "fuelNote.provenHigh", values: { proven: Math.round(proven), low: benchmark.carbsLow, high: benchmark.carbsHigh } });
      }
    } else if (typical != null && typical < benchmark.carbsLow) {
      carbsTargetNum = benchmark.carbsLow;
      sources.carbs = "history";
      notes.push({ key: "fuelNote.historyLow", values: { typical: Math.round(typical), low: benchmark.carbsLow, high: benchmark.carbsHigh } });
    } else {
      carbsTargetNum = Math.round((benchmark.carbsLow + benchmark.carbsHigh) / 2);
      sources.carbs = "generic";
    }
  }

  // --- Caffeine: total mg when known, and mg per kg of body mass ---
  let caffeineMg;
  let caffeineMgPerKg = null;
  const kg = numOrNull(bodyMassKg);
  const perKg = (mg) => (kg > 0 && mg != null ? Math.round((mg / kg) * 10) / 10 : null);
  const manualCaffeine = numOrNull(manual.caffeineMg);
  const histCaffeine = mean(withFuel.map((r) => r.fueling.caffeine).filter((n) => n > 0));
  if (manualCaffeine != null) {
    caffeineMg = Math.round(manualCaffeine);
    caffeineMgPerKg = perKg(caffeineMg);
    sources.caffeine = "manual";
  } else if (ai) {
    caffeineMgPerKg = ai.caffeineMgPerKg ?? null;
    caffeineMg = caffeineMgPerKg != null && kg > 0 ? Math.round(caffeineMgPerKg * kg) : null;
    sources.caffeine = "ai";
  } else if (histCaffeine != null) {
    caffeineMg = Math.round(histCaffeine);
    caffeineMgPerKg = perKg(caffeineMg);
    sources.caffeine = "history";
  } else if (targetMinutes > 60) {
    // 3 mg/kg; a total only with body mass, which is optional.
    caffeineMgPerKg = CAFFEINE_MG_PER_KG;
    caffeineMg = kg > 0 ? Math.round(CAFFEINE_MG_PER_KG * kg) : null;
    sources.caffeine = "generic";
  } else {
    caffeineMg = null;
    sources.caffeine = "generic";
  }
  if (caffeineMgPerKg != null && caffeineMgPerKg > CAFFEINE_MAX_MG_PER_KG) {
    notes.push({ key: "fuelNote.caffeineHigh", values: { mgkg: caffeineMgPerKg, max: CAFFEINE_MAX_MG_PER_KG } });
  }

  return {
    carbsPerHr: benchmark.needsCarbs ? `${benchmark.carbsLow}–${benchmark.carbsHigh}g` : benchmark.carbsHigh > 0 ? `0–${benchmark.carbsHigh}g` : "0g",
    carbsTargetNum,
    sodiumMgHr,
    fluidsMlHr,
    caffeineMg,
    caffeineMgPerKg,
    fluidsRangeMl: FLUID_RANGE_ML,
    // Claude's one-line reasons and sources per item, when its plan was used.
    aiReasons: ai?.reasons ?? null,
    aiSources: ai?.sources ?? null,
    rationaleKey: benchmark.rationaleKey,
    carbsLabel: benchmark.carbsLabel,
    sources,
    notes,
    basedOnRaces: withFuel.length,
  };
}
