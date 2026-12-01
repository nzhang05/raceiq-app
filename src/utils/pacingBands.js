/*
  Pacing bands by distance (docs/spec-evidence-based-coaching.md, section 8;
  owner's decisions, 1 December 2026: measure fade second half against first,
  as the research does, and judge ultras against the athlete's own ultras).

  Fade is the second half's average pace against the first half's (grade-
  adjusted when the course has elevation), in percent; positive is slower.

  Marathon bands, from recreational race data:
    -2% or less negative split   second half faster by more than an even split
    under 2%    even             Smyth: under 2% half to half is an even split
    2–5%        steady           the fastest Chicago runners vary under 5%
    5–10%       controlled fade  about what the average finisher slows (Berlin:
                                 10.7% men, 8.3% women; Seffrin/Knechtle 2026),
                                 Seffrin et al. 2026, 873,334 finishers)
    10–20%      drift            more than typical
    20% or more hit the wall     the Berlin study's definition

  Shorter races are paced more evenly (half against full marathon in
  Vienna: Ristanović et al. 2023), but no study gives their cut-offs. Below
  30 km the drift and wall cut-offs scale by 0.75; the even and steady
  definitions don't. The 0.75 is a RaceIQ heuristic.

  Ultras (45 km and up, so a GPS-measured marathon of 42.4 km isn't one):
  slowing is expected and no study gives a threshold, so an ultra is judged
  against the athlete's other ultras in the same sport: clearly worse (5
  points more fade than their worst) is a limiter, clearly better than their
  best is a strength, otherwise typical. The 5-point margin is a RaceIQ
  heuristic.

  Rides: these studies are of runners, and cycling comes later (owner,
  1 December 2026), so a ride is judged the same way against the athlete's
  other rides in the same sport, at any distance.
*/
// Same test as isCyclingSport in src/constants.js, which imports this module
// (through ratings.js) and so can't be imported back.
const isCyclingSport = (sport) => /cycling/i.test(sport || "");

export const MARATHON_KM = 42.195;
export const ULTRA_KM = 45;
export const SHORT_RACE_KM = 30;
export const SHORT_RACE_SCALE = 0.75;
export const ULTRA_MARGIN_PCT = 5;

export const isUltra = (distanceKm) => (distanceKm ?? 0) >= ULTRA_KM;

// Judged against the athlete's own races rather than research bands.
export const judgedByOwnRaces = (distanceKm, sport) => isCyclingSport(sport) || isUltra(distanceKm);

// The fades a race is compared against: the athlete's other races in the same
// sport that are judged the same way (other ultras for an ultra; any other
// ride for a ride). Empty for a race judged by the research bands.
// `fadeOf` reads a race's fade (src/utils/ratings.js passes analyzeSplits).
export function baselineFades(race, races, fadeOf) {
  if (!judgedByOwnRaces(race.distanceKm, race.sport)) return [];
  return (races ?? [])
    .filter((r) => r.id !== race.id && r.sport === race.sport && judgedByOwnRaces(r.distanceKm, r.sport))
    .map(fadeOf)
    .filter(Number.isFinite);
}

export function pacingThresholds(distanceKm) {
  const s = (distanceKm ?? 0) < SHORT_RACE_KM ? SHORT_RACE_SCALE : 1;
  return { even: 2, steady: 5, drift: 10 * s, wall: 20 * s };
}

export function pacingBand(fadePct, distanceKm, baseline = [], sport = null) {
  if (!Number.isFinite(fadePct)) return null;
  if (judgedByOwnRaces(distanceKm, sport)) {
    const p = isCyclingSport(sport) ? "ride" : "ultra";
    const others = baseline.filter(Number.isFinite);
    if (!others.length) return `${p}NoBaseline`;
    if (fadePct >= Math.max(...others) + ULTRA_MARGIN_PCT) return `${p}Worse`;
    if (fadePct <= Math.min(...others) - ULTRA_MARGIN_PCT) return `${p}Better`;
    return `${p}Typical`;
  }
  const t = pacingThresholds(distanceKm);
  if (fadePct <= -t.even) return "negative";
  if (fadePct < t.even) return "even";
  if (fadePct < t.steady) return "steady";
  if (fadePct < t.drift) return "controlled";
  if (fadePct < t.wall) return "drift";
  return "faded";
}

// How each band reads: in the race verdict, and as a debrief finding.
export const BAND_VERDICT = {
  negative: "strength", even: "strength", steady: "strength", controlled: "mixed", drift: "limiter", faded: "limiter",
  ultraBetter: "strength", ultraTypical: "mixed", ultraNoBaseline: "mixed", ultraWorse: "limiter",
  rideBetter: "strength", rideTypical: "mixed", rideNoBaseline: "mixed", rideWorse: "limiter",
};
export const BAND_KIND = {
  negative: "strength", even: "strength", steady: "strength", controlled: "strength", drift: "limiter", faded: "limiter",
  ultraBetter: "strength", ultraTypical: "strength", ultraNoBaseline: "context", ultraWorse: "limiter",
  rideBetter: "strength", rideTypical: "strength", rideNoBaseline: "context", rideWorse: "limiter",
};
// True when the race slowed more than a typical, well-run race of its length.
export const fadedMoreThanTypical = (band) => ["drift", "faded", "ultraWorse", "rideWorse"].includes(band);
// True when pacing held: even or steady for its length, or better than usual.
export const pacingHeld = (band) => band === "negative" || band === "even" || band === "steady" || band === "ultraBetter" || band === "rideBetter";
