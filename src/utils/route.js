/*
  A race's route as a small outline for its card, in place of a photo.

  The shape comes from the race's own coordinates: an imported GPX/TCX file
  stores one lat/lon per split (see utils/gpx.js), which is plenty for a
  thumbnail. Sample races carry a hand-drawn `routeSketch` instead, already in
  0–100 units. Races with neither (entered by hand) get no outline, and the
  card shows its sport icon.

  Pure: returns points fitted into a `size` × `size` box with `pad` margin,
  preserving the aspect ratio, or null when there is nothing to draw.
*/
export function routeOutline(race, { size = 100, pad = 8 } = {}) {
  let pts = null;
  const coords = (race?.splits ?? []).filter((s) => Number.isFinite(s.lat) && Number.isFinite(s.lon));
  if (coords.length >= 3) {
    // Equirectangular projection: fine at race scale. Longitude shrinks with
    // latitude, and y grows downward on screen, so latitude is flipped.
    const midLat = coords.reduce((a, s) => a + s.lat, 0) / coords.length;
    const k = Math.cos((midLat * Math.PI) / 180);
    pts = coords.map((s) => [s.lon * k, -s.lat]);
  } else if (Array.isArray(race?.routeSketch) && race.routeSketch.length >= 2) {
    pts = race.routeSketch;
  }
  if (!pts) return null;

  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const minX = Math.min(...xs), maxX = Math.max(...xs);
  const minY = Math.min(...ys), maxY = Math.max(...ys);
  const span = Math.max(maxX - minX, maxY - minY) || 1;
  const scale = (size - pad * 2) / span;
  // Centre the shorter side so a north–south route doesn't hug the left edge.
  const offX = pad + (size - pad * 2 - (maxX - minX) * scale) / 2;
  const offY = pad + (size - pad * 2 - (maxY - minY) * scale) / 2;
  return pts.map(([x, y]) => [
    Math.round((offX + (x - minX) * scale) * 10) / 10,
    Math.round((offY + (y - minY) * scale) * 10) / 10,
  ]);
}

// SVG path data for an outline from routeOutline().
export function outlinePath(points) {
  return points.map(([x, y], i) => `${i ? "L" : "M"}${x} ${y}`).join(" ");
}
