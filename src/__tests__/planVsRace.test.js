import { describe, it, expect } from "vitest";
import { comparePlanToRace } from "../utils/planVsRace.js";
import { fmtClock } from "../utils/clock.js";

// A 10 km course: km 1-3 climb at +8%, km 4-6 flat, km 7-8 runnable descent
// (-6%), km 9-10 steep descent (-14%). Pacing is per km.
const GRADES = [8, 8, 8, 0, 0, 0, -6, -6, -14, -14];
const PLAN_PACE = [9, 9, 9, 6, 6, 6, 5, 5, 5.5, 5.5];
function plan({ stations = [], applied, tempC = 12, distanceKm = 10 } = {}) {
  const stop = stations.reduce((a, s) => a + s.stopMinutes, 0);
  const moving = PLAN_PACE.reduce((a, b) => a + b, 0);
  return {
    targetMinutes: moving + (applied ?? stop),
    appliedStopMinutes: applied ?? stop,
    stations,
    pacing: GRADES.map((g, i) => ({ km: i + 1, gradePct: g, suggestedPace: PLAN_PACE[i] })),
    course: { distanceKm },
    weather: { tempC },
  };
}
function race(paces, { stopSec = {}, stops, tempC = 12, kmScale = 1 } = {}) {
  const splits = paces.map((p, i) => ({ km: Math.round((i + 1) * kmScale * 100) / 100, pace: p / kmScale, ...(stopSec[i + 1] ? { stopSec: stopSec[i + 1] } : {}) }));
  const total = paces.reduce((a, b) => a + b, 0) + Object.values(stopSec).reduce((a, b) => a + b, 0) / 60;
  // Like a saved race: stop data only when a timed file brought it.
  const timed = stops || Object.keys(stopSec).length;
  return { splits, tempC, finishTime: fmtClock(total), ...(timed ? { stops: stops ?? [], stoppedSec: Object.values(stopSec).reduce((a, b) => a + b, 0) } : {}) };
}
const sum = (xs, k) => xs.reduce((a, x) => a + x[k], 0);

