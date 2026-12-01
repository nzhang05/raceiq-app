import { describe, it, expect } from "vitest";
import { fuelingBenchmarks, personalizeFueling } from "../utils/fueling.js";

describe("fuelingBenchmarks — duration bands", () => {
  it.each([
    // Jeukendrup 2014 (via GSSI 2024); Tiller 2019 for ultras.
    ["0:29:59", false, 0, 0],
    ["0:30:00", false, 0, 30],
    ["1:14:59", false, 0, 30],
    ["1:15:00", true, 20, 30],
    ["1:59:59", true, 20, 30],
    ["2:00:00", true, 30, 60],
    ["2:29:59", true, 30, 60],
    ["2:30:00", true, 60, 90],
    ["5:59:59", true, 60, 90],
    ["6:00:00", true, 30, 90],
    ["12:00:00", true, 30, 90],
  ])("%s → needsCarbs %s, %i–%i g/hr", (clock, needs, low, high) => {
    const b = fuelingBenchmarks(clock);
    expect(b).toMatchObject({ needsCarbs: needs, carbsLow: low, carbsHigh: high });
    expect(b.rationaleKey).toMatch(/^fuelRationale\./);
  });
});

describe("personalizeFueling — precedence: manual > history > research", () => {
  const benchmark = fuelingBenchmarks("3:00:00"); // 60–90 g/hr
  const history = [
    { finishTime: "3:10:00", tempC: 15, fueling: { carbsPerHr: 75, sodiumPerHr: 500, fluidsPerHr: 600, caffeine: 100 } },
    { finishTime: "3:20:00", tempC: 15, fueling: { carbsPerHr: 70, sodiumPerHr: 400, fluidsPerHr: 500, caffeine: 0 } },
  ];

  it("falls back to evidence-based defaults with no history", () => {
    const p = personalizeFueling({ benchmark, history: [], targetMinutes: 180, tempC: 25 });
    expect(p.sources).toEqual({ sodium: "generic", fluids: "generic", carbs: "generic", caffeine: "generic" });
    expect(p.sodiumMgHr).toBe(500 + 10 * 50); // still the labelled heuristic until phase 2
    expect(p.fluidsMlHr).toBe(600);           // middle of 450–750, shown as "to thirst"
    expect(p.fluidsRangeMl).toEqual([450, 750]);
    expect(p.notes.map((n) => n.key)).toContain("fuelNote.drinkToThirst");
    expect(p.carbsTargetNum).toBe(75); // middle of 60–90
    expect(p.caffeineMg).toBeNull();   // no body mass, so no total…
    expect(p.caffeineMgPerKg).toBe(3); // …but the per-kg dose
  });

  it("turns 3 mg/kg into a total only with body mass", () => {
    expect(personalizeFueling({ benchmark, history: [], targetMinutes: 180, bodyMassKg: 70 })).toMatchObject({ caffeineMg: 210, caffeineMgPerKg: 3 });
    expect(personalizeFueling({ benchmark, history: [], targetMinutes: 50 }).caffeineMgPerKg).toBeNull(); // under an hour
  });

  it("flags caffeine above 6 mg/kg and fluids above 750 ml/h", () => {
    const p = personalizeFueling({ benchmark, history: [], targetMinutes: 180, bodyMassKg: 50, manual: { caffeineMg: 400, fluidsPerHr: 900 } });
    expect(p.caffeineMgPerKg).toBe(8);
    expect(p.notes.map((n) => n.key)).toEqual(expect.arrayContaining(["fuelNote.caffeineHigh", "fuelNote.fluidsAboveRange"]));
  });

  it("uses the athlete's history, nudged only by the temperature delta", () => {
    const p = personalizeFueling({ benchmark, history, targetMinutes: 180, tempC: 15 });
    expect(p.sources.sodium).toBe("history");
    expect(p.sodiumMgHr).toBe(450);
    expect(p.fluidsMlHr).toBe(550);
    expect(p.carbsTargetNum).toBe(75); // highest proven rate that met its own band
    expect(p.basedOnRaces).toBe(2);
  });

  it("lets manual input win, and warns when manual carbs are under the band", () => {
    const p = personalizeFueling({ benchmark, history, targetMinutes: 180, manual: { carbsPerHr: "40", sodiumPerHr: 900 } });
    expect(p.sources).toMatchObject({ carbs: "manual", sodium: "manual" });
    expect(p.carbsTargetNum).toBe(40);
    expect(p.notes.map((n) => n.key)).toContain("fuelNote.manualBelowRange");
  });

  it("goes above the 90 g/h ceiling only from the athlete's own proven rate, up to 120", () => {
    const heavy = [{ finishTime: "3:00:00", tempC: 15, fueling: { carbsPerHr: 110, sodiumPerHr: 500, fluidsPerHr: 500 } }];
    const p = personalizeFueling({ benchmark, history: heavy, targetMinutes: 180 });
    expect(p.carbsTargetNum).toBe(110);
    expect(p.notes.map((n) => n.key)).toContain("fuelNote.provenAboveCeiling");
    const extreme = [{ ...heavy[0], fueling: { ...heavy[0].fueling, carbsPerHr: 150 } }];
    expect(personalizeFueling({ benchmark, history: extreme, targetMinutes: 180 }).carbsTargetNum).toBe(120);
    const atCeiling = [{ ...heavy[0], fueling: { ...heavy[0].fueling, carbsPerHr: 90 } }];
    const q = personalizeFueling({ benchmark, history: atCeiling, targetMinutes: 180 });
    expect(q.carbsTargetNum).toBe(90);
    expect(q.notes.map((n) => n.key)).toContain("fuelNote.provenHigh");
  });

  it("raises an under-fueled history to the band's floor and says so", () => {
    const light = [{ finishTime: "3:00:00", tempC: 15, fueling: { carbsPerHr: 40, sodiumPerHr: 300, fluidsPerHr: 400 } }];
    const p = personalizeFueling({ benchmark, history: light, targetMinutes: 180 });
    expect(p.carbsTargetNum).toBe(60);
    expect(p.notes.map((n) => n.key)).toContain("fuelNote.historyLow");
  });
});

describe("fluids and caffeine as the plan shows them", async () => {
  const { fluidsText, caffeineText } = await import("../utils/nutritionText.js");
  const P = (key, v) => `${key} ${JSON.stringify(v)}`;
  it("says to thirst, with the range, when the rate isn't the athlete's own", () => {
    expect(fluidsText(P, { sources: { fluids: "generic" }, fluidsMlHr: 600, fluidsRangeMl: [450, 750] })).toBe('view.nutrition.fluidsThirst {"low":450,"high":750}');
    expect(fluidsText(P, { sources: { fluids: "history" }, fluidsMlHr: 540 })).toBe("540 ml");
  });
  it("shows caffeine per kg, and a total only when there is one", () => {
    expect(caffeineText(P, { caffeineMg: null, caffeineMgPerKg: 3 })).toBe('view.nutrition.caffeinePerKg {"mgkg":3}');
    expect(caffeineText(P, { caffeineMg: 210, caffeineMgPerKg: 3 })).toBe('view.nutrition.caffeineBoth {"mg":210,"mgkg":3}');
    expect(caffeineText(P, { caffeineMg: null, caffeineMgPerKg: null })).toBeNull();
  });
});
