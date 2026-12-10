import { useState, useMemo, useEffect, useRef, useDeferredValue } from "react";
import { Trans, useTranslation } from "react-i18next";
import { T, R, FONT_DISPLAY, FONT_BODY, FONT_MONO } from "../constants.js";
import { Recommendation } from "./ui.jsx";
import i18n from "../i18n/index.js";
import { recText, legNoteText, fuelNoteText } from "../i18n/render.js";
import CourseMapPanel from "./CourseMapPanel.jsx";
import WhatIfSlider from "./WhatIfSlider.jsx";
import { canWhatIf, solveWhatIf, keepWhatIf } from "../utils/whatIf.js";
import CourseReadout, { readoutText } from "./CourseReadout.jsx";
import { pointReadout } from "../utils/scrub.js";
import ElevationProfile from "./ElevationProfile.jsx";
import { buildSegments } from "../utils/courseColors.js";
import { tallyKit, tallyDropBags } from "../utils/fuelKit.js";
import { printPlan } from "../utils/planPdf.js";
import { printCrewSheet } from "../utils/crewPdf.js";
import { withRangeWindows } from "../utils/schedule.js";
import { fmtMinSec } from "../utils/clock.js";
import FuelItemPicker from "./FuelItemPicker.jsx";
import WhyLink from "./WhyLink.jsx";
import { fluidsText, caffeineText, sodiumText } from "../utils/nutritionText.js";
import { evidenceFor } from "../evidence/registry.js";
import { useNarrative } from "../hooks/useNarrative.js";

function fmtPace(minPerKm) {
  if (!minPerKm || minPerKm <= 0) return "—";
  return fmtMinSec(minPerKm);
}

function labelColor(label) {
  if (label === "CLIMB") return T.brass;
  if (label === "DESCENT") return T.green;
  return T.inkDim;
}

