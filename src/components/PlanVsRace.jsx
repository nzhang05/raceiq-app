import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import useChartWidth from "../lib/useChartWidth.js";
import { T, R, FONT_BODY, FONT_MONO } from "../constants.js";
import { fmtClock } from "../utils/clock.js";
import { comparePlanToRace } from "../utils/planVsRace.js";

/*
  Plan vs race (issue #23, docs/design-plan-vs-race.md): where the race
  gained or lost time against its linked plan. Every number comes from
  comparePlanToRace; this component only lays it out.

  - A chart of the running gap: ahead of the plan is drawn above the line.
  - The biggest differences: terrain buckets and stops, top three.
  - A table by aid-station leg, or by third without stations.
*/

const signed = (m) => (Math.abs(m) < 0.5 / 60 ? "0:00" : `${m < 0 ? "−" : "+"}${fmtClock(Math.abs(m))}`);
const tone = (m) => (Math.abs(m) < 0.25 ? T.ink : m < 0 ? T.green : T.ember);

function GapChart({ result }) {
  const { t } = useTranslation();
  const [svgRef, W] = useChartWidth(640);
  const [hover, setHover] = useState(null);
  const H = 170, padL = 28, padR = 16, padT = 14, padB = 28;
  const plotW = W - padL - padR, plotH = H - padT - padB;
  const pts = [{ km: 0, minutes: 0 }, ...result.gap];
  const maxKm = pts[pts.length - 1].km;
  // Ahead of the plan (negative minutes) is drawn above the zero line.
  const lo = Math.min(0, ...pts.map((p) => p.minutes));
  const hi = Math.max(0, ...pts.map((p) => p.minutes));
  const span = Math.max(hi - lo, 1);
  const x = (km) => padL + (km / maxKm) * plotW;
  const y = (m) => padT + ((m - lo) / span) * plotH;
  const line = pts.map((p, i) => `${i ? "L" : "M"}${x(p.km).toFixed(1)},${y(p.minutes).toFixed(1)}`).join("");
  const area = `${line}L${x(maxKm).toFixed(1)},${y(0).toFixed(1)}L${x(0).toFixed(1)},${y(0).toFixed(1)}Z`;
  const gapLabel = (m) => (Math.abs(m) < 0.25 ? t("debrief.planVsRace.gapEven") : t(m < 0 ? "debrief.planVsRace.gapAhead" : "debrief.planVsRace.gapBehind", { time: fmtClock(Math.abs(m)) }));
  const kmTicks = useMemo(() => {
    const step = maxKm > 60 ? 20 : maxKm > 25 ? 5 : maxKm > 10 ? 2 : 1;
    const out = [];
    for (let k = 0; k <= maxKm + 1e-9; k += step) out.push(k);
    return out;
  }, [maxKm]);

  const onMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const km = ((e.clientX - rect.left - padL) / plotW) * maxKm;
    let best = 0;
    for (let i = 1; i < pts.length; i++) if (Math.abs(pts[i].km - km) < Math.abs(pts[best].km - km)) best = i;
    setHover(best);
  };
  const hp = hover != null ? pts[hover] : null;

  return (
    <figure style={{ margin: "0 0 20px" }}>
      <figcaption style={{ fontFamily: FONT_BODY, fontSize: 14, fontWeight: 600, color: T.paper, marginBottom: 6 }}>
        {t("debrief.planVsRace.chartTitle")}
      </figcaption>
      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        width="100%"
        height={H}
        role="img"
        aria-label={t("debrief.planVsRace.chartDesc", { diff: gapLabel(result.diff) })}
        onMouseMove={onMove}
        onMouseLeave={() => setHover(null)}
        style={{ display: "block", touchAction: "pan-y" }}
      >
        <defs>
          <clipPath id="pvr-ahead"><rect x={0} y={0} width={W} height={y(0)} /></clipPath>
          <clipPath id="pvr-behind"><rect x={0} y={y(0)} width={W} height={H} /></clipPath>
        </defs>
        <path d={area} fill={T.green} opacity={0.14} clipPath="url(#pvr-ahead)" />
        <path d={area} fill={T.ember} opacity={0.14} clipPath="url(#pvr-behind)" />
        <line x1={padL} x2={W - padR} y1={y(0)} y2={y(0)} stroke={T.inkDim} strokeWidth={1} />
        <path d={line} fill="none" stroke={T.paper} strokeWidth={2} strokeLinejoin="round" />
        {lo < -0.25 && <text x={padL + 6} y={padT + 10} textAnchor="start" fontFamily={FONT_MONO} fontSize={11} fill={T.green}>{t("debrief.planVsRace.ahead")}</text>}
        {hi > 0.25 && <text x={padL + 6} y={padT + plotH - 4} textAnchor="start" fontFamily={FONT_MONO} fontSize={11} fill={T.ember}>{t("debrief.planVsRace.behind")}</text>}
        <text x={padL - 8} y={y(0) + 4} textAnchor="end" fontFamily={FONT_MONO} fontSize={11} fill={T.inkDim}>0</text>
        {kmTicks.map((k) => (
          <text key={k} x={x(k)} y={H - 8} textAnchor="middle" fontFamily={FONT_MONO} fontSize={11} fill={T.inkDim}>{k}</text>
        ))}
        <text x={W - padR} y={H - 8} textAnchor="end" fontFamily={FONT_MONO} fontSize={11} fill={T.inkDim} dy={-14}>{t("debrief.planVsRace.kmAxis")}</text>
        {hp && (
          <g>
            <line x1={x(hp.km)} x2={x(hp.km)} y1={padT} y2={padT + plotH} stroke={T.inkDim} strokeDasharray="3 3" />
            <circle cx={x(hp.km)} cy={y(hp.minutes)} r={4} fill={T.paper} />
          </g>
        )}
      </svg>
      <div aria-live="polite" style={{ fontFamily: FONT_MONO, fontSize: 12.5, color: T.ink, minHeight: 18, marginTop: 4 }}>
        {hp && hover > 0 ? t("debrief.planVsRace.tooltip", { km: hp.km, gap: gapLabel(hp.minutes) }) : ""}
      </div>
    </figure>
  );
}

