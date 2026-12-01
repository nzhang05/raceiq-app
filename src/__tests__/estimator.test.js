import { describe, it, expect } from "vitest";
import { heatPenalty } from "../utils/weather.js";
import { effortKm, predictFromRace, estimateTargetTime, estimateGoalRange, MAX_BAND } from "../utils/racePlan.js";
import { fmtClock } from "../utils/clock.js";

// Per-km splits with a constant grade, from a point at the start so every
// metre of climbing is measured.
const graded = (km, gradePct, start = 500) =>
  Array.from({ length: km + 1 }, (_, i) => ({ km: i, elevM: start + i * gradePct * 10 }));
const course = (km, gradePct, extra = {}) => ({ distanceKm: km, elevationM: Math.max(0, km * gradePct * 10), splits: graded(km, gradePct), ...extra });
const race = (id, km, minutes, extra = {}) => ({ id, sport: "Trail Running", distanceKm: km, finishTime: fmtClock(minutes), percentile: 50, ...extra });

describe("heatPenalty (Mantzios 2022)", () => {
  it("is zero inside the 10–17.5 °C optimum", () => {
    for (const t of [10, 12, 17.5]) expect(heatPenalty(t)).toBe(0);
  });
  it("costs 0.35% per °C outside it, on both sides", () => {
    expect(heatPenalty(27.5)).toBeCloseTo(0.035, 10);
    expect(heatPenalty(0)).toBeCloseTo(0.035, 10);
    expect(heatPenalty(undefined)).toBe(0);
  });
  it("is far gentler than the old 2%-per-°C-above-20 rule", () => {
    expect(heatPenalty(30)).toBeLessThan(0.05); // the old rule said 20%
  });
});

describe("effortKm", () => {
  it("counts a flat course at its distance", () => {
    expect(effortKm(course(10, 0), "Trail Running")).toEqual({ km: 10, method: "grade" });
  });

  // The cost curve counts 100 m of climbing as 0.4–0.7 km of flat on 6–25%
  // grades: the popular 400–800 m rules (Crowell 2021), and below ITRA's
  // 1 km, which classifies races rather than predicting times. Very gentle
  // climbs cost less, as the curve treats up to +2% as flat (Strava's model).
  it("counts 100 m of climbing as 400–800 m of flat on runnable to steep grades", () => {
    for (const grade of [6, 10, 15, 20, 25]) {
      const c = course(10, grade);
      const per100 = (effortKm(c, "Trail Running").km - 10) / (c.elevationM / 100);
      expect(per100, `${grade}%`).toBeGreaterThan(0.38);
      expect(per100, `${grade}%`).toBeLessThan(0.8);
    }
  });

  it("counts gentle climbs more lightly, as the curve treats up to +2% as flat", () => {
    const c = course(10, 4);
    const per100 = (effortKm(c, "Trail Running").km - 10) / (c.elevationM / 100);
    expect(per100).toBeGreaterThan(0.2);
    expect(per100).toBeLessThan(0.38);
  });

  it("makes moderate descents a little cheaper than flat", () => {
    expect(effortKm(course(10, -5), "Trail Running").km).toBeLessThan(10);
  });

  it("falls back to ITRA km-effort without per-split elevation", () => {
    expect(effortKm({ distanceKm: 30, elevationM: 1800 }, "Trail Running")).toEqual({ km: 48, method: "kmEffort" });
  });
});

describe("predictFromRace", () => {
  it("gives back the race's own time on the same course in ideal conditions", () => {
    const c = course(20, 3);
    expect(predictFromRace(c, "Trail Running", race("a", 20, 150, { splits: c.splits, elevationM: c.elevationM }))).toBeCloseTo(150, 6);
  });

  it("removes the heat a race was run in, and adds the forecast's", () => {
    const c = course(20, 0);
    const hot = race("a", 20, 150 * 1.035, { splits: c.splits, elevationM: 0, tempC: 27.5 });
    expect(predictFromRace(c, "Trail Running", hot)).toBeCloseTo(150, 6);
    expect(predictFromRace(c, "Trail Running", hot, 27.5)).toBeCloseTo(150 * 1.035, 6);
  });

  it("measures the race and the course the same way when one lacks elevation detail", () => {
    const c = course(30, 6);
    const noSplits = race("a", 30, 240, { elevationM: c.elevationM }); // same km-effort as the course
    expect(predictFromRace(c, "Trail Running", noSplits)).toBeCloseTo(240, 6);
  });

  it("uses km-effort for both when their splits are spaced very differently", () => {
    const c = course(32, 6);                       // 1 km splits
    const coarse = race("a", 32, 240, {             // 8 km splits, same climb
      elevationM: c.elevationM,
      splits: [0, 8, 16, 24, 32].map((km) => ({ km, elevM: 500 + km * 60 })),
    });
    expect(predictFromRace(c, "Trail Running", coarse)).toBeCloseTo(240, 6); // same km-effort, same time
  });

  it("scales a longer, hillier course up with Riegel's exponent on effort distance", () => {
    const flat10 = race("a", 10, 50, { splits: graded(10, 0), elevationM: 0 });
    const hilly = course(30, 6);
    const ratio = effortKm(hilly, "Trail Running").km / 10;
    expect(predictFromRace(hilly, "Trail Running", flat10)).toBeCloseTo(50 * ratio ** 1.06, 6);
  });
});

describe("estimateTargetTime", () => {
  const c = course(20, 0);
  const at = (id, minutes) => race(id, 20, minutes, { splits: c.splits, elevationM: 0 });

  it("uses every selected race: the median of their predictions", () => {
    const r = estimateTargetTime(c, "Trail Running", null, [at("a", 140), at("b", 150), at("c", 200)]);
    expect(r.predictions.map((p) => p.race.id)).toEqual(["a", "b", "c"]);
    expect(r.minutes).toBe(150); // one bad day (200) doesn't drag it
    expect(r.method).toBe("median");
  });

  it("works from a single race", () => {
    expect(estimateTargetTime(c, "Trail Running", null, [at("a", 140)]).minutes).toBe(140);
  });

  it("ignores races of other sports, and falls back to a generic pace without any", () => {
    const road = { ...at("r", 90), sport: "Road Running" };
    const r = estimateTargetTime(c, "Trail Running", null, [road]);
    expect(r.method).toBe("generic");
    expect(r.minutes).toBe(100); // 5:00/km over 20 flat km
  });
});

describe("goal range cap", () => {
  it("never shows an end more than 7% from the target, however much the races disagree", () => {
    const c = course(20, 0);
    const races = [100, 150, 220, 300].map((m, i) => race(`r${i}`, 20, m, { splits: c.splits, elevationM: 0 }));
    const r = estimateGoalRange(c, "Trail Running", 200, races);
    expect(r.source).toBe("races");
    expect(r.aggressiveMinutes).toBe(Math.round(200 * (1 - MAX_BAND)));
    expect(r.conservativeMinutes).toBe(Math.round(200 * (1 + MAX_BAND)));
  });
});
