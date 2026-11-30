import { describe, it, expect } from "vitest";
import { estimateGoalRange, estimateTargetTime, buildRacePlan, rangeOnByDefault } from "../utils/racePlan.js";

// A 30 km course with a climb in the middle, splits every km.
const course = {
  name: "Test 30K", distanceKm: 30, elevationM: 1200, path: [],
  splits: Array.from({ length: 31 }, (_, km) => ({ km, elevM: 500 + (km <= 15 ? km * 60 : (30 - km) * 60) })),
};
const trail = (id, km, finish, elev = 1000, percentile = 50) => ({ id, sport: "Trail Running", distanceKm: km, elevationM: elev, finishTime: finish, percentile });

describe("estimateGoalRange", () => {
  it("uses a stated default band without enough races", () => {
    const r = estimateGoalRange(course, "Trail Running", 300, [trail("a", 25, "3:30:00")]);
    expect(r).toMatchObject({ source: "default", raceCount: 1, aggressiveMinutes: 279, conservativeMinutes: 321 }); // ±7%
    const road = estimateGoalRange({ ...course, elevationM: 0 }, "Road Running", 200, []);
    expect(road).toMatchObject({ source: "default", aggressiveMinutes: 192, conservativeMinutes: 208 }); // ±4%
  });

  it("reads the spread of the athlete's own races with three or more", () => {
    // Four races predicting quite different times for this course.
    const races = [trail("a", 30, "4:00:00", 1200), trail("b", 30, "4:20:00", 1200), trail("c", 30, "4:40:00", 1200), trail("d", 30, "5:20:00", 1200)];
    const r = estimateGoalRange(course, "Trail Running", 270, races);
    expect(r.source).toBe("races");
    expect(r.raceCount).toBe(4);
    // Predictions 240/260/280/320: quartiles 255 and 290 around a median of 270.
    expect(r.aggressiveMinutes).toBe(255);
    expect(r.conservativeMinutes).toBe(290);
  });

  it("never collapses below ±2%, even when every race agrees", () => {
    const same = [trail("a", 30, "4:30:00", 1200), trail("b", 30, "4:30:00", 1200), trail("c", 30, "4:30:00", 1200)];
    const r = estimateGoalRange(course, "Trail Running", 270, same);
    expect(r.aggressiveMinutes).toBe(Math.round(270 * 0.98));
    expect(r.conservativeMinutes).toBe(Math.round(270 * 1.02));
  });

  it("follows the target the athlete plans for", () => {
    const races = [trail("a", 30, "4:00:00", 1200), trail("b", 30, "4:20:00", 1200), trail("c", 30, "4:40:00", 1200)];
    const a = estimateGoalRange(course, "Trail Running", 260, races);
    const b = estimateGoalRange(course, "Trail Running", 520, races);
    expect(b.aggressiveMinutes / 520).toBeCloseTo(a.aggressiveMinutes / 260, 2);
  });

  it("only counts races of the same sport", () => {
    const mixed = [trail("a", 30, "4:00:00"), { ...trail("b", 21, "1:40:00"), sport: "Road Running" }, { ...trail("c", 42, "3:30:00"), sport: "Road Running" }];
    expect(estimateGoalRange(course, "Trail Running", 270, mixed).source).toBe("default");
  });
});

describe("rangeOnByDefault", () => {
  it("is on for half marathons and longer, and off road at any distance", () => {
    expect(rangeOnByDefault("Road Running", 10)).toBe(false);
    expect(rangeOnByDefault("Road Running", 21.1)).toBe(true);
    expect(rangeOnByDefault("Trail Running", 8)).toBe(true);
    expect(rangeOnByDefault("Gravel Cycling", 40)).toBe(true);
    expect(rangeOnByDefault("Road Cycling", 20)).toBe(false);
  });
});

describe("buildRacePlan with a range", () => {
  const stations = [{ km: 10, name: "A", stopMinutes: 4 }, { km: 20, name: "B", stopMinutes: 4 }];
  const range = { aggressiveMinutes: 250, conservativeMinutes: 300, source: "default", raceCount: 0 };
  const plan = buildRacePlan(course, "Trail Running", { tempC: 12 }, 270, [], { aidStations: stations, range, startTimeOfDay: "07:00" });

  it("gives each end its own full pacing, adding up to its own target", () => {
    for (const [end, mins] of [["aggressive", 250], ["conservative", 300]]) {
      const v = plan.range[end];
      expect(v.targetMinutes).toBe(mins);
      const moving = v.pacing.reduce((a, p, i) => a + (p.km - (i ? v.pacing[i - 1].km : 0)) * p.suggestedPace, 0);
      expect(moving + v.appliedStopMinutes).toBeCloseTo(mins, 6);
      expect(v.pacingSections).toHaveLength(3);
      expect(v.schedule.points.length).toBe(plan.schedule.points.length);
    }
    expect(plan.range.aggressive.pacing[5].suggestedPace).toBeLessThan(plan.pacing[5].suggestedPace);
    expect(plan.range.conservative.pacing[5].suggestedPace).toBeGreaterThan(plan.pacing[5].suggestedPace);
  });

  it("doesn't store the course three times", () => {
    expect(plan.range.aggressive.course).toBeUndefined();
    expect(plan.range.aggressive.range).toBeUndefined();
  });

  it("leaves a plan without a range exactly as before", () => {
    const plain = buildRacePlan(course, "Trail Running", { tempC: 12 }, 270, [], { aidStations: stations });
    expect(plain.range).toBeNull();
    const { range: _r, ...rest } = plan;
    const { range: _p, ...plainRest } = plain;
    expect(plainRest).toEqual({ ...rest, startTimeOfDay: null, schedule: plain.schedule });
  });
});

describe("estimateTargetTime", () => {
  it("names the race it used", () => {
    const best = trail("best", 25, "3:00:00", 900, 90);
    const r = estimateTargetTime(course, "Trail Running", null, [trail("x", 30, "4:00:00", 1200, 40), best]);
    expect(r.referenceRace.id).toBe("best");
  });
});

describe("withRangeWindows", async () => {
  const { withRangeWindows } = await import("../utils/schedule.js");
  const stations = [{ km: 10, name: "A", stopMinutes: 4, cutoff: "09:00" }, { km: 20, name: "B", stopMinutes: 4 }];
  const range = { aggressiveMinutes: 250, conservativeMinutes: 300 };
  const plan = buildRacePlan(course, "Trail Running", { tempC: 12 }, 270, [], { aidStations: stations, range, startTimeOfDay: "07:00" });

  it("makes each arrival window run from the aggressive arrival to the conservative one", () => {
    const s = withRangeWindows(plan.schedule, plan.range);
    const i = 1;
    expect(s.points[i].window.earlyClock).toBe(plan.range.aggressive.schedule.points[i].arrivalClock);
    expect(s.points[i].window.lateClock).toBe(plan.range.conservative.schedule.points[i].arrivalClock);
    expect(s.points[i].arrivalClock).toBe(plan.schedule.points[i].arrivalClock); // the point estimate stays
  });

  it("checks the cutoff against the conservative arrival", () => {
    const s = withRangeWindows(plan.schedule, plan.range);
    const slow = plan.range.conservative.schedule.points[1];
    const [h, m] = "09:00".split(":").map(Number);
    expect(s.points[1].cutoffMarginMinutes).toBeCloseTo(h * 60 + m - (7 * 60 + slow.arrivalMinutes), -0.5);
  });

  it("leaves a schedule without a range alone", () => {
    expect(withRangeWindows(plan.schedule, null)).toBe(plan.schedule);
  });
});
