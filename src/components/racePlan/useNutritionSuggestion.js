import { useEffect, useState } from "react";
import { suggestNutrition } from "../../lib/coachApi.js";

/*
  Claude's nutrition plan for the race on the form (spec, section 7), fetched
  once the target time settles. Only a plan that passed the engine's checks
  is returned; otherwise `failed` is set and the form keeps the engine's
  plan. Signed out, or without a target, it does nothing.
*/
const SETTLE_MS = 900;

export default function useNutritionSuggestion({ targetMinutes, tempC, selectedRaces, user, profile, sweatRateMlHr = null }) {
  const [ai, setAi] = useState(null);
  const [status, setStatus] = useState("idle"); // idle | loading | ready | failed

  useEffect(() => {
    setAi(null);
    if (!user || !(targetMinutes > 0) || !selectedRaces.length) { setStatus("idle"); return undefined; }
    let cancelled = false;
    const timer = setTimeout(() => {
      setStatus("loading");
      suggestNutrition({ targetMinutes, tempC: tempC !== "" ? parseFloat(tempC) : null, races: selectedRaces, profile, sweatRateMlHr })
        .then((plan) => {
          if (cancelled) return;
          if (plan?.checked) { setAi(plan); setStatus("ready"); } else setStatus("failed");
        })
        .catch(() => { if (!cancelled) setStatus("idle"); });
    }, SETTLE_MS);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [targetMinutes, tempC, selectedRaces, user, profile, sweatRateMlHr]);

  return { ai, status };
}
