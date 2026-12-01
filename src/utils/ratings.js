import { pacingBand, BAND_VERDICT, judgedByOwnRaces, baselineFades as baselineFadesFrom } from "./pacingBands.js";
import { hasElevationData, sportUsesGap, withGap } from "./pace.js";
import { rollUpSections } from "./fuelingSections.js";

export function derivePercentile(placement, field) {
  if (!placement || !field || field <= 0) return null;
  const pct = (1 - (placement - 1) / field) * 100;
  return Math.round(pct * 10) / 10;
}

// Robust, whole-series read of a split set. Every downstream verdict and
// narrative claim should come from these numbers rather than from the first
// and last split alone (which is hostage to one noisy km).
export function analyzeSplits(splits, sport) {
  if (!splits || splits.length < 2) return null;
  const useGap = hasElevationData(splits) && sportUsesGap(sport);
  const series = useGap ? withGap(splits, sport) : splits;
  const key = useGap ? "gapPace" : "pace";
  const paces = series.map((s) => s[key]).filter((p) => p != null && isFinite(p));
  const n = paces.length;
  if (n < 2) return null;

  const mean = paces.reduce((a, b) => a + b, 0) / n;

  // Full-series drift: least-squares slope of pace vs split index, expressed
  // as the fitted first→last fractional change. Uses every split, so a single
  // fast opening or sprint finish no longer flips the read.
  const xMean = (n - 1) / 2;
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    num += (i - xMean) * (paces[i] - mean);
    den += (i - xMean) ** 2;
  }
  const slope = den ? num / den : 0;
  const driftPct = mean ? (slope * (n - 1)) / mean * 100 : 0;

  // Fade: the second half's average pace against the first half's, as the
  // pacing research measures it (src/utils/pacingBands.js). With an odd
  // number of splits, the middle one belongs to neither half.
  const half = Math.max(1, Math.floor(n / 2));
  const avg = (arr) => arr.reduce((a, b) => a + b, 0) / arr.length;
  const firstAvg = avg(paces.slice(0, half));
  const lastAvg = avg(paces.slice(n - half));
  const fadePct = firstAvg ? ((lastAvg - firstAvg) / firstAvg) * 100 : 0;

  // Evenness: coefficient of variation across all splits.
  const variance = paces.reduce((a, p) => a + (p - mean) ** 2, 0) / n;
  const cvPct = mean ? (Math.sqrt(variance) / mean) * 100 : 0;

  return { paceKey: key, useGap, n, mean, firstAvg, lastAvg, driftPct, fadePct, cvPct };
}

/*
  The race verdict, from its pacing band for its distance (pacingBands.js):
  even or steady is a strength, a controlled fade is mixed, drift or hitting
  the wall is a limiter. An ultra or a ride is judged against the athlete's
  own comparable races (`baseline`, from baselineFades); with none, it's mixed. `tempC` is kept in the
  signature for callers; heat is its own finding, not a verdict rule.
*/
export function deriveVerdict(splits, tempC, sport, distanceKm = null, baseline = []) {
  const m = analyzeSplits(splits, sport);
  if (!m) return "mixed";
  const km = distanceKm ?? splits?.[splits.length - 1]?.km ?? 0;
  return BAND_VERDICT[pacingBand(m.fadePct, km, baseline, sport)] ?? "mixed";
}

// The fades of the athlete's comparable races (pacingBands.js): what an
// ultra or a ride is compared against.
export function baselineFades(race, races) {
  return baselineFadesFrom(race, races, (r) => analyzeSplits(r.splits, r.sport)?.fadePct);
}

// Re-derives the verdict of each ultra and ride against the athlete's own
// comparable races. Other races pass through unchanged. Engine-made
// headlines follow the verdict.
export function withBaselines(races) {
  return (races ?? []).map((r) => {
    if (!judgedByOwnRaces(r.distanceKm, r.sport)) return r;
    const verdict = deriveVerdict(r.splits, r.tempC, r.sport, r.distanceKm, baselineFades(r, races));
    if (verdict === r.verdict) return r;
    return { ...r, verdict, headlineKey: deriveHeadline(verdict, r) };
  });
}

// Returns a key into the `debrief` catalog rather than prose — see
// src/i18n/en/debrief.js (headline.*) and headlineText() in src/i18n/render.js.
export function deriveHeadline(verdict, race) {
  if (verdict === "strength") {
    return race.tempC <= 14 ? "headline.strengthCool" : "headline.strengthWarm";
  }
  if (verdict === "limiter") {
    return race.tempC >= 24 ? "headline.limiterHot" : "headline.limiterCool";
  }
  return "headline.mixed";
}

export function enrichRace(input) {
  // Races saved before the score was removed still carry it; drop it on load.
  const { rating: _rating, ratingDelta: _ratingDelta, ...raw } = input;
  const percentile = derivePercentile(raw.placement, raw.field);
  const usesGap = hasElevationData(raw.splits) && sportUsesGap(raw.sport);
  const splits = usesGap ? withGap(raw.splits, raw.sport) : raw.splits;
  const verdict = deriveVerdict(raw.splits, raw.tempC, raw.sport, raw.distanceKm);
  const headlineKey = deriveHeadline(verdict, raw);

  // When fuelling was logged by section, roll it up into the four scalar fields
  // so every existing consumer keeps reading fueling.carbsPerHr et al. unchanged.
  let fueling = raw.fueling;
  if (fueling?.inputMode === "sections" && fueling.sections?.length) {
    fueling = { ...fueling, ...rollUpSections(fueling.sections, raw.splits) };
  }

  return {
    ...raw,
    splits,
    usesGap,
    fueling,
    percentile: percentile ?? 50,
    verdict,
    headlineKey,
  };
}


// The display label lives in the `common` catalog (verdict.*) — components read
// it with t(`verdict.${race.verdict}`). This normalises anything unexpected so
// a bad value can't produce a missing-key placeholder.
export function verdictKey(v) {
  return v === "strength" || v === "limiter" ? v : "mixed";
}
