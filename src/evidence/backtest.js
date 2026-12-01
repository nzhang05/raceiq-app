import { parseClockToMinutes } from "../utils/time.js";

/*
  The prediction backtest (spec, section 6.4): predict each race from the
  same-sport races run before it, as if planning it the day before, and
  measure the error against what actually happened. Pure: the predictor is
  passed in, so the same harness scores the engine and the AI.

  predictor(course, sport, tempC, references) → minutes, or
                                              { minutes, fellBack } (the AI)
*/

export const sportGroup = (sport) => (sport === "Trail Running" ? "trail" : sport === "Road Running" ? "road" : "cycling");

export async function backtest(races, predictor) {
  const dated = races
    .filter((r) => r.date && parseClockToMinutes(r.finishTime) > 0 && r.distanceKm > 0)
    .sort((a, b) => a.date.localeCompare(b.date));
  const rows = [];
  for (const race of dated) {
    const refs = dated.filter((r) => r.sport === race.sport && r.date < race.date);
    if (!refs.length) continue;
    const course = { name: race.name, distanceKm: race.distanceKm, elevationM: race.elevationM ?? 0, splits: race.splits ?? [] };
    const out = await predictor(course, race.sport, Number.isFinite(race.tempC) ? race.tempC : null, refs);
    const minutes = typeof out === "number" ? out : out?.minutes;
    if (!Number.isFinite(minutes)) continue;
    const actual = parseClockToMinutes(race.finishTime);
    rows.push({
      id: race.id, name: race.name, date: race.date, sport: race.sport, group: sportGroup(race.sport),
      references: refs.length, actual, predicted: Math.round(minutes),
      errorPct: Math.round(((minutes - actual) / actual) * 1000) / 10,
      fellBack: typeof out === "object" ? Boolean(out.fellBack) : false,
    });
  }
  return rows;
}

const quantile = (xs, q) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const pos = (s.length - 1) * q, lo = Math.floor(pos), hi = Math.ceil(pos);
  return Math.round((s[lo] + (s[hi] - s[lo]) * (pos - lo)) * 10) / 10;
};

// Median and 90th-percentile absolute error, overall and by sport group.
export function summarise(rows) {
  const by = (list) => {
    const abs = list.map((r) => Math.abs(r.errorPct));
    return { n: list.length, medianAbsPct: quantile(abs, 0.5), p90AbsPct: quantile(abs, 0.9), fellBack: list.filter((r) => r.fellBack).length };
  };
  const groups = {};
  for (const g of ["trail", "road", "cycling"]) {
    const list = rows.filter((r) => r.group === g);
    if (list.length) groups[g] = by(list);
  }
  return { all: by(rows), ...groups };
}
