import { useTranslation } from "react-i18next";
import { T, FONT_BODY, FONT_MONO } from "../constants.js";

/*
  What the plan expects at the point being scrubbed (pointReadout in
  src/utils/scrub.js), shown between the map and the elevation profile. It
  keeps its height when nothing is under the pointer, so the page doesn't jump.
  `readoutText` builds the same content as one sentence for screen readers.
*/
export function fmtElapsed(min) {
  if (min == null) return "—";
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}` : `0:${String(m).padStart(2, "0")}`;
}

function items(P, r) {
  const grade = r.gradePct != null ? `${r.gradePct > 0 ? "+" : ""}${r.gradePct}%` : null;
  return [
    { key: "where", label: P("view.scrub.where"), value: [`${r.km} km`, r.elevM != null ? `${r.elevM} m` : null, grade].filter(Boolean).join(" · ") },
    { key: "elapsed", label: P("view.scrub.elapsed"), value: fmtElapsed(r.elapsedMinutes) },
    r.timeOfDay && { key: "clock", label: P("view.scrub.clock"), value: r.timeOfDay.dayOffset > 0 ? P("view.scrub.clockDay", { clock: r.timeOfDay.clock, count: r.timeOfDay.dayOffset }) : r.timeOfDay.clock },
    r.carbsG != null && { key: "carbs", label: P("view.scrub.carbs"), value: `${r.carbsG} g` },
    { key: "next", label: P("view.scrub.next"), value: r.nextStation ? P("view.scrub.nextValue", { name: r.nextStation.name, km: r.nextStation.inKm }) : P("view.scrub.nextFinish") },
  ].filter(Boolean);
}

export function readoutText(P, r) {
  return r ? items(P, r).map((i) => `${i.label} ${i.value}`).join(", ") : "";
}

export default function CourseReadout({ readout }) {
  const { t } = useTranslation();
  const P = (key, opts) => t(key, { ns: "plan", ...opts });
  return (
    <div className="course-readout" style={{ minHeight: 52, display: "flex", alignItems: "center", gap: "6px 22px", flexWrap: "wrap", padding: "8px 12px", background: T.surface, border: `1px solid ${T.line}`, borderRadius: 4 }}>
      {readout ? items(P, readout).map((i) => (
        <span key={i.key} style={{ display: "inline-flex", flexDirection: "column", minWidth: 0 }}>
          <span style={{ fontFamily: FONT_BODY, fontSize: 11.5, color: T.inkDim }}>{i.label}</span>
          <span style={{ fontFamily: FONT_MONO, fontSize: 13.5, color: T.paper, whiteSpace: "nowrap" }}>{i.value}</span>
        </span>
      )) : (
        <span style={{ fontFamily: FONT_BODY, fontSize: 13, color: T.inkDim }}>{P("view.scrub.hint")}</span>
      )}
    </div>
  );
}
