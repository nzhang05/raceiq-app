import { buildSegments } from "./courseColors.js";
import { sanitizeAidStations } from "./aidStations.js";
import { pointOnPath } from "./scrub.js";

/*
  GeoJSON for the 3D course map (src/components/CourseMap3D.jsx). Pure: the
  map only draws what these return. Coordinates are [lon, lat], as GeoJSON
  and MapLibre expect; the course path stores { lat, lon, km }.
*/

// The route as one line per segment, each carrying its segment colour (the
// same S1… colours as the 2D map and the pacing table).
export function routeFeatures(path, distanceKm, stations) {
  const pts = Array.isArray(path) ? path.filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lon)) : [];
  if (pts.length < 2) return { type: "FeatureCollection", features: [] };
  const segments = buildSegments(distanceKm, stations);
  const features = segments.map((seg) => {
    // Each line runs exactly from its start km to its end km, so neighbours
    // meet without a gap.
    const start = pointOnPath(pts, seg.fromKm);
    const end = pointOnPath(pts, seg.toKm);
    const inner = pts.filter((p) => p.km > seg.fromKm && p.km < seg.toKm);
    const coords = [start, ...inner, end].filter(Boolean).map((p) => [p.lon, p.lat]);
    return {
      type: "Feature",
      properties: { index: seg.index, label: seg.label, color: seg.color },
      geometry: { type: "LineString", coordinates: coords },
    };
  }).filter((f) => f.geometry.coordinates.length >= 2);
  return { type: "FeatureCollection", features };
}

// Aid stations as numbered points.
export function stationFeatures(path, distanceKm, stations) {
  return sanitizeAidStations(stations, distanceKm)
    .map((s, i) => {
      const at = pointOnPath(path, s.km);
      return at && { type: "Feature", properties: { n: i + 1, name: s.name, km: s.km }, geometry: { type: "Point", coordinates: [at.lon, at.lat] } };
    })
    .filter(Boolean);
}

// [[west, south], [east, north]] around the course.
export function courseBounds(path) {
  const pts = (path ?? []).filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lon));
  if (!pts.length) return null;
  let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
  for (const p of pts) {
    w = Math.min(w, p.lon); e = Math.max(e, p.lon);
    s = Math.min(s, p.lat); n = Math.max(n, p.lat);
  }
  return [[w, s], [e, n]];
}

// Compass bearing (degrees, 0 = north, clockwise) of travel at `km`, measured
// over `spanKm` ahead and behind, so the fly-through camera turns smoothly
// rather than with every GPS wiggle.
export function bearingAt(path, km, spanKm = 0.4) {
  const a = pointOnPath(path, Math.max(0, km - spanKm));
  const b = pointOnPath(path, km + spanKm);
  if (!a || !b || (a.lat === b.lat && a.lon === b.lon)) return 0;
  const toRad = (d) => (d * Math.PI) / 180;
  const y = Math.sin(toRad(b.lon - a.lon)) * Math.cos(toRad(b.lat));
  const x = Math.cos(toRad(a.lat)) * Math.sin(toRad(b.lat)) - Math.sin(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.cos(toRad(b.lon - a.lon));
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

// Turn from one bearing toward another by at most `maxStep` degrees, the short
// way round: keeps the camera from swinging when the route doubles back.
export function easeBearing(from, to, maxStep) {
  const diff = ((to - from + 540) % 360) - 180;
  const step = Math.max(-maxStep, Math.min(maxStep, diff));
  return (from + step + 360) % 360;
}
