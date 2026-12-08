/*
  Elevation and grade at any km of a plan's course, for scrubbing: the readout
  under the map and the elevation profile's header both read them here, so
  they always agree.

  - With the course's elevation series (course.elevations, [[km, m], …],
    smoothed over 100 m and sampled every 50 m; see buildElevationTrack in
    gpx.js), the grade is measured across ±GRADE_HALF_WINDOW_KM around the
    point (200 m: steady enough to read on a rough trail, short enough to
    catch a steep pitch): it follows the terrain and changes smoothly.
  - Plans built before the series was kept have only the 1 km splits, whose
    elevations are single readings at each km mark. Their grade is measured
    across a sliding 1 km window centred on the point, interpolated, so it's
    coarse but doesn't jump at each km mark.

  Pacing doesn't use this: it stays on the 1 km splits.
*/
export const GRADE_HALF_WINDOW_KM = 0.1;
export const COARSE_HALF_WINDOW_KM = 0.5;

// [km, m] pairs from the elevation series, or from the splits when there's none.
function series(course) {
  const fine = Array.isArray(course?.elevations)
    ? course.elevations.filter((p) => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]))
    : [];
  if (fine.length >= 2) return { pts: fine, fine: true };
  const coarse = (course?.splits ?? [])
    .filter((s) => Number.isFinite(s.km) && s.elevM != null && Number.isFinite(Number(s.elevM)))
    .map((s) => [s.km, Number(s.elevM)]);
  // Splits start at the first km mark; the start sits at its elevation.
  if (coarse.length && coarse[0][0] > 0.05) coarse.unshift([0, coarse[0][1]]);
  return { pts: coarse, fine: false };
}

function interpolate(pts, km) {
  if (!pts.length) return null;
  if (km <= pts[0][0]) return pts[0][1];
  const last = pts[pts.length - 1];
  if (km >= last[0]) return last[1];
  let lo = 0, hi = pts.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (pts[mid][0] <= km) lo = mid; else hi = mid;
  }
  const [k0, e0] = pts[lo], [k1, e1] = pts[hi];
  return k1 === k0 ? e0 : e0 + ((km - k0) / (k1 - k0)) * (e1 - e0);
}

export function elevationAt(course, km) {
  const { pts } = series(course);
  const e = interpolate(pts, km);
  return e == null ? null : Math.round(e);
}

// Grade in percent, to one decimal; null without elevation data. Near the
// start or finish the window shifts inward rather than shrinking.
export function gradeAt(course, km) {
  const { pts, fine } = series(course);
  if (pts.length < 2 || !Number.isFinite(km)) return null;
  const half = fine ? GRADE_HALF_WINDOW_KM : COARSE_HALF_WINDOW_KM;
  const start = pts[0][0], end = pts[pts.length - 1][0];
  const span = Math.min(2 * half, end - start);
  if (span <= 0) return 0;
  const a = Math.max(start, Math.min(km - half, end - span));
  const b = a + span;
  const pct = ((interpolate(pts, b) - interpolate(pts, a)) / (span * 1000)) * 100;
  return Math.round(pct * 10) / 10;
}
