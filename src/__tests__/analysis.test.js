import { describe, it, expect } from "vitest";
import { analyzeSplits, deriveVerdict, derivePercentile, enrichRace, baselineFades, withBaselines } from "../utils/ratings.js";
import { buildDebrief, toThreeFindings, gatherTrendData } from "../utils/analysis.js";
import { SEED_RACES } from "../constants.js";
import { splitsFromPaces } from "./helpers.js";
import { BAND_VERDICT } from "../utils/pacingBands.js";
import { RULE_EVIDENCE } from "../evidence/registry.js";
import enDebrief from "../i18n/en/debrief.js";
import frDebrief from "../i18n/fr/debrief.js";

const race = (over = {}) => ({
  id: "t", name: "Test", sport: "Road Running", date: "2026-01-01",
  distanceKm: 9, elevationM: 0, finishTime: "0:45:00", tempC: 15,
  splits: splitsFromPaces([5, 5, 5, 5, 5, 5, 5, 5, 5]),
  fueling: null,
  ...over,
});

describe("analyzeSplits — whole-series pacing metrics", () => {
  it("reads a dead-even race as zero fade, drift and variation", () => {
    const m = analyzeSplits(splitsFromPaces([5, 5, 5, 5, 5, 5]), "Road Running");
    expect(m).toMatchObject({ fadePct: 0, driftPct: 0, cvPct: 0, useGap: false, n: 6 });
  });

  it("computes fade as second half vs first half, as the pacing research does", () => {
    // first half avg 5.0, second half avg 5.5 → +10%
    const m = analyzeSplits(splitsFromPaces([5, 5, 5, 5.5, 5.5, 5.5]), "Road Running");
    expect(m.firstAvg).toBe(5);
    expect(m.lastAvg).toBe(5.5);
    expect(m.fadePct).toBeCloseTo(10, 10);
  });

  it("leaves the middle split out of both halves when the count is odd", () => {
    const m = analyzeSplits(splitsFromPaces([5, 5, 9, 5.5, 5.5]), "Road Running");
    expect(m.fadePct).toBeCloseTo(10, 10);
  });

  it("measures drift with a least-squares slope, so one bad split can't flip it", () => {
    // A single blow-up in the middle: first-to-last is flat, the fit barely moves.
    const m = analyzeSplits(splitsFromPaces([5, 5, 5, 7, 5, 5, 5]), "Road Running");
    expect(Math.abs(m.driftPct)).toBeLessThan(1);
    expect(m.cvPct).toBeGreaterThan(10);
  });

  it("reads a negative split as negative fade", () => {
    const m = analyzeSplits(splitsFromPaces([5.2, 5.1, 5.0, 4.9, 4.8, 4.7]), "Road Running");
    expect(m.fadePct).toBeLessThan(0);
    expect(m.driftPct).toBeLessThan(0);
  });

  it("switches to grade-adjusted pace for a hilly trail race with elevation", () => {
    const climbing = splitsFromPaces([6, 6.5, 7, 7.5], (i) => ({ elevM: i * 60 }));
    const m = analyzeSplits(climbing, "Trail Running");
    expect(m.useGap).toBe(true);
    // Raw pace fades 25%; most of that is the 6% grade, not fatigue.
    expect(m.fadePct).toBeLessThan(analyzeSplits(climbing, "Road Running").fadePct);
  });

  it("returns null with fewer than two splits", () => {
    expect(analyzeSplits([{ km: 1, pace: 5 }], "Road Running")).toBeNull();
    expect(analyzeSplits(undefined, "Road Running")).toBeNull();
  });
});