describe("comparePlanToRace", () => {
  it("finds where a faster race gained its time, by terrain", () => {
    // Faster on the climbs only: 1 min per climbing km.
    const r = comparePlanToRace(plan(), race(PLAN_PACE.map((p, i) => (i < 3 ? p - 1 : p))));
    expect(r.diff).toBeCloseTo(-3, 5);
    expect(r.causes[0]).toMatchObject({ key: "climbs", km: 3 });
    expect(r.causes[0].minutes).toBeCloseTo(-3, 5);
    expect(r.terrain.map((b) => b.key)).toEqual(["climbs", "flat", "runnableDescents", "steepDescents"]);
    expect(r.terrain.map((b) => b.km)).toEqual([3, 3, 2, 2]);
  });

  it("finds a slow steep descent in a bad race", () => {
    const r = comparePlanToRace(plan(), race(PLAN_PACE.map((p, i) => (i >= 8 ? p + 2 : p))));
    expect(r.causes[0].key).toBe("steepDescents");
    expect(r.causes[0].minutes).toBeCloseTo(4, 5);
  });

  it("always adds back up: terrain + stops = sections = total", () => {
    const p = plan({ stations: [{ km: 3, name: "Col", stopMinutes: 4 }, { km: 7, name: "Lac", stopMinutes: 2 }] });
    // Mixed race: quicker climbs, slower descents, a 90 s stop at km 3.2 (near
    // "Col") straddling a split, and a few short pauses elsewhere.
    const paces = PLAN_PACE.map((x, i) => x + [-0.8, -0.6, -0.4, 0, 0.1, 0, 0.5, 0.4, 1, 1.2][i]);
    const r = comparePlanToRace(p, race(paces, { stopSec: { 4: 60, 5: 30, 8: 20 }, stops: [{ km: 3.2, sec: 90 }] }));
    const terrainPlusStops = sum(r.terrain, "diff") + r.stops.diff;
    expect(terrainPlusStops).toBeCloseTo(r.diff, 6);
    expect(sum(r.sections, "diff")).toBeCloseTo(r.diff, 6);
    expect(sum(r.sections, "planned")).toBeCloseTo(r.planned, 6);
    expect(sum(r.sections, "actual")).toBeCloseTo(r.actual, 6);
    expect(r.gap[r.gap.length - 1].minutes).toBeCloseTo(r.diff, 6);
  });

  it("splits by aid-station leg, with each stop in the leg that reaches its station", () => {
    const p = plan({ stations: [{ km: 3, name: "Col", stopMinutes: 4 }, { km: 7, name: "Lac", stopMinutes: 2 }] });
    // Run exactly to plan, but stop only 1 min at Col (km 3.1) and 2 min at Lac.
    const r = comparePlanToRace(p, race(PLAN_PACE, { stopSec: { 4: 60, 8: 120 }, stops: [{ km: 3.1, sec: 60 }, { km: 7.05, sec: 120 }] }));
    expect(r.bySections).toBe("legs");
    expect(r.sections.map((s) => [s.from, s.to])).toEqual([[null, "Col"], ["Col", "Lac"], ["Lac", null]]);
    expect(r.sections[0].diff).toBeCloseTo(-3, 5); // 1 min stopped against 4 planned
    expect(r.sections[1].diff).toBeCloseTo(0, 5);
    expect(r.stops).toMatchObject({ planned: 6, actual: 3, diff: -3 });
    expect(r.causes[0]).toMatchObject({ key: "stops", minutes: -3 });
  });

  it("falls back to thirds without aid stations", () => {
    const r = comparePlanToRace(plan(), race(PLAN_PACE));
    expect(r.bySections).toBe("thirds");
    expect(r.sections.map((s) => s.third)).toEqual([1, 2, 3]);
    expect(r.causes).toEqual([]); // ran exactly to plan
  });

  it("compares by share of course when the watch measured a different distance", () => {
    // Same effort, but the watch read the 10 km course as 9.5 km.
    const r = comparePlanToRace(plan(), race(PLAN_PACE, { kmScale: 0.95 }));
    expect(r.distance).toMatchObject({ planKm: 10, raceKm: 9.5, scaled: true });
    expect(Math.abs(r.diff)).toBeLessThan(0.01);
    expect(r.causes).toEqual([]);
  });

  it("adds a heat line only for a real difference in temperature", () => {
    expect(comparePlanToRace(plan({ tempC: 18 }), race(PLAN_PACE, { tempC: 20 })).heat).toBeNull();
    const hot = comparePlanToRace(plan({ tempC: 18 }), race(PLAN_PACE, { tempC: 28 })).heat;
    expect(hot).toMatchObject({ plannedC: 18, actualC: 28 });
    expect(hot.minutes).toBeGreaterThan(0); // 16% of 71 min = ~11.4 min
  });

  it("doesn't claim stop time it can't see on a race with no stop data", () => {
    // Typed by hand: the 6 planned minutes of stopping are inside these paces.
    const p = plan({ stations: [{ km: 3, name: "Col", stopMinutes: 4 }, { km: 7, name: "Lac", stopMinutes: 2 }] });
    const paces = PLAN_PACE.map((x, i) => (i === 2 ? x + 4 : i === 6 ? x + 2 : x));
    const r = comparePlanToRace(p, race(paces));
    expect(r.stops).toBeNull();
    expect(r.causes.find((c) => c.key === "stops")).toBeUndefined();
    expect(Math.abs(r.diff)).toBeLessThan(0.01);
    expect(r.causes).toEqual([]); // the stops were where the plan put them
    expect(sum(r.terrain, "diff")).toBeCloseTo(r.diff, 6);
    expect(sum(r.sections, "diff")).toBeCloseTo(r.diff, 6);
  });

  it("says nothing without what it needs", () => {
    expect(comparePlanToRace(null, race(PLAN_PACE))).toBeNull();
    expect(comparePlanToRace(plan(), { finishTime: "1:00:00", splits: [] })).toBeNull();
  });
});
