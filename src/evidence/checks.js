import { RANGE_MIN_BAND, RANGE_MAX_BAND } from "./prepare.js";

/*
  The engine's checks on numbers Claude declares (spec, section 4; CLAUDE.md
  rule 1). Each returns { ok, problems }, where problems are short codes the
  API logs and the tests assert on. A failed check means the athlete sees the
  engine's own numbers instead, with a note.
*/

const within = (x, lo, hi) => Number.isFinite(x) && x >= lo && x <= hi;

// The finish-time estimate and its goal range, against what the engine
// prepared (prepareEstimate).
export function checkEstimate(out, prepared, allowedSources) {
  const problems = [];
  const est = out?.estimatedMinutes;
  if (!within(est, prepared.window[0], prepared.window[1])) problems.push("estimateOutsideWindow");

  const fast = out?.aggressiveMinutes, slow = out?.conservativeMinutes;
  if (Number.isFinite(est) && est > 0) {
    const lo = est * (1 - RANGE_MAX_BAND), hi = est * (1 + RANGE_MAX_BAND);
    // Whole minutes are allowed half a minute either side of the bands.
    if (!within(fast, lo - 0.5, est * (1 - RANGE_MIN_BAND) + 0.5)) problems.push("aggressiveOutsideBand");
    if (!within(slow, est * (1 + RANGE_MIN_BAND) - 0.5, hi + 0.5)) problems.push("conservativeOutsideBand");
  }

  const raceIds = new Set(prepared.references.map((r) => r.id));
  if (!Array.isArray(out?.racesUsed) || !out.racesUsed.length || out.racesUsed.some((id) => !raceIds.has(id))) problems.push("unknownRace");

  const sourceIds = new Set(allowedSources ?? prepared.evidence);
  if (!Array.isArray(out?.sources) || out.sources.some((id) => !sourceIds.has(id))) problems.push("unknownSource");

  return { ok: problems.length === 0, problems };
}

// The nutrition plan, against what the engine prepared (prepareNutrition).
// fluidsMlPerHr may be null, meaning "drink to thirst" with no number.
export function checkNutrition(out, prepared) {
  const problems = [];
  const { carbs, fluids, ownFluidsMl, caffeineMgPerKg, sweatMl } = prepared.bounds;
  if (!within(out?.carbsPerHr, carbs[0], carbs[1])) problems.push("carbsOutsideBounds");
  const fl = out?.fluidsMlPerHr;
  if (fl != null) {
    const own = ownFluidsMl != null && Math.abs(fl - ownFluidsMl) <= ownFluidsMl * 0.1;
    if (!within(fl, fluids[0], fluids[1]) && !own) problems.push("fluidsOutsideBounds");
    if (sweatMl != null && fl > sweatMl) problems.push("fluidsAboveSweatRate");
  }
  if (out?.caffeineMgPerKg != null && !within(out.caffeineMgPerKg, caffeineMgPerKg[0], caffeineMgPerKg[1])) problems.push("caffeineOutsideBounds");
  const sourceIds = new Set(prepared.evidence);
  const cited = Object.values(out?.sources ?? {}).flat();
  if (!cited.length || cited.some((id) => !sourceIds.has(id))) problems.push("unknownSource");
  return { ok: problems.length === 0, problems };
}

// Sources Claude cited on a finding, recommendation or coach answer: keep the
// ids it was given (its EVIDENCE block), drop anything else.
export function filterSources(ids, allowed) {
  const ok = new Set(allowed);
  const list = Array.isArray(ids) ? ids : [];
  return { kept: [...new Set(list.filter((id) => ok.has(id)))], dropped: list.filter((id) => !ok.has(id)) };
}

// The coach answers in prose and names its sources on a last line,
// "Sources: id1, id2". Returns the answer without that line, and the ids.
export function splitCoachSources(text) {
  const m = String(text ?? "").match(/\n?\s*Sources?:\s*([^\n]*)\s*$/i);
  if (!m) return { answer: String(text ?? "").trim(), ids: [] };
  const ids = m[1].split(/[,\s]+/).map((s) => s.replace(/[[\]().]/g, "").trim()).filter(Boolean);
  return { answer: String(text).slice(0, m.index).trim(), ids };
}
