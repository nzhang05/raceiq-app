import { useState } from "react";
import { useTranslation } from "react-i18next";
import WhyLink from "../WhyLink.jsx";
import { evidenceFor } from "../../evidence/registry.js";
import { T, FONT_BODY } from "../../constants.js";
import { fuelNoteText } from "../../i18n/render.js";
import { sodiumText, fluidsText, caffeineText } from "../../utils/nutritionText.js";
import { Field, TextInput, FormSectionTitle } from "../ui.jsx";

/*
  Section 5 — optional fueling overrides. A blank field means "use what RaceIQ
  derives", which is shown as the placeholder along with where it came from.
*/
export default function FuelingSection({ derivedFueling, aiStatus = "idle", sweatRate = "", setSweatRate = () => {}, fuelCarbs, setFuelCarbs, fuelSodium, setFuelSodium, fuelFluids, setFuelFluids, fuelCaffeine, setFuelCaffeine }) {
  const { t } = useTranslation();
  const P = (key, opts) => t(key, { ns: "plan", ...opts });

  // Under each field: RaceIQ's suggestion in words, then where it came from.
  // The placeholder alone was easy to miss, and gone once the field had focus.
  function fuelHint(metric) {
    if (!derivedFueling) return P("form.fuelHint.needTarget");
    const src = derivedFueling.sources[metric];
    const source = src === "ai" ? P("form.fuelHint.ai")
      : src === "history" ? P("form.fuelHint.history", { count: derivedFueling.basedOnRaces })
      : P("form.fuelHint.generic");
    const value = {
      carbs: derivedFueling.carbsTargetNum != null ? `${derivedFueling.carbsTargetNum} g` : derivedFueling.carbsPerHr,
      sodium: sodiumText(P, derivedFueling),
      fluids: fluidsText(P, derivedFueling),
      caffeine: caffeineText(P, derivedFueling),
    }[metric];
    return value ? P("form.fuelSuggested", { value, source }) : source;
  }

  return (
    <>
      <FormSectionTitle>{P("form.section.fueling")}</FormSectionTitle>

      <p style={{ fontFamily: FONT_BODY, fontSize: 13.5, color: T.inkDim, margin: "0 0 14px", lineHeight: 1.5 }}>
        {P("form.fuelingIntro", {
          defaultsPart: derivedFueling?.basedOnRaces ? "" : P("form.fuelingIntroDefaults"),
        })}
      </p>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
        <Field label={P("form.carbs")} hint={fuelHint("carbs")}>
          <TextInput type="number" value={fuelCarbs} onChange={(e) => setFuelCarbs(e.target.value)} placeholder={derivedFueling?.carbsTargetNum != null ? String(derivedFueling.carbsTargetNum) : "—"} />
        </Field>
        <Field label={P("form.sodium")} hint={fuelHint("sodium")}>
          <TextInput type="number" value={fuelSodium} onChange={(e) => setFuelSodium(e.target.value)} placeholder={derivedFueling?.sodiumMgHr != null ? String(derivedFueling.sodiumMgHr) : "—"} />
        </Field>
        <Field label={P("form.fluids")} hint={fuelHint("fluids")}>
          <TextInput type="number" value={fuelFluids} onChange={(e) => setFuelFluids(e.target.value)} placeholder={derivedFueling?.fluidsMlHr != null ? String(derivedFueling.fluidsMlHr) : "—"} />
        </Field>
        <Field label={P("form.caffeine")} hint={fuelHint("caffeine")}>
          <TextInput type="number" value={fuelCaffeine} onChange={(e) => setFuelCaffeine(e.target.value)} placeholder={derivedFueling?.caffeineMg != null ? String(derivedFueling.caffeineMg) : "—"} />
        </Field>
      </div>

      <SweatRate sweatRate={sweatRate} setSweatRate={setSweatRate} P={P} />

      {aiStatus === "loading" && (
        <div style={{ marginTop: 10, fontFamily: FONT_BODY, fontSize: 12.5, color: T.inkDim }}>{P("form.aiNutritionLoading")}</div>
      )}
      {aiStatus === "failed" && (
        <div style={{ marginTop: 10, fontFamily: FONT_BODY, fontSize: 12.5, color: T.inkDim }}>{P("form.aiNutritionFailed")}</div>
      )}
      {derivedFueling?.notes?.length > 0 && (
        <div style={{ marginTop: 10, display: "flex", flexDirection: "column", gap: 6 }}>
          {derivedFueling.notes.map((note, i) => (
            <div key={i} style={{ fontFamily: FONT_BODY, fontSize: 12.5, color: T.brass, lineHeight: 1.45 }}>{fuelNoteText(t, note)}</div>
          ))}
        </div>
      )}
    </>
  );
}

