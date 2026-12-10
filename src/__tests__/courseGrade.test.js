import { describe, it, expect } from "vitest";
import { elevationAt, gradeAt } from "../utils/courseGrade.js";
import { buildElevationTrack } from "../utils/gpx.js";
import { pointReadout } from "../utils/scrub.js";
import { buildRacePlan } from "../utils/racePlan.js";
import { solveWhatIf, planInputs } from "../utils/whatIf.js";

// A 3 km course: flat to 1.4 km, a 200 m pitch at 20%, then flat. Points every 10 m.
function track() {
  const pts = [];
  for (let m = 0; m <= 3000; m += 10) {
    const km = m / 1000;
    const ele = km < 1.4 ? 500 : km < 1.6 ? 500 + (km - 1.4) * 200 : 540;
    pts.push({ cumKm: km, ele, lat: 45, lon: 6 + km / 100 });
  }
  return pts;
}

describe("the course's elevation series", () => {
  it("samples smoothed elevation every 50 m", () => {
    const series = buildElevationTrack(track());
    expect(series[0]).toEqual([0, 500]);
    expect(series[1][0]).toBe(0.05);
    expect(series.at(-1)).toEqual([3, 540]);
    expect(series).toHaveLength(61);
  });

  it("smooths away a single bad altitude reading", () => {
    const pts = track();
    pts[50] = { ...pts[50], ele: 900 }; // a 400 m spike at 0.5 km
    const series = buildElevationTrack(pts);
    expect(Math.max(...series.filter(([km]) => km < 1).map(([, e]) => e))).toBeLessThan(545);
  });

  it("is empty without elevation", () => {
    expect(buildElevationTrack(track().map((p) => ({ ...p, ele: null })))).toEqual([]);
  });
});

describe("grade while scrubbing", () => {
  const fine = { elevations: buildElevationTrack(track()), splits: [] };
  // The same course as 1 km splits: one reading at each km mark.
  const coarse = { splits: [{ km: 1, elevM: 500 }, { km: 2, elevM: 540 }, { km: 3, elevM: 540 }] };

  it("finds a short steep pitch in the middle of a km, which the 1 km splits average away", () => {
    expect(gradeAt(fine, 1.5)).toBeGreaterThan(15);
    expect(gradeAt(fine, 1.0)).toBe(0);
    expect(gradeAt(fine, 2.5)).toBe(0);
    expect(gradeAt(coarse, 1.5)).toBeCloseTo(4, 0); // 40 m over 1 km
  });

  it("changes smoothly across a km mark on older plans, rather than jumping", () => {
    const before = gradeAt(coarse, 1.95), after = gradeAt(coarse, 2.05);
    expect(Math.abs(after - before)).toBeLessThan(1);
  });

  it("gives elevation from the same source, and nothing without elevation data", () => {
    expect(elevationAt(fine, 1.5)).toBe(520);
    expect(elevationAt(coarse, 1.5)).toBe(520);
    expect(gradeAt({ splits: [] }, 1)).toBeNull();
  });
});

describe("a plan keeps its elevation series", () => {
  const pts = track();
  const gpx = { name: "Pitch", distanceKm: 3, elevationM: 40, path: [], elevations: buildElevationTrack(pts), splits: [{ km: 1, elevM: 500 }, { km: 2, elevM: 540 }, { km: 3, elevM: 540 }] };
  const plan = { ...buildRacePlan(gpx, "Trail Running", { tempC: 12 }, 20, [], {}), inputs: planInputs({ sport: "Trail Running", weather: { tempC: 12 }, races: [], options: {} }), id: "p" };

  it("in the saved course, the scrubbing readout and a what-if", () => {
    expect(plan.course.elevations).toEqual(gpx.elevations);
    expect(pointReadout(plan, 1.5).gradePct).toBeGreaterThan(15);
    expect(solveWhatIf(plan, 24, []).course.elevations).toEqual(gpx.elevations);
  });
});
