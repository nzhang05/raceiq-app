import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { T, R, FONT_DISPLAY, FONT_BODY } from "../constants.js";
import { fmtDate, targetClockText } from "../utils/time.js";
import { routeOutline, outlinePath } from "../utils/route.js";
import { Button } from "./ui.jsx";
import SportIcon from "./SportIcon.jsx";
import { ChevronRightIcon } from "./icons.jsx";

/*
  "Your plans": every saved plan, newest race date first (planStorage.js
  sorts them). Rows share the race cards' grammar: the course outline, sport
  and date, the name, then the numbers. Every figure is read from the saved
  plan; nothing is recomputed here.
*/

const card = { background: T.surface, border: `1px solid ${T.line}`, borderRadius: R.lg };

function PlanRoute({ plan }) {
  // A plan keeps its course path ([{ lat, lon, km }]); the outline helper
  // reads lat/lon points, as it does from an imported race's splits.
  const pts = useMemo(() => routeOutline({ splits: plan.course?.path ?? [] }), [plan]);
  if (!pts) return <span aria-hidden="true" style={{ color: T.inkDim, display: "flex" }}><SportIcon sport={plan.sport} size={30} /></span>;
  return (
    <svg viewBox="0 0 100 100" width="100%" height="100%" aria-hidden="true" focusable="false" style={{ maxWidth: 80, maxHeight: 64, overflow: "visible" }}>
      <path d={outlinePath(pts)} fill="none" stroke={T.brass} strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

function Stat({ label, value, unit }) {
  return (
    <div style={{ minWidth: 0 }}>
      <div style={{ fontFamily: FONT_BODY, fontSize: 13, color: T.inkDim }}>{label}</div>
      <div style={{ fontFamily: FONT_DISPLAY, fontSize: 22, fontWeight: 700, lineHeight: 1.15, color: T.paper, whiteSpace: "nowrap" }}>
        {value}
        {unit && <span style={{ fontSize: "0.58em", fontWeight: 600, marginLeft: 2 }}>{unit}</span>}
      </div>
    </div>
  );
}

function PlanRow({ plan, race, onOpen, onOpenRace, onDelete }) {
  const { t } = useTranslation();
  const name = plan.course?.name ?? t("nav.racePlan");
  return (
    <article className="plan-row race-row" style={{ ...card, display: "grid", gridTemplateColumns: "104px minmax(0, 1fr) auto", alignItems: "stretch", overflow: "hidden", marginBottom: 12 }}>
      <div style={{ background: "#EEF1EF", display: "flex", alignItems: "center", justifyContent: "center", padding: 12 }}>
        <PlanRoute plan={plan} />
      </div>
      <div style={{ minWidth: 0, display: "flex", flexDirection: "column" }}>
      <button
        type="button"
        onClick={() => onOpen(plan.id)}
        aria-label={t("plans.open", { name })}
        style={{ all: "unset", cursor: "pointer", padding: "14px 18px", minWidth: 0, display: "flex", flexDirection: "column", gap: 10 }}
      >
        <span style={{ minWidth: 0 }}>
          <span style={{ display: "flex", alignItems: "center", gap: 6, fontFamily: FONT_BODY, fontSize: 14, color: T.inkDim, flexWrap: "wrap" }}>
            {plan.sport && <span aria-hidden="true" style={{ display: "flex" }}><SportIcon sport={plan.sport} size={14} /></span>}
            <span>{plan.sport ? `${t(`sport.${plan.sport}`)} · ` : ""}{plan.raceDate ? fmtDate(plan.raceDate) : t("plans.noDate")}</span>
          </span>
          <span style={{ display: "block", marginTop: 3, fontFamily: FONT_BODY, fontSize: 19, fontWeight: 700, lineHeight: 1.25, color: T.paper, overflowWrap: "anywhere" }}>{name}</span>
        </span>
        <span className="plan-row-stats" style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 12, maxWidth: 420 }}>
          <Stat label={t("plans.target")} value={plan.targetMinutes ? targetClockText(plan.targetMinutes) : plan.targetClock} />
          <Stat label={t("raceList.card.statDistance")} value={plan.course?.distanceKm} unit={t("raceList.season.kmUnit")} />
          <Stat label={t("raceList.card.statElevation")} value={plan.course?.elevationM} unit={t("raceList.card.unitM")} />
        </span>
      </button>
      {/* The race this plan was for (issue #24), once it's been logged and linked. */}
      {race && (
        <button
          type="button"
          onClick={() => onOpenRace(race.id)}
          style={{ all: "unset", cursor: "pointer", alignSelf: "flex-start", margin: "0 18px 14px", fontFamily: FONT_BODY, fontSize: 13.5, fontWeight: 600, color: T.brassDim, background: T.sageTint, borderRadius: 999, padding: "4px 10px" }}
        >
          {t("plans.raced", { name: race.name, time: race.finishTime })}
        </button>
      )}
      </div>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 8, padding: "0 10px", color: T.inkDim }}>
        <button
          type="button"
          onClick={() => { if (window.confirm(t("plans.deleteConfirm", { name }))) onDelete(plan.id); }}
          aria-label={t("plans.deleteAria", { name })}
          title={t("plans.delete")}
          style={{ background: "none", border: "none", color: T.inkDim, cursor: "pointer", fontSize: 22, lineHeight: 1, padding: 6, minWidth: 36, minHeight: 36, borderRadius: 8 }}
        >
          ×
        </button>
        <span aria-hidden="true" style={{ display: "flex" }}><ChevronRightIcon size={20} /></span>
      </div>
    </article>
  );
}

export default function PlanList({ plans, loaded, onOpen, onNew, onDelete, races = [], onOpenRace }) {
  const { t } = useTranslation();
  return (
    <div>
      <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 16, flexWrap: "wrap", marginBottom: 22 }}>
        <div style={{ minWidth: 0 }}>
          <h1 className="page-title" style={{ fontFamily: FONT_BODY, fontSize: 32, fontWeight: 700, margin: "0 0 4px", color: T.paper }}>{t("plans.title")}</h1>
          <p style={{ fontFamily: FONT_BODY, fontSize: 15.5, color: T.inkDim, margin: 0, maxWidth: 560, lineHeight: 1.5 }}>{t("plans.intro")}</p>
        </div>
        {plans.length > 0 && <Button onClick={onNew}>{t("plans.newPlan")}</Button>}
      </div>

      {!loaded ? (
        <p style={{ fontFamily: FONT_BODY, fontSize: 15, color: T.inkDim }}>{t("plans.loading")}</p>
      ) : plans.length === 0 ? (
        <div style={{ ...card, padding: "40px 28px", textAlign: "center" }}>
          <h2 style={{ fontFamily: FONT_BODY, fontSize: 22, fontWeight: 700, color: T.paper, margin: "0 0 8px" }}>{t("plans.empty.title")}</h2>
          <p style={{ fontFamily: FONT_BODY, fontSize: 16, color: T.ink, lineHeight: 1.6, maxWidth: 480, margin: "0 auto 22px" }}>{t("plans.empty.body")}</p>
          <Button onClick={onNew}>{t("plans.newPlan")}</Button>
        </div>
      ) : (
        plans.map((p) => <PlanRow key={p.id} plan={p} race={p.raceId ? races.find((r) => r.id === p.raceId) : null} onOpen={onOpen} onOpenRace={onOpenRace} onDelete={onDelete} />)
      )}
    </div>
  );
}