/*
  Optional sweat rate (ml per hour). With one, fluids are never planned above
  it (acsm2007). The helper works it out from a weigh-in, the ACSM method:
  body mass lost over a run, plus what was drunk, per hour. Body mass itself
  isn't stored; only the rate is used.
*/
function SweatRate({ sweatRate, setSweatRate, P }) {
  const [open, setOpen] = useState(false);
  const [w, setW] = useState({ before: "", after: "", drank: "", minutes: "" });
  const n = (v) => (v === "" ? NaN : parseFloat(v));
  const lostMl = (n(w.before) - n(w.after)) * 1000;
  const rate = Math.round((lostMl + (n(w.drank) || 0)) / (n(w.minutes) / 60));
  const valid = Number.isFinite(rate) && rate > 0 && n(w.minutes) > 0 && n(w.before) > n(w.after);
  const set = (k) => (e) => setW((prev) => ({ ...prev, [k]: e.target.value }));
  return (
    <div style={{ marginTop: 14 }}>
      <Field label={P("form.sweatRate")} info={P("form.sweatRateHint")}>
        <TextInput type="number" value={sweatRate} onChange={(e) => setSweatRate(e.target.value)} placeholder="—" />
      </Field>
      <div style={{ display: "flex", gap: 12, alignItems: "baseline", flexWrap: "wrap", marginTop: 6 }}>
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          style={{ padding: 0, border: "none", background: "none", cursor: "pointer", fontFamily: FONT_BODY, fontSize: 13.5, fontWeight: 600, color: T.brass, textDecoration: "underline", textUnderlineOffset: 3 }}
        >
          {P(open ? "form.sweatHelperHide" : "form.sweatHelperShow")}
        </button>
        <WhyLink sources={evidenceFor("sweatRate")} />
      </div>
      {open && (
        <div style={{ marginTop: 10, padding: "12px 14px", border: `1px solid ${T.line}`, borderRadius: 6 }}>
          <div style={{ fontFamily: FONT_BODY, fontSize: 13, color: T.inkDim, lineHeight: 1.5, marginBottom: 10 }}>{P("form.sweatHelperIntro")}</div>
          <div className="sweat-grid" style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 12 }}>
            <Field label={P("form.sweatBefore")}><TextInput type="number" value={w.before} onChange={set("before")} /></Field>
            <Field label={P("form.sweatAfter")}><TextInput type="number" value={w.after} onChange={set("after")} /></Field>
            <Field label={P("form.sweatDrank")}><TextInput type="number" value={w.drank} onChange={set("drank")} /></Field>
            <Field label={P("form.sweatMinutes")}><TextInput type="number" value={w.minutes} onChange={set("minutes")} /></Field>
          </div>
          {valid && (
            <div style={{ display: "flex", gap: 12, alignItems: "baseline", flexWrap: "wrap", marginTop: 10 }}>
              <span style={{ fontFamily: FONT_BODY, fontSize: 14, color: T.paper }}>{P("form.sweatResult", { rate })}</span>
              <button
                type="button"
                onClick={() => { setSweatRate(String(rate)); setOpen(false); }}
                style={{ padding: 0, border: "none", background: "none", cursor: "pointer", fontFamily: FONT_BODY, fontSize: 13.5, fontWeight: 600, color: T.brass, textDecoration: "underline", textUnderlineOffset: 3 }}
              >
                {P("form.sweatUse")}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
