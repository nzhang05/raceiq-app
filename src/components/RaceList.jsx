import { useState, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { T, R, FONT_DISPLAY, FONT_BODY, SPORTS } from "../constants.js";
import { fmtDate } from "../utils/time.js";
import { findingText, recText, headlineText } from "../i18n/render.js";
import { seasonSummary, pickPattern, raceInsight } from "../utils/season.js";
import { routeOutline, outlinePath } from "../utils/route.js";
import { heroPhoto } from "../lib/photos.js";
import { Button } from "./ui.jsx";
import { TopoLines } from "./Topo.jsx";
import SportIcon from "./SportIcon.jsx";
import {
  ArrowUpRightIcon, AlertIcon, BalanceIcon, ChevronRightIcon, CompassIcon, TrophyIcon,
} from "./icons.jsx";

/*
  Races — the home page.

  Top to bottom: a full-width photo banner (rendered by App, above <main>,
  so it can span the window), the season card lifted over its bottom edge,
  the one pattern worth noting (when the data supports one), then each race
  as a card: its route, its numbers and a single insight. Every figure and
  every claim comes from the engine (src/utils/season.js, analysis.js); this
  file only lays them out.
*/

// The full-width banner. App renders it outside <main> on the list view.
export function HomeBanner() {
  const { t } = useTranslation();
  const photo = heroPhoto();
  return (
    <section className="home-banner" style={{ position: "relative", height: 300, background: "#22302A", overflow: "hidden" }}>
      {photo
        ? <img src={photo} alt={t("raceList.hero.photoAlt")} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }} />
        : <div aria-hidden="true" style={{ position: "absolute", inset: 0 }}><TopoLines seed="hero" opacity={0.25} /></div>}
      <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, background: "rgba(8,12,10,0.62)" }}>
        <div className="home-banner-text" style={{ maxWidth: 1160, margin: "0 auto", padding: "18px 32px 76px", color: "#fff" }}>
          <h1 style={{ fontFamily: FONT_BODY, fontWeight: 700, fontSize: 36, lineHeight: 1.1, margin: 0, textWrap: "balance" }}>
            {t("raceList.hero.title")}
          </h1>
          <p className="home-banner-sub" style={{ fontFamily: FONT_BODY, fontSize: 17, lineHeight: 1.45, margin: "6px 0 0", color: "#EEF1EE" }}>
            {t("raceList.hero.sub")}
          </p>
        </div>
      </div>
    </section>
  );
}

const card = { background: T.surface, border: `1px solid ${T.line}`, borderRadius: R.lg };

function BigStat({ label, value, unit }) {
  return (
    <div className="season-stat" style={{ minWidth: 0 }}>
      <div style={{ fontFamily: FONT_BODY, fontSize: 14, fontWeight: 500, color: T.inkDim }}>{label}</div>
      <div className="season-value" style={{ fontFamily: FONT_DISPLAY, fontSize: 48, fontWeight: 700, lineHeight: 1, color: T.paper, marginTop: 4 }}>
        {value}
        {unit && <span style={{ fontSize: "0.46em", fontWeight: 600, marginLeft: 4 }}>{unit}</span>}
      </div>
    </div>
  );
}

