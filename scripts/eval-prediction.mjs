#!/usr/bin/env node
/*
  npm run eval:prediction [-- --races path/to/races.json] [-- --live]

  Backtests finish-time predictions (docs/spec-evidence-based-coaching.md,
  section 6.4): each race is predicted from the same-sport races before it,
  by the engine and, with --live and ANTHROPIC_API_KEY, by Claude through the
  production estimate handler (with its checks; a failed check counts as the
  engine's answer and is reported as a fallback).

  Datasets: the sample athlete, the test fixtures, and optionally your own
  races exported as JSON (--races). Never commit a personal export.
*/
import { readFileSync } from "node:fs";
import { SEED_RACES } from "../src/constants.js";
import { FIXTURE_RACES } from "../src/__fixtures__/races/index.js";
import { estimateTargetTime } from "../src/utils/racePlan.js";
import { enrichRace } from "../src/utils/ratings.js";
import { backtest, summarise } from "../src/evidence/backtest.js";

const args = process.argv.slice(2);
const live = args.includes("--live");
const racesPath = args.includes("--races") ? args[args.indexOf("--races") + 1] : null;

const engine = (course, sport, tempC, refs) => estimateTargetTime(course, sport, { tempC }, refs).minutes;

let ai = null;
if (live) {
  if (!process.env.ANTHROPIC_API_KEY) {
    console.error("--live needs ANTHROPIC_API_KEY in the environment.");
    process.exit(1);
  }
  const { handleEstimate } = await import("../api/claude.js");
  ai = async (course, sport, tempC, refs) => {
    const { estimate } = await handleEstimate({ course, sport, tempC, races: refs, locale: "en" });
    return estimate?.checked ? { minutes: estimate.estimatedMinutes } : { minutes: engine(course, sport, tempC, refs), fellBack: true };
  };
}

const datasets = [["sample athlete", SEED_RACES], ["fixtures", FIXTURE_RACES]];
if (racesPath) datasets.push([racesPath, JSON.parse(readFileSync(racesPath, "utf8")).map(enrichRace)]);

const fmtRow = (r) => `  ${r.date} ${r.name.padEnd(28).slice(0, 28)} ${String(r.references).padStart(2)} refs  actual ${String(Math.round(r.actual)).padStart(5)}  predicted ${String(r.predicted).padStart(5)}  ${r.errorPct >= 0 ? "+" : ""}${r.errorPct}%${r.fellBack ? "  (fell back)" : ""}`;
const fmtSum = (s) => Object.entries(s).map(([g, v]) => `  ${g.padEnd(8)} n=${v.n}  median |error| ${v.medianAbsPct ?? "—"}%  p90 ${v.p90AbsPct ?? "—"}%${v.fellBack ? `  fell back ${v.fellBack}` : ""}`).join("\n");

for (const [label, races] of datasets) {
  console.log(`\n=== ${label} ===`);
  for (const [name, predictor] of [["engine", engine], ...(ai ? [["ai", ai]] : [])]) {
    const rows = await backtest(races, predictor);
    console.log(`-- ${name}`);
    if (!rows.length) { console.log("  (no race has an earlier same-sport race)"); continue; }
    rows.forEach((r) => console.log(fmtRow(r)));
    console.log(fmtSum(summarise(rows)));
  }
}
