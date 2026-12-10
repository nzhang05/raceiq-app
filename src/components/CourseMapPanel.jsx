import { Suspense, lazy, useState } from "react";
import { useTranslation } from "react-i18next";
import { T, FONT_BODY } from "../constants.js";
import CourseMap from "./CourseMap.jsx";
import { webglSupported } from "../lib/mapConfig.js";

// MapLibre is large: it loads only when a plan's course is shown in 3D.
const CourseMap3D = lazy(() => import("./CourseMap3D.jsx"));

const VIEW_KEY = "raceiq:courseView";
function savedView() {
  try { return localStorage.getItem(VIEW_KEY) === "2d" ? "2d" : "3d"; } catch { return "3d"; }
}
function saveView(v) {
  try { localStorage.setItem(VIEW_KEY, v); } catch { /* private mode: not remembered */ }
}

/*
  The plan page's course map (issue #75): the 3D map with a 3D/2D toggle and
  "Fly through", or the existing Leaflet map when WebGL is missing or the 3D
  map can't load. Linked scrubbing works the same either way. `playing` is
  owned by the page, so scrubbing the profile can stop a fly-through.
*/
export default function CourseMapPanel({ path, distanceKm, stations, height = 420, activeSegment, scrubKm, onScrub, playing, onPlayingChange }) {
  const { t } = useTranslation();
  const P = (key, opts) => t(key, { ns: "plan", ...opts });
  const [view, setView] = useState(savedView);
  const [failed, setFailed] = useState(() => (webglSupported() ? null : "webgl"));
  const hasPath = Array.isArray(path) && path.length > 1;

  if (!hasPath || failed) {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <CourseMap path={path} distanceKm={distanceKm} stations={stations} height={340} activeSegment={activeSegment} scrubKm={scrubKm} onScrub={onScrub} />
        {hasPath && failed && failed !== "webgl" && (
          <p role="status" style={{ margin: 0, fontFamily: FONT_BODY, fontSize: 13, color: T.inkDim }}>{P("view.map3d.fellBack")}</p>
        )}
      </div>
    );
  }

  const pick = (v) => {
    setView(v);
    saveView(v);
    if (v === "2d") onPlayingChange(false);
  };
  const seg = (on) => ({
    border: "none", borderRadius: 4, padding: "6px 14px", minHeight: 34, cursor: "pointer",
    fontFamily: FONT_BODY, fontSize: 13.5, fontWeight: 600,
    background: on ? T.brass : "transparent", color: on ? "#FFFFFF" : T.ink,
  });

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <div role="group" aria-label={P("view.map3d.viewLabel")} style={{ display: "inline-flex", gap: 4, padding: 3, border: `1px solid ${T.line}`, borderRadius: 6, background: T.surface }}>
          <button type="button" aria-pressed={view === "3d"} onClick={() => pick("3d")} style={seg(view === "3d")}>{P("view.map3d.view3d")}</button>
          <button type="button" aria-pressed={view === "2d"} onClick={() => pick("2d")} style={seg(view === "2d")}>{P("view.map3d.view2d")}</button>
        </div>
        {view === "3d" && (
          <button
            type="button"
            onClick={() => onPlayingChange(!playing)}
            style={{ display: "inline-flex", alignItems: "center", gap: 8, border: "none", borderRadius: 6, padding: "8px 14px", minHeight: 40, cursor: "pointer", fontFamily: FONT_BODY, fontSize: 14, fontWeight: 600, background: T.brass, color: "#FFFFFF" }}
          >
            <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
              {playing
                ? <><rect x="1.5" y="1" width="3" height="10" fill="currentColor" /><rect x="7.5" y="1" width="3" height="10" fill="currentColor" /></>
                : <path d="M2.5 1 L11 6 L2.5 11 Z" fill="currentColor" />}
            </svg>
            {playing ? P("view.map3d.pause") : P("view.map3d.fly")}
          </button>
        )}
      </div>
      <Suspense
        fallback={<div role="status" style={{ height, display: "flex", alignItems: "center", justifyContent: "center", border: `1px solid ${T.line}`, borderRadius: 8, background: T.bg2, fontFamily: FONT_BODY, fontSize: 14, color: T.inkDim }}>{P("view.map3d.loading")}</div>}
      >
        <CourseMap3D
          path={path}
          distanceKm={distanceKm}
          stations={stations}
          height={height}
          mode={view}
          scrubKm={scrubKm}
          onScrub={onScrub}
          playing={playing && view === "3d"}
          onPlayingChange={onPlayingChange}
          onFail={(reason) => { onPlayingChange(false); setFailed((f) => f ?? reason); }}
        />
      </Suspense>
    </div>
  );
}
