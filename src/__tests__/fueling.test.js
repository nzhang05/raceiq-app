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
    expect(p.sodiumMgHr).toBeNull();          // a 3-hour race: sodium to taste (mccubbin2023)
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

describe("sweat rate and sodium (baker2016, mccubbin2023, acsm2007)", async () => {
  const { personalizeFueling, fuelingBenchmarks, SWEAT_NA_MG_PER_L } = await import("../utils/fueling.js");
  const { sodiumText } = await import("../utils/nutritionText.js");
  const ultra = fuelingBenchmarks("8:00:00");

  it("uses typical sweat sodium of about 830 mg/L, 420–1,630 across athletes", () => {
    expect(SWEAT_NA_MG_PER_L).toEqual({ typical: 826, low: 419, high: 1628 });
  });

  it("matches ultra sodium to the fluid plan, with its range across sweat types", () => {
    const p = personalizeFueling({ benchmark: ultra, history: [], targetMinutes: 480 });
    expect(p.fluidsMlHr).toBe(600);
    expect(p.sodiumMgHr).toBe(Math.round(0.6 * 826));
    expect(p.sodiumRangeMg).toEqual([Math.round(0.6 * 419), Math.round(0.6 * 1628)]);
  });

  it("never plans more fluid than a measured sweat rate, and says so", () => {
    const p = personalizeFueling({ benchmark: ultra, history: [], targetMinutes: 480, sweatRateMlHr: 450 });
    expect(p.fluidsMlHr).toBe(450);
    expect(p.sweatRateMlHr).toBe(450);
    expect(p.sodiumMgHr).toBe(Math.round(0.45 * 826)); // follows the capped fluids
    expect(p.notes.map((n) => n.key)).toContain("fuelNote.fluidsCappedAtSweat");
  });

  it("keeps the athlete's own logged sodium, as logged", () => {
    const history = [{ finishTime: "7:00:00", tempC: 10, fueling: { carbsPerHr: 60, sodiumPerHr: 700, fluidsPerHr: 500 } }];
    const p = personalizeFueling({ benchmark: ultra, history, targetMinutes: 480, tempC: 28 });
    expect(p.sodiumMgHr).toBe(700);
    expect(p.sodiumRangeMg).toBeNull();
  });

  it("reads as to taste, a range for ultras, or the athlete's number", () => {
    const P = (k, v) => `${k}${v ? " " + JSON.stringify(v) : ""}`;
    expect(sodiumText(P, { sodiumMgHr: null })).toBe("view.nutrition.sodiumToTaste");
    expect(sodiumText(P, { sodiumMgHr: 496, sodiumRangeMg: [251, 977] })).toBe('view.nutrition.sodiumRange {"mg":496,"low":251,"high":977}');
    expect(sodiumText(P, { sodiumMgHr: 700, sodiumRangeMg: null })).toBe("700 mg");
  });
});

describe("logging a past race by what was eaten", () => {
  it("turns counted items into hourly rates over the finish time", async () => {
    const { ratesFromItems } = await import("../utils/fuelKit.js");
    // 3 gels (75 g carbs, 150 mg Na) + 1 bottle (500 ml) + 300 ml at aid stations, in 2 hours.
    expect(ratesFromItems({ gel: 3, bottle: 1 }, "300", 120)).toEqual({ carbsPerHr: 38, sodiumPerHr: 75, fluidsPerHr: 400, count: 4 });
  });

  it("has no rates until the finish time is known", async () => {
    const { ratesFromItems } = await import("../utils/fuelKit.js");
    expect(ratesFromItems({ gel: 3 }, "", NaN)).toBeNull();
  });
});

describe("races without logged fuel", () => {
  it("doesn't count a race saved as \"I don't remember\", or with every field blank, as fuel history", async () => {
    const { hasLoggedFuel, personalizeFueling, fuelingBenchmarks } = await import("../utils/fueling.js");
    const unknown = { id: "u", finishTime: "3:00:00", fueling: { inputMode: "unknown" } };
    const blank = { id: "b", finishTime: "3:00:00", fueling: { inputMode: "overall", carbsPerHr: null, sodiumPerHr: null, fluidsPerHr: null, caffeine: null } };
    const logged = { id: "l", finishTime: "3:00:00", fueling: { inputMode: "overall", carbsPerHr: 0, sodiumPerHr: null, fluidsPerHr: null, caffeine: null } };
    expect([unknown, blank, logged].map(hasLoggedFuel)).toEqual([false, false, true]);
    const plan = personalizeFueling({ benchmark: fuelingBenchmarks("3:00:00"), history: [unknown, blank], targetMinutes: 180 });
    expect(plan.basedOnRaces).toBe(0);
  });
});
