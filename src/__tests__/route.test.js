import { describe, it, expect } from "vitest";
import { routeOutline, outlinePath, compactRoute } from "../utils/route.js";
import { parseTargetClock, targetClockText } from "../utils/time.js";
import { SEED_RACES } from "../constants.js";

describe("routeOutline", () => {
  it("draws an imported race from its split coordinates, fitted inside the box", () => {
    const race = { splits: [
      { lat: 45.90, lon: 6.86 }, { lat: 45.92, lon: 6.88 }, { lat: 45.95, lon: 6.87 }, { lat: 45.93, lon: 6.84 },
    ] };
    const pts = routeOutline(race, { size: 100, pad: 8 });
    expect(pts).toHaveLength(4);
    for (const [x, y] of pts) {
      expect(x).toBeGreaterThanOrEqual(8); expect(x).toBeLessThanOrEqual(92);
      expect(y).toBeGreaterThanOrEqual(8); expect(y).toBeLessThanOrEqual(92);
    }
    // North is up: the northernmost split (lat 45.95) is the highest point.
    expect(pts[2][1]).toBe(Math.min(...pts.map((p) => p[1])));
  });

  it("prefers the route saved with an imported race", () => {
    const race = { route: [[45.9, 6.86], [45.95, 6.87], [45.93, 6.84]], splits: [{ km: 5, pace: 5 }] };
    expect(routeOutline(race)).toHaveLength(3);
  });

  it("thins a parsed course path to a small saved route, keeping both ends", () => {
    const path = Array.from({ length: 1500 }, (_, i) => ({ lat: 45 + i * 1e-4, lon: 6 + Math.sin(i / 50) * 1e-2, km: i / 100 }));
    const r = compactRoute(path, 150);
    expect(r.length).toBeLessThanOrEqual(151);
    expect(r[0]).toEqual([45, 6]);
    expect(r[r.length - 1][0]).toBeCloseTo(45.1499, 4);
    expect(compactRoute([{ lat: 1, lon: 2 }])).toBeNull();
    expect(compactRoute(undefined)).toBeNull();
  });

  it("uses a sample race's sketch, and gives up on a race with no route at all", () => {
    for (const r of SEED_RACES) expect(routeOutline(r)).not.toBeNull();
    expect(routeOutline({ splits: [{ km: 5, pace: 5 }] })).toBeNull();
    expect(routeOutline(null)).toBeNull();
  });

  it("turns points into SVG path data", () => {
    expect(outlinePath([[1, 2], [3, 4]])).toBe("M1 2 L3 4");
  });
});

describe("parseTargetClock", () => {
  it("reads two parts as hours and minutes, the way targets are typed", () => {
    expect(parseTargetClock("4:30")).toBe(270);
    expect(parseTargetClock("4:30:00")).toBe(270);
    expect(parseTargetClock("0:38:42")).toBeCloseTo(38.7, 5);
  });
  it("reads two parts whichever way is closer to the course estimate", () => {
    expect(parseTargetClock("52:00", 55)).toBe(52); // a 10K: 52 minutes
    expect(parseTargetClock("4:30", 300)).toBe(270); // an ultra: 4½ hours
    expect(parseTargetClock("46:30", 2700)).toBe(2790); // a 100-miler: 46½ hours
  });
  it("takes the French 4h30 and bare hours", () => {
    expect(parseTargetClock("4h30")).toBe(270);
    expect(parseTargetClock("4h")).toBe(240);
    expect(parseTargetClock("4")).toBe(240);
  });
  it("returns 0 for anything it can't read", () => {
    for (const bad of ["", "  ", "soon", "4:xx", "-1:00", null, undefined]) expect(parseTargetClock(bad)).toBe(0);
  });
  it("writes targets out in full", () => {
    expect(targetClockText(52)).toBe("0:52:00");
    expect(targetClockText(270)).toBe("4:30:00");
    expect(targetClockText(348.2)).toBe("5:48:12");
  });
});

describe("segment colours", () => {
  it("never gives two neighbouring segments the same colour, however many there are", async () => {
    const { buildSegments } = await import("../utils/courseColors.js");
    const stations = Array.from({ length: 12 }, (_, i) => ({ km: (i + 1) * 8, name: `A${i + 1}`, water: true, food: true }));
    const segs = buildSegments(110, stations);
    expect(segs).toHaveLength(13);
    for (let i = 1; i < segs.length; i++) expect(segs[i].color).not.toBe(segs[i - 1].color);
  });
});