function SeasonSummary({ races, onOpen }) {
  const { t, i18n } = useTranslation();
  const s = useMemo(() => seasonSummary(races), [races]);
  const num = new Intl.NumberFormat(i18n.language);
  return (
    <section aria-labelledby="season-title" className="season-card" style={{ ...card, padding: "22px 28px", marginBottom: 16 }}>
      <h2 id="season-title" style={{ fontFamily: FONT_BODY, fontSize: 19, fontWeight: 700, margin: "0 0 14px", color: T.paper }}>
        {t("raceList.season.title")}
        {s.yearsLabel && <span style={{ fontSize: 15, fontWeight: 400, color: T.inkDim }}> · {s.yearsLabel}</span>}
      </h2>
      <div className="season-grid" style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr)) minmax(0, 1.3fr)", gap: 24, alignItems: "end" }}>
        <BigStat label={t("raceList.season.races", { count: s.count })} value={s.count} />
        <BigStat label={t("raceList.season.distance")} value={num.format(s.km)} unit={t("raceList.season.kmUnit")} />
        <BigStat label={t("raceList.season.onCourseLong")} value={num.format(s.hours)} unit={t("raceList.season.hUnit")} />
        {s.strongest && (
          <div className="season-strongest" style={{ borderLeft: `1px solid ${T.line}`, paddingLeft: 24, minWidth: 0 }}>
            <div style={{ fontFamily: FONT_BODY, fontSize: 14, fontWeight: 500, color: T.inkDim }}>{t("raceList.season.strongest")}</div>
            <button
              type="button"
              onClick={() => onOpen(s.strongest.id)}
              style={{ all: "unset", cursor: "pointer", display: "block", fontFamily: FONT_BODY, fontSize: 18, fontWeight: 700, color: T.paper, marginTop: 4 }}
            >
              {s.strongest.name}
            </button>
            <div style={{ fontFamily: FONT_DISPLAY, fontSize: 26, fontWeight: 700, color: T.brass, lineHeight: 1.15 }}>
              {s.strongest.finishTime}
              <span style={{ fontFamily: FONT_BODY, fontSize: 14, fontWeight: 400, color: T.inkDim, marginLeft: 8 }}>{fmtDate(s.strongest.date)}</span>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

// The evidence behind a pattern: one bar per race, the races it's about in
// green and the rest in grey, against the pattern's threshold.
function PatternBars({ pattern }) {
  const { t } = useTranslation();
  const max = Math.max(pattern.threshold * 1.25, ...pattern.bars.map((b) => b.value));
  const thresholdPct = (pattern.threshold / max) * 100;
  const label = pattern.unit === "pct"
    ? t("raceList.pattern.chartFuel")
    : t("raceList.pattern.chartTemp", { threshold: pattern.threshold });
  return (
    <figure style={{ margin: 0, minWidth: 0 }}>
      <div role="img" aria-label={`${label}: ${pattern.bars.map((b) => `${b.name} ${b.value}${pattern.unit === "pct" ? "%" : "°C"}`).join(", ")}`} style={{ position: "relative", height: 64, display: "flex", alignItems: "flex-end", gap: 10, padding: "0 4px" }}>
        <div aria-hidden="true" style={{ position: "absolute", left: 0, right: 0, bottom: `${thresholdPct}%`, borderTop: `1.5px dashed ${T.inkDim}` }}>
          <span style={{ position: "absolute", right: 0, top: -19, fontFamily: FONT_BODY, fontSize: 12, color: T.inkDim, background: T.surface, paddingLeft: 4 }}>
            {pattern.unit === "pct" ? t("raceList.pattern.target") : `${pattern.threshold}°C`}
          </span>
        </div>
        {pattern.bars.map((b) => (
          <div key={b.id} title={`${b.name}: ${b.value}${pattern.unit === "pct" ? "%" : "°C"}`} style={{ flex: "1 1 0", maxWidth: 30, height: `${Math.max(6, (b.value / max) * 100)}%`, borderRadius: 3, background: b.hit ? T.brass : T.sage }} />
        ))}
      </div>
    </figure>
  );
}

function PatternPanel({ races, onOpen }) {
  const { t } = useTranslation();
  const pattern = useMemo(() => pickPattern(races), [races]);
  return (
    <section
      aria-labelledby="pattern-title"
      className="pattern-panel"
      style={{ ...card, display: "grid", gridTemplateColumns: pattern ? "auto minmax(0, 1fr) minmax(140px, 200px)" : "auto minmax(0, 1fr)", gap: 18, alignItems: "center", padding: "16px 24px", marginBottom: 32 }}
    >
      <span aria-hidden="true" style={{ width: 46, height: 46, borderRadius: 10, display: "grid", placeItems: "center", background: T.sageTint, color: T.brass }}>
        <CompassIcon size={24} />
      </span>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontFamily: FONT_BODY, fontSize: 13, fontWeight: 600, color: T.brass, marginBottom: 2 }}>
          {t("raceList.pattern.eyebrow")}
        </div>
        {pattern ? (
          <>
            <h2 id="pattern-title" style={{ fontFamily: FONT_BODY, fontSize: 18, fontWeight: 700, lineHeight: 1.3, margin: "0 0 2px", color: T.paper }}>
              {t(`raceList.pattern.${pattern.key}.title`)}
            </h2>
            <p style={{ fontFamily: FONT_BODY, fontSize: 15, lineHeight: 1.5, color: T.ink, margin: "0 0 4px" }}>
              {t(`raceList.pattern.${pattern.key}.body`, { count: pattern.count, total: pattern.total })}
            </p>
            <div style={{ fontFamily: FONT_BODY, fontSize: 14, color: T.ink }}>
              {t("raceList.pattern.racesBehind")}{" "}
              {pattern.races.map((r, i) => (
                <span key={r.id}>
                  {i > 0 && ", "}
                  <button type="button" onClick={() => onOpen(r.id)} style={{ all: "unset", cursor: "pointer", color: T.brass, fontWeight: 600, textDecoration: "underline", textUnderlineOffset: 3 }}>
                    {r.name}
                  </button>
                </span>
              ))}
            </div>
          </>
        ) : (
          <p id="pattern-title" style={{ fontFamily: FONT_BODY, fontSize: 15, lineHeight: 1.55, color: T.ink, margin: 0 }}>{t("raceList.pattern.none")}</p>
        )}
      </div>
      {pattern && <PatternBars pattern={pattern} />}
    </section>
  );
}

