import { describe, it, expect } from "vitest";
import { buildRacePlan } from "../utils/racePlan.js";
import { planInputs, canWhatIf, whatIfBounds, solveWhatIf, keepWhatIf } from "../utils/whatIf.js";
import { SEED_RACES } from "../constants.js";

// A 21 km rolling trail course with 1 km splits and two aid stations.
const splits = Array.from({ length: 22 }, (_, km) => ({ km, elevM: 300 + Math.round(80 * Math.sin(km / 3)) }));
const gpx = { name: "Test trail", distanceKm: 21, elevationM: 520, path: [], splits };
const sport = "Trail Running";
const weather = { tempC: 14 };
const races = SEED_RACES;
const options = {
  aidStations: [
    { id: "a1", km: 7, name: "A1", water: true, food: true, stopMinutes: 2 },
    { id: "a2", km: 14, name: "A2", water: true, food: true, stopMinutes: 3 },
  ],
  carryCapacityMl: 1000,
  manualFueling: {},
  aiNutrition: { carbsPerHr: 70 },
};
const range = { aggressiveMinutes: 145, conservativeMinutes: 170, source: "custom" };

function saved() {
  const plan = buildRacePlan(gpx, sport, weather, 155, races, { ...options, range });
  return { ...plan, id: "p1", groupId: "p1", version: 1, raceId: "r9", createdAt: "2026-12-01T10:00:00Z", raceDate: "2027-03-01", sport, kit: { quantities: { gel: 4 }, custom: [] }, inputs: planInputs({ sport, weather, races, options: { ...options, range } }) };
}

describe("what if I finish in…", () => {
  it("stores the plan's inputs without the AI nutrition or the range", () => {
    const inputs = saved().inputs;
    expect(inputs.options).not.toHaveProperty("aiNutrition");
    expect(inputs.options).not.toHaveProperty("range");
    expect(inputs.referenceRaceIds).toEqual(races.map((r) => r.id));
  });

  it("isn't offered for a plan saved before inputs were kept", () => {
    const { inputs: _drop, ...old } = saved();
    expect(canWhatIf(old)).toBe(false);
    expect(canWhatIf(saved())).toBe(true);
  });

  it("spans 20% either side of the target, in 5-minute steps past six hours", () => {
    expect(whatIfBounds(150)).toEqual({ min: 120, max: 180, step: 1 });
    expect(whatIfBounds(600)).toEqual({ min: 480, max: 720, step: 5 });
  });

  it("re-solves the whole plan for another finish time, as the form would", () => {
    const plan = saved();
    const slower = solveWhatIf(plan, 170, races);
    const direct = buildRacePlan(gpx, sport, weather, 170, races, { ...options, aiNutrition: null, range: null });
    expect(slower.targetClock).toBe("2:50:00");
    expect(slower.pacing).toEqual(direct.pacing);
    expect(slower.schedule).toEqual(direct.schedule);
    expect(slower.carryPlan).toEqual(direct.carryPlan);
    // Stops don't stretch with pace: only moving time grows.
    expect(slower.movingMinutes - plan.movingMinutes).toBe(15);
    expect(slower.range).toBeNull();
  });

  it("keeps a new target with the plan's identity, kit and inputs, and moves the goal range with it", () => {
    const plan = saved();
    const kept = keepWhatIf(plan, 170, races);
    expect(kept).toMatchObject({ id: "p1", groupId: "p1", raceId: "r9", createdAt: plan.createdAt, raceDate: "2027-03-01", kit: plan.kit, inputs: plan.inputs, targetMinutes: 170 });
    // Same ratios to the target as before: 145/155 and 170/155.
    expect(kept.range.aggressive.targetMinutes).toBe(Math.round(170 * 145 / 155));
    expect(kept.range.conservative.targetMinutes).toBe(Math.round(170 * 170 / 155));
  });
});
