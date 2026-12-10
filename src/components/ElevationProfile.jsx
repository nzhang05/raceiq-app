import { useTranslation } from "react-i18next";
import { elevationAt, gradeAt } from "../utils/courseGrade.js";
import { useState, useEffect, useMemo } from "react";
import useChartWidth from "../lib/useChartWidth.js";
import { T, FONT_MONO, FONT_BODY } from "../constants.js";
import { gradeColor, GRADE_LEGEND } from "../utils/courseColors.js";

// Interactive elevation profile. Click to drop an aid station, drag a marker to
// move it, double-click to remove. Stations slice the course into labelled
// segments (S1, S2, …). Reads/writes the same aid-station state the form owns —
// the numeric rows below stay in sync.
//
// `colorByGradient` fills the band per slice on the diverging grade scale
// (descent → flat → climb) instead of a flat accent wash, so the shape of the
// course and how hard each part of it is read at the same time.
// `readOnly` drops the editing affordances for the generated-plan view.
export default function ElevationProfile({
  splits,
  distanceKm,
  elevationM,
  stations,
  onAdd,
  onMove,
  onRemove,
  colorByGradient = false,
  readOnly = false,
  // Linked scrubbing on the plan page (docs/design-interactive-plan.md): the
  // km under the pointer is owned by the page and shared with the map. With
  // `onScrub`, hover, touch-drag and the arrow keys move it.
  scrubKm = null,
  onScrub = null,
  scrubLabel = "",
  // The plan's smoothed elevation series ([[km, m], …]): when given, the
  // header's elevation and grade come from it (courseGrade.js), matching the
  // readout under the map. The chart itself stays drawn from the splits.
  elevations = null,
}) {
  const { t } = useTranslation();
  const [svgRef, W] = useChartWidth(640);
  const H = 190;
  const padL = 8;
  const padR = 8;
  const padT = 26;
  const padB = 22;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const [dragId, setDragId] = useState(null);
  const [hoverKm, setHoverKm] = useState(null);
  const linked = typeof onScrub === "function";
  const cursorKm = linked ? scrubKm : hoverKm;
  const setCursor = (km) => (linked ? onScrub(km) : setHoverKm(km));

  // Elevation points, anchored to km 0 and the finish so the band spans the plot.
  const points = useMemo(() => {
    const pts = (splits || []).filter((s) => s.elevM != null).map((s) => ({ km: s.km, elev: Number(s.elevM) }));
    if (pts.length < 2) return [];
    if (pts[0].km > 0.05) pts.unshift({ km: 0, elev: pts[0].elev });
    if (pts[pts.length - 1].km < distanceKm - 0.05) pts.push({ km: distanceKm, elev: pts[pts.length - 1].elev });
    return pts;
  }, [splits, distanceKm]);

  const hasProfile = points.length >= 2;

  const minElev = hasProfile ? Math.min(...points.map((p) => p.elev)) : 0;
  const maxElev = hasProfile ? Math.max(...points.map((p) => p.elev)) : 0;
  const elevRange = Math.max(maxElev - minElev, 1);

  const x = (km) => padL + (km / distanceKm) * plotW;
  const y = (elev) => padT + plotH - ((elev - minElev) / elevRange) * plotH;
  const elevAtKm = (km) => {
    if (!hasProfile) return minElev;
    for (let i = 1; i < points.length; i++) {
      if (km <= points[i].km) {
        const a = points[i - 1], b = points[i];
        const t = b.km === a.km ? 0 : (km - a.km) / (b.km - a.km);
        return a.elev + t * (b.elev - a.elev);
      }
    }
    return points[points.length - 1].elev;
  };

  function kmFromClientX(clientX) {
    const rect = svgRef.current.getBoundingClientRect();
    const px = ((clientX - rect.left) / rect.width) * W;
    const km = ((px - padL) / plotW) * distanceKm;
    return Math.max(0.1, Math.min(distanceKm - 0.1, Math.round(km * 10) / 10));
  }

  // Per-slice grade, used both to colour the band and to report the gradient
  // under the cursor. One entry per gap between elevation points.
  const slices = useMemo(() => {
    if (points.length < 2) return [];
    return points.slice(1).map((b, i) => {
      const a = points[i];
      const distM = (b.km - a.km) * 1000;
      const gradePct = distM > 0 ? ((b.elev - a.elev) / distM) * 100 : 0;
      return { a, b, gradePct };
    });
  }, [points]);

  // The header under the cursor: the same elevation and grade as the scrubbing
  // readout (courseGrade.js), from the smoothed series when there is one,
  // otherwise across a sliding 1 km window over the splits.
  const headerAt = (km) => {
    const course = { splits, elevations };
    return { km, elev: elevationAt(course, km) ?? Math.round(elevAtKm(km)), grade: gradeAt(course, km) ?? 0 };
  };

  // Drag handling via window listeners so the marker keeps tracking outside the SVG.
  useEffect(() => {
    if (dragId == null) return;
    function move(e) { onMove(dragId, kmFromClientX(e.clientX)); }
    function up() { setDragId(null); }
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    return () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); };
  }, [dragId]);

  // Valid, sorted stations for rendering markers and segment labels.
  const placed = useMemo(
    () => (stations || [])
      .map((s) => ({ ...s, kmNum: parseFloat(s.km) }))
      .filter((s) => !isNaN(s.kmNum) && s.kmNum > 0 && s.kmNum < distanceKm)
      .sort((a, b) => a.kmNum - b.kmNum),
    [stations, distanceKm]
  );

  const bandPoints = hasProfile
    ? `${padL},${padT + plotH} ` + points.map((p) => `${x(p.km)},${y(p.elev)}`).join(" ") + ` ${padL + plotW},${padT + plotH}`
    : null;
  const topLine = hasProfile ? points.map((p) => `${x(p.km)},${y(p.elev)}`).join(" ") : null;

  // Segment boundaries: [0, ...station kms, distance] → S1..Sn+1 midpoint labels.
  const bounds = [0, ...placed.map((s) => s.kmNum), distanceKm];

  if (!hasProfile) {
    return (
      <div style={{ border: `1px solid ${T.line}`, borderRadius: 4, padding: "18px 16px", background: T.bg2, fontFamily: "inherit", fontSize: 13, color: T.inkDim }}>
        {t("elevation.noProfile")}
      </div>
    );
  }

  return (
    <div style={{ border: `1px solid ${T.line}`, borderRadius: 4, background: T.bg2, overflow: "hidden", userSelect: "none" }}>
      {/* Readout header */}
      <div style={{ display: "flex", alignItems: "center", gap: 14, padding: "9px 12px", borderBottom: `1px solid ${T.line}`, fontFamily: FONT_MONO, fontSize: 11 }}>
        <span style={{ color: T.paper, fontWeight: 500 }}>{distanceKm} km</span>
        <span style={{ color: T.green }}>+{elevationM} m</span>
        <span style={{ color: T.inkDim }}>{t("elevation.altRange", { min: Math.round(minElev), max: Math.round(maxElev) })}</span>
        <span style={{ marginLeft: "auto", color: T.inkDim, fontSize: 11 }}>
          {cursorKm != null
            ? t("elevation.hoverReadout", headerAt(cursorKm))
            : t(linked ? "elevation.hintScrub" : readOnly ? "elevation.hintReadOnly" : "elevation.hint")}
        </span>
      </div>

      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        width="100%"
        height={H}
        // Linked: a focusable slider over the course, so the keyboard and
        // screen readers can scrub too (←/→ one km, Shift for five, Home/End).
        {...(linked ? {
          tabIndex: 0,
          role: "slider",
          "aria-label": t("elevation.scrubLabel"),
          "aria-valuemin": 0,
          "aria-valuemax": distanceKm,
          "aria-valuenow": cursorKm ?? 0,
          "aria-valuetext": cursorKm != null ? scrubLabel : t("elevation.hintScrub"),
          onKeyDown: (e) => {
            const stepKm = e.shiftKey ? 5 : 1;
            const at = cursorKm ?? 0;
            const next = { ArrowRight: at + stepKm, ArrowUp: at + stepKm, ArrowLeft: at - stepKm, ArrowDown: at - stepKm, Home: 0, End: distanceKm }[e.key];
            if (e.key === "Escape") { onScrub(null); return; }
            if (next == null) return;
            e.preventDefault();
            onScrub(Math.max(0, Math.min(distanceKm, Math.round(next * 10) / 10)));
          },
          // Touch: a horizontal drag scrubs; vertical swipes still scroll the page.
          onPointerDown: (e) => { if (e.pointerType !== "mouse") onScrub(kmFromClientX(e.clientX)); },
          onPointerMove: (e) => { if (e.pointerType !== "mouse" && e.buttons) onScrub(kmFromClientX(e.clientX)); },
        } : {})}
        className={linked ? "profile-scrub" : undefined}
        style={{ display: "block", cursor: readOnly ? "default" : "crosshair", touchAction: linked ? "pan-y" : undefined, outlineOffset: -2 }}
        onMouseMove={(e) => setCursor(kmFromClientX(e.clientX))}
        onMouseLeave={() => setCursor(null)}
      >
        <defs>
          <linearGradient id="elev-band" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={T.brass} stopOpacity="0.30" />
            <stop offset="100%" stopColor={T.brass} stopOpacity="0.03" />
          </linearGradient>
        </defs>

        {colorByGradient ? (
          // One filled quad per slice, on the diverging grade scale. Contiguous
          // by design — these are slices of one continuous area, not stacked
          // categories, so a spacer between them would read as a gap in the course.
          slices.map((s, i) => (
            <polygon
              key={`slice-${i}`}
              points={`${x(s.a.km)},${padT + plotH} ${x(s.a.km)},${y(s.a.elev)} ${x(s.b.km)},${y(s.b.elev)} ${x(s.b.km)},${padT + plotH}`}
              fill={gradeColor(s.gradePct)}
              fillOpacity="0.55"
            />
          ))
        ) : (
          <polygon points={bandPoints} fill="url(#elev-band)" />
        )}
        <polyline points={topLine} fill="none" stroke={T.paper} strokeWidth="1.5" strokeLinejoin="round" />
        {!readOnly && (
          <rect
            x={padL} y={padT} width={plotW} height={plotH}
            fill="transparent"
            style={{ cursor: "copy" }}
            onClick={(e) => onAdd(kmFromClientX(e.clientX))}
          />
        )}

        {/* Hover guide; linked, a firmer line and a dot on the profile */}
        {cursorKm != null && dragId == null && (
          <g style={{ pointerEvents: "none" }}>
            <line x1={x(cursorKm)} y1={padT} x2={x(cursorKm)} y2={padT + plotH} stroke={T.paper} strokeOpacity={linked ? 0.45 : 0.14} strokeWidth="1" />
            {linked && <circle cx={x(cursorKm)} cy={y(elevAtKm(cursorKm))} r="4.5" fill={T.paper} stroke={T.surface} strokeWidth="2" />}
          </g>
        )}

        {/* Segment labels */}
        {bounds.slice(0, -1).map((b0, i) => {
          const midKm = (b0 + bounds[i + 1]) / 2;
          return (
            <g key={`seg-${i}`} style={{ pointerEvents: "none" }}>
              <rect x={x(midKm) - 13} y={padT - 20} width={26} height={15} rx={2} fill={T.bg} stroke={T.line} />
              <text x={x(midKm)} y={padT - 9} textAnchor="middle" fill={T.ink} fontFamily={FONT_MONO} fontSize="10">
                S{i + 1}
              </text>
            </g>
          );
        })}

        {/* Station markers */}
        {placed.map((s) => (
          <g key={s.id ?? s.kmNum}>
            <line x1={x(s.kmNum)} y1={padT - 4} x2={x(s.kmNum)} y2={padT + plotH} stroke={T.brass} strokeWidth="1.5" strokeDasharray="3 2" style={{ pointerEvents: "none" }} />
            <circle
              cx={x(s.kmNum)} cy={y(elevAtKm(s.kmNum))} r="5"
              fill={T.brass} stroke={T.bg} strokeWidth="1.5"
              style={readOnly ? { pointerEvents: "none" } : { cursor: dragId === s.id ? "grabbing" : "grab" }}
              onPointerDown={readOnly ? undefined : (e) => { e.stopPropagation(); setDragId(s.id); }}
              onDoubleClick={readOnly ? undefined : (e) => { e.stopPropagation(); onRemove(s.id); }}
            />
            <text x={x(s.kmNum)} y={padT + plotH + 15} textAnchor="middle" fill={T.brass} fontFamily={FONT_MONO} fontSize="10">
              {s.kmNum}
            </text>
          </g>
        ))}
      </svg>

      {colorByGradient && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: "6px 12px", padding: "9px 12px", borderTop: `1px solid ${T.line}` }}>
          {GRADE_LEGEND.map(({ key, color }) => (
            <span key={key} style={{ display: "inline-flex", alignItems: "center", gap: 5, fontFamily: FONT_BODY, fontSize: 11, color: T.ink }}>
              <span style={{ width: 11, height: 11, borderRadius: 2, background: color, flexShrink: 0 }} />
              {t(`grade.${key}`)}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
