/*
  Where the 3D course map gets its tiles (docs/design-interactive-plan.md,
  section 3; issue #75). Free, with no account or key:

  - Base map: OpenFreeMap's "liberty" style (OpenStreetMap data).
  - Elevation: Terrain Tiles on AWS Open Data (Terrarium encoding), the
    Mapzen dataset. Use for display requires attribution, which the map shows.

  Both can be overridden with VITE_ variables, e.g. to try MapTiler, or to point
  at a local tile server when the real ones can't be reached (Claude's checks).
  These are public tile addresses, not secrets.
*/
const env = (typeof import.meta !== "undefined" && import.meta.env) || {};

export const MAP_STYLE_URL = env.VITE_MAP_STYLE_URL || "https://tiles.openfreemap.org/styles/liberty";

export const TERRAIN_TILES = env.VITE_TERRAIN_TILES || "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png";
export const TERRAIN_ENCODING = env.VITE_TERRAIN_ENCODING || "terrarium";
export const TERRAIN_MAX_ZOOM = 15;

// Where the elevation data's sources are credited (Mapzen's Joerd project).
export const TERRAIN_ATTRIBUTION_URL = "https://github.com/tilezen/joerd/blob/master/docs/attribution.md";

// How much taller than life the terrain is drawn: enough to read the climbs
// at course scale without turning hills into spikes.
export const TERRAIN_EXAGGERATION = 1.4;

// How long a fly-through of the whole course takes, in seconds.
export const FLY_THROUGH_SECONDS = 45;

export function webglSupported() {
  try {
    const canvas = document.createElement("canvas");
    return Boolean(canvas.getContext("webgl2") || canvas.getContext("webgl"));
  } catch {
    return false;
  }
}

export function prefersReducedMotion() {
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}
