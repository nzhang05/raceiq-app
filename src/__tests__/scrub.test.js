import { describe, it, expect } from "vitest";
import { pointOnPath, nearestOnPath, pointReadout } from "../utils/scrub.js";
import { buildRacePlan } from "../utils/racePlan.js";

const path = [
  { lat: 45.0, lon: 6.0, km: 0 },
  { lat: 45.0, lon: 6.1, km: 7.9 },
  { lat: 45.1, lon: 6.1, km: 19 },
];

describe("map position along the course", () => {
  it("interpolates between the path points around a km, and clamps at the ends", () => {
    expect(pointOnPath(path, 3.95)).toEqual({ lat: 45, lon: 6.05 });
    expect(pointOnPath(path, -1)).toEqual({ lat: 45, lon: 6 });
    expect(pointOnPath(path, 99)).toEqual({ lat: 45.1, lon: 6.1 });
    expect(pointOnPath([], 3)).toBeNull();
  });

  it("finds the km of the nearest path point to a map position", () => {
    const hit = nearestOnPath(path, 45.0005, 6.1);
    expect(hit.km).toBe(7.9);
    expect(hit.metres).toBeLessThan(60);
  });
});

describe("what the plan expects at a point", () => {
  const splits = Array.from({ length: 21 }, (_, km) => ({ km, elevM: 500 + km * 20 }));
  const gpx = { name: "Climb", distanceKm: 20, elevationM: 400, path: [], splits };
  const aidStations = [{ id: "a", km: 10, name: "Halfway", water: true, food: true, stopMinutes: 5 }];
  const plan = buildRacePlan(gpx, "Trail Running", { tempC: 12 }, 150, [], { aidStations, startTimeOfDay: "23:00" });

  it("adds up moving time and the stops already passed, and reads the clock across midnight", () => {
    const before = pointReadout(plan, 9.9);
    const after = pointReadout(plan, 10.1);
    expect(after.elapsedMinutes - before.elapsedMinutes).toBeGreaterThanOrEqual(5); // the 5-minute stop
    const finish = pointReadout(plan, 20);
    expect(finish.elapsedMinutes).toBe(150);
    expect(finish.timeOfDay).toEqual({ clock: "01:30", dayOffset: 1 });
  });

  it("gives the elevation, carbs so far and the next aid station", () => {
    const r = pointReadout(plan, 4.5);
    expect(r.elevM).toBe(590);
    expect(r.nextStation).toEqual({ name: "Halfway", km: 10, inKm: 5.5 });
    expect(r.carbsG).toBeGreaterThan(0);
    expect(pointReadout(plan, 15).nextStation).toBeNull();
  });
});

describe("a course whose splits start after km 0", () => {
  it("still reaches the plan's moving time at the finish", () => {
    // Splits from km 1, as a GPX's first split often is: the pace solver starts there.
    const splits = Array.from({ length: 20 }, (_, i) => ({ km: i + 1, elevM: 400 + (i % 5) * 30 }));
    const plan = buildRacePlan({ name: "Late start", distanceKm: 20, elevationM: 300, path: [], splits }, "Trail Running", { tempC: 12 }, 180, [], {});
    expect(pointReadout(plan, 20).elapsedMinutes).toBe(180);
    expect(pointReadout(plan, 10).elapsedMinutes).toBeGreaterThan(60);
  });
});
