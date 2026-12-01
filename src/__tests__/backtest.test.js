import { describe, it, expect } from "vitest";
import { backtest, summarise } from "../evidence/backtest.js";
import { estimateTargetTime } from "../utils/racePlan.js";

const race = (id, date, sport, minutes, km = 20) => ({ id, name: id, date, sport, distanceKm: km, elevationM: 0, finishTime: `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}:00` });

describe("backtest", () => {
  const races = [
    race("t1", "2025-01-01", "Trail Running", 120),
    race("r1", "2025-02-01", "Road Running", 90),
    race("t2", "2025-03-01", "Trail Running", 132),
    race("t3", "2025-04-01", "Trail Running", 126),
  ];

  it("predicts each race only from earlier races of the same sport", async () => {
    const seen = [];
    const rows = await backtest(races, (course, sport, tempC, refs) => { seen.push([course.name, refs.map((r) => r.id)]); return 120; });
    expect(seen).toEqual([["t2", ["t1"]], ["t3", ["t1", "t2"]]]); // r1 has no earlier road race
    expect(rows.map((r) => [r.id, r.errorPct])).toEqual([["t2", -9.1], ["t3", -4.8]]);
  });

  it("records fallbacks from a predictor that reports them", async () => {
    const rows = await backtest(races, () => ({ minutes: 130, fellBack: true }));
    expect(rows.every((r) => r.fellBack)).toBe(true);
    expect(summarise(rows).all.fellBack).toBe(2);
  });

  it("summarises median and 90th-percentile absolute error, by sport group", async () => {
    const rows = await backtest(races, (c, s, t, refs) => estimateTargetTime(c, s, { tempC: t }, refs).minutes);
    const sum = summarise(rows);
    expect(Object.keys(sum)).toEqual(["all", "trail"]);
    // t2 from t1 (120) and t3 from the median of t1 and t2 (126): 9.1% and 0%.
    expect(sum.trail).toMatchObject({ n: 2, medianAbsPct: 4.6, p90AbsPct: 8.2 });
  });
});