function Causes({ result }) {
  const { t } = useTranslation();
  const top = result.causes.slice(0, 3);
  if (!top.length) return <p style={{ fontFamily: FONT_BODY, fontSize: 15, color: T.ink, margin: "0 0 20px" }}>{t("debrief.planVsRace.noCauses")}</p>;
  return (
    <div style={{ marginBottom: 22 }}>
      <h3 style={{ fontFamily: FONT_BODY, fontSize: 14, fontWeight: 600, color: T.paper, margin: "0 0 8px" }}>{t("debrief.planVsRace.causesTitle")}</h3>
      <ol style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gap: 8 }}>
        {top.map((c) => (
          <li key={c.key} style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 12, padding: "10px 12px", border: `1px solid ${T.line}`, borderRadius: R.sm, flexWrap: "wrap" }}>
            <span style={{ fontFamily: FONT_BODY, fontSize: 15, color: T.paper, minWidth: 0 }}>
              <strong style={{ fontWeight: 600 }}>{t(`debrief.planVsRace.cause_${c.key}`)}</strong>
              <span style={{ color: T.inkDim, marginLeft: 8, fontSize: 13.5 }}>
                {c.key === "stops"
                  ? t("debrief.planVsRace.causeStops", { actual: fmtClock(c.actual), planned: fmtClock(c.planned) })
                  : t("debrief.planVsRace.causeKm", { km: c.km })}
              </span>
            </span>
            <span style={{ fontFamily: FONT_MONO, fontSize: 14, fontWeight: 600, color: tone(c.minutes), whiteSpace: "nowrap" }}>
              {t(c.minutes < 0 ? "debrief.planVsRace.gained" : "debrief.planVsRace.lost", { time: fmtClock(Math.abs(c.minutes)) })}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}

