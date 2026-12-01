import { useTranslation } from "react-i18next";
import { T, FONT_DISPLAY, FONT_BODY, FONT_MONO } from "../../constants.js";
import { Field, TextInput, FormSectionTitle } from "../ui.jsx";
import WhyLink from "../WhyLink.jsx";
import { evidenceFor } from "../../evidence/registry.js";

/* Section 4 — the suggested finish time, the athlete's own target, and the
   optional goal range either side of it (#22). */
export default function TargetSection({ derivedClock, derivedNote, estimateSource, aiEstimate, targetClock, setTargetClock, onTargetBlur, onUseEstimate, range }) {
  const { t } = useTranslation();
  const P = (key, opts) => t(key, { ns: "plan", ...opts });

  return (
    <>
      <FormSectionTitle>{P("form.section.targetTime")}</FormSectionTitle>

      {(derivedClock || estimateSource === "loading") && (
        <div style={{ background: T.bg2, border: `1px solid ${estimateSource === "ai" ? T.brassDim : T.line}`, borderRadius: 4, padding: "14px 16px", marginBottom: 14 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
            <span style={{ fontFamily: FONT_MONO, fontSize: 12.5, letterSpacing: 0.1, color: T.inkDim }}>{P("form.estimate")}</span>
            {estimateSource === "ai" && (
              <span style={{ fontFamily: FONT_MONO, fontSize: 11, letterSpacing: 0.5, color: T.brass, background: `${T.brass}1F`, border: `1px solid ${T.brassDim}`, borderRadius: 2, padding: "1px 6px" }}>{P("form.estimateAi")}</span>
            )}
            {estimateSource === "loading" && (
              <span style={{ fontFamily: FONT_MONO, fontSize: 12.5, letterSpacing: 0.1, color: T.inkDim }}>{P("form.estimateThinking")}</span>
            )}
          </div>
          {estimateSource === "loading"
            ? <div style={{ fontFamily: FONT_DISPLAY, fontSize: 28, fontWeight: 600, color: T.inkDim }}>—</div>
            : <div style={{ fontFamily: FONT_DISPLAY, fontSize: 28, fontWeight: 600, color: T.brass }}>{derivedClock}</div>
          }
          {derivedNote && estimateSource !== "loading" && (
            <div style={{ fontFamily: FONT_BODY, fontSize: 13, color: T.inkDim, marginTop: 6, lineHeight: 1.5 }}>{derivedNote}</div>
          )}
          {estimateSource !== "loading" && derivedClock && (
            <div style={{ marginTop: 6 }}>
              <WhyLink sources={aiEstimate?.sources?.length ? aiEstimate.sources : evidenceFor("target")} />
            </div>
          )}
        </div>
      )}

      <Field label={P("form.targetLabel")} hint={P("form.targetHint")}>
        <TextInput
          value={targetClock}
          onChange={(e) => setTargetClock(e.target.value)}
          onBlur={(e) => onTargetBlur?.(e.target.value)}
          placeholder={P("form.targetPlaceholder")}
        />
      </Field>
      {derivedClock && estimateSource !== "loading" && targetClock !== derivedClock && (
        <button
          type="button"
          onClick={onUseEstimate}
          style={{ marginTop: 8, padding: 0, border: "none", background: "none", cursor: "pointer", fontFamily: FONT_BODY, fontSize: 14, fontWeight: 600, color: T.brass, textDecoration: "underline", textUnderlineOffset: 3 }}
        >
          {P("form.useEstimate", { clock: derivedClock })}
        </button>
      )}
      {range && <GoalRange range={range} P={P} />}
    </>
  );
}

/*
  The goal range: a switch, then the aggressive and conservative goals. They
  follow the target until the athlete types one; "Use the suggested range"
  hands both back. `range` comes from RacePlanForm, which owns the state.
*/
function GoalRange({ range, P }) {
  const { enabled, setEnabled, aggressiveClock, conservativeClock, setClock, onBlur, note, custom, onReset } = range;
  return (
    <div style={{ marginTop: 18 }}>
      <label style={{ display: "flex", gap: 10, alignItems: "flex-start", cursor: "pointer" }}>
        <input
          type="checkbox"
          role="switch"
          checked={enabled}
          aria-checked={enabled}
          onChange={(e) => setEnabled(e.target.checked)}
          style={{ accentColor: T.brass, width: 18, height: 18, margin: "1px 0 0", cursor: "pointer", flexShrink: 0 }}
        />
        <span>
          <span style={{ display: "block", fontFamily: FONT_BODY, fontSize: 14.5, fontWeight: 600, color: T.paper }}>{P("form.rangeToggle")}</span>
          <span style={{ display: "block", fontFamily: FONT_BODY, fontSize: 12.5, color: T.inkDim, marginTop: 2, lineHeight: 1.45 }}>{P("form.rangeToggleHint")}</span>
        </span>
      </label>
      {enabled && (
        <div style={{ marginTop: 14 }}>
          <div className="range-fields" style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 12 }}>
            <Field label={P("form.aggressiveLabel")}>
              <TextInput value={aggressiveClock} onChange={(e) => setClock("aggressive", e.target.value)} onBlur={(e) => onBlur("aggressive", e.target.value)} inputMode="numeric" />
            </Field>
            <Field label={P("form.conservativeLabel")}>
              <TextInput value={conservativeClock} onChange={(e) => setClock("conservative", e.target.value)} onBlur={(e) => onBlur("conservative", e.target.value)} inputMode="numeric" />
            </Field>
          </div>
          {note && <div style={{ fontFamily: FONT_BODY, fontSize: 12.5, color: T.inkDim, marginTop: 7, lineHeight: 1.45 }}>{note}</div>}
          {custom && (
            <button
              type="button"
              onClick={onReset}
              style={{ marginTop: 8, padding: 0, border: "none", background: "none", cursor: "pointer", fontFamily: FONT_BODY, fontSize: 14, fontWeight: 600, color: T.brass, textDecoration: "underline", textUnderlineOffset: 3 }}
            >
              {P("form.rangeReset")}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