const TONE = {
  strength: { color: T.green, Icon: ArrowUpRightIcon },
  mixed: { color: T.neutral, Icon: BalanceIcon },
  limiter: { color: T.ember, Icon: AlertIcon },
};

function RouteThumb({ race }) {
  const { t } = useTranslation();
  const pts = useMemo(() => routeOutline(race), [race]);
  if (!pts) {
    return (
      <span role="img" aria-label={t("raceList.card.noRoute")} style={{ color: T.inkDim, display: "flex" }}>
        <SportIcon sport={race.sport} size={34} />
      </span>
    );
  }
  const [sx, sy] = pts[0];
  return (
    <svg className="route-outline" viewBox="0 0 100 100" width="100%" height="100%" aria-hidden="true" focusable="false" style={{ maxWidth: 112, maxHeight: 92, overflow: "visible" }}>
      <path d={outlinePath(pts)} fill="none" stroke={T.brass} strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      <circle cx={sx} cy={sy} r="4" fill={T.surface} stroke={T.paper} strokeWidth="2" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

function CardStat({ label, value, unit }) {
  return (
    <div style={{ minWidth: 0 }}>
      <div style={{ fontFamily: FONT_BODY, fontSize: 13, color: T.inkDim }}>{label}</div>
      <div className="rc-stat-value" style={{ fontFamily: FONT_DISPLAY, fontSize: 27, fontWeight: 700, lineHeight: 1.1, color: T.paper, whiteSpace: "nowrap" }}>
        {value}
        {unit && <span style={{ fontSize: "0.56em", fontWeight: 600, marginLeft: 2 }}>{unit}</span>}
      </div>
    </div>
  );
}

function RaceCard({ race, races, isBest, onOpen, onDelete, onToggleSelect, isSelected, index }) {
  const { t } = useTranslation();
  const isCustom = race.id.startsWith("custom-");
  const insight = useMemo(() => raceInsight(race, races), [race, races]);
  const { color, Icon } = TONE[insight.tone];
  const title = insight.topLimiter ? findingText(t, insight.topLimiter).title : t(`raceList.card.${insight.tone}`);
  const body = insight.firstRec ? recText(t, insight.firstRec).action : headlineText(t, race);

  return (
    <article
      onClick={() => onOpen(race.id)}
      className={`race-row race-card${isSelected ? " is-selected" : ""}`}
      style={{ display: "grid", gridTemplateColumns: "150px minmax(0, 1fr) minmax(0, 300px) 32px", gridTemplateAreas: '"thumb head insight chev" "thumb stats insight chev"', alignItems: "stretch", background: T.surface, border: `1px solid ${isSelected ? T.brass : T.line}`, borderRadius: R.lg, overflow: "hidden", marginBottom: 12, cursor: "pointer", animation: "fadeIn 280ms ease both", animationDelay: `${index * 40}ms` }}
    >
      <div className="rc-thumb" style={{ gridArea: "thumb", position: "relative", background: "#EEF1EF", display: "flex", alignItems: "center", justifyContent: "center", padding: 14, minHeight: 132 }}>
        <RouteThumb race={race} />
        <button
          type="button"
          role="checkbox"
          aria-checked={isSelected}
          aria-label={t("raceList.selectAria", { name: race.name })}
          className="select-cb"
          onClick={(e) => { e.stopPropagation(); onToggleSelect(race.id); }}
          style={{ position: "absolute", top: 8, left: 8, width: 26, height: 26, borderRadius: 7, border: `1.5px solid ${isSelected ? T.brass : T.line}`, background: isSelected ? T.brass : T.surface, display: "grid", placeItems: "center", cursor: "pointer", padding: 0 }}
        >
          {isSelected && <span aria-hidden="true" style={{ color: "#fff", fontSize: 13, fontWeight: 700, lineHeight: 1 }}>✓</span>}
        </button>
      </div>

      <div className="rc-head" style={{ gridArea: "head", padding: "16px 22px 0", minWidth: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 6, fontFamily: FONT_BODY, fontSize: 14, color: T.inkDim, flexWrap: "wrap" }}>
          <span aria-hidden="true" style={{ display: "flex" }}><SportIcon sport={race.sport} size={14} /></span>
          <span>{t(`sport.${race.sport}`)} · {fmtDate(race.date)}</span>
          {isBest && (
            <span style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 12, fontWeight: 600, color: T.brassDim, background: T.sageTint, borderRadius: 999, padding: "2px 9px 2px 7px", marginLeft: 4 }}>
              <TrophyIcon size={12} />{t("raceList.card.best")}
            </span>
          )}
        </div>
        <h3 style={{ margin: "3px 0 0", minWidth: 0, overflow: "hidden" }}>
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); onOpen(race.id); }}
            style={{ all: "unset", cursor: "pointer", maxWidth: "100%", boxSizing: "border-box", fontFamily: FONT_BODY, fontSize: 20, fontWeight: 700, lineHeight: 1.25, color: T.paper, overflow: "hidden", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical" }}
          >
            {race.name}
          </button>
        </h3>
      </div>

      <div className="rc-stats" style={{ gridArea: "stats", display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 14, padding: "12px 22px 16px", maxWidth: 580, alignSelf: "end" }}>
        <CardStat label={t("raceList.card.statTime")} value={race.finishTime} />
        <CardStat label={t("raceList.card.statDistance")} value={race.distanceKm} unit={t("raceList.season.kmUnit")} />
        <CardStat label={t("raceList.card.statElevation")} value={race.elevationM} unit={t("raceList.card.unitM")} />
        <CardStat label={t("raceList.card.statTemp")} value={race.tempC} unit={t("raceList.card.unitC")} />
      </div>

      <div className="rc-insight" style={{ gridArea: "insight", display: "flex", gap: 10, borderLeft: `1px solid ${T.line}`, margin: "16px 0", padding: "0 0 0 20px", minWidth: 0, alignItems: "center" }}>
        <span aria-hidden="true" style={{ color, display: "flex", alignSelf: "flex-start", paddingTop: 2 }}><Icon size={18} /></span>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontFamily: FONT_BODY, fontSize: 16, fontWeight: 700, lineHeight: 1.3, color }}>{title}</div>
          {body && <div className="rc-insight-body" style={{ fontFamily: FONT_BODY, fontSize: 14.5, lineHeight: 1.4, color: T.ink, marginTop: 2 }}>{body}</div>}
          <div style={{ fontFamily: FONT_BODY, fontSize: 14.5, fontWeight: 600, color: T.brass, marginTop: 5 }}>{t("raceList.card.viewAnalysis")}</div>
        </div>
      </div>

      <div className="rc-chevron" style={{ gridArea: "chev", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 10, color: T.inkDim, paddingRight: 8 }}>
        {isCustom && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              // Visible on touch screens, so one stray tap mustn't lose a race.
              if (window.confirm(t("raceList.deleteConfirm", { name: race.name }))) onDelete(race.id);
            }}
            aria-label={t("raceList.deleteRaceAria", { name: race.name })}
            title={t("raceList.deleteRace")}
            className="delete-btn"
            style={{ background: "none", border: "none", color: T.inkDim, cursor: "pointer", fontSize: 20, lineHeight: 1, padding: 2, borderRadius: 6 }}
          >
            ×
          </button>
        )}
        <ChevronRightIcon size={20} />
      </div>
    </article>
  );
}

