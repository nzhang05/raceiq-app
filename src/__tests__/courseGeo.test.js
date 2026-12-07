import { describe, it, expect } from "vitest";
import { routeFeatures, stationFeatures, courseBounds, bearingAt, easeBearing } from "../utils/courseGeo.js";

// A 10 km course heading east, then north.
const path = [
  { lat: 45.0, lon: 6.0, km: 0 },
  { lat: 45.0, lon: 6.0636, km: 5 },
  { lat: 45.045, lon: 6.0636, km: 10 },
];
const stations = [{ id: "a", km: 5, name: "Corner", water: true, food: true }];

describe("3D map geometry", () => {
  it("draws one line per segment, in its segment colour, meeting at the aid station", () => {
    const fc = routeFeatures(path, 10, stations);
    expect(fc.features).toHaveLength(2);
    const [s1, s2] = fc.features;
    expect(s1.properties).toMatchObject({ label: "S1", color: expect.stringMatching(/^#/) });
    expect(s2.properties.color).not.toBe(s1.properties.color);
    expect(s1.geometry.coordinates.at(-1)).toEqual(s2.geometry.coordinates[0]);
    expect(s1.geometry.coordinates[0]).toEqual([6.0, 45.0]); // [lon, lat]
  });

  it("places numbered stations on the route", () => {
    expect(stationFeatures(path, 10, stations)).toEqual([
      { type: "Feature", properties: { n: 1, name: "Corner", km: 5 }, geometry: { type: "Point", coordinates: [6.0636, 45.0] } },
    ]);
  });

  it("bounds the course and has nothing to draw without a path", () => {
    expect(courseBounds(path)).toEqual([[6.0, 45.0], [6.0636, 45.045]]);
    expect(courseBounds([])).toBeNull();
    expect(routeFeatures([], 10, stations).features).toEqual([]);
  });

  it("gives the direction of travel, east then north", () => {
    expect(bearingAt(path, 2)).toBeCloseTo(90, 0);
    expect(bearingAt(path, 8)).toBeCloseTo(0, 0);
  });

  it("turns the camera the short way round, a step at a time", () => {
    expect(easeBearing(350, 10, 5)).toBe(355);
    expect(easeBearing(10, 350, 5)).toBe(5);
    expect(easeBearing(90, 92, 5)).toBe(92);
  });
});
