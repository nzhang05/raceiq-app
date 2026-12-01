import { useTranslation } from "react-i18next";
import { T, FONT_BODY, FONT_MONO } from "../constants.js";
import FuelItemPicker from "./FuelItemPicker.jsx";
import { Field, TextInput } from "./ui.jsx";

/*
  "What I ate": log a past race by the items taken (gels, bars, bottles…)
  rather than as g/h, which most athletes don't know. RaceIQ works out the
  hourly rates (ratesFromItems in src/utils/fuelKit.js) and shows them live.
*/
export default function FuelByItems({ quantities, onBump, extraFluid, setExtraFluid, caffeine, setCaffeine, rates }) {
  const { t } = useTranslation();
  const A = (key, opts) => t(`addRace.${key}`, opts);
  return (
    <div style={{ marginBottom: 16 }}>
      <div style={{ fontFamily: FONT_BODY, fontSize: 13.5, color: T.inkDim, marginBottom: 12, lineHeight: 1.5 }}>{A("itemsIntro")}</div>
      <FuelItemPicker quantities={quantities} onBump={onBump} />
      <div className="fuel-items-extra" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14, marginTop: 14 }}>
        <Field label={A("itemsExtraFluid")} hint={A("itemsExtraFluidHint")}>
          <TextInput type="number" value={extraFluid} onChange={(e) => setExtraFluid(e.target.value)} placeholder="—" />
        </Field>
        <Field label={A("caffeine")}>
          <TextInput type="number" value={caffeine} onChange={(e) => setCaffeine(e.target.value)} placeholder="—" />
        </Field>
      </div>
      <div role="status" style={{ marginTop: 14, padding: "10px 14px", background: T.bg2, border: `1px solid ${T.line}`, borderRadius: 4, fontFamily: FONT_MONO, fontSize: 13, color: rates ? T.paper : T.inkDim }}>
        {!rates
          ? A("itemsNeedFinish")
          : rates.count === 0 && !(Number(extraFluid) > 0)
            ? A("itemsEmpty")
            : A("itemsRates", { carbs: rates.carbsPerHr, sodium: rates.sodiumPerHr, fluids: rates.fluidsPerHr })}
      </div>
    </div>
  );
}
