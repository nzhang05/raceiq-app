import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { T } from "../constants.js";
import {
  MAP_STYLE_URL, TERRAIN_TILES, TERRAIN_ENCODING, TERRAIN_MAX_ZOOM, TERRAIN_ATTRIBUTION_URL,
  TERRAIN_EXAGGERATION, FLY_THROUGH_SECONDS, prefersReducedMotion,
} from "../lib/mapConfig.js";
import { routeFeatures, stationFeatures, courseBounds, bearingAt, easeBearing } from "../utils/courseGeo.js";
import { pointOnPath, nearestOnPath } from "../utils/scrub.js";

/*
  The plan page's 3D course map (docs/design-interactive-plan.md, section 3;
  issue #75): MapLibre GL over OpenFreeMap's base map, with Terrain Tiles
  elevation. Loaded on demand (CourseMapPanel imports it lazily), so other
  pages don't carry MapLibre.

  - `mode` "3d" tilts the camera over the terrain; "2d" is a flat, north-up
    map without terrain.
  - `scrubKm` / `onScrub`: the km shared with the profile, readout and pacing
    table (linked course scrubbing). Hovering the route sets it.
  - `playing`: fly through the course. The marker advances through `onScrub`
    and the camera follows behind it, turning with the route. With reduced
    motion the camera stays put and only the marker moves. Dragging or
    zooming the map stops it (`onPlayingChange(false)`).
  - `onFail(reason)`: no WebGL, or the base map didn't load. The panel then
    shows the 2D map instead.
*/
const PITCH_3D = 58;
const FOLLOW_PITCH = 56;
const FOLLOW_ZOOM = 12.7;
const LOAD_TIMEOUT_MS = 15000;

