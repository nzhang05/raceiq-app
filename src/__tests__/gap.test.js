import { describe, it, expect } from "vitest";
import { flatEquivalentKm } from "../utils/gpx.js";
import { runningCostMultiplier } from "../utils/pace.js";

// 1 km of points every 5 m, with elevation from `ele(km)`.
const course = (ele) => Array.from({ length: 201 }, (_, i) => ({ cumKm: i * 0.005, ele: ele(i * 0.005) }));
const total = (feq) => feq.reduce((a, b) => a + b, 0);

describe("flatEquivalentKm (point-level GAP)", () => {
  it("leaves a flat km as 1 km", () => {
    expect(total(flatEquivalentKm(course(() => 500)))).toBeCloseTo(1, 6);
  });

  it("weights a steady 10% climb by the cost of 10%", () => {
    expect(total(flatEquivalentKm(course((km) => 500 + km * 100)))).toBeCloseTo(runningCostMultiplier(10), 1);
  });

  it("sees a km that climbs 100 m and descends 100 m, which nets 0%", () => {
    // Up for 500 m at +20%, down for 500 m at -20%: the net-grade model gave
    // no adjustment at all; the climb's cost far outweighs the descent's.
    const feq = total(flatEquivalentKm(course((km) => 500 + (km <= 0.5 ? km : 1 - km) * 200)));
    expect(feq).toBeGreaterThan(1.4);
  });

  it("needs elevation on every point", () => {
    expect(flatEquivalentKm([{ cumKm: 0, ele: 1 }, { cumKm: 0.01, ele: null }])).toBeNull();
  });
});