describe("deriveVerdict", () => {
  it("calls even pacing a strength", () => {
    expect(deriveVerdict(splitsFromPaces([5, 5, 5.05, 5.05, 5.1, 5.1]), 15, "Road Running")).toBe("strength");
  });

  it("calls a heavy fade a limiter", () => {
    expect(deriveVerdict(splitsFromPaces([5, 5, 5.5, 6, 6.5, 7]), 15, "Road Running")).toBe("limiter");
  });

  it("judges the same fade by distance: typical for a marathon, more than typical for a 10K", () => {
    // 9% slower in the second half.
    const splits = splitsFromPaces([5, 5, 5, 5.45, 5.45, 5.45]);
    expect(deriveVerdict(splits, 15, "Road Running", 42.2)).toBe("mixed");
    expect(deriveVerdict(splits, 15, "Road Running", 10)).toBe("limiter");
  });

  it("calls a 20% second-half slowdown hitting the wall at the marathon", () => {
    expect(deriveVerdict(splitsFromPaces([5, 5, 5, 6, 6, 6]), 15, "Road Running", 42.2)).toBe("limiter");
  });

  it("doesn't let heat change the verdict: heat is its own finding", () => {
    const splits = splitsFromPaces([5, 5, 5, 5.45, 5.45, 5.45]);
    expect(deriveVerdict(splits, 28, "Road Running", 42.2)).toBe(deriveVerdict(splits, 15, "Road Running", 42.2));
  });
});

describe("ultras and rides are judged against the athlete's own races", () => {
  const ultra = (id, paces, over = {}) => ({ id, sport: "Trail Running", distanceKm: 80, tempC: 15, splits: splitsFromPaces(paces), ...over });
  const steady = ultra("u1", [8, 8, 8, 8.8, 8.8, 8.8]); // +10%
  const usual = ultra("u2", [8, 8, 8, 9.2, 9.2, 9.2]); // +15%

  it("calls an ultra with nothing to compare against mixed, whatever its fade", () => {
    const lone = ultra("x", [8, 8, 8, 11, 11, 11]);
    expect(deriveVerdict(lone.splits, 15, lone.sport, lone.distanceKm, baselineFades(lone, [lone]))).toBe("mixed");
  });

  it("counts a GPS-measured marathon as a marathon, not an ultra", () => {
    const m = ultra("m", [5, 5, 5, 6, 6, 6], { sport: "Road Running", distanceKm: 42.4 });
    expect(baselineFades(m, [m, ultra("u", [8, 8, 8, 9, 9, 9], { sport: "Road Running" })])).toEqual([]);
    expect(deriveVerdict(m.splits, 15, m.sport, m.distanceKm)).toBe("limiter");
  });

  it("calls an ultra a limiter only when it fades clearly more than the athlete's worst", () => {
    const worse = ultra("w", [8, 8, 8, 9.8, 9.8, 9.8]); // +22.5%, 7.5 points past 15
    const typical = ultra("t", [8, 8, 8, 9.4, 9.4, 9.4]); // +17.5%, within 5 of 15
    const better = ultra("b", [8, 8, 8, 8.2, 8.2, 8.2]); // +2.5%, 7.5 points under 10
    const verdict = (r) => withBaselines([steady, usual, r]).find((x) => x.id === r.id).verdict;
    expect(verdict(worse)).toBe("limiter");
    expect(verdict(typical)).toBe("mixed");
    expect(verdict(better)).toBe("strength");
  });

  it("compares only within the sport: a road ultra isn't a trail ultra's baseline", () => {
    const road = ultra("r", [5, 5, 5, 5, 5, 5], { sport: "Road Running" });
    expect(baselineFades(steady, [steady, road])).toEqual([]);
  });

  it("judges a ride against the athlete's other rides at any distance", () => {
    const ride = (id, paces, km) => ({ id, sport: "Road Cycling", distanceKm: km, tempC: 15, splits: splitsFromPaces(paces) });
    const a = ride("a", [2, 2, 2, 2.1, 2.1, 2.1], 40);
    const b = ride("b", [2, 2, 2, 2.6, 2.6, 2.6], 30);
    expect(baselineFades(b, [a, b])).toHaveLength(1);
    expect(withBaselines([a, b]).find((x) => x.id === "b").verdict).toBe("limiter");
  });
});

