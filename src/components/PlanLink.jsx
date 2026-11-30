import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { T, R, FONT_DISPLAY, FONT_BODY } from "../constants.js";
import { fmtDate, parseClockToMinutes, targetClockText } from "../utils/time.js";
import { fmtClock } from "../utils/clock.js";
import { Button } from "./ui.jsx";
import PlanVsRace from "./PlanVsRace.jsx";

/*
  The plan a race was run against (issue #24). Linked: the plan's target next
  to the result and the difference. Not linked: a picker of saved plans, the
  ones dated closest to the race first. Below the totals, PlanVsRace (#23)
  shows where the difference came from.

  Times come from the plan (targetMinutes) and the race (finishTime) as
  saved; the difference is plain subtraction, not an estimate.
*/

const card = { background: T.surface, border: `1px solid ${T.line}`, borderRadius: R.lg };

function Stat({ label, value, color }) {
  return (
    <div style={{ minWidth: 0 }}>
      <div style={{ fontFamily: FONT_BODY, fontSize: 13, color: T.inkDim }}>{label}</div>
      <div style={{ fontFamily: FONT_DISPLAY, fontSize: 26, fontWeight: 700, lineHeight: 1.15, color: color ?? T.paper, whiteSpace: "nowrap" }}>{value}</div>
    </div>
  );
}

export default function PlanLink({ race, plan, plans, onLink, onUnlink, onOpenPlan }) {
  const { t } = useTranslation();
  const [picked, setPicked] = useState("");

  // Plans that aren't already linked to another race, closest race date first.
  const candidates = useMemo(() => {
    const day = (d) => (d ? new Date(d).getTime() : NaN);
    const raceDay = day(race.date);
    return plans
      .filter((p) => !p.raceId || p.raceId === race.id)
      .sort((a, b) => {
        const da = Math.abs(day(a.raceDate) - raceDay), db = Math.abs(day(b.raceDate) - raceDay);
        return (Number.isNaN(da) ? Infinity : da) - (Number.isNaN(db) ? Infinity : db);
      });
  }, [plans, race]);

  if (plan) {
    const target = plan.targetMinutes;
    const actual = parseClockToMinutes(race.finishTime);
    const diff = actual && target ? actual - target : null;
    const onTarget = diff != null && Math.abs(diff) < 0.5;
    const diffText = diff == null ? "—" : onTarget ? t("debrief.planLink.onTarget") : t(diff < 0 ? "debrief.planLink.faster" : "debrief.planLink.slower", { time: fmtClock(Math.abs(diff)) });
    const diffColor = diff == null || onTarget ? T.paper : diff < 0 ? T.green : T.ember;
    return (
      <section aria-labelledby="plan-link-title" className="plan-link" style={{ ...card, padding: "18px 22px", marginBottom: 40 }}>
        <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 12, flexWrap: "wrap", marginBottom: 12 }}>
          <h2 id="plan-link-title" style={{ fontFamily: FONT_BODY, fontSize: 18, fontWeight: 700, margin: 0, color: T.paper }}>
            {t("debrief.planLink.title")}
          </h2>
          <div style={{ display: "flex", gap: 14, alignItems: "center", flexWrap: "wrap" }}>
            <button type="button" onClick={() => onOpenPlan(plan.id)} style={{ all: "unset", cursor: "pointer", fontFamily: FONT_BODY, fontSize: 14.5, fontWeight: 600, color: T.brass, textDecoration: "underline", textUnderlineOffset: 3 }}>
              {t("debrief.planLink.open", { name: plan.course?.name ?? t("nav.racePlan") })}
            </button>
            <button type="button" onClick={() => onUnlink(plan.id)} style={{ all: "unset", cursor: "pointer", fontFamily: FONT_BODY, fontSize: 14, color: T.inkDim, textDecoration: "underline", textUnderlineOffset: 3 }}>
              {t("debrief.planLink.unlink")}
            </button>
          </div>
        </div>
        <div className="plan-link-stats" style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 16, maxWidth: 560 }}>
          <Stat label={t("debrief.planLink.target")} value={target ? targetClockText(target) : "—"} />
          <Stat label={t("debrief.planLink.result")} value={race.finishTime} />
          <Stat label={t("debrief.planLink.difference")} value={diffText} color={diffColor} />
        </div>
        <PlanVsRace plan={plan} race={race} />
      </section>
    );
  }

  if (!candidates.length) return null;
  const options = candidates.map((p) => ({
    id: p.id,
    label: t("debrief.planLink.option", {
      name: p.course?.name ?? t("nav.racePlan"),
      date: p.raceDate ? fmtDate(p.raceDate) : t("plans.noDate"),
      target: p.targetMinutes ? targetClockText(p.targetMinutes) : p.targetClock,
    }),
  }));
  const selected = picked || options[0].id;
  return (
    <section aria-labelledby="plan-link-title" className="plan-link" style={{ ...card, padding: "18px 22px", marginBottom: 40 }}>
      <h2 id="plan-link-title" style={{ fontFamily: FONT_BODY, fontSize: 18, fontWeight: 700, margin: "0 0 4px", color: T.paper }}>
        {t("debrief.planLink.askTitle")}
      </h2>
      <p style={{ fontFamily: FONT_BODY, fontSize: 15, color: T.ink, margin: "0 0 12px", lineHeight: 1.5 }}>{t("debrief.planLink.askBody")}</p>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
        <label style={{ flex: "1 1 260px", minWidth: 0 }}>
          <span className="sr-only">{t("debrief.planLink.choose")}</span>
          <select
            value={selected}
            onChange={(e) => setPicked(e.target.value)}
            style={{ width: "100%", fontFamily: FONT_BODY, fontSize: 15, color: T.paper, background: T.surface, border: `1px solid ${T.line}`, borderRadius: R.sm, padding: "10px 12px", cursor: "pointer" }}
          >
            {options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
          </select>
        </label>
        <Button onClick={() => onLink(selected, race.id)}>{t("debrief.planLink.link")}</Button>
      </div>
    </section>
  );
}
