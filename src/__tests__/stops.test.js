// @vitest-environment jsdom
import { describe, it, expect } from "vitest";
import { detectStops, parseTrackFile } from "../utils/gpx.js";
import { buildDebrief } from "../utils/analysis.js";

// A straight run north from (45, 6): `segments` is a list of [seconds, metres]
// stretches between consecutive track points.
function track(segments) {
  let t = Date.UTC(2026, 10, 29, 8, 0, 0);
  let km = 0;
  const pts = [{ lat: 45, lon: 6, time: t, cumKm: 0 }];
  for (const [sec, m] of segments) {
    t += sec * 1000;
    km += m / 1000;
    pts.push({ lat: 45 + km / 111, lon: 6, time: t, cumKm: km });
  }
  return pts;
}
const repeat = (n, seg) => Array.from({ length: n }, () => seg);

describe("detectStops", () => {
  it("finds an aid-station stop and reports where and how long", () => {
    // 2 km at 10 km/h (5 s per ~13.9 m), a 3-minute stop, then 1 km more.
    const pts = track([...repeat(720, [5, 2000 / 720]), ...repeat(36, [5, 0.3]), ...repeat(360, [5, 1000 / 360])]);
    const { stops, stoppedSec } = detectStops(pts);
    expect(stops).toHaveLength(1);
    expect(stops[0].km).toBeCloseTo(2, 1);
    expect(stops[0].sec).toBe(180);
    expect(stoppedSec).toBe(180);
  });

  it("does not count a slow, steep power-hike as stopped", () => {
    // 2.5 km/h, the slow end of a very steep climb.
    const { stops, stoppedSec } = detectStops(track(repeat(300, [5, 2500 / 720])));
    expect(stops).toEqual([]);
    expect(stoppedSec).toBe(0);
  });

  it("treats an auto-pause gap (time jump, no distance) as a stop", () => {
    const pts = track([...repeat(100, [5, 14]), [240, 5], ...repeat(100, [5, 14])]);
    expect(detectStops(pts).stops).toEqual([expect.objectContaining({ sec: 240 })]);
  });

  it("merges a stop broken by a few steps between tables", () => {
    const pts = track([...repeat(100, [5, 14]), ...repeat(12, [5, 0]), [5, 6], ...repeat(12, [5, 0]), ...repeat(100, [5, 14])]);
    const { stops } = detectStops(pts);
    expect(stops).toHaveLength(1);
    expect(stops[0].sec).toBe(120); // the 5 s of walking isn't counted as stopped
  });

  it("ignores very short pauses, like a quick drink on the move", () => {
    const pts = track([...repeat(100, [5, 14]), [6, 1], ...repeat(100, [5, 14])]);
    expect(detectStops(pts)).toMatchObject({ stops: [], stoppedSec: 0 });
  });

  it("doesn't mistake a 1-second recording's repeated positions for stops", () => {
    // Watches log every second but GPS positions update every few seconds, so
    // runs of points share coordinates. Hiking steadily at 4 km/h for 10 min,
    // with the position updating every 4 s: no stops.
    const segs = [];
    for (let i = 0; i < 600; i++) segs.push([1, i % 4 === 3 ? 4.44 : 0]);
    expect(detectStops(track(segs))).toMatchObject({ stops: [], stoppedSec: 0 });
  });

  it("still finds a real stop in a 1-second recording", () => {
    const move = (n) => Array.from({ length: n }, (_, i) => [1, i % 4 === 3 ? 11 : 0]); // ~10 km/h
    const pts = track([...move(400), ...Array.from({ length: 150 }, () => [1, 0.02]), ...move(400)]);
    const { stops } = detectStops(pts);
    expect(stops).toHaveLength(1);
    expect(stops[0].sec).toBeGreaterThanOrEqual(140);
    expect(stops[0].sec).toBeLessThanOrEqual(160);
  });

  it("finds nothing in a file without timestamps", () => {
    const pts = track(repeat(10, [5, 14])).map(({ time, ...p }) => p);
    expect(detectStops(pts)).toMatchObject({ stops: [], stoppedSec: 0 });
  });
});

describe("parseTrackFile moving pace", () => {
  it("takes a stop out of the split it falls in, and keeps the finish time elapsed", async () => {
    // 3 km at exactly 6:00/km with a 4-minute stop halfway through km 2.
    const pts = [];
    let t = Date.UTC(2026, 10, 29, 8, 0, 0);
    let km = 0;
    const add = () => pts.push(`<trkpt lat="${(45 + km / 111.195).toFixed(7)}" lon="6"><time>${new Date(t).toISOString()}</time></trkpt>`);
    add();
    for (let i = 0; i < 300; i++) {
      if (i === 150) { for (let j = 0; j < 24; j++) { t += 10000; add(); } } // 240 s standing still
      t += 3600; km += 0.01; add(); // 10 m every 3.6 s = 6:00/km
    }
    const gpx = `<?xml version="1.0"?><gpx version="1.1" xmlns="http://www.topografix.com/GPX/1/1"><trk><name>Stop test</name><trkseg>${pts.join("")}</trkseg></trk></gpx>`;
    const file = new File([gpx], "stop.gpx", { type: "application/gpx+xml" });
    if (!file.text) file.text = () => Promise.resolve(gpx);
    const r = await parseTrackFile(file, "Trail Running");

    expect(r.stops).toEqual([expect.objectContaining({ sec: 240 })]);
    expect(r.stops[0].km).toBeCloseTo(1.5, 1);
    expect(r.stoppedSec).toBe(240);
    // Every split is ~6:00/km moving; km 2 also records its stop and elapsed pace.
    for (const s of r.splits) expect(s.pace).toBeCloseTo(6, 1);
    const km2 = r.splits.find((s) => s.stopSec);
    expect(km2.stopSec).toBe(240);
    expect(km2.elapsedPace).toBeCloseTo(10, 1);
    expect(r.finishTime).toBe("22:00"); // 18 min running + 4 min stopped
  });
});


describe("stopped time in the debrief", () => {
  // A steady 2-hour run with even splits, so stops are the only story.
  const base = {
    sport: "Trail Running", finishTime: "2:00:00", tempC: 12,
    splits: Array.from({ length: 20 }, (_, i) => ({ km: i + 1, pace: 6, tempC: 12 })),
    fueling: { carbsPerHr: 70, sodiumPerHr: 400, fluidsPerHr: 500, caffeine: 0 },
  };

  it("names long aid-station time as a limiter, with a recommendation", () => {
    const d = buildDebrief({ ...base, stoppedSec: 600, stops: [{ km: 8, sec: 300 }, { km: 15, sec: 280 }] });
    const f = d.limiters.find((x) => x.key === "stops.long");
    expect(f.values).toEqual({ stopped: "10:00", count: 2, pct: 8 });
    expect(d.recs.some((r) => r.key === "rec.aidStations")).toBe(true);
  });

  it("stays quiet about a couple of quick refills", () => {
    const d = buildDebrief({ ...base, stoppedSec: 150, stops: [{ km: 10, sec: 90 }] });
    expect(d.limiters.some((x) => x.key === "stops.long")).toBe(false);
  });

  it("stays quiet when stops are a small share of a long race", () => {
    // 5 min over 2 h is 4%, under the 5% bar.
    const d = buildDebrief({ ...base, stoppedSec: 300, stops: [{ km: 10, sec: 300 }] });
    expect(d.limiters.some((x) => x.key === "stops.long")).toBe(false);
  });
});