describe("sample athlete", () => {
  it.each(SEED_RACES.map((r) => [r.name, r]))("%s carries the verdict the engine derives", (_, r) => {
    expect(r.verdict).toBe(deriveVerdict(r.splits, r.tempC, r.sport, r.distanceKm, baselineFades(r, SEED_RACES)));
  });
});

describe("percentile", () => {
  it("derives percentile from placement and field size", () => {
    expect(derivePercentile(1, 100)).toBe(100);
    expect(derivePercentile(51, 100)).toBe(50);
    expect(derivePercentile(null, 100)).toBeNull();
  });

  it("enrichRace fills verdict and GAP from raw input", () => {
    const r = enrichRace({ ...race(), placement: 10, field: 200, splits: splitsFromPaces([6, 6.5], (i) => ({ elevM: i * 50 })), sport: "Trail Running" });
    expect(r.usesGap).toBe(true);
    expect(r.splits[1].gapPace).toBeLessThan(6.5);
    expect(r.percentile).toBe(95.5);
    expect(["strength", "mixed", "limiter"]).toContain(r.verdict);
  });

  it("enrichRace drops the score races saved before its removal still carry", () => {
    const r = enrichRace({ ...race(), placement: 10, field: 200, rating: 1842, ratingDelta: -38 });
    expect(r).not.toHaveProperty("rating");
    expect(r).not.toHaveProperty("ratingDelta");
  });
});

describe("buildDebrief — fade detection", () => {
  const keys = (list) => list.map((f) => f.key);

  it("flags hitting the wall as a limiter and recommends a slower opening", () => {
    // 9 km, so the wall is at 15% (the marathon's 20% scaled by 0.75).
    const d = buildDebrief(race({ splits: splitsFromPaces([5, 5, 5, 5, 5.5, 6, 6, 6, 6]) }));
    expect(keys(d.limiters)).toContain("pacing.faded");
    expect(keys(d.recs)).toContain("rec.openEasier");
    const f = d.limiters.find((x) => x.key === "pacing.faded");
    expect(f.values.firstPace).toBe("5:00/km");
    expect(f.values.lastPace).toBe("6:00/km");
    expect(f.values.fade).toBe(20);
    expect(f.values.wall).toBe(15);
  });

  it("calls a typical marathon fade controlled: a strength, with no fix to suggest", () => {
    const d = buildDebrief(race({ distanceKm: 42.2, finishTime: "3:30:00", splits: splitsFromPaces([5, 5, 5, 5, 5.3, 5.35, 5.35, 5.35, 5.35]) }));
    expect(keys(d.strengths)).toContain("pacing.controlled");
    expect(keys(d.limiters)).not.toContain("pacing.drift");
    expect(keys(d.recs)).not.toContain("rec.openEasier");
  });

  it("calls the same fade drift in a 10K, where races are paced more evenly", () => {
    const d = buildDebrief(race({ distanceKm: 10, splits: splitsFromPaces([5, 5, 5, 5, 5.3, 5.45, 5.45, 5.45, 5.45]) }));
    expect(keys(d.limiters)).toContain("pacing.drift");
  });

  it("calls a second half more than 2% faster a negative split", () => {
    const d = buildDebrief(race({ splits: splitsFromPaces([5.2, 5.2, 5.2, 5.2, 5, 5, 5, 5, 5]) }));
    expect(keys(d.strengths)).toContain("pacing.negative");
  });

  it("leaves an ultra with no other ultra as a neutral note, and compares it once there is one", () => {
    const u = (id, paces) => race({ id, sport: "Trail Running", distanceKm: 60, finishTime: "8:00:00", splits: splitsFromPaces(paces) });
    const lone = buildDebrief(u("a", [8, 8, 8, 8, 9, 11, 11, 11, 11]));
    const note = lone.strengths.find((f) => f.key === "pacing.ultraNoBaseline");
    expect(note.kind).toBe("context");
    expect(lone.limiters.map((f) => f.key)).not.toContain("pacing.faded");

    const other = u("b", [8, 8, 8, 8, 8.5, 8.8, 8.8, 8.8, 8.8]);
    const d = buildDebrief(u("a", [8, 8, 8, 8, 9, 11, 11, 11, 11]), [other]);
    const f = d.limiters.find((x) => x.key === "pacing.ultraWorse");
    expect(f.values).toMatchObject({ count: 1, worst: 10 });
    expect(keys(d.recs)).toContain("rec.openEasier");
  });

  it("calls tight, even splits a strength", () => {
    const d = buildDebrief(race());
    expect(keys(d.strengths)).toContain("pacing.even");
  });

  it("links the fade to heat only when split temperatures actually rose into the 20s", () => {
    const paces = [5, 5, 5, 5.3, 5.5, 5.6, 5.8, 5.9, 6];
    const hot = buildDebrief(race({ splits: splitsFromPaces(paces, (i) => ({ tempC: 18 + i })) }));
    expect(keys(hot.limiters)).toContain("heat.tracked");
    const flat = buildDebrief(race({ splits: splitsFromPaces(paces, () => ({ tempC: 26 })) }));
    expect(keys(flat.limiters)).not.toContain("heat.tracked");
  });

  it("flags carbs below the duration band and quantifies the gap", () => {
    const d = buildDebrief(race({ finishTime: "3:00:00", fueling: { carbsPerHr: 50 } }));
    const f = d.limiters.find((x) => x.key === "fuel.light");
    expect(f.values).toMatchObject({ taken: 50, gap: 10, carbsLow: 60, carbsHigh: 90, durationMin: 180 });
  });

  it("asserts nothing it can't compute: no splits, no pacing finding", () => {
    const d = buildDebrief(race({ splits: [] }));
    expect(d.strengths).toEqual([]);
    expect(d.limiters).toEqual([]);
  });
});

