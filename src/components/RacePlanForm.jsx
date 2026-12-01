import { useTranslation } from "react-i18next";
import { useState, useMemo, useRef } from "react";
import { T, FONT_DISPLAY, FONT_BODY, FONT_MONO, SPORT_OPTIONS } from "../constants.js";
import { parseRouteFile } from "../utils/gpx.js";
import { sanitizeAidStations } from "../utils/aidStations.js";
import { planInputs } from "../utils/whatIf.js";
import { buildRacePlan, minutesToClock, estimateGoalRange, rangeOnByDefault, isOffRoad, RANGE_MIN_RACES } from "../utils/racePlan.js";
import { fuelingBenchmarks, personalizeFueling } from "../utils/fueling.js";
import { parseTargetClock, targetClockText } from "../utils/time.js";
import { errorText } from "../i18n/render.js";
import { suggestAllBags } from "../utils/dropBags.js";
import { isUltra } from "../utils/schedule.js";
import { useAuth } from "../context/AuthContext.jsx";
import { stationsFromParsed, describeWaypointImport } from "./racePlan/stations.js";
import useReferenceRaces from "./racePlan/useReferenceRaces.js";
import useAidStations from "./racePlan/useAidStations.js";
import useTargetEstimate from "./racePlan/useTargetEstimate.js";
import useNutritionSuggestion from "./racePlan/useNutritionSuggestion.js";
import CourseSection from "./racePlan/CourseSection.jsx";
import ReferenceRacesSection from "./racePlan/ReferenceRacesSection.jsx";
import ConditionsSection from "./racePlan/ConditionsSection.jsx";
import TargetSection from "./racePlan/TargetSection.jsx";
import FuelingSection from "./racePlan/FuelingSection.jsx";
import AidStationsSection from "./racePlan/AidStationsSection.jsx";

