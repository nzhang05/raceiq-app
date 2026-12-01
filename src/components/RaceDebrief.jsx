import { useMemo } from "react";
import { Trans, useTranslation } from "react-i18next";
import { T, R, FONT_DISPLAY, FONT_BODY, FONT_MONO } from "../constants.js";
import { fmtDate } from "../utils/time.js";
import { fmtPace } from "../utils/pace.js";
import { isCyclingSport } from "../constants.js";
import { parseClockToMinutes } from "../utils/time.js";
import { verdictKey } from "../utils/ratings.js";
import { verdictColor } from "../lib/verdictColor.js";
import { fuelingBenchmarks } from "../utils/fueling.js";
import { buildDebrief, toThreeFindings } from "../utils/analysis.js";
import { findingText, recText, headlineText } from "../i18n/render.js";
import { useNarrative } from "../hooks/useNarrative.js";
import PaceHeatStrip from "./PaceHeatStrip.jsx";
import PlanLink from "./PlanLink.jsx";
import WhyLink from "./WhyLink.jsx";
import { evidenceFor } from "../evidence/registry.js";
import { FindingCard, Recommendation, Card, Button } from "./ui.jsx";
import { PhotoSlot } from "./Topo.jsx";
import { racePhoto } from "../lib/photos.js";
import { ArrowUpRightIcon, AlertIcon, BalanceIcon, SparkIcon } from "./icons.jsx";

function SectionHeader({ title, sub, note }) {
  return (
    <div style={{ marginBottom: 16 }}>
      <div style={{ display: "flex", alignItems: "baseline", gap: 10, flexWrap: "wrap" }}>
        <h2 style={{ fontFamily: FONT_DISPLAY, fontSize: 28, fontWeight: 600, letterSpacing: 0, color: T.paper, margin: 0 }}>{title}</h2>
        {note && <span style={{ fontFamily: FONT_MONO, fontSize: 12.5, letterSpacing: 0.1, color: T.inkDim }}>{note}</span>}
      </div>
      {sub && <div style={{ fontFamily: FONT_BODY, fontSize: 15, color: T.inkDim, marginTop: 6, maxWidth: 620 }}>{sub}</div>}
    </div>
  );
}