function Sections({ result }) {
  const { t } = useTranslation();
  const name = (s) => {
    if (s.third) return t("debrief.planVsRace.third", { n: s.third });
    return t("debrief.planVsRace.legName", { from: s.from ?? t("debrief.planVsRace.start"), to: s.to ?? t("debrief.planVsRace.finish") });
  };
  const th = { fontFamily: FONT_BODY, fontSize: 12.5, fontWeight: 600, color: T.inkDim, textAlign: "right", padding: "6px 8px", borderBottom: `1px solid ${T.line}` };
  const td = { fontFamily: FONT_MONO, fontSize: 13.5, color: T.ink, textAlign: "right", padding: "8px", borderBottom: `1px solid ${T.line}`, whiteSpace: "nowrap" };
  return (
    <div style={{ overflowX: "auto" }}>
      <table style={{ width: "100%", borderCollapse: "collapse" }}>
        <caption style={{ fontFamily: FONT_BODY, fontSize: 14, fontWeight: 600, color: T.paper, textAlign: "left", marginBottom: 6 }}>
          {t(result.bySections === "legs" ? "debrief.planVsRace.sectionsLegs" : "debrief.planVsRace.sectionsThirds")}
        </caption>
        <thead>
          <tr>
            <th scope="col" style={{ ...th, textAlign: "left", paddingLeft: 0 }}>{t("debrief.planVsRace.colSection")}</th>
            <th scope="col" style={th}>{t("debrief.planVsRace.colPlanned")}</th>
            <th scope="col" style={th}>{t("debrief.planVsRace.colActual")}</th>
            <th scope="col" style={{ ...th, paddingRight: 0 }}>{t("debrief.planVsRace.colDiff")}</th>
          </tr>
        </thead>
        <tbody>
          {result.sections.map((s, i) => (
            <tr key={i}>
              <th scope="row" style={{ ...td, fontFamily: FONT_BODY, textAlign: "left", fontWeight: 500, color: T.paper, whiteSpace: "normal", paddingLeft: 0 }}>
                {name(s)}
                <div style={{ fontFamily: FONT_MONO, fontSize: 12, color: T.inkDim, fontWeight: 400 }}>{t("debrief.planVsRace.legKm", { from: s.fromKm, to: s.toKm })}</div>
              </th>
              <td style={td}>{fmtClock(s.planned)}</td>
              <td style={td}>{fmtClock(s.actual)}</td>
              <td style={{ ...td, color: tone(s.diff), fontWeight: 600, paddingRight: 0 }}>{signed(s.diff)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function PlanVsRace({ plan, race }) {
  const { t } = useTranslation();
  const result = useMemo(() => comparePlanToRace(plan, race), [plan, race]);
  if (!result) return null;
  const note = { fontFamily: FONT_BODY, fontSize: 14, color: T.ink, lineHeight: 1.5, margin: "14px 0 0" };
  return (
    <div className="plan-vs-race" style={{ borderTop: `1px solid ${T.line}`, marginTop: 18, paddingTop: 16 }}>
      <h3 style={{ fontFamily: FONT_BODY, fontSize: 17, fontWeight: 700, color: T.paper, margin: "0 0 2px" }}>{t("debrief.planVsRace.title")}</h3>
      <p style={{ fontFamily: FONT_BODY, fontSize: 14, color: T.inkDim, margin: "0 0 14px" }}>{t("debrief.planVsRace.sub")}</p>
      <GapChart result={result} />
      <Causes result={result} />
      <Sections result={result} />
      {result.heat && (
        <p style={note}>
          {t("debrief.planVsRace.heat", {
            actual: Math.round(result.heat.actualC),
            planned: Math.round(result.heat.plannedC),
            time: fmtClock(Math.abs(result.heat.minutes)),
            dir: t(result.heat.minutes > 0 ? "debrief.planVsRace.heatSlower" : "debrief.planVsRace.heatFaster"),
          })}
        </p>
      )}
      {!result.stops && result.sections.some((s) => s.to) && <p style={{ ...note, color: T.inkDim }}>{t("debrief.planVsRace.noStopData")}</p>}
      {result.distance.scaled && (
        <p style={{ ...note, color: T.inkDim }}>
          {t("debrief.planVsRace.scaled", { raceKm: result.distance.raceKm, planKm: result.distance.planKm })}
        </p>
      )}
    </div>
  );
}
