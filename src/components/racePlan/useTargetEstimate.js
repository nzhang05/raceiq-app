import { useState, useEffect } from "react";
import { isCyclingSport } from "../../constants.js";
import { estimateTargetTime } from "../../utils/racePlan.js";
import { parseClockToMinutes, targetClockText } from "../../utils/time.js";
import { estimateFinishTime } from "../../lib/coachApi.js";

/*
  A suggested finish time for the loaded course, re-estimated whenever the
  course, sport, temperature or reference races change. The suggestion is also
  written into the target field through `setTargetClock`, until the athlete
  types their own target (`targetTouched`, a ref so a late AI answer sees it).
*/
export default function useTargetEstimate({ gpxData, sport, tempC, selectedRaces, allRaces, user, profile, setTargetClock, targetTouched, P }) {
  const [derivedClock, setDerivedClock] = useState("");
  const [derivedNote, setDerivedNote] = useState("");
  const [estimateSource, setEstimateSource] = useState(null); // null | "ai" | "fallback" | "loading"
  // The checked AI estimate's goal range and sources, or null.
  const [aiEstimate, setAiEstimate] = useState(null);

  useEffect(() => {
    if (!gpxData) return;
    const plannedTempC = tempC !== "" ? parseFloat(tempC) : 15;
    const weather = tempC !== "" ? { tempC: plannedTempC } : null;
    const racesForEstimate = selectedRaces.length > 0 ? selectedRaces : allRaces;

    function applyDeterministic(prefix = "") {
      setAiEstimate(null);
      const result = estimateTargetTime(gpxData, sport, weather, racesForEstimate);
      const clock = targetClockText(parseClockToMinutes(result.clock));
      setDerivedClock(clock);
      if (!targetTouched?.current) setTargetClock(clock);
      const preds = result.predictions;
      let note;
      if (selectedRaces.length === 0 || !preds.length) {
        note = P("form.genericPaceNote", { pace: P(isCyclingSport(sport) ? "form.genericPaceRide" : "form.genericPaceRun") });
      } else if (preds.length > 1) {
        // Every selected race counts: the estimate is the middle of their predictions.
        const sorted = preds.map((p) => p.minutes).sort((a, b) => a - b);
        note = P("form.referencesNote", { count: preds.length, low: targetClockText(sorted[0]), high: targetClockText(sorted[sorted.length - 1]) });
      } else {
        const ref = preds[0].race;
        note = P("form.referenceNote", { name: ref.name, finishTime: ref.finishTime, refKm: ref.distanceKm, courseKm: gpxData.distanceKm });
      }
      setDerivedNote(prefix ? `${prefix} ${note}` : note);
      setEstimateSource("fallback");
    }

    // The AI estimate runs server-side (see api/claude.js) and needs a signed-in
    // athlete. Any failure — signed out, unconfigured, rate limited, offline —
    // falls back to the deterministic estimate rather than surfacing an error.
    if (user && selectedRaces.length > 0) {
      setEstimateSource("loading");
      setDerivedNote("");
      estimateFinishTime({
        course: gpxData,
        sport,
        tempC: plannedTempC,
        races: selectedRaces,
        isCycling: isCyclingSport(sport),
        profile,
      })
        .then((est) => {
          // Claude's estimate is shown only when it passed the engine's checks
          // (CLAUDE.md rule 1); otherwise the engine's, with a note.
          if (!est?.checked) { applyDeterministic(P("form.aiCheckFailed")); return; }
          const clock = targetClockText(est.estimatedMinutes);
          setDerivedClock(clock);
          if (!targetTouched?.current) setTargetClock(clock);
          setDerivedNote(est.reasoning || "");
          setAiEstimate(est);
          setEstimateSource("ai");
        })
        .catch(() => applyDeterministic());
    } else {
      applyDeterministic();
    }
  }, [gpxData, sport, tempC, selectedRaces, user, profile]);

  return { derivedClock, derivedNote, estimateSource, aiEstimate };
}