export default function RaceDebrief({ race, allRaces, plan, plans = [], onLinkPlan, onUnlinkPlan, onOpenPlan, onBack, onAskCoach, onEdit }) {
  const { t } = useTranslation();
  const { strengths, limiters, recs } = useMemo(() => buildDebrief(race, allRaces ?? []), [race, allRaces]);

  // Memoised because the hook re-requests whenever this identity changes.
  const args = useMemo(
    () => ({ race, races: allRaces ?? [], plan: plan ?? null }),
    [race, allRaces, plan],
  );
  const { narrative, status } = useNarrative("debrief", args);

  // The rule-engine findings render immediately and stand on their own. The
  // full analysis — which also sees the raw splits, this athlete's other races,
  // and the pre-race plan — replaces them when it arrives.
  //
  // Exactly three, always: they lay out as a fixed row of three cards. The
  // schema pins Claude's side to three; toThreeFindings() pins the engine's.
  // The slice is a net against a malformed response, which would otherwise
  // silently break the grid rather than fail loudly.
  const allFindings = narrative?.findings?.length
    ? narrative.findings.slice(0, 3)
    : toThreeFindings(strengths, limiters, race);
  const shownRecs = narrative?.recommendations?.length ? narrative.recommendations : recs;
  // Claude's headline arrives already written in the athlete's language; the
  // engine's is a catalog key. headlineText() handles both, plus the literal
  // stored on races saved before this change.
  const headline = narrative?.headline || headlineText(t, race);
  const analysisNote = status === "loading" ? t("debrief.analysing") : status === "ready" ? t(narrative?.recorded ? "debrief.recordedAnalysis" : "debrief.aiAnalysis") : null;
  const vColor = verdictColor(race.verdict);
  const VerdictIcon = race.verdict === "strength" ? ArrowUpRightIcon : race.verdict === "limiter" ? AlertIcon : BalanceIcon;
  // Older stored races (and some imports) carry no fueling object at all; the
  // log then shows "—" per field instead of the page failing to render.
  const fueling = race.fueling ?? {};

  // Average pace (speed for rides) over the whole race, stops included.
  const totalMin = parseClockToMinutes(race.finishTime);
  const ride = isCyclingSport(race.sport);
  const avgStat = {
    label: t(ride ? "debrief.stat.avgSpeed" : "debrief.stat.avgPace"),
    value: totalMin > 0 && race.distanceKm > 0
      ? (ride ? t("debrief.stat.speedValue", { kmh: race.distanceKm / (totalMin / 60) }) : fmtPace(totalMin / race.distanceKm))
      : "—",
    sub: null, accent: T.paper, hero: false,
  };

  return (
    <div>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 28 }}>
        <button onClick={onBack} style={{ background: "none", border: "none", color: T.inkDim, fontFamily: FONT_BODY, fontSize: 13.5, cursor: "pointer", padding: 0, display: "inline-flex", alignItems: "center", gap: 6 }}>
          {t("actions.backToRaces")}
        </button>
        {onEdit && (
          <Button variant="secondary" onClick={onEdit} style={{ padding: "8px 16px", fontSize: 13 }}>{t("debrief.editRace")}</Button>
        )}
      </div>

      {/* Editorial header: the race as a story, with its photo when there is
          one. The verdict reads as words with an icon, not a capitalised pill,
          and the headline — the AI's lede when it has arrived, the engine's
          otherwise — is the page's thesis. */}
      <header className="debrief-head" style={{ display: "grid", gridTemplateColumns: "minmax(0, 1.25fr) minmax(0, 1fr)", gap: 36, alignItems: "stretch", marginBottom: 44 }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontFamily: FONT_BODY, fontSize: 13, fontWeight: 600, letterSpacing: 0.6, textTransform: "uppercase", color: T.brass, marginBottom: 10 }}>{t("debrief.eyebrow")}</div>
          <h1 style={{ fontFamily: FONT_DISPLAY, fontSize: 46, fontWeight: 600, lineHeight: 1.08, margin: "0 0 10px", color: T.paper, letterSpacing: -1, textWrap: "balance" }}>{race.name}</h1>
          <div style={{ fontFamily: FONT_BODY, fontSize: 15, color: T.inkDim, marginBottom: 26 }}>
            {fmtDate(race.date)} · {t(`sport.${race.sport}`)} · {race.distanceKm} km · +{race.elevationM} m
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 8, fontFamily: FONT_BODY, fontSize: 15, fontWeight: 600, color: vColor, marginBottom: 10 }}>
            <VerdictIcon size={19} />
            {t(`debrief.verdictLine.${verdictKey(race.verdict)}`)}
          </div>
          <p style={{ fontFamily: FONT_DISPLAY, fontSize: 24, fontWeight: 600, lineHeight: 1.3, color: T.paper, margin: 0, maxWidth: 680 }}>
            {headline}
          </p>
          {analysisNote && (
            <div style={{ display: "flex", alignItems: "center", gap: 6, fontFamily: FONT_BODY, fontSize: 13, color: T.inkDim, marginTop: 14 }}>
              <SparkIcon size={13} />{analysisNote}
            </div>
          )}
        </div>
        <PhotoSlot className="debrief-photo" src={racePhoto(race)} alt={race.name} seed={race.id} style={{ borderRadius: R.lg, minHeight: 260 }} />
      </header>

      {onLinkPlan && <PlanLink race={race} plan={plan} plans={plans} onLink={onLinkPlan} onUnlink={onUnlinkPlan} onOpenPlan={onOpenPlan} />}

      {/* The findings lead the page — they are what the athlete came for. */}
      <div style={{ marginBottom: 56 }}>
        <SectionHeader title={t("debrief.findings.title")} sub={t("debrief.findings.sub")} />
        <div className="takeaway-grid" style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 16 }}>
          {allFindings.map((f, i) => {
            const { title, body, evidence } = findingText(t, f);
            return (
              <FindingCard
                key={i}
                className="stat-enter"
                style={{ animationDelay: `${i * 70}ms` }}
                kind={f.kind}
                kindLabel={t(`debrief.kind.${f.kind ?? "context"}`)}
                title={title}
                body={body}
                evidence={evidence}
                footer={<WhyLink sources={f.sources?.length ? f.sources : evidenceFor(f.key)} />}
              />
            );
          })}
        </div>
      </div>

      {/* Key figures. One strip with dividers rather than four bordered boxes:
          with the takeaway cards above, a second row of cards read as noise and
          left the headline figure with nothing to stand out against. */}
      <div className="stat-strip" style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", border: `1px solid ${T.line}`, background: T.surface, borderRadius: R.lg, overflow: "hidden", marginBottom: 56 }}>
        {[
          { label: t("debrief.stat.finishTime"), value: race.finishTime, sub: null, accent: T.brass, hero: true },
          { label: t("debrief.stat.placement"), value: `${race.placement}/${race.field}`, sub: t("debrief.percentile", { pct: race.percentile }), accent: T.paper, hero: false },
          avgStat,
          { label: t("debrief.stat.conditions"), value: `${race.tempC}°C`, sub: t("debrief.humidity", { pct: race.humidity }), accent: T.paper, hero: false },
        ].map(({ label, value, sub, accent, hero }, i) => (
          <div key={label} className="stat-enter" style={{ animationDelay: `${i * 70}ms`, background: hero ? T.sageTint : "transparent", borderLeft: i ? `1px solid ${T.line}` : "none", padding: "18px 20px" }}>
            <div style={{ fontFamily: FONT_BODY, fontSize: 12.5, fontWeight: 500, color: T.inkDim, marginBottom: 12 }}>{label}</div>
            <div style={{ fontFamily: FONT_DISPLAY, fontSize: 34, fontWeight: 600, color: accent, lineHeight: 1, letterSpacing: 0 }}>{value}</div>
            {sub && <div style={{ fontFamily: FONT_MONO, fontSize: 12.5, color: T.inkDim, marginTop: 8 }}>{sub}</div>}
          </div>
        ))}
      </div>

      {/* No splits, no chart — and no orphan section header above an empty card.
          The takeaways say what is missing (context.noSplits) instead. */}
      {(race.splits?.length ?? 0) >= 2 && (
        <div style={{ marginBottom: 56 }}>
          <SectionHeader title={t("debrief.chart.title")} sub={t("debrief.chart.sub", { context: race.stoppedSec != null ? "moving" : undefined })} />
          <Card style={{ padding: "18px 14px 10px" }}>
            <PaceHeatStrip race={race} />
          </Card>
        </div>
      )}

      <div style={{ marginBottom: 56 }}>
        <SectionHeader
          title={t("debrief.fuelingLog.title")}
          sub={t(fueling.inputMode === "sections" && fueling.sections?.length
            ? "debrief.fuelingLog.subSections"
            : "debrief.fuelingLog.subTotals")}
        />
        <div className="fueling-grid" style={{ display: "grid", gridTemplateColumns: "1.2fr 1fr", gap: 40, alignItems: "start" }}>
          <div>
            {fueling.inputMode === "sections" && fueling.sections?.length ? (
              <Card style={{ padding: "16px 18px" }}>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 0.8fr 0.8fr 0.8fr", gap: 8, paddingBottom: 10, borderBottom: `1px solid ${T.line}`, fontFamily: FONT_BODY, fontSize: 11.5, fontWeight: 500, color: T.inkDim }}>
                  <div>{t("debrief.fuelingLog.colSection")}</div><div>{t("debrief.fuelingLog.colCarbs")}</div><div>{t("debrief.fuelingLog.colSodium")}</div><div>{t("debrief.fuelingLog.colFluid")}</div>
                </div>
                {(() => {
                  const bench = fuelingBenchmarks(race.finishTime);
                  return fueling.sections.map((s, i) => {
                    const low = bench.needsCarbs && s.carbsPerHr < bench.carbsLow;
                    return (
                      <div key={i} style={{ display: "grid", gridTemplateColumns: "1fr 0.8fr 0.8fr 0.8fr", gap: 8, padding: "10px 0", borderBottom: i < fueling.sections.length - 1 ? `1px solid ${T.line}88` : "none", alignItems: "baseline", fontFamily: FONT_MONO, fontSize: 12.5 }}>
                        <span style={{ color: T.ink }}>km {s.fromKm}–{s.toKm}</span>
                        <span style={{ color: low ? T.ember : T.paper }}>{s.carbsPerHr} g/hr</span>
                        <span style={{ color: T.ink }}>{s.sodiumPerHr}</span>
                        <span style={{ color: T.ink }}>{s.fluidsPerHr}</span>
                      </div>
                    );
                  });
                })()}
                <div style={{ marginTop: 12, paddingTop: 12, borderTop: `1px solid ${T.line}`, fontFamily: FONT_MONO, fontSize: 11.5, color: T.inkDim }}>
                  {t("debrief.fuelingLog.raceAvg", { carbs: fueling.carbsPerHr, caffeine: fueling.caffeine })}
                </div>
              </Card>
            ) : (
              <Card>
                {[
                  // An unlogged value renders "—", not zero. i18next leaves the
                  // raw "{{value, number}}" in place when the value is
                  // undefined, and "0 g/hr" would assert something the athlete
                  // never told us.
                  ["debrief.fuelingLog.carbohydrate", "debrief.fuelingLog.carbsValue", fueling.carbsPerHr],
                  ["debrief.fuelingLog.sodium", "debrief.fuelingLog.sodiumValue", fueling.sodiumPerHr],
                  ["debrief.fuelingLog.fluids", "debrief.fuelingLog.fluidsValue", fueling.fluidsPerHr],
                  ["debrief.fuelingLog.caffeine", "debrief.fuelingLog.caffeineValue", fueling.caffeine],
                ].map(([labelKey, valueKey, value]) => [
                  t(labelKey),
                  value == null ? "—" : t(valueKey, { value }),
                ]).map(([k, v], i) => (
                  <div key={k} style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", padding: "11px 0", borderBottom: i < 3 ? `1px solid ${T.line}` : "none" }}>
                    <span style={{ fontFamily: FONT_BODY, fontSize: 13.5, color: T.inkDim }}>{k}</span>
                    <span style={{ fontFamily: FONT_MONO, fontSize: 13.5, color: T.paper }}>{v}</span>
                  </div>
                ))}
              </Card>
            )}
          </div>

          <div>
            <div style={{ fontFamily: FONT_DISPLAY, fontSize: 16, fontWeight: 600, letterSpacing: 0, color: T.paper, marginBottom: 10 }}>{t("debrief.fuelingContext.title")}</div>
            {(() => {
              const bench = fuelingBenchmarks(race.finishTime);
              const durationMin = Math.round(parseClockToMinutes(race.finishTime));
              // <1> is the emphasised phrase; the sentence is one catalog entry
              // so French can place the emphasis where the grammar wants it.
              const em = <span style={{ color: T.brass, fontWeight: 600 }} />;
              if (!bench.needsCarbs) {
                return (
                  <div style={{ fontFamily: FONT_BODY, fontSize: 14.5, color: T.ink, lineHeight: 1.6 }}>
                    <Trans i18nKey="debrief.fuelingContext.notRequired" values={{ durationMin }} components={[em, em]} />
                  </div>
                );
              }
              return (
                <div style={{ fontFamily: FONT_BODY, fontSize: 14.5, color: T.ink, lineHeight: 1.6 }}>
                  <Trans
                    i18nKey="debrief.fuelingContext.target"
                    values={{ durationMin, carbsLabel: bench.carbsLabel }}
                    components={[em, em]}
                  />
                  . {t(bench.rationaleKey, { ns: "plan" })}{" "}
                  <WhyLink sources={evidenceFor("fuelingContext")} />
                </div>
              );
            })()}
          </div>
        </div>
      </div>

      {/* A race the engine has no recommendation for should not leave a heading
          and a subtitle sitting over nothing. */}
      {shownRecs.length > 0 && (
        <div style={{ marginBottom: 56 }}>
          <SectionHeader title={t("debrief.recommendations.title")} sub={t("debrief.recommendations.sub")} />
          <div>
            {shownRecs.map((r, i) => {
              const { action, why, evidence } = recText(t, r);
              return <Recommendation key={i} index={i + 1} action={action} why={why} evidence={evidence} footer={<WhyLink sources={r.sources?.length ? r.sources : evidenceFor(r.key)} />} />;
            })}
          </div>
        </div>
      )}

      <Card style={{ padding: "22px 26px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, flexWrap: "wrap", background: T.sageTint, border: "none" }}>
        <div style={{ fontFamily: FONT_BODY, fontSize: 14.5, color: T.ink }}>
          <Trans
            i18nKey="debrief.askCoach.prompt"
            components={[<span style={{ color: T.paper, fontWeight: 500 }} />, <span style={{ color: T.paper, fontWeight: 500 }} />]}
          />
        </div>
        <Button onClick={onAskCoach} style={{ flexShrink: 0 }}>{t("debrief.askCoach.cta")}</Button>
      </Card>
    </div>
  );
}
