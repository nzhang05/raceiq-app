import { buildRacePlan } from "./racePlan.js";

/*
  The plan page's "what if I finish in…" slider (docs/design-interactive-plan.md).

  A what-if re-solves the plan with buildRacePlan for another target, from the
  inputs the plan was built with. New plans store those inputs (`plan.inputs`,
  from planInputs below); plans saved before them have none, and the slider
  isn't offered for them.

  A checked AI nutrition plan isn't stored as an input: it was checked against
  the saved target's duration band, and another finish time can fall in a
  different one. So a what-if's nutrition is RaceIQ's (history, research
  bands, the athlete's own overrides).
*/

// What a plan keeps so it can be re-solved for another target. `options` is
// buildRacePlan's, without the AI nutrition and the range (solved separately).
export function planInputs({ sport, weather, races, options }) {
  const { aiNutrition: _ai, range: _range, ...rest } = options ?? {};
  return {
    version: 1,
    sport,
    weather: weather ?? null,
    referenceRaceIds: (races ?? []).map((r) => r.id),
    options: rest,
  };
}

export const canWhatIf = (plan) => plan?.inputs?.version === 1 && plan.course?.distanceKm > 0 && plan.targetMinutes > 0;

// The slider's range: 20% either side of the plan's target, in whole minutes;
// 5-minute steps past 6 hours, where single minutes are noise.
export const WHAT_IF_SPAN = 0.2;
export function whatIfBounds(targetMinutes) {
  const step = targetMinutes > 360 ? 5 : 1;
  const snap = (m) => Math.round(m / step) * step;
  return { min: Math.max(step, snap(targetMinutes * (1 - WHAT_IF_SPAN))), max: snap(targetMinutes * (1 + WHAT_IF_SPAN)), step };
}

// The races the plan was built from, as they are now (a race deleted since
// drops out; with none left, every race, as the form does).
function racesFor(plan, allRaces) {
  const ids = new Set(plan.inputs.referenceRaceIds ?? []);
  const picked = (allRaces ?? []).filter((r) => ids.has(r.id));
  return picked.length ? picked : allRaces ?? [];
}

const courseAsGpx = (course) => ({
  name: course.name, distanceKm: course.distanceKm, elevationM: course.elevationM, path: course.path ?? [], elevations: course.elevations ?? [], splits: course.splits ?? [],
});

// The goal range moved to a new target, keeping each end's ratio to the
// target (the form's rule when the athlete changes the target).
function scaledRange(plan, minutes) {
  const r = plan.range;
  if (!r?.aggressive?.targetMinutes || !r?.conservative?.targetMinutes) return null;
  return {
    aggressiveMinutes: Math.round(minutes * (r.aggressive.targetMinutes / plan.targetMinutes)),
    conservativeMinutes: Math.round(minutes * (r.conservative.targetMinutes / plan.targetMinutes)),
    source: r.source ?? "custom",
    raceCount: r.raceCount ?? null,
  };
}

// The plan re-solved for `minutes`, for showing while the slider moves. No
// goal range: the slider stands in for it.
export function solveWhatIf(plan, minutes, allRaces) {
  const { sport, weather, options } = plan.inputs;
  const solved = buildRacePlan(courseAsGpx(plan.course), sport, weather, minutes, racesFor(plan, allRaces), { ...options, range: null });
  return { ...plan, ...solved, range: null };
}

// The plan to save when the athlete keeps a what-if target: re-solved with its
// goal range, keeping the plan's identity, kit and inputs.
export function keepWhatIf(plan, minutes, allRaces) {
  const { sport, weather, options } = plan.inputs;
  const solved = buildRacePlan(courseAsGpx(plan.course), sport, weather, minutes, racesFor(plan, allRaces), { ...options, range: scaledRange(plan, minutes) });
  const { id, groupId, version, raceId, createdAt, raceDate, kit, inputs } = plan;
  return { ...solved, id, groupId, version, raceId, createdAt, raceDate, sport: plan.sport ?? sport, kit, inputs };
}