export default function CourseMap3D({ path, distanceKm, stations, height = 420, mode = "3d", scrubKm = null, onScrub, playing = false, onPlayingChange, onFail }) {
  const { t } = useTranslation();
  const P = (key, opts) => t(key, { ns: "plan", ...opts });
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const markerRef = useRef(null);
  const markerShown = useRef(false);
  const stationMarkersRef = useRef([]);
  const loadedRef = useRef(false);
  // The latest props, for MapLibre's own event handlers and the animation loop.
  const live = useRef({});
  live.current = { path, distanceKm, scrubKm, onScrub, playing, onPlayingChange, onFail, mode };

  // Create the map once.
  useEffect(() => {
    const bounds = courseBounds(path);
    let map;
    try {
      map = new maplibregl.Map({
        container: containerRef.current,
        style: MAP_STYLE_URL,
        bounds: bounds ?? undefined,
        fitBoundsOptions: { padding: 48 },
        pitch: mode === "3d" ? PITCH_3D : 0,
        maxPitch: 78,
        attributionControl: false,
        // Scrolling the page shouldn't zoom the map: Ctrl/⌘ + scroll does.
        cooperativeGestures: true,
        locale: {
          "NavigationControl.ZoomIn": P("view.map3d.zoomIn"),
          "NavigationControl.ZoomOut": P("view.map3d.zoomOut"),
          "NavigationControl.ResetBearing": P("view.map3d.resetBearing"),
          "AttributionControl.ToggleAttribution": P("view.map3d.credits"),
          "CooperativeGesturesHandler.WindowsHelpText": P("view.map3d.gestureWindows"),
          "CooperativeGesturesHandler.MacHelpText": P("view.map3d.gestureMac"),
          "CooperativeGesturesHandler.MobileHelpText": P("view.map3d.gestureMobile"),
          "Map.Title": P("view.map3d.label"),
        },
      });
    } catch {
      live.current.onFail?.("webgl");
      return undefined;
    }
    mapRef.current = map;
    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "top-right");
    map.addControl(new maplibregl.AttributionControl({
      compact: true,
      customAttribution: `<a href="${TERRAIN_ATTRIBUTION_URL}" target="_blank" rel="noopener">${P("view.map3d.terrainCredit")}</a>`,
    }), "bottom-right");

    // The base map must load. An error before its style has arrived means it
    // won't; a missing icon or font later doesn't count.
    const timer = setTimeout(() => { if (!loadedRef.current) live.current.onFail?.("timeout"); }, LOAD_TIMEOUT_MS);
    map.on("error", () => {
      if (loadedRef.current) return;
      let styled = false;
      try { styled = (map.getStyle()?.layers?.length ?? 0) > 0; } catch { styled = false; }
      if (!styled) live.current.onFail?.("load");
    });

    map.on("load", () => {
      loadedRef.current = true;
      clearTimeout(timer);
      // Elevation: one source for the terrain mesh, another for hillshading
      // (MapLibre recommends separate sources for the two).
      const dem = { type: "raster-dem", tiles: [TERRAIN_TILES], encoding: TERRAIN_ENCODING, tileSize: 256, maxzoom: TERRAIN_MAX_ZOOM };
      map.addSource("course-dem", dem);
      map.addSource("course-dem-shade", dem);
      // Labels stay above the shading and the route.
      const firstSymbol = map.getStyle().layers.find((l) => l.type === "symbol")?.id;
      map.addLayer({ id: "course-hillshade", type: "hillshade", source: "course-dem-shade", paint: { "hillshade-exaggeration": 0.45, "hillshade-shadow-color": "#3F4652" } }, firstSymbol);
      if (live.current.mode === "3d") map.setTerrain({ source: "course-dem", exaggeration: TERRAIN_EXAGGERATION });

      map.addSource("course-route", { type: "geojson", data: routeFeatures(path, distanceKm, stations) });
      map.addLayer({ id: "course-route-casing", type: "line", source: "course-route", layout: { "line-join": "round", "line-cap": "round" }, paint: { "line-color": "#FFFFFF", "line-width": 8 } });
      map.addLayer({ id: "course-route-line", type: "line", source: "course-route", layout: { "line-join": "round", "line-cap": "round" }, paint: { "line-color": ["get", "color"], "line-width": 4.5 } });
      // A wide, invisible line to catch the pointer near the route.
      map.addLayer({ id: "course-route-hit", type: "line", source: "course-route", paint: { "line-color": "#000000", "line-opacity": 0, "line-width": 26 } });

      // Numbered aid stations. Decorative here: the stations are listed, with
      // names, in the pacing table and the schedule.
      stationMarkersRef.current = stationFeatures(path, distanceKm, stations).map((f) => {
        const el = document.createElement("div");
        el.className = "course3d-station";
        el.setAttribute("aria-hidden", "true");
        el.textContent = String(f.properties.n);
        return new maplibregl.Marker({ element: el, opacityWhenCovered: "0.6" }).setLngLat(f.geometry.coordinates).addTo(map);
      });

      const el = document.createElement("div");
      el.className = "course3d-runner";
      el.setAttribute("aria-hidden", "true");
      // MapLibre fades a marker hidden behind terrain to almost nothing; the
      // runner stays visible, since following it is the point.
      markerRef.current = new maplibregl.Marker({ element: el, opacityWhenCovered: "0.85" });
      placeMarker(live.current.scrubKm);
    });

    // Hovering near the route scrubs it, as on the 2D map.
    map.on("mousemove", "course-route-hit", (e) => {
      if (live.current.playing) return;
      map.getCanvas().style.cursor = "pointer";
      const hit = nearestOnPath(live.current.path, e.lngLat.lat, e.lngLat.lng);
      if (hit) live.current.onScrub?.(hit.km);
    });
    map.on("mouseleave", "course-route-hit", () => {
      map.getCanvas().style.cursor = "";
      if (!live.current.playing) live.current.onScrub?.(null);
    });
    // Taking the camera stops a fly-through.
    const stop = (e) => { if (e.originalEvent && live.current.playing) live.current.onPlayingChange?.(false); };
    map.on("dragstart", stop);
    map.on("wheel", stop);
    map.on("touchstart", stop);

    return () => {
      clearTimeout(timer);
      stationMarkersRef.current.forEach((m) => m.remove());
      markerRef.current?.remove();
      markerShown.current = false;
      map.remove();
      mapRef.current = null;
      loadedRef.current = false;
    };
    // The map is built once per course; later changes go through the effects below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function placeMarker(km) {
    const map = mapRef.current, marker = markerRef.current;
    if (!map || !marker) return;
    const at = km != null ? pointOnPath(live.current.path, km) : null;
    if (!at) { marker.remove(); markerShown.current = false; return; }
    marker.setLngLat([at.lon, at.lat]);
    if (!markerShown.current) { marker.addTo(map); markerShown.current = true; }
  }

  // The shared km moves the runner marker.
  useEffect(() => { if (loadedRef.current) placeMarker(scrubKm); }, [scrubKm]);

  // The course or its stations changed (a what-if doesn't move them, but a
  // rebuilt plan might): redraw the route.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loadedRef.current) return;
    map.getSource("course-route")?.setData(routeFeatures(path, distanceKm, stations));
  }, [path, distanceKm, stations]);

  // 3D ⇄ 2D: terrain on or off, and the whole course framed again (after a
  // fly-through the camera is close in).
  const firstMode = useRef(true);
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (firstMode.current) { firstMode.current = false; return; }
    const apply = () => {
      map.setTerrain(mode === "3d" ? { source: "course-dem", exaggeration: TERRAIN_EXAGGERATION } : null);
      const bounds = courseBounds(live.current.path);
      const view = { pitch: mode === "3d" ? PITCH_3D : 0, bearing: 0, padding: 48, duration: prefersReducedMotion() ? 0 : 700 };
      if (bounds) map.fitBounds(bounds, view); else map.easeTo(view);
    };
    if (loadedRef.current) apply(); else map.once("load", apply);
  }, [mode]);

  // Fly-through: advance the shared km and, motion allowing, follow it.
  useEffect(() => {
    const map = mapRef.current;
    if (!playing || !map) return undefined;
    const reduced = prefersReducedMotion();
    const total = live.current.distanceKm;
    let km = live.current.scrubKm != null && live.current.scrubKm < total - 0.05 ? live.current.scrubKm : 0;
    let bearing = bearingAt(live.current.path, km);
    let last = performance.now();
    let frame;
    const tick = (now) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      km = Math.min(total, km + (total / FLY_THROUGH_SECONDS) * dt);
      live.current.onScrub?.(km);
      if (!reduced) {
        const at = pointOnPath(live.current.path, km);
        bearing = easeBearing(bearing, bearingAt(live.current.path, km), 45 * dt);
        // Aim at the ground under the runner, not at sea level below it, or
        // the runner sits well above the middle of the view on high ground.
        const ground = at ? map.queryTerrainElevation([at.lon, at.lat]) : null;
        if (at) map.jumpTo({ center: [at.lon, at.lat], bearing, pitch: FOLLOW_PITCH, zoom: FOLLOW_ZOOM, ...(Number.isFinite(ground) ? { elevation: ground } : {}) });
      }
      if (km >= total) { live.current.onPlayingChange?.(false); return; }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing]);

  return (
    <div
      ref={containerRef}
      className="course3d"
      style={{ height, borderRadius: 8, overflow: "hidden", border: `1px solid ${T.line}`, background: T.bg2 }}
    />
  );
}