function fmtDuration(min) {
  if (min == null || min <= 0) return "—";
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}` : `${m} min`;
}

// Tiny provenance chip on each nutrition row: where the number came from.
function SourceTag({ source }) {
  const { t } = useTranslation();
  const colors = { manual: T.green, ai: T.brass, history: T.brass, generic: T.inkDim };
  const color = colors[source];
  if (!color) return null;
  const s = { text: t(`source.${source}`, { ns: "plan" }), color };
  return (
    <span style={{ fontFamily: FONT_MONO, fontSize: 11, letterSpacing: 0.5, color: s.color, border: `1px solid ${s.color}`, borderRadius: 2, padding: "1px 4px", opacity: 0.85 }}>
      {s.text}
    </span>
  );
}

function KitProgress({ label, value, target, unit }) {
  const pct = target > 0 ? Math.min(1, value / target) : value > 0 ? 1 : 0;
  const met = target > 0 && value >= target;
  const barColor = met ? T.green : T.brass;
  return (
    <div style={{ marginBottom: 12 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 5 }}>
        <span style={{ fontFamily: FONT_MONO, fontSize: 12.5, letterSpacing: 0.1, color: T.inkDim }}>{label.toUpperCase()}</span>
        <span style={{ fontFamily: FONT_MONO, fontSize: 12, color: met ? T.green : T.paper }}>
          {value}<span style={{ color: T.inkDim }}> / {target} {unit}</span>
        </span>
      </div>
      <div style={{ height: 5, borderRadius: 3, background: T.line, overflow: "hidden" }}>
        <div style={{ width: `${pct * 100}%`, height: "100%", background: barColor, transition: "width 160ms ease" }} />
      </div>
    </div>
  );
}

const RANGE_ENDS = ["conservative", "predicted", "aggressive"];

export default function RacePlanView({ plan: savedPlan, allRaces, onBack, onLogRace, onAskCoach, onKitChange, onKeepTarget }) {
  const { t } = useTranslation();
  const P = (key, opts) => t(key, { ns: "plan", ...opts });
  // Goal range (#22): the plan is solved for each end, and the selector
  // switches everything that depends on the target. Plans saved before the
  // range existed have none and show as before.
  const savedRange = savedPlan.range ?? null;
  const [end, setEnd] = useState("predicted");
  // "What if I finish in…" (docs/design-interactive-plan.md): the plan
  // re-solved for another target. Null shows the plan as saved. The re-solve
  // reads the deferred value, so the slider stays smooth on a long course.
  const whatIfOn = canWhatIf(savedPlan);
  const [whatIf, setWhatIf] = useState(null);
  const deferredWhatIf = useDeferredValue(whatIf);
  const exploring = whatIfOn && deferredWhatIf != null && deferredWhatIf !== savedPlan.targetMinutes;
  const whatIfPlan = useMemo(
    () => (exploring ? solveWhatIf(savedPlan, deferredWhatIf, allRaces) : null),
    [exploring, savedPlan, deferredWhatIf, allRaces]
  );
  // While exploring, the slider stands in for the goal range.
  const range = exploring ? null : savedRange;
  const plan = useMemo(
    () => whatIfPlan ?? (savedRange && !whatIfOn && end !== "predicted" ? { ...savedPlan, ...savedRange[end] } : savedPlan),
    [whatIfPlan, savedPlan, savedRange, whatIfOn, end]
  );
  const keepTarget = onKeepTarget && whatIfOn
    ? () => { onKeepTarget(keepWhatIf(savedPlan, whatIf, allRaces)); setWhatIf(null); }
    : null;
  const { course, targetClock, pacing, pacingSections, nutrition, carryPlan, recommendations, referenceRace, weather, raceDate,
          stations, stopMinutes, movingClock, stopBudgetExceeded } = plan;
  const schedule = useMemo(() => withRangeWindows(plan.schedule, range), [plan.schedule, range]);
  const rangeText = range ? t("view.range.sub", { ns: "plan", fast: range.aggressive.targetClock, slow: range.conservative.targetClock }) : null;

  // Rule-engine recommendations render immediately; the analysis — which reads
  // this athlete's full race history against this course and forecast —
  // replaces them once it arrives, and is skipped entirely when the athlete is
  // signed out or the service is unavailable.
  const args = useMemo(() => ({ plan: savedPlan, races: allRaces ?? [] }), [savedPlan, allRaces]);
  const { narrative, status } = useNarrative("plan", args);
  const shownRecs = narrative?.recommendations?.length ? narrative.recommendations : recommendations;
  const narrativeNote = status === "loading" ? t("debrief.analysing") : status === "ready" ? t("debrief.aiAnalysis") : null;

  // Segment colours are shared with the map, so a row in the pacing table and a
  // line on the course are recognisably the same segment.
  const segments = useMemo(
    () => buildSegments(course.distanceKm, course.stations ?? []),
    [course.distanceKm, course.stations]
  );
  const [showProfile, setShowProfile] = useState(true);
  const [activeSegment, setActiveSegment] = useState(null);
  // Linked scrubbing (docs/design-interactive-plan.md, section 2): the km
  // under the pointer, shared by the map, the profile and the pacing table.
  // The readout follows the plan on screen.
  const [scrubKm, setScrubKm] = useState(null);
  // A fly-through of the 3D map (CourseMapPanel). Scrubbing the profile stops it.
  const [flying, setFlying] = useState(false);
  const scrubFromProfile = (km) => { setFlying(false); setScrubKm(km); };
  const readout = useMemo(() => (scrubKm != null ? pointReadout(plan, scrubKm) : null), [plan, scrubKm]);

  // The kit is saved with the plan (plan.kit), the athlete's own items
  // included; it used to reset on every reload.
  const [kitQty, setKitQty] = useState(() => plan.kit?.quantities ?? {});
  const [customKit, setCustomKit] = useState(() => plan.kit?.custom ?? []);
  const kit = useMemo(() => tallyKit(kitQty, customKit), [kitQty, customKit]);
  const bumpKit = (key, delta) =>
    setKitQty((prev) => ({ ...prev, [key]: Math.max(0, (prev[key] || 0) + delta) }));
  const bumpCustom = (id, delta) =>
    setCustomKit((prev) => prev.map((c) => (c.id === id ? { ...c, qty: Math.max(0, (c.qty || 0) + delta) } : c)));
  const removeCustom = (id) => setCustomKit((prev) => prev.filter((c) => c.id !== id));
  const addCustom = (item) => setCustomKit((prev) => [...prev, item]);
  // Report changes after a pause, so a run of + taps is one save.
  const kitLoaded = useRef(false);
  useEffect(() => {
    if (!kitLoaded.current) { kitLoaded.current = true; return undefined; }
    if (!onKitChange) return undefined;
    const id = setTimeout(() => onKitChange({ quantities: kitQty, custom: customKit }), 600);
    return () => clearTimeout(id);
  }, [kitQty, customKit]);

  // What the kit should add up to: the carry-plan race total when aid stations were
  // set, otherwise the whole-race target derived from per-hour rates × duration.
  // Fuel is consumed while moving, so the whole-race fallback target uses moving
  // time rather than elapsed — on an ultra those differ by hours.
  const hours = (plan.movingMinutes ?? plan.targetMinutes ?? 0) / 60;
  const kitTargets = carryPlan?.totals ?? {
    carbsG: Math.round((nutrition.carbsTargetNum ?? 0) * hours),
    fluidsMl: Math.round((nutrition.fluidsMlHr ?? 0) * hours),
    sodiumMg: Math.round((nutrition.sodiumMgHr ?? 0) * hours),
  };

  // What's staged in drop bags, kept strictly separate from what's on the body:
  // adding them together would tell an athlete they're carrying 900 g of carbs
  // when 700 of it is in a truck at km 80.
  const dropBags = useMemo(() => tallyDropBags(stations ?? []), [stations]);

  const elev = course.elevationM || 0;
  const profileLabel = t(`view.profile.${elev > 800 ? "mountain" : elev > 300 ? "hilly" : "rolling"}`, { ns: "plan" });

  const summaryCards = [
    {
      label: t("view.summary.targetTime", { ns: "plan" }),
      value: targetClock,
      // The split is the honest disclosure that Phase 1 changed what the target
      // means: it is elapsed time, and stopping costs it.
      sub: stopMinutes > 0 ? t("view.summary.movingSub", { ns: "plan", moving: movingClock, stopped: Math.round(stopMinutes) }) : undefined,
      sub2: rangeText ?? undefined,
      accent: T.brass,
      why: "target",
    },
    { label: t("view.summary.courseProfile", { ns: "plan" }), value: profileLabel, sub: t("view.elevGain", { ns: "plan", elevationM: course.elevationM ?? 0 }), accent: T.paper },
    { label: t("view.summary.conditions", { ns: "plan" }), value: weather?.tempC != null ? `${weather.tempC}°C` : "—", sub: weather?.wind != null ? t("view.windSub", { ns: "plan", wind: weather.wind }) : undefined, accent: T.paper },
    plan.referenceRaces?.length > 1
      ? { label: t("view.summary.basedOn", { ns: "plan" }), value: t("view.summary.basedOnCount", { ns: "plan", count: plan.referenceRaces.length }), sub: t("view.referencesSub", { ns: "plan" }), accent: T.paper }
      : { label: t("view.summary.basedOn", { ns: "plan" }), value: referenceRace ? referenceRace.name : t("view.genericPace", { ns: "plan" }), sub: referenceRace ? t("view.referenceSub", { ns: "plan", finishTime: referenceRace.finishTime, distanceKm: referenceRace.distanceKm }) : undefined, accent: T.paper },
  ];

  return (
    <div>
      {/* Header */}
      <div style={{ marginBottom: 28 }}>
        <div style={{ fontFamily: FONT_MONO, fontSize: 12.5, letterSpacing: 0.1, color: T.inkDim, marginBottom: 8 }}>
          {t("view.eyebrow", { ns: "plan" })} · {raceDate ?? ""}
        </div>
        <h1 style={{ fontFamily: FONT_DISPLAY, fontSize: 36, fontWeight: 600, margin: "0 0 4px", color: T.paper }}>
          {course.name}
        </h1>
        <div style={{ fontFamily: FONT_MONO, fontSize: 13, color: T.inkDim }}>
          {course.distanceKm} km · +{course.elevationM ?? 0}m
        </div>
      </div>

      {/* Summary cards */}
      <div className="plan-stats" style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 12, marginBottom: 32 }}>
        {summaryCards.map(({ label, value, sub, sub2, accent, why }) => (
          <div key={label} style={{ background: T.bg2, border: `1px solid ${T.line}`, borderRadius: 4, padding: "16px 18px" }}>
            <div style={{ fontFamily: FONT_MONO, fontSize: 12.5, letterSpacing: 0.1, color: T.inkDim, marginBottom: 8 }}>{label.toUpperCase()}</div>
            <div style={{ fontFamily: FONT_DISPLAY, fontSize: 22, fontWeight: 600, color: accent, lineHeight: 1.1 }}>{value}</div>
            {sub && <div style={{ fontFamily: FONT_MONO, fontSize: 12.5, color: T.inkDim, marginTop: 4 }}>{sub}</div>}
            {sub2 && <div style={{ fontFamily: FONT_MONO, fontSize: 12.5, color: T.ink, marginTop: 4 }}>{sub2}</div>}
            {why && <div style={{ marginTop: 6 }}><WhyLink sources={evidenceFor(why)} /></div>}
          </div>
        ))}
      </div>

      {whatIfOn && (
        <WhatIfSlider
          targetMinutes={savedPlan.targetMinutes}
          range={savedRange}
          value={whatIf}
          onChange={setWhatIf}
          onReset={() => setWhatIf(null)}
          onKeep={keepTarget}
          missedCutoffs={exploring ? (plan.schedule?.points ?? []).filter((p) => p.atCutoffRisk).length : 0}
        />
      )}

      {!whatIfOn && range && (
        <div style={{ marginBottom: 32 }}>
          <div
            role="radiogroup"
            aria-label={t("view.range.label", { ns: "plan" })}
            onKeyDown={(e) => {
              const step = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
              if (!step) return;
              e.preventDefault();
              const next = RANGE_ENDS[(RANGE_ENDS.indexOf(end) + step + RANGE_ENDS.length) % RANGE_ENDS.length];
              setEnd(next);
              e.currentTarget.querySelector(`[data-end="${next}"]`)?.focus();
            }}
            className="range-switch" style={{ display: "inline-flex", border: `1px solid ${T.line}`, borderRadius: 999, padding: 3, background: T.surface, maxWidth: "100%" }}>
            {RANGE_ENDS.map((k) => {
              const on = end === k;
              const clock = k === "predicted" ? savedPlan.targetClock : range[k].targetClock;
              return (
                <button
                  key={k}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  tabIndex={on ? 0 : -1}
                  data-end={k}
                  onClick={() => setEnd(k)}
                  style={{ border: "none", borderRadius: 999, padding: "7px 14px", cursor: "pointer", background: on ? T.brass : "transparent", color: on ? "#fff" : T.ink, fontFamily: FONT_BODY, fontSize: 14, fontWeight: on ? 600 : 500, lineHeight: 1.2, minWidth: 0 }}
                >
                  {t(`view.range.${k}`, { ns: "plan" })}
                  <span style={{ display: "block", fontFamily: FONT_MONO, fontSize: 12, fontWeight: 400, opacity: on ? 0.9 : 0.75 }}>{clock}</span>
                </button>
              );
            })}
          </div>
          <div style={{ fontFamily: FONT_BODY, fontSize: 13, color: T.inkDim, marginTop: 8, lineHeight: 1.5 }}>
            {t("view.whatIf.rebuild", { ns: "plan" })}{" "}
            {range.source === "races" ? t("view.range.fromRaces", { ns: "plan", count: range.raceCount }) : t(`view.range.${range.source === "custom" ? "custom" : range.source === "ai" ? "ai" : "default"}`, { ns: "plan" })}
          </div>
        </div>
      )}

      {/* Course */}
      {course.path?.length > 1 && (
        <div style={{ marginBottom: 36 }}>
          <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 12, flexWrap: "wrap", marginBottom: 14, paddingBottom: 10, borderBottom: `1px solid ${T.line}` }}>
            <div style={{ fontFamily: FONT_DISPLAY, fontSize: 20, fontWeight: 600, color: T.paper }}>{t("view.course.title", { ns: "plan" })}</div>
            <button
              onClick={() => setShowProfile((v) => !v)}
              style={{ fontFamily: FONT_MONO, fontSize: 11, letterSpacing: 0.5, padding: "6px 11px", borderRadius: 3, border: `1px solid ${T.line}`, background: "transparent", color: T.inkDim, cursor: "pointer" }}
            >
              {t(showProfile ? "view.course.hideElevation" : "view.course.showElevation", { ns: "plan" })}
            </button>
          </div>
          <p style={{ fontFamily: FONT_BODY, fontSize: 13.5, color: T.inkDim, margin: "0 0 16px", lineHeight: 1.5 }}>
            {t("view.course.sub", { ns: "plan", count: segments.length })}
            {showProfile ? t("view.course.gradientNote", { ns: "plan" }) : ""}
          </p>

          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <CourseMapPanel
              path={course.path}
              distanceKm={course.distanceKm}
              stations={course.stations ?? []}
              height={420}
              activeSegment={activeSegment}
              scrubKm={scrubKm}
              onScrub={setScrubKm}
              playing={flying}
              onPlayingChange={setFlying}
            />
            <CourseReadout readout={readout} />
            {showProfile && (
              <ElevationProfile
                splits={course.splits ?? []}
                distanceKm={course.distanceKm}
                elevationM={course.elevationM}
                stations={course.stations ?? []}
                colorByGradient
                readOnly
                scrubKm={scrubKm}
                onScrub={scrubFromProfile}
                elevations={course.elevations}
                scrubLabel={readoutText(P, readout, i18n.language)}
              />
            )}
          </div>
        </div>
      )}

      {/* Stop-budget guard — the plan had to clamp the athlete's aid-station time. */}
      {stopBudgetExceeded && (
        <div style={{ background: "rgba(192,57,43,0.08)", border: `1px solid ${T.ember}`, borderRadius: 4, padding: "14px 18px", marginBottom: 28 }}>
          <div style={{ fontFamily: FONT_BODY, fontSize: 14, color: T.ember, lineHeight: 1.5 }}>
            {t("view.schedule.stopBudgetExceeded", { ns: "plan", stopped: Math.round(stopMinutes), target: targetClock })}
          </div>
        </div>
      )}

      {/* Race Schedule — wall-clock arrivals. Only exists once a start time is set. */}
      {schedule && (
        <div style={{ marginBottom: 36 }}>
          <div style={{ display: "flex", alignItems: "baseline", gap: 10, flexWrap: "wrap", marginBottom: 6, paddingBottom: 10, borderBottom: `1px solid ${T.line}` }}>
            <div style={{ fontFamily: FONT_DISPLAY, fontSize: 20, fontWeight: 600, color: T.paper }}>
              {t("view.schedule.title", { ns: "plan" })}
            </div>
            <span style={{ fontFamily: FONT_MONO, fontSize: 12.5, color: T.inkDim }}>
              {t("view.schedule.startFinish", { ns: "plan", start: schedule.startClock, finish: schedule.finishClock })}
              {schedule.finishDayOffset > 0 ? ` (+${schedule.finishDayOffset}d)` : ""}
            </span>
          </div>
          <p style={{ fontFamily: FONT_BODY, fontSize: 13.5, color: T.inkDim, margin: "0 0 16px", lineHeight: 1.5 }}>
            {t("view.schedule.sub", { ns: "plan" })}
            {range ? ` ${t("view.range.scheduleNote", { ns: "plan" })}` : ""}
          </p>

          <div style={{ display: "grid", gridTemplateColumns: "1.4fr 0.6fr 1.2fr 0.7fr 0.8fr 1fr", gap: 8, padding: "0 0 8px", borderBottom: `1px solid ${T.line}`, fontFamily: FONT_MONO, fontSize: 10, letterSpacing: 0.7, color: T.inkDim }}>
            <div>{t("view.schedule.colPoint", { ns: "plan" })}</div>
            <div>{t("view.schedule.colKm", { ns: "plan" })}</div>
            <div>{t("view.schedule.colArrive", { ns: "plan" })}</div>
            <div>{t("view.schedule.colStop", { ns: "plan" })}</div>
            <div>{t("view.schedule.colDepart", { ns: "plan" })}</div>
            <div>{t("view.schedule.colCutoff", { ns: "plan" })}</div>
          </div>

          {schedule.points.map((pt, i) => (
            <div key={i} style={{ display: "grid", gridTemplateColumns: "1.4fr 0.6fr 1.2fr 0.7fr 0.8fr 1fr", gap: 8, padding: "11px 0", borderBottom: `1px solid ${T.line}22`, alignItems: "baseline" }}>
              <div>
                <div style={{ fontFamily: FONT_BODY, fontSize: 14, color: T.paper }}>
                  {pt.name}
                  {pt.inDarkness && <span title={t("view.schedule.dark", { ns: "plan" })} style={{ marginLeft: 6 }}>🌙</span>}
                </div>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 3 }}>
                  {pt.crewAccess && <span style={{ fontFamily: FONT_MONO, fontSize: 9, letterSpacing: 0.4, color: T.green, border: `1px solid ${T.green}`, borderRadius: 2, padding: "0 4px", opacity: 0.85 }}>{t("view.schedule.crew", { ns: "plan" })}</span>}
                  {pt.dropBag && <span style={{ fontFamily: FONT_MONO, fontSize: 9, letterSpacing: 0.4, color: T.brass, border: `1px solid ${T.brassDim}`, borderRadius: 2, padding: "0 4px", opacity: 0.85 }}>{t("view.schedule.bag", { ns: "plan" })}</span>}
                  {pt.sleepMinutes > 0 && <span style={{ fontFamily: FONT_MONO, fontSize: 9, letterSpacing: 0.4, color: T.inkDim, border: `1px solid ${T.line}`, borderRadius: 2, padding: "0 4px" }}>{t("view.schedule.sleep", { ns: "plan", minutes: pt.sleepMinutes })}</span>}
                </div>
              </div>
              <div style={{ fontFamily: FONT_MONO, fontSize: 13, color: T.ink }}>{pt.km}</div>
              <div>
                <div style={{ fontFamily: FONT_MONO, fontSize: 14, fontWeight: 500, color: T.paper }}>
                  {pt.arrivalClock}{pt.dayOffset > 0 && <span style={{ fontSize: 10, color: T.brass }}> +{pt.dayOffset}d</span>}
                </div>
                {/* The window is the honest number; the point estimate above it is
                    convenience. A crew that plans against the point estimate waits. */}
                {pt.window && (
                  <div style={{ fontFamily: FONT_MONO, fontSize: 12.5, color: T.inkDim, marginTop: 2 }}>
                    {pt.window.earlyClock}–{pt.window.lateClock}
                  </div>
                )}
              </div>
              <div style={{ fontFamily: FONT_MONO, fontSize: 13, color: pt.stopMinutes > 0 ? T.ink : T.inkDim }}>
                {pt.stopMinutes > 0 ? t("view.schedule.minutes", { ns: "plan", minutes: pt.stopMinutes }) : "—"}
              </div>
              <div style={{ fontFamily: FONT_MONO, fontSize: 13, color: T.ink }}>{pt.departClock ?? "—"}</div>
              <div style={{ fontFamily: FONT_MONO, fontSize: 13, color: pt.atCutoffRisk ? T.ember : T.ink }}>
                {pt.cutoff ?? "—"}
                {pt.cutoffMarginMinutes != null && (
                  <span style={{ fontSize: 10, color: pt.atCutoffRisk ? T.ember : T.inkDim, display: "block", marginTop: 2 }}>
                    {t(pt.atCutoffRisk ? "view.schedule.cutoffRisk" : "view.schedule.cutoffMargin", { ns: "plan", minutes: Math.abs(pt.cutoffMarginMinutes) })}
                  </span>
                )}
              </div>
            </div>
          ))}

          {schedule.hasDarkness && (
            <div style={{ fontFamily: FONT_BODY, fontSize: 13, color: T.inkDim, marginTop: 12, lineHeight: 1.5 }}>
              {t("view.schedule.darkLegs", { ns: "plan", count: schedule.legs.filter((l) => l.inDarkness).length })}
            </div>
          )}
        </div>
      )}

      {/* Pacing Plan */}
      <div style={{ marginBottom: 36 }}>
        <div style={{ fontFamily: FONT_DISPLAY, fontSize: 20, fontWeight: 600, color: T.paper, marginBottom: pacingSections?.length ? 6 : 14, paddingBottom: 10, borderBottom: `1px solid ${T.line}` }}>
          {t("view.pacing.title", { ns: "plan" })}
        </div>

        {pacingSections?.length ? (
          <>
            <p style={{ fontFamily: FONT_BODY, fontSize: 13.5, color: T.inkDim, margin: "0 0 16px", lineHeight: 1.5 }}>
              {t("view.pacing.sub", { ns: "plan" })}
            </p>
            <div style={{ display: "grid", gridTemplateColumns: "1.5fr 0.7fr 0.7fr 1.1fr 0.7fr", gap: 8, padding: "0 0 8px", borderBottom: `1px solid ${T.line}`, fontFamily: FONT_MONO, fontSize: 11, letterSpacing: 0.7, color: T.inkDim }}>
              <div>{t("view.pacing.colSection", { ns: "plan" })}</div><div>{t("view.pacing.colDist", { ns: "plan" })}</div><div>{t("view.pacing.colGrade", { ns: "plan" })}</div><div>{t("view.pacing.colTargetPace", { ns: "plan" })}</div><div>{t("view.pacing.colTime", { ns: "plan" })}</div>
            </div>
            {pacingSections.map((sec, i) => (
              <div
                key={i}
                onMouseEnter={() => setActiveSegment(i)}
                onMouseLeave={() => setActiveSegment(null)}
                style={{ display: "grid", gridTemplateColumns: "1.5fr 0.7fr 0.7fr 1.1fr 0.7fr", gap: 8, padding: "11px 0", borderBottom: `1px solid ${T.line}22`, alignItems: "baseline", background: activeSegment === i || (scrubKm != null && scrubKm > sec.fromKm && scrubKm <= sec.toKm) ? T.surfaceHi : "transparent" }}
              >
                <div style={{ display: "flex", gap: 9 }}>
                  {/* Same colour this segment wears on the map above. */}
                  <span style={{ width: 3, borderRadius: 2, background: segments[i]?.color ?? T.line, alignSelf: "stretch", flexShrink: 0 }} />
                  <div>
                    <div style={{ fontFamily: FONT_BODY, fontSize: 14, color: T.paper }}>
                      <span style={{ fontFamily: FONT_MONO, fontSize: 12.5, color: T.inkDim, marginRight: 6 }}>{segments[i]?.label}</span>
                      {sec.fromName} → {sec.toName}
                    </div>
                    <div style={{ fontFamily: FONT_MONO, fontSize: 12.5, color: labelColor(sec.label), marginTop: 2 }}>
                      km {sec.fromKm}–{sec.toKm} · {t(`segment.${sec.label}`, { ns: "plan" })}{sec.elevGainM > 0 ? ` · +${sec.elevGainM}m` : ""}
                    </div>
                  </div>
                </div>
                <div style={{ fontFamily: FONT_MONO, fontSize: 13, color: T.ink }}>{sec.distanceKm} km</div>
                <div style={{ fontFamily: FONT_MONO, fontSize: 13, color: sec.gradePct > 4 ? T.brass : sec.gradePct < -4 ? T.green : T.ink }}>
                  {sec.gradePct > 0 ? "+" : ""}{sec.gradePct}%
                </div>
                <div style={{ fontFamily: FONT_MONO, fontSize: 14, fontWeight: 500, color: T.paper }}>
                  {fmtPace(sec.suggestedPace)}<span style={{ fontSize: 11, color: T.inkDim }}> /km</span>
                </div>
                <div style={{ fontFamily: FONT_MONO, fontSize: 13, color: T.ink }}>{fmtDuration(sec.minutes)}</div>
              </div>
            ))}
          </>
        ) : (
          <>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr 1.2fr 0.8fr", gap: 8, padding: "0 0 8px", borderBottom: `1px solid ${T.line}`, fontFamily: FONT_MONO, fontSize: 11, letterSpacing: 0.7, color: T.inkDim }}>
              <div>{t("view.pacing.colKm", { ns: "plan" })}</div><div>{t("view.pacing.colElev", { ns: "plan" })}</div><div>{t("view.pacing.colGrade", { ns: "plan" })}</div><div>{t("view.pacing.colTargetPace", { ns: "plan" })}</div><div>{t("view.pacing.colSegment", { ns: "plan" })}</div>
            </div>
            {pacing.map((split, i) => (
              <div key={i} style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr 1.2fr 0.8fr", gap: 8, padding: "10px 0", borderBottom: `1px solid ${T.line}22`, alignItems: "center", background: scrubKm != null && scrubKm > (pacing[i - 1]?.km ?? 0) && scrubKm <= split.km ? T.surfaceHi : "transparent" }}>
                <div style={{ fontFamily: FONT_MONO, fontSize: 13, color: T.paper }}>{split.km}</div>
                <div style={{ fontFamily: FONT_MONO, fontSize: 13, color: T.ink }}>{split.elevM != null ? split.elevM : "—"}</div>
                <div style={{ fontFamily: FONT_MONO, fontSize: 13, color: split.gradePct > 4 ? T.brass : split.gradePct < -4 ? T.green : T.ink }}>
                  {split.gradePct > 0 ? "+" : ""}{split.gradePct}%
                </div>
                <div style={{ fontFamily: FONT_MONO, fontSize: 14, fontWeight: 500, color: T.paper }}>
                  {fmtPace(split.suggestedPace)}<span style={{ fontSize: 11, color: T.inkDim }}> /km</span>
                </div>
                <div style={{ fontFamily: FONT_MONO, fontSize: 12.5, letterSpacing: 0.1, color: labelColor(split.label) }}>
                  {t(`segment.${split.label}`, { ns: "plan" })}
                </div>
              </div>
            ))}
          </>
        )}
      </div>

      {/* Nutrition Plan: an amber panel, so the numbers an athlete acts on
          most stand out from the sections around it. */}
      <section className="nutrition-panel" style={{ marginBottom: 36, background: T.fuelTint, border: `1px solid ${T.fuelLine}`, borderRadius: R.md, padding: "20px 22px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, fontFamily: FONT_DISPLAY, fontSize: 20, fontWeight: 600, color: T.paper, marginBottom: 14, paddingBottom: 10, borderBottom: `1px solid ${T.fuelLine}` }}>
          <span aria-hidden="true" style={{ width: 4, height: 18, borderRadius: 2, background: T.fuel, flexShrink: 0 }} />
          {t("view.nutrition.title", { ns: "plan" })}
        </div>
        <div className="fueling-grid" style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 16 }}>
          <div style={{ background: T.surface, border: `1px solid ${T.fuelLine}`, borderRadius: R.sm, padding: "18px 20px" }}>
            {[
              { label: t("view.nutrition.carbsPerHr", { ns: "plan" }), value: nutrition.carbsPerHr, source: nutrition.sources?.carbs, why: "carbs" },
              { label: t("view.nutrition.sodiumPerHr", { ns: "plan" }), value: sodiumText(P, nutrition), source: nutrition.sources?.sodium, why: "sodium" },
              { label: t("view.nutrition.fluidsPerHr", { ns: "plan" }), value: fluidsText(P, nutrition), source: nutrition.sources?.fluids, why: "fluids" },
              ...(caffeineText(P, nutrition) ? [{ label: t("view.nutrition.caffeine", { ns: "plan" }), value: caffeineText(P, nutrition), source: nutrition.sources?.caffeine, why: "caffeine" }] : []),
            ].map(({ label, value, source, why }) => (
              <div key={label} style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", padding: "8px 0", borderBottom: `1px solid ${T.line}33` }}>
                <span style={{ fontFamily: FONT_MONO, fontSize: 12.5, letterSpacing: 0.1, color: T.inkDim, display: "flex", alignItems: "baseline", gap: 8, flexWrap: "wrap" }}>
                  {label.toUpperCase()}
                  <WhyLink
                    sources={source === "ai" && nutrition.aiSources?.[why]?.length ? nutrition.aiSources[why] : evidenceFor(why)}
                    reason={source === "ai" ? nutrition.aiReasons?.[why] : undefined}
                  />
                </span>
                <span style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
                  <SourceTag source={source} />
                  <span style={{ fontFamily: FONT_DISPLAY, fontSize: 18, fontWeight: 600, color: T.paper }}>{value}</span>
                </span>
              </div>
            ))}
          </div>
          <div style={{ fontFamily: FONT_BODY, fontSize: 14.5, color: T.ink, lineHeight: 1.6 }}>
            {/* Plans saved before the carb bands changed (phase 1) carry
                rationale keys that no longer exist; today's sentence would
                contradict their saved numbers, so they show none. */}
            {i18n.exists(nutrition.rationaleKey, { ns: "plan" }) && (
              <>
                <div style={{ fontFamily: FONT_MONO, fontSize: 12.5, letterSpacing: 0.1, color: T.inkDim, marginBottom: 8 }}>{t("view.nutrition.rationale", { ns: "plan" })}</div>
                {t(nutrition.rationaleKey, { ns: "plan" })}
              </>
            )}
            {nutrition.basedOnRaces > 0 && (
              <div style={{ fontFamily: FONT_MONO, fontSize: 12.5, color: T.brass, marginTop: 12 }}>
                {t("view.nutrition.personalised", { ns: "plan", count: nutrition.basedOnRaces })}
              </div>
            )}
            {nutrition.notes?.map((note, i) => (
              <div key={i} style={{ fontFamily: FONT_BODY, fontSize: 13, color: T.inkDim, marginTop: 8, lineHeight: 1.5 }}>{fuelNoteText(t, note)}</div>
            ))}
          </div>
        </div>
      </section>

      {/* Fuel & Carry Plan */}
      {carryPlan?.legs?.length > 0 && (
        <div style={{ marginBottom: 36 }}>
          <div style={{ fontFamily: FONT_DISPLAY, fontSize: 20, fontWeight: 600, color: T.paper, marginBottom: 6, paddingBottom: 10, borderBottom: `1px solid ${T.line}` }}>
            {t("view.carry.title", { ns: "plan" })}
          </div>
          <p style={{ fontFamily: FONT_BODY, fontSize: 13.5, color: T.inkDim, margin: "0 0 16px", lineHeight: 1.5 }}>
            {t("view.carry.sub", {
              ns: "plan",
              count: carryPlan.stationCount,
              capacityPart: carryPlan.carryCapacityMl
                ? t("view.carry.capacityPart", { ns: "plan", capacity: carryPlan.carryCapacityMl })
                : "",
            })}
          </p>

          {/* Pack at the start */}
          {carryPlan.packAtStart && (
            <div style={{ background: T.bg2, border: `1px solid ${T.brassDim}`, borderRadius: 4, padding: "14px 18px", marginBottom: 16 }}>
              <div style={{ fontFamily: FONT_MONO, fontSize: 12.5, letterSpacing: 0.1, color: T.brass, marginBottom: 8 }}>{t("view.carry.packAtStart", { ns: "plan" })}</div>
              <div style={{ fontFamily: FONT_BODY, fontSize: 14.5, color: T.ink, lineHeight: 1.5 }}>
                <Trans
                  i18nKey={carryPlan.packAtStart.gels > 0 ? "plan:view.carry.packLine" : "plan:view.carry.packLine_none"}
                  count={carryPlan.packAtStart.gels}
                  values={{
                    carbsG: carryPlan.packAtStart.carbsG,
                    gels: carryPlan.packAtStart.gels,
                    fluidsMl: carryPlan.packAtStart.fluidsMl,
                    toName: carryPlan.packAtStart.toName,
                    toKm: carryPlan.packAtStart.toKm,
                  }}
                  components={[<strong style={{ color: T.paper }} />, <strong style={{ color: T.paper }} />]}
                />
              </div>
            </div>
          )}

          {/* Per-leg table */}
          <div style={{ display: "grid", gridTemplateColumns: "1.4fr 0.7fr 0.7fr 1fr 1fr", gap: 8, padding: "0 0 8px", borderBottom: `1px solid ${T.line}`, fontFamily: FONT_MONO, fontSize: 11, letterSpacing: 0.7, color: T.inkDim }}>
            <div>{t("view.carry.colLeg", { ns: "plan" })}</div><div>{t("view.carry.colDist", { ns: "plan" })}</div><div>{t("view.carry.colTime", { ns: "plan" })}</div><div>{t("view.carry.colCarbs", { ns: "plan" })}</div><div>{t("view.carry.colFluid", { ns: "plan" })}</div>
          </div>
          {carryPlan.legs.map((leg, i) => (
            <div key={i} style={{ padding: "12px 0", borderBottom: `1px solid ${T.line}22` }}>
              <div style={{ display: "grid", gridTemplateColumns: "1.4fr 0.7fr 0.7fr 1fr 1fr", gap: 8, alignItems: "baseline" }}>
                <div style={{ fontFamily: FONT_BODY, fontSize: 14, color: T.paper }}>
                  {leg.fromName} → {leg.toName}
                  <span style={{ fontFamily: FONT_MONO, fontSize: 12.5, color: T.inkDim, display: "block", marginTop: 2 }}>
                    km {leg.fromKm}–{leg.toKm}
                  </span>
                </div>
                <div style={{ fontFamily: FONT_MONO, fontSize: 13, color: T.ink }}>{leg.legKm} km</div>
                <div style={{ fontFamily: FONT_MONO, fontSize: 13, color: T.ink }}>{fmtDuration(leg.minutes)}</div>
                <div style={{ fontFamily: FONT_MONO, fontSize: 13, color: T.paper }}>
                  {leg.carbsG} g
                  {leg.gels > 0 && <span style={{ fontSize: 11, color: T.inkDim }}> · {t("view.carry.gels", { ns: "plan", count: leg.gels })}</span>}
                </div>
                <div style={{ fontFamily: FONT_MONO, fontSize: 13, color: leg.overCapacity ? T.ember : T.paper }}>
                  {leg.fluidsMl} ml
                  <span style={{ fontSize: 11, color: T.inkDim }}> · {leg.sodiumMg} mg Na</span>
                </div>
              </div>
              <div style={{ fontFamily: FONT_BODY, fontSize: 12.5, color: leg.overCapacity ? T.ember : T.inkDim, marginTop: 6, lineHeight: 1.45 }}>
                {legNoteText(t, leg)}
              </div>
            </div>
          ))}

          {/* Totals */}
          <div style={{ display: "grid", gridTemplateColumns: "1.4fr 0.7fr 0.7fr 1fr 1fr", gap: 8, padding: "12px 0 0", alignItems: "baseline" }}>
            <div style={{ fontFamily: FONT_MONO, fontSize: 12.5, letterSpacing: 0.1, color: T.inkDim }}>{t("view.carry.raceTotal", { ns: "plan" })}</div>
            <div />
            <div />
            <div style={{ fontFamily: FONT_MONO, fontSize: 13, fontWeight: 500, color: T.brass }}>{carryPlan.totals.carbsG} g</div>
            <div style={{ fontFamily: FONT_MONO, fontSize: 13, fontWeight: 500, color: T.brass }}>
              {carryPlan.totals.fluidsMl} ml
              <span style={{ fontSize: 11, color: T.inkDim }}> · {carryPlan.totals.sodiumMg} mg Na</span>
            </div>
          </div>
        </div>
      )}

      {/* Drop Bags */}
      {dropBags.bags.length > 0 && (
        <div style={{ marginBottom: 36 }}>
          <div style={{ fontFamily: FONT_DISPLAY, fontSize: 20, fontWeight: 600, color: T.paper, marginBottom: 6, paddingBottom: 10, borderBottom: `1px solid ${T.line}` }}>
            {t("view.bags.title", { ns: "plan" })}
          </div>
          <p style={{ fontFamily: FONT_BODY, fontSize: 13.5, color: T.inkDim, margin: "0 0 16px", lineHeight: 1.5 }}>
            {t("view.bags.sub", { ns: "plan", count: dropBags.bags.length })}
          </p>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 12 }}>
            {dropBags.bags.map((bag, i) => (
              <div key={i} style={{ background: T.bg2, border: `1px solid ${T.line}`, borderRadius: 4, padding: "14px 16px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8, marginBottom: 10 }}>
                  <span style={{ fontFamily: FONT_BODY, fontSize: 14.5, color: T.paper }}>{bag.name}</span>
                  <span style={{ fontFamily: FONT_MONO, fontSize: 12.5, color: T.inkDim }}>km {bag.km}</span>
                </div>
                {bag.items.map((it) => (
                  <div key={it.key} style={{ fontFamily: FONT_MONO, fontSize: 12, color: T.ink, padding: "3px 0" }}>
                    {it.qty}× {t(`fuelItem.${it.key}`, { ns: "plan" })}
                  </div>
                ))}
                {bag.gear.map((g, j) => (
                  <div key={j} style={{ fontFamily: FONT_BODY, fontSize: 13, color: T.ink, padding: "3px 0" }}>· {g}</div>
                ))}
                {bag.notes && (
                  <div style={{ fontFamily: FONT_BODY, fontSize: 12.5, color: T.inkDim, marginTop: 8, lineHeight: 1.45, fontStyle: "italic" }}>{bag.notes}</div>
                )}
                {bag.totals.carbsG > 0 && (
                  <div style={{ fontFamily: FONT_MONO, fontSize: 11, color: T.brass, marginTop: 10, paddingTop: 8, borderTop: `1px solid ${T.line}` }}>
                    {t("view.bags.bagTotal", { ns: "plan", carbsG: bag.totals.carbsG, fluidsMl: bag.totals.fluidsMl })}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Build Your Kit */}
      <div style={{ marginBottom: 36 }}>
        <div style={{ fontFamily: FONT_DISPLAY, fontSize: 20, fontWeight: 600, color: T.paper, marginBottom: 6, paddingBottom: 10, borderBottom: `1px solid ${T.line}` }}>
          {t("view.kit.title", { ns: "plan" })}
        </div>
        <p style={{ fontFamily: FONT_BODY, fontSize: 13.5, color: T.inkDim, margin: "0 0 16px", lineHeight: 1.5 }}>
          {t(dropBags.bags.length ? "view.kit.subOnBody" : "view.kit.sub", { ns: "plan" })}
        </p>

        <div className="kit-grid" style={{ display: "grid", gridTemplateColumns: "1.3fr 1fr", gap: 20, alignItems: "start" }}>
          {/* Item picker — shared with the drop-bag editor in RacePlanForm. */}
          <FuelItemPicker
            quantities={kitQty}
            onBump={bumpKit}
            custom={customKit}
            onBumpCustom={bumpCustom}
            onRemoveCustom={removeCustom}
            onAddCustom={addCustom}
          />

          {/* Tally vs targets */}
          <div style={{ background: T.bg2, border: `1px solid ${T.line}`, borderRadius: 4, padding: "16px 18px" }}>
            <div style={{ fontFamily: FONT_MONO, fontSize: 12.5, letterSpacing: 0.1, color: T.inkDim, marginBottom: 12 }}>
              {t(carryPlan ? "view.kit.vsTargetRaceTotal" : "view.kit.vsTarget", { ns: "plan" })}
            </div>
            {dropBags.bags.length > 0 && dropBags.totals.carbsG > 0 && (
              <div style={{ fontFamily: FONT_BODY, fontSize: 12.5, color: T.inkDim, marginBottom: 12, lineHeight: 1.45 }}>
                {t("view.kit.stagedNote", { ns: "plan", carbsG: dropBags.totals.carbsG, count: dropBags.bags.length })}
              </div>
            )}
            <KitProgress label={t("view.kit.carbs", { ns: "plan" })} value={kit.totals.carbsG} target={kitTargets.carbsG} unit="g" />
            <KitProgress label={t("view.kit.fluids", { ns: "plan" })} value={kit.totals.fluidsMl} target={kitTargets.fluidsMl} unit="ml" />
            <KitProgress label={t("view.kit.sodium", { ns: "plan" })} value={kit.totals.sodiumMg} target={kitTargets.sodiumMg} unit="mg" />
            <div style={{ fontFamily: FONT_MONO, fontSize: 11, color: T.inkDim, marginTop: 14, paddingTop: 12, borderTop: `1px solid ${T.line}` }}>
              {kit.totals.count > 0 ? t("view.kit.packed", { ns: "plan", count: kit.totals.count }) : t("view.kit.empty", { ns: "plan" })}
            </div>
          </div>
        </div>
      </div>

      {/* Tactical Recommendations */}
      <div style={{ marginBottom: 36 }}>
        <div style={{ display: "flex", alignItems: "baseline", gap: 10, flexWrap: "wrap", marginBottom: 4, paddingBottom: 10, borderBottom: `1px solid ${T.line}` }}>
          <div style={{ fontFamily: FONT_DISPLAY, fontSize: 20, fontWeight: 600, color: T.paper }}>
            {t("view.recommendations.title", { ns: "plan" })}
          </div>
          {narrativeNote && (
            <span style={{ fontFamily: FONT_MONO, fontSize: 12.5, letterSpacing: 0.1, color: T.inkDim }}>{narrativeNote}</span>
          )}
        </div>
        {narrative?.headline && (
          <div style={{ fontFamily: FONT_BODY, fontSize: 15, lineHeight: 1.6, color: T.ink, margin: "14px 0 6px", maxWidth: 680 }}>
            {narrative.headline}
          </div>
        )}
        {shownRecs.map((rec, i) => {
          const { action, why, evidence } = recText(t, rec, "plan");
          return <Recommendation key={i} index={i + 1} action={action} why={why} evidence={evidence} footer={<WhyLink sources={rec.sources?.length ? rec.sources : evidenceFor(rec.key)} />} />;
        })}
      </div>

      {/* Footer CTAs */}
      <div style={{ display: "flex", gap: 12, paddingTop: 24, borderTop: `1px solid ${T.line}`, flexWrap: "wrap" }}>
        <button
          onClick={onLogRace}
          style={{ fontFamily: FONT_MONO, fontSize: 12, letterSpacing: 0.1, fontWeight: 600, padding: "11px 22px", borderRadius: 3, border: "none", background: T.brass, color: T.bg, cursor: "pointer" }}
        >
          {t("view.logRace", { ns: "plan" })}
        </button>
        <button
          onClick={() => printPlan({ ...plan, schedule }, kit, t)}
          style={{ fontFamily: FONT_MONO, fontSize: 11, letterSpacing: 0.4, padding: "11px 18px", borderRadius: 3, border: `1px solid ${T.brassDim}`, background: `${T.brass}1A`, color: T.brass, cursor: "pointer" }}
        >
          {t("view.downloadPdf", { ns: "plan" })}
        </button>
        {/* The crew sheet is a separate document for a different reader — offered
            once there is a schedule or a bag for them to work from. */}
        {(schedule || dropBags.bags.length > 0) && (
          <button
            onClick={() => printCrewSheet({ ...savedPlan, schedule: withRangeWindows(savedPlan.schedule, range) }, t)}
            style={{ fontFamily: FONT_MONO, fontSize: 11, letterSpacing: 0.4, padding: "11px 18px", borderRadius: 3, border: `1px solid ${T.brassDim}`, background: "rgba(201,162,75,0.1)", color: T.brass, cursor: "pointer" }}
          >
            {t("view.downloadCrewSheet", { ns: "plan" })}
          </button>
        )}
        <button
          onClick={onAskCoach}
          style={{ fontFamily: FONT_MONO, fontSize: 11, letterSpacing: 0.4, padding: "11px 18px", borderRadius: 3, border: `1px solid ${T.line}`, background: "transparent", color: T.ink, cursor: "pointer" }}
        >
          {t("view.askCoach", { ns: "plan" })}
        </button>
        <button
          onClick={onBack}
          style={{ fontFamily: FONT_MONO, fontSize: 11, letterSpacing: 0.4, padding: "11px 18px", borderRadius: 3, border: `1px solid ${T.line}`, background: "transparent", color: T.inkDim, cursor: "pointer" }}
        >
          {t("view.backToPlans", { ns: "plan" })}
        </button>
      </div>
    </div>
  );
}
