import { useTranslation } from "react-i18next";
import { T, R, FONT_BODY, FONT_DISPLAY, FONT_MONO } from "../constants.js";
import { minutesToClock } from "../utils/racePlan.js";
import { whatIfBounds } from "../utils/whatIf.js";

/*
  "What if I finish in…" (docs/design-interactive-plan.md, section 1). A native
  range input, so arrow keys, Page Up/Down and screen readers work, with tick
  marks for the goal range ends. The plan page re-solves everything below it
  for the value; this component only picks the minutes.

  `value` is the what-if target in minutes, or null for the plan's own target.
*/
export default function WhatIfSlider({ targetMinutes, range, value, onChange, onReset, onKeep, missedCutoffs = 0 }) {
  const { t } = useTranslation();
  const P = (key, opts) => t(key, { ns: "plan", ...opts });
  const { min, max, step } = whatIfBounds(targetMinutes);
  const current = value ?? targetMinutes;
  const active = value != null && value !== targetMinutes;
  const pct = (m) => ((Math.min(max, Math.max(min, m)) - min) / (max - min)) * 100;

  const ticks = [
    range?.aggressive?.targetMinutes && { key: "aggressive", minutes: range.aggressive.targetMinutes },
    { key: "predicted", minutes: targetMinutes },
    range?.conservative?.targetMinutes && { key: "conservative", minutes: range.conservative.targetMinutes },
  ].filter((k) => k && k.minutes >= min && k.minutes <= max);

  return (
    <section aria-label={P("view.whatIf.label")} style={{ marginBottom: 32, background: T.surface, border: `1px solid ${active ? T.brassDim : T.line}`, borderRadius: R.md, padding: "16px 18px" }}>
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
        <label htmlFor="what-if" style={{ fontFamily: FONT_BODY, fontSize: 14, fontWeight: 600, color: T.paper }}>{P("view.whatIf.label")}</label>
        <span style={{ fontFamily: FONT_DISPLAY, fontSize: 26, fontWeight: 600, color: active ? T.brass : T.paper, fontVariantNumeric: "tabular-nums" }} aria-hidden="true">
          {minutesToClock(current)}
        </span>
      </div>

      <div style={{ position: "relative", marginTop: 10 }}>
        <input
          id="what-if"
          className="what-if-range"
          type="range"
          min={min}
          max={max}
          step={step}
          value={current}
          aria-valuetext={minutesToClock(current)}
          onChange={(e) => onChange(Number(e.target.value))}
          style={{ width: "100%", accentColor: T.brass, margin: 0, height: 28, cursor: "pointer" }}
        />
        {/* Marks on the track for the goal range ends; their labels are the chips below. */}
        <div aria-hidden="true" style={{ position: "relative", height: 8, margin: "0 8px" }}>
          {ticks.map(({ key, minutes }) => (
            <span key={key} style={{ position: "absolute", left: `${pct(minutes)}%`, top: 0, width: 2, height: key === "predicted" ? 8 : 6, marginLeft: -1, borderRadius: 1, background: key === "predicted" ? T.paper : T.inkDim }} />
          ))}
        </div>
      </div>

      {ticks.length > 1 && (
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 8 }}>
          {ticks.map(({ key, minutes }) => {
            const on = current === minutes;
            return (
              <button
                key={key}
                type="button"
                aria-pressed={on}
                onClick={() => (key === "predicted" ? onReset() : onChange(minutes))}
                style={{ border: `1px solid ${on ? T.brassDim : T.line}`, background: on ? `${T.brass}1F` : "transparent", borderRadius: 999, padding: "5px 11px", cursor: "pointer", fontFamily: FONT_BODY, fontSize: 13, color: on ? T.brass : T.ink, fontWeight: on ? 600 : 500 }}
              >
                {P(`view.range.${key}`)} <span style={{ fontFamily: FONT_MONO, fontSize: 12 }}>{minutesToClock(minutes)}</span>
              </button>
            );
          })}
        </div>
      )}

      {active ? (
        <div role="status" style={{ marginTop: 10, paddingTop: 12, borderTop: `1px solid ${T.line}`, display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          <span style={{ flex: "1 1 260px", fontFamily: FONT_BODY, fontSize: 13.5, color: T.ink, lineHeight: 1.5 }}>
            {P("view.whatIf.showing", { clock: minutesToClock(current), target: minutesToClock(targetMinutes) })}
            {missedCutoffs > 0 && <strong style={{ color: T.ember, fontWeight: 600 }}> {P("view.whatIf.cutoffs", { count: missedCutoffs })}</strong>}
            <span style={{ display: "block", color: T.inkDim, fontSize: 12.5 }}>{P("view.whatIf.note")}</span>
          </span>
          <span style={{ display: "flex", gap: 8 }}>
            <button type="button" onClick={onReset} style={{ fontFamily: FONT_BODY, fontSize: 13.5, color: T.ink, background: "none", border: `1px solid ${T.line}`, borderRadius: 4, padding: "8px 14px", cursor: "pointer" }}>{P("view.whatIf.reset")}</button>
            {onKeep && <button type="button" onClick={onKeep} style={{ fontFamily: FONT_BODY, fontSize: 13.5, fontWeight: 600, color: "#FFFFFF", background: T.brass, border: "none", borderRadius: 4, padding: "8px 14px", cursor: "pointer" }}>{P("view.whatIf.keep")}</button>}
          </span>
        </div>
      ) : (
        <div style={{ marginTop: 8, fontFamily: FONT_BODY, fontSize: 13, color: T.inkDim, lineHeight: 1.5 }}>{P("view.whatIf.hint")}</div>
      )}
    </section>
  );
}
