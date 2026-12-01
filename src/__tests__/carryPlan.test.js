import { describe, it, expect } from "vitest";
import { buildCarryPlan, sanitizeAidStations, totalStopMinutes } from "../utils/aidStations.js";

const nutrition = { carbsTargetNum: 60, fluidsMlHr: 500, sodiumMgHr: 400 };

describe("sanitizeAidStations", () => {
  it("drops stations outside the course and duplicates, sorts, and names the unnamed", () => {
    const out = sanitizeAidStations(
      [{ km: 30 }, { km: 10, name: "Col" }, { km: 10 }, { km: 0 }, { km: 50 }, { km: -2 }],
      50,
    );
    expect(out.map((s) => s.km)).toEqual([10, 30]);
    expect(out.map((s) => s.name)).toEqual(["Col", "Aid 2"]);
  });

  it("never lets sleep exceed the stop it sits inside", () => {
    const [s] = sanitizeAidStations([{ km: 20, stopMinutes: 20, sleepMinutes: 90 }], 50);
    expect(s.sleepMinutes).toBe(20);
    expect(totalStopMinutes([{ km: 20, stopMinutes: 20 }, { km: 30, stopMinutes: "-5" }], 50)).toBe(20);
  });
});

describe("buildCarryPlan", () => {
  it("returns null without aid stations", () => {
    expect(buildCarryPlan([], nutrition, [], 42, 240, 1000)).toBeNull();
  });

  it("splits fuel by moving time between refill points (even pace)", () => {
    // 40 km in 240 min, stations at 10 and 30 → legs of 60, 120 and 60 minutes.
    const plan = buildCarryPlan([], nutrition, [{ km: 10 }, { km: 30 }], 40, 240, 1000);
    expect(plan.legs.map((l) => l.minutes)).toEqual([60, 120, 60]);
    expect(plan.legs.map((l) => l.carbsG)).toEqual([60, 120, 60]);
    expect(plan.legs.map((l) => l.fluidsMl)).toEqual([500, 1000, 500]);
    expect(plan.legs.map((l) => l.gels)).toEqual([3, 5, 3]); // ceil(g / 25)
    expect(plan.totals).toEqual({ carbsG: 240, fluidsMl: 2000, sodiumMg: 1600 });
    expect(plan.packAtStart).toBe(plan.legs[0]);
  });

  it("charges a climbing leg more time, and so more fuel, than a flat one", () => {
    const pacing = [{ km: 10, suggestedPace: 5 }, { km: 20, suggestedPace: 8 }];
    const plan = buildCarryPlan(pacing, nutrition, [{ km: 10 }], 20, 130, null);
    expect(plan.legs[0].minutes).toBe(50);
    expect(plan.legs[1].minutes).toBe(80);
    expect(plan.legs[1].carbsG).toBeGreaterThan(plan.legs[0].carbsG);
  });

  it("flags legs whose fluid need exceeds carry capacity", () => {
    const plan = buildCarryPlan([], nutrition, [{ km: 10 }, { km: 30 }], 40, 240, 750);
    expect(plan.legs.map((l) => l.overCapacity)).toEqual([false, true, false]);
  });

  it("notes water-only stations so the athlete carries food through them", () => {
    const plan = buildCarryPlan([], nutrition, [{ km: 10, food: false }], 20, 120, null);
    expect(plan.legs.map((l) => l.noteKey)).toEqual(["leg.fromStart", "leg.waterOnly"]);
  });
});

describe("the athlete's own kit items", () => {
  it("tally with the catalogue's, under their own name", async () => {
    const { tallyKit, makeCustomItem } = await import("../utils/fuelKit.js");
    const rice = makeCustomItem({ name: "  Rice ball ", carbs: "35", sodiumMg: "300", fluidMl: "" }, "custom-1");
    expect(rice).toEqual({ id: "custom-1", name: "Rice ball", carbs: 35, sodiumMg: 300, fluidMl: 0, qty: 1 });
    const kit = tallyKit({ gel: 2 }, [{ ...rice, qty: 3 }]);
    expect(kit.totals).toEqual({ carbsG: 50 + 105, sodiumMg: 100 + 900, fluidsMl: 0, count: 5 });
    expect(kit.items.find((i) => i.custom)).toMatchObject({ name: "Rice ball", qty: 3 });
  });

  it("refuses an item with no name or nothing in it", async () => {
    const { makeCustomItem } = await import("../utils/fuelKit.js");
    expect(makeCustomItem({ name: "", carbs: 30 }, "a")).toBeNull();
    expect(makeCustomItem({ name: "Water", carbs: "", sodiumMg: "", fluidMl: "" }, "b")).toBeNull();
  });

  it("appear in the PDF under their own name", async () => {
    const { tallyKit } = await import("../utils/fuelKit.js");
    const { buildPlanHtml } = await import("../utils/planPdf.js");
    const kit = tallyKit({}, [{ id: "c1", name: "Onigiri <b>", carbs: 35, sodiumMg: 300, fluidMl: 0, qty: 2 }]);
    const t = (k) => k;
    const html = buildPlanHtml({ course: { name: "X", distanceKm: 10, elevationGainM: 0 }, nutrition: {}, pacing: [], recommendations: [] }, kit, t);
    expect(html).toContain("Onigiri &lt;b&gt;");
  });
});

describe("pacing from km 0", () => {
  it("makes the paces, the carry plan and the schedule add up to the plan's moving time when the splits start at km 1", async () => {
    const { buildRacePlan } = await import("../utils/racePlan.js");
    const splits = Array.from({ length: 29 }, (_, i) => ({ km: i + 1, elevM: 500 + Math.round(200 * Math.sin(i / 4)) }));
    const aid = [8, 16, 24].map((km, i) => ({ id: `a${i}`, km, name: `A${i + 1}`, water: true, food: true, stopMinutes: 0 }));
    const p = buildRacePlan({ name: "x", distanceKm: 29, elevationM: 1800, path: [], splits }, "Trail Running", { tempC: 12 }, 202, [], { aidStations: aid, startTimeOfDay: "06:00" });
    let prev = 0, sum = 0;
    for (const row of p.pacing) { sum += (row.km - prev) * row.suggestedPace; prev = row.km; }
    expect(sum).toBeCloseTo(202, 6);
    expect(p.carryPlan.legs.reduce((a, l) => a + l.minutes, 0)).toBeCloseTo(202, 6);
    expect(p.schedule.finishClock).toBe("09:22");
    expect(p.pacing[0]).toMatchObject({ km: 1, gradePct: 0, label: "FLAT" });
  });
});