/*
  Plan an upcoming race: six sections, one plan.

  This component owns the state that crosses sections — the parsed course,
  the conditions, the target, the fueling overrides, the aid stations — and
  turns it into a plan on submit. Each section lives in ./racePlan and only
  renders and edits its slice. Behaviour is pinned by
  src/__tests__/RacePlanForm.test.jsx, including a snapshot of the plan built.
*/
export default function RacePlanForm({ allRaces, onPlanGenerated, onCancel }) {
  const { t } = useTranslation();
  const P = (key, opts) => t(key, { ns: "plan", ...opts });
  const { user, profile } = useAuth();
  const [sport, setSport] = useState(SPORT_OPTIONS[0]);
  const [raceDate, setRaceDate] = useState(new Date().toISOString().slice(0, 10));
  const [gpxData, setGpxData] = useState(null);
  const [importStatus, setImportStatus] = useState(null);
  const [importMessage, setImportMessage] = useState("");

  const refs = useReferenceRaces(allRaces, sport);
  const { selectedRaces } = refs;

  // Conditions
  const [tempC, setTempC] = useState("");
  const [humidity, setHumidity] = useState("");
  const [wind, setWind] = useState("");
  // Sunrise/sunset for the race date, from the same forecast call. Drives the
  // darkness markers; stays null when the lookup was skipped or unavailable.
  const [forecastSun, setForecastSun] = useState({ sunrise: null, sunset: null });

  // Target time
  const [targetClock, setTargetClock] = useState("");
  // Once the athlete types a target, the estimate stops writing over it (it
  // used to, whenever the temperature or the reference races changed, and when
  // the AI estimate arrived a moment later). "Use the suggested time" hands
  // control back.
  const targetTouched = useRef(false);
  const editTarget = (value) => { targetTouched.current = true; setTargetClock(value); };
  const estimate = useTargetEstimate({ gpxData, sport, tempC, selectedRaces, allRaces, user, profile, setTargetClock, targetTouched, P });
  // The estimate settles whether a typed "4:30" means hours or minutes.
  const estimateMinutes = estimate.derivedClock ? parseTargetClock(estimate.derivedClock) : 0;
  const targetMins = (clock) => parseTargetClock(clock, estimateMinutes);

  // Fueling — optional manual overrides. Blank = use the value RaceIQ derives from
  // the reference races (shown as the placeholder).
  const [fuelCarbs, setFuelCarbs] = useState("");
  const [fuelSodium, setFuelSodium] = useState("");
  const [fuelFluids, setFuelFluids] = useState("");
  const [fuelCaffeine, setFuelCaffeine] = useState("");
  // Optional sweat rate (ml/h) from a weigh-in: fluids are never planned above it.
  const [sweatRate, setSweatRate] = useState("");
  const sweatRateMlHr = sweatRate !== "" && parseFloat(sweatRate) > 0 ? parseFloat(sweatRate) : null;

  // Claude's nutrition plan for this target, once it settles; only a plan that
  // passed the engine's checks comes back (CLAUDE.md rule 1).
  const nutritionAi = useNutritionSuggestion({
    targetMinutes: targetMins(targetClock) || 0, tempC, selectedRaces, user, profile, sweatRateMlHr,
  });

  // What RaceIQ would use with no manual input — drives the placeholders and the
  // per-field provenance hints below.
  const derivedFueling = useMemo(() => {
    const mins = targetMins(targetClock);
    if (!mins) return null;
    const benchmark = fuelingBenchmarks(minutesToClock(mins));
    const t = tempC !== "" ? parseFloat(tempC) : 18;
    return personalizeFueling({ benchmark, history: selectedRaces, targetMinutes: mins, tempC: t, manual: {}, bodyMassKg: profile?.weight_kg ?? null, ai: nutritionAi.ai, sweatRateMlHr });
  }, [targetClock, tempC, selectedRaces, estimateMinutes, profile, nutritionAi.ai, sweatRateMlHr]);

  // Carry capacity and start time. Without a start time there are no
  // wall-clock ETAs, so the whole schedule/crew-sheet layer stays switched off.
  const [carryCapacity, setCarryCapacity] = useState("");
  const [startTime, setStartTime] = useState("");

  // Ultra fields show themselves for long races and hide behind a link for short
  // ones; `showUltraOverride` is the athlete pulling rank either way.
  const [showUltraOverride, setShowUltraOverride] = useState(null);
  const targetMinutes = useMemo(() => targetMins(targetClock) || 0, [targetClock, estimateMinutes]);
  const ultraByCourse = isUltra(gpxData?.distanceKm, targetMinutes);
  const showUltra = showUltraOverride ?? ultraByCourse;

  const stations = useAidStations({ gpxData, sport, ultraByCourse, targetMinutes, P });
  const { aidStations, setAidStations } = stations;

  // Generated point names (Start / Finish / Aid N) are rendered here rather than
  // inside the pure planning modules — see src/utils/aidStations.js.
  const pointLabels = useMemo(() => ({
    start: P("point.start"),
    finish: P("point.finish"),
    aid: (n) => P("point.aid", { n }),
  }), [t]);

  const carryCapacityMl = carryCapacity !== "" ? parseFloat(carryCapacity) : null;
  const manualFueling = useMemo(() => ({
    carbsPerHr: fuelCarbs !== "" ? parseFloat(fuelCarbs) : null,
    sodiumPerHr: fuelSodium !== "" ? parseFloat(fuelSodium) : null,
    fluidsPerHr: fuelFluids !== "" ? parseFloat(fuelFluids) : null,
    caffeineMg: fuelCaffeine !== "" ? parseFloat(fuelCaffeine) : null,
  }), [fuelCarbs, fuelSodium, fuelFluids, fuelCaffeine]);

  const plannedWeather = useMemo(() => ({
    tempC: parseFloat(tempC) || 18,
    humidity: parseFloat(humidity) || null,
    wind: parseFloat(wind) || null,
    sunrise: forecastSun.sunrise,
    sunset: forecastSun.sunset,
  }), [tempC, humidity, wind, forecastSun]);

  const racesForPlan = selectedRaces.length > 0 ? selectedRaces : allRaces;

  // Goal range (#22). On by default for long and off-road races; the
  // athlete's switch wins. The two goals follow the target until typed.
  const [rangeChoice, setRangeChoice] = useState(null); // null = the default for this course
  const rangeEnabled = rangeChoice ?? (gpxData ? rangeOnByDefault(sport, gpxData.distanceKm) : false);
  const [rangeTyped, setRangeTyped] = useState({ aggressive: null, conservative: null });
  // The checked AI estimate brings its own range; it applies while the target
  // is still that estimate. Otherwise the engine's range around the target.
  const aiEstimate = estimate.aiEstimate;
  const suggestedRange = useMemo(() => {
    if (!gpxData || !targetMinutes) return null;
    const engine = estimateGoalRange(gpxData, sport, targetMinutes, racesForPlan);
    if (aiEstimate && targetMinutes === aiEstimate.estimatedMinutes) {
      return { aggressiveMinutes: aiEstimate.aggressiveMinutes, conservativeMinutes: aiEstimate.conservativeMinutes, source: "ai", raceCount: engine?.raceCount ?? null };
    }
    return engine;
  }, [gpxData, sport, targetMinutes, racesForPlan, aiEstimate]);
  const rangeClock = (end) => rangeTyped[end] ?? (suggestedRange ? targetClockText(suggestedRange[`${end}Minutes`]) : "");
  const rangeCustom = rangeTyped.aggressive != null || rangeTyped.conservative != null;
  const rangeMinutes = (end) => (rangeTyped[end] != null ? targetMins(rangeTyped[end]) : suggestedRange?.[`${end}Minutes`]) || 0;
  const rangeNote = !suggestedRange ? "" : rangeCustom ? P("form.rangeCustom")
    : suggestedRange.source === "ai" ? P("form.rangeFromAi")
    : suggestedRange.source === "races" ? P("form.rangeFromRaces", { count: suggestedRange.raceCount })
    : P("form.rangeDefault", { pct: isOffRoad(sport) ? 7 : 4, min: RANGE_MIN_RACES });
  const rangeForPlan = rangeEnabled && suggestedRange
    ? { aggressiveMinutes: rangeMinutes("aggressive"), conservativeMinutes: rangeMinutes("conservative"), source: rangeCustom ? "custom" : suggestedRange.source, raceCount: suggestedRange.raceCount }
    : null;

  const planOptions = useMemo(() => ({
    aidStations,
    carryCapacityMl,
    manualFueling,
    pointLabels,
    // The race-day schedule (wall-clock arrivals, darkness, cutoffs) only
    // matters for ultras, so a start time counts only when ultra options show.
    startTimeOfDay: showUltra && startTime ? startTime : null,
    bodyMassKg: profile?.weight_kg ?? null,
    aiNutrition: nutritionAi.ai,
    sweatRateMlHr,
  }), [aidStations, carryCapacityMl, manualFueling, pointLabels, startTime, showUltra, profile, nutritionAi.ai, sweatRateMlHr]);

  /*
    A throwaway plan built from what's on screen, purely to power the drop-bag
    suggestions. buildRacePlan is pure and does no I/O, so running it as the
    athlete edits is cheap — and it's the only way the editor can know that the
    leg out of Station 4 runs in the dark before the plan is built.
  */
  const bagSuggestions = useMemo(() => {
    if (!gpxData || !targetMinutes || !showUltra) return new Map();
    try {
      const preview = buildRacePlan(gpxData, sport, plannedWeather, targetMinutes, racesForPlan, planOptions);
      return suggestAllBags({
        stations: sanitizeAidStations(aidStations, gpxData.distanceKm, pointLabels),
        carryPlan: preview.carryPlan,
        schedule: preview.schedule,
      });
    } catch {
      return new Map();
    }
  }, [gpxData, targetMinutes, showUltra, sport, plannedWeather, racesForPlan, planOptions, aidStations, pointLabels]);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  async function handleFileImport(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportStatus("loading");
    setImportMessage("");
    setGpxData(null);
    try {
      const parsed = await parseRouteFile(file, sport);
      setGpxData(parsed);

      // Seed the station list only when there's nothing to lose. If the athlete
      // has already entered stations, the IMPORT button in Section 6 offers the
      // swap explicitly instead.
      const stations = stationsFromParsed(parsed);
      const seeded = stations.length > 0 && aidStations.length === 0;
      if (seeded) setAidStations(stations);

      setImportStatus("done");
      setImportMessage(
        P("form.loaded", { distanceKm: parsed.distanceKm, elevationM: parsed.elevationM }) +
          (!parsed.hasTime ? P("form.routeOnlyNote") : "") +
          describeWaypointImport(t, parsed, stations, seeded)
      );
    } catch (err) {
      setImportStatus("error");
      setImportMessage(errorText(t, err, "plan:form.parseError"));
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!gpxData) { setError(P("form.errorNoCourse")); return; }
    if (!targetMins(targetClock)) { setError(P("form.errorNoTarget")); return; }
    if (rangeForPlan && !(rangeForPlan.aggressiveMinutes > 0 && rangeForPlan.aggressiveMinutes < targetMins(targetClock) && rangeForPlan.conservativeMinutes > targetMins(targetClock))) {
      setError(P("form.errorRangeOrder")); return;
    }
    setError("");
    setSubmitting(true);
    const plan = buildRacePlan(gpxData, sport, plannedWeather, targetMins(targetClock), racesForPlan, { ...planOptions, range: rangeForPlan });
    plan.raceDate = raceDate;
    plan.sport = sport;
    // What the plan page needs to re-solve it for another finish time.
    plan.inputs = planInputs({ sport, weather: plannedWeather, races: racesForPlan, options: planOptions });
    onPlanGenerated(plan);
  }

  return (
    <form onSubmit={handleSubmit} style={{ maxWidth: 640 }}>
      <div style={{ marginBottom: 28 }}>
        <h1 style={{ fontFamily: FONT_DISPLAY, fontSize: 34, fontWeight: 600, margin: "0 0 6px", color: T.paper }}>
          {P("form.title")}
        </h1>
        <p style={{ fontFamily: FONT_BODY, fontSize: 15, color: T.inkDim, margin: 0, lineHeight: 1.5 }}>
          {P("form.intro")}
        </p>
      </div>

      <CourseSection
        sport={sport} setSport={setSport}
        raceDate={raceDate} setRaceDate={setRaceDate}
        startTime={startTime} setStartTime={setStartTime}
        showStartTime={showUltra}
        gpxData={gpxData} importStatus={importStatus} importMessage={importMessage}
        onFileImport={handleFileImport}
      />

      <ReferenceRacesSection sport={sport} {...refs} />

      <ConditionsSection
        raceDate={raceDate}
        tempC={tempC} setTempC={setTempC}
        humidity={humidity} setHumidity={setHumidity}
        wind={wind} setWind={setWind}
        onSun={setForecastSun}
      />

      <TargetSection
        {...estimate}
        targetClock={targetClock}
        setTargetClock={editTarget}
        // On leaving the field, "4:30" or "4h30" is written out as "4:30:00",
        // so the athlete sees how RaceIQ read it.
        onTargetBlur={(value) => { const mins = targetMins(value); if (mins) editTarget(targetClockText(mins)); }}
        onUseEstimate={() => { targetTouched.current = false; setTargetClock(estimate.derivedClock); }}
        range={gpxData && targetMinutes ? {
          enabled: rangeEnabled,
          setEnabled: setRangeChoice,
          aggressiveClock: rangeClock("aggressive"),
          conservativeClock: rangeClock("conservative"),
          setClock: (end, value) => setRangeTyped((prev) => ({ ...prev, [end]: value })),
          // Written out as h:mm:ss on leaving the field, like the target.
          onBlur: (end, value) => { const m = targetMins(value); if (m) setRangeTyped((prev) => ({ ...prev, [end]: targetClockText(m) })); },
          note: rangeNote,
          custom: rangeCustom,
          onReset: () => setRangeTyped({ aggressive: null, conservative: null }),
        } : null}
      />

      <FuelingSection
        derivedFueling={derivedFueling}
        aiStatus={nutritionAi.status}
        sweatRate={sweatRate} setSweatRate={setSweatRate}
        fuelCarbs={fuelCarbs} setFuelCarbs={setFuelCarbs}
        fuelSodium={fuelSodium} setFuelSodium={setFuelSodium}
        fuelFluids={fuelFluids} setFuelFluids={setFuelFluids}
        fuelCaffeine={fuelCaffeine} setFuelCaffeine={setFuelCaffeine}
      />

      <AidStationsSection
        gpxData={gpxData}
        stations={stations}
        showUltra={showUltra}
        setShowUltraOverride={setShowUltraOverride}
        startTime={startTime}
        carryCapacity={carryCapacity}
        setCarryCapacity={setCarryCapacity}
        bagSuggestions={bagSuggestions}
      />

      {error && <div style={{ marginTop: 12, fontFamily: FONT_BODY, fontSize: 14, color: T.ember }}>{error}</div>}

      <div style={{ display: "flex", gap: 12, marginTop: 32 }}>
        <button
          type="submit"
          disabled={submitting || !gpxData}
          style={{ fontFamily: FONT_MONO, fontSize: 12, letterSpacing: 0.1, fontWeight: 600, padding: "11px 24px", borderRadius: 3, border: "none", background: gpxData ? T.brass : T.bg2, color: gpxData ? T.bg : T.inkDim, cursor: gpxData ? "pointer" : "not-allowed" }}
        >
          {submitting ? P("form.building") : P("form.build")}
        </button>
        <button
          type="button"
          onClick={onCancel}
          style={{ fontFamily: FONT_MONO, fontSize: 11, letterSpacing: 0.4, padding: "11px 18px", borderRadius: 3, border: `1px solid ${T.line}`, background: "transparent", color: T.inkDim, cursor: "pointer" }}
        >
          {P("form.cancel")}
        </button>
      </div>
    </form>
  );
}
