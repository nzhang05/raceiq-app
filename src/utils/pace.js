import { fmtMinSec } from "./clock.js";

/*
  How much harder running on a grade is than running on the flat, as a
  multiplier on pace (cost(0) = 1). GAP = pace / multiplier.

  This used to be Minetti's (2002) treadmill cost-of-running curve, which says
  steep descents are nearly free: about 0.5 at -18%, so a 7:56/km descent
  came out as a "flat-equivalent" 16:02/km. Real trail descents aren't like
  that (braking, footing, eccentric load), and Strava replaced the same curve
  with one fitted to heart rate across ~6 million runs ("An Improved GAP
  Model", Strava Engineering, 2017). We follow its published shape:

  - Downhill: a minimum of 0.88 at -9%, back to 1.0 by -18%, and rising past
    it (steeper descents slow you down). A parabola through those points.
  - Uphill: "nearly identical slopes" to Minetti, "shifted to the right by
    about 2%". So Minetti evaluated 2 points of grade lower, and flat up to
    +2%.

  Grades are clamped to -30%..+40%, the range where either curve is backed by
  data rather than extrapolation.
*/
const minetti = (g) => 155.4 * g ** 5 - 30.4 * g ** 4 - 43.3 * g ** 3 + 46.3 * g ** 2 + 19.5 * g + 3.6;

export function runningCostMultiplier(gradePct) {
  const g = Math.max(-30, Math.min(40, gradePct));
  if (g <= 0) return 0.88 + 0.12 * ((g + 9) / 9) ** 2;
  if (g <= 2) return 1;
  return minetti((g - 2) / 100) / minetti(0);
}

export function cyclingCostMultiplier(gradePct) {
  const g = Math.max(-20, Math.min(20, gradePct));
  if (g >= 0) return 1 + g * 0.11;
  return Math.max(0.55, 1 + g * 0.045);
}

export function gradePercent(split, prevSplit) {
  if (!prevSplit || split.elevM == null || prevSplit.elevM == null) return 0;
  const distM = (split.km - prevSplit.km) * 1000;
  if (distM <= 0) return 0;
  return ((split.elevM - prevSplit.elevM) / distM) * 100;
}

export function gapPaceForSplit(split, prevSplit, sport) {
  const grade = gradePercent(split, prevSplit);
  const isRun = sport === "Road Running" || sport === "Trail Running";
  const mult = isRun ? runningCostMultiplier(grade) : cyclingCostMultiplier(grade);
  // A race imported from a file carries GAP integrated point by point
  // (gpx.js), which sees the climbs and descents inside a split; the split's
  // net grade can't (a km that goes up 100 m and down 100 m nets 0%). Use it
  // when present; otherwise fall back to the split's net grade.
  const gapPace = split.gapPaceFile ?? split.pace / mult;
  return { gradePct: Math.round(grade * 10) / 10, gapPace };
}

export function withGap(splits, sport) {
  return splits.map((s, i) => {
    const { gradePct, gapPace } = gapPaceForSplit(s, splits[i - 1], sport);
    return { ...s, gradePct, gapPace };
  });
}

export function hasElevationData(splits) {
  return splits.some((s) => s.elevM != null && s.elevM !== "");
}

export function sportUsesGap(sport) {
  return sport === "Trail Running" || sport === "Gravel Cycling" || sport === "Road Cycling";
}

// 4.999 → "5:00/km", not "4:60/km" — see src/utils/clock.js.
export function fmtPace(minPerKm) {
  return `${fmtMinSec(minPerKm)}/km`;
}

export function paceDriftPct(splits) {
  if (!splits || splits.length < 2) return 0;
  const key = splits[0].gapPace != null ? "gapPace" : "pace";
  return Math.round(((splits[splits.length - 1][key] - splits[0][key]) / splits[0][key]) * 100);
}