describe("toThreeFindings", () => {
  it("always returns exactly three, padding with what's missing rather than inventing", () => {
    const r = race({ splits: [], fueling: null });
    const out = toThreeFindings([], [], r);
    expect(out).toHaveLength(3);
    expect(out.every((f) => f.kind === "context")).toBe(true);
    expect(out.map((f) => f.key)).toEqual(["context.noSplits", "context.noElevation", "context.noFueling"]);
  });

  it("leads with limiters and truncates to three", () => {
    const s = [{ key: "a" }, { key: "b" }];
    const l = [{ key: "x" }, { key: "y" }];
    expect(toThreeFindings(s, l, race()).map((f) => f.key)).toEqual(["x", "a", "y"]);
  });
});

describe("gatherTrendData", () => {
  it("needs two races for a trend and reports first-to-last change", () => {
    expect(gatherTrendData([SEED_RACES[0]], null).insufficient).toBe(true);
    const t = gatherTrendData(SEED_RACES, null);
    expect(t.firstPct).toBe(98.6); // Lakefront, the oldest
    expect(t.lastPct).toBe(92.3);  // Brandywine, the newest
    expect(t.percentileTrend).toBe(-6.3);
    expect(t).not.toHaveProperty("ratingTrend");
  });
});

describe("every pacing band can be shown", () => {
  it.each(Object.keys(BAND_VERDICT))("%s has a title and body in English and French, and its sources", (band) => {
    for (const cat of [enDebrief, frDebrief]) {
      const entry = cat.pacing[band];
      expect(entry?.title, band).toBeTruthy();
      expect(entry.body ?? entry.body_other, band).toBeTruthy();
    }
    expect(RULE_EVIDENCE[`pacing.${band}`]?.length, band).toBeGreaterThan(0);
  });
});