// A signed-in athlete with nothing logged yet: what the app does with a race,
// and both ways in, under the same hero a returning athlete sees.
function FirstRaceEmptyState({ onAddRace, onPlanRace }) {
  const { t } = useTranslation();
  return (
    <div style={{ ...card, position: "relative", overflow: "hidden", padding: "40px 28px", textAlign: "center" }}>
      <div aria-hidden="true" style={{ position: "absolute", inset: 0 }}><TopoLines seed="empty" opacity={0.14} /></div>
      <div style={{ position: "relative" }}>
        <h2 style={{ fontFamily: FONT_DISPLAY, fontSize: 26, fontWeight: 600, color: T.paper, margin: "0 0 8px" }}>{t("raceList.first.title")}</h2>
        <p style={{ fontFamily: FONT_BODY, fontSize: 16, color: T.ink, lineHeight: 1.6, maxWidth: 480, margin: "0 auto 22px" }}>{t("raceList.first.body")}</p>
        <div style={{ display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap" }}>
          <Button onClick={onAddRace}>{t("raceList.addRace")}</Button>
          <Button variant="secondary" onClick={onPlanRace}>{t("nav.planRace")}</Button>
        </div>
      </div>
    </div>
  );
}

const SORTS = {
  newest: (a, b) => new Date(b.date) - new Date(a.date),
  oldest: (a, b) => new Date(a.date) - new Date(b.date),
  best: (a, b) => (b.percentile ?? 0) - (a.percentile ?? 0),
};

export default function RaceList({ races, onOpen, onAddRace, onPlanRace, onDelete, selectedIds, onToggleSelect, onCompare, onClearSelection }) {
  const { t } = useTranslation();
  const [sport, setSport] = useState("All");
  const [sort, setSort] = useState("newest");
  // Only the sports this athlete has raced, so no chip leads to an empty list.
  const sports = useMemo(() => SPORTS.filter((s) => s === "All" || races.some((r) => r.sport === s)), [races]);
  const filtered = useMemo(
    () => (sport === "All" ? races : races.filter((r) => r.sport === sport)),
    [sport, races],
  );
  const shown = useMemo(() => [...filtered].sort(SORTS[sort]), [filtered, sort]);
  const bestId = useMemo(() => (races.length >= 2 ? seasonSummary(races).strongest?.id : null), [races]);

  if (races.length === 0) {
    return (
      <div className="home-lift">
        <FirstRaceEmptyState onAddRace={onAddRace} onPlanRace={onPlanRace} />
      </div>
    );
  }

  return (
    <div className="home-lift">
      <SeasonSummary races={filtered} onOpen={onOpen} />
      <PatternPanel races={filtered} onOpen={onOpen} />

      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 14, flexWrap: "wrap", marginBottom: 22 }}>
        <div role="group" aria-label={t("raceList.filterAria")} style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {sports.map((s) => {
            const on = sport === s;
            return (
              <button
                key={s}
                type="button"
                aria-pressed={on}
                onClick={() => setSport(s)}
                style={{ display: "inline-flex", alignItems: "center", gap: 7, fontFamily: FONT_BODY, fontSize: 14, fontWeight: 500, padding: "8px 16px", borderRadius: R.pill, border: `1px solid ${on ? T.paper : T.line}`, background: on ? T.paper : T.surface, color: on ? "#fff" : T.paper, cursor: "pointer", transition: "all 140ms ease" }}
              >
                {s !== "All" && <SportIcon sport={s} size={15} />}
                {s === "All" ? t("raceList.filterAll") : t(`sport.${s}`)}
              </button>
            );
          })}
        </div>
        <label style={{ display: "inline-flex", alignItems: "center", gap: 10, fontFamily: FONT_BODY, fontSize: 14, color: T.ink }}>
          {t("raceList.sort.label")}
          <select value={sort} onChange={(e) => setSort(e.target.value)} style={{ fontFamily: FONT_BODY, fontSize: 14, color: T.paper, background: T.surface, border: `1px solid ${T.line}`, borderRadius: R.sm, padding: "8px 14px", cursor: "pointer" }}>
            {Object.keys(SORTS).map((k) => <option key={k} value={k}>{t(`raceList.sort.${k}`)}</option>)}
          </select>
        </label>
      </div>

      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 12, flexWrap: "wrap", marginBottom: 14 }}>
        <h2 style={{ fontFamily: FONT_BODY, fontSize: 24, fontWeight: 700, margin: 0, color: T.paper }}>{t("raceList.recent")}</h2>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <Button variant="secondary" onClick={onPlanRace}>{t("nav.planRace")}</Button>
          <Button onClick={onAddRace}>{t("raceList.addRace")}</Button>
        </div>
      </div>

      <div>
        {shown.map((r, i) => (
          <RaceCard key={r.id} race={r} races={races} isBest={r.id === bestId} onOpen={onOpen} onDelete={onDelete} onToggleSelect={onToggleSelect} isSelected={selectedIds.has(r.id)} index={i} />
        ))}
      </div>

      {selectedIds.size >= 2 && (
        <div className="compare-bar" role="region" aria-label={t("raceList.compare")} style={{ position: "fixed", bottom: 24, left: "50%", transform: "translateX(-50%)", zIndex: 200, background: T.surface, border: `1px solid ${T.line}`, borderRadius: R.pill, padding: "10px 12px 10px 22px", display: "flex", alignItems: "center", gap: 14, boxShadow: "0 10px 34px rgba(17,20,24,0.16)" }}>
          <span style={{ fontFamily: FONT_BODY, fontSize: 14, fontWeight: 500, color: T.ink }}>
            {t("raceList.selected", { count: selectedIds.size })}
          </span>
          {selectedIds.size > 3 && (
            <span style={{ fontFamily: FONT_BODY, fontSize: 13, color: T.ember }}>{t("raceList.maxThree")}</span>
          )}
          <Button onClick={onCompare} disabled={selectedIds.size > 3} style={{ opacity: selectedIds.size > 3 ? 0.5 : 1 }}>{t("raceList.compare")}</Button>
          <button
            type="button"
            onClick={onClearSelection}
            style={{ fontFamily: FONT_BODY, fontSize: 14, padding: "8px 12px", borderRadius: R.pill, border: "none", background: "transparent", color: T.ink, cursor: "pointer" }}
          >
            {t("actions.clear")}
          </button>
        </div>
      )}
    </div>
  );
}
