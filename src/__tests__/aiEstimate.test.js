import { describe, it, expect, vi, beforeAll } from "vitest";
import { prepareEstimate } from "../evidence/prepare.js";
import { checkEstimate } from "../evidence/checks.js";
import { fmtClock } from "../utils/clock.js";

/*
  The AI estimate (spec, section 6; CLAUDE.md rule 1): the engine prepares
  every selected race's prediction, Claude decides, the engine checks. The
  Anthropic SDK is mocked; everything else is the production code path.
*/
const sdk = vi.hoisted(() => ({ requests: [], reply: "" }));
vi.mock("@anthropic-ai/sdk", () => {
  class APIError extends Error {}
  class Anthropic {
    constructor() {
      this.beta = { messages: { create: async (req) => { sdk.requests.push(req); return { stop_reason: "end_turn", model: req.model, usage: {}, content: [{ type: "text", text: sdk.reply }] }; } } };
    }
  }
  for (const name of ["APIError", "AuthenticationError", "PermissionDeniedError", "RateLimitError", "BadRequestError", "APIConnectionError"]) Anthropic[name] = class extends APIError {};
  return { default: Anthropic };
});
const { handleEstimate } = await import("../../api/claude.js");
beforeAll(() => { process.env.ANTHROPIC_API_KEY = "test-key-not-real"; });

// A 30 km course climbing at 4% (1 km splits from the start), and three trail
// races measured the same way.
const graded = (km, g) => Array.from({ length: km + 1 }, (_, i) => ({ km: i, elevM: 500 + i * g * 10 }));
const course = { name: "Test 30K", distanceKm: 30, elevationM: 1200, splits: graded(30, 4) };
const trail = (id, date, km, g, minutes, tempC = 12) => ({ id, name: `Race ${id}`, date, sport: "Trail Running", distanceKm: km, elevationM: km * g * 10, finishTime: fmtClock(minutes), tempC, splits: graded(km, g), percentile: 60 });
const races = [trail("a", "2025-05-01", 25, 4, 200), trail("b", "2025-09-01", 30, 4, 252), trail("c", "2026-03-01", 21, 3, 150)];
const prepared = prepareEstimate({ course, sport: "Trail Running", tempC: 12, races });

async function run(answer) {
  sdk.reply = JSON.stringify(answer);
  return (await handleEstimate({ course, sport: "Trail Running", tempC: 12, races, locale: "en" })).estimate;
}
const good = () => {
  const est = prepared.medianMinutes;
  return {
    estimatedMinutes: est,
    aggressiveMinutes: Math.round(est * 0.95),
    conservativeMinutes: Math.round(est * 1.05),
    reasoning: `Race b, the same 30km and climbing, predicts ${fmtClock(prepared.references.find((r) => r.id === "b").predictedMinutes)}, and the others agree.`,
    racesUsed: ["b", "a"],
    sources: ["riegel1981", "minetti2002"],
  };
};

describe("prepareEstimate", () => {
  it("prepares every selected race's prediction, oldest first, and the ±15% window around their median", () => {
    expect(prepared.references.map((r) => r.id)).toEqual(["a", "b", "c"]);
    for (const r of prepared.references) expect(r.predictedMinutes).toBeGreaterThan(0);
    // b is this course's twin: it predicts its own time.
    expect(prepared.references.find((r) => r.id === "b").predictedMinutes).toBe(252);
    expect(prepared.window).toEqual([Math.round(prepared.medianMinutes * 0.85), Math.round(prepared.medianMinutes * 1.15)]);
  });

  it("ignores other sports, and has nothing to prepare without a same-sport race", () => {
    const road = { ...races[0], id: "r", sport: "Road Running" };
    expect(prepareEstimate({ course, sport: "Trail Running", tempC: 12, races: [road] })).toBeNull();
  });
});

describe("checkEstimate", () => {
  it("passes a good answer", () => expect(checkEstimate(good(), prepared)).toEqual({ ok: true, problems: [] }));

  it("lets through an estimate 12% from the median, and stops one 18% away", () => {
    const at = (pct) => {
      const est = Math.round(prepared.medianMinutes * (1 + pct));
      return { ...good(), estimatedMinutes: est, aggressiveMinutes: Math.round(est * 0.95), conservativeMinutes: Math.round(est * 1.05) };
    };
    expect(checkEstimate(at(0.12), prepared).problems).not.toContain("estimateOutsideWindow");
    expect(checkEstimate(at(-0.12), prepared).problems).not.toContain("estimateOutsideWindow");
    expect(checkEstimate(at(0.18), prepared).problems).toContain("estimateOutsideWindow");
  });
  it.each([
    ["an estimate outside the window", { estimatedMinutes: 999 }, "estimateOutsideWindow"],
    ["an aggressive goal 10% off", (g) => ({ aggressiveMinutes: Math.round(g.estimatedMinutes * 0.9) }), "aggressiveOutsideBand"],
    ["a conservative goal only 1% off", (g) => ({ conservativeMinutes: Math.round(g.estimatedMinutes * 1.01) }), "conservativeOutsideBand"],
    ["a race that wasn't selected", { racesUsed: ["z"] }, "unknownRace"],
    ["a source outside the evidence block", { sources: ["made-up-2024"] }, "unknownSource"],
  ])("rejects %s", (_, patch, code) => {
    const g = good();
    const out = { ...g, ...(typeof patch === "function" ? patch(g) : patch) };
    expect(checkEstimate(out, prepared).problems).toContain(code);
  });
});

describe("handleEstimate", () => {
  it("sends Claude every race's prediction, the window and the evidence", async () => {
    await run(good());
    const ctx = sdk.requests.at(-1).messages[0].content;
    for (const r of prepared.references) expect(ctx).toContain(`predicts ${fmtClock(r.predictedMinutes)}`);
    expect(ctx).toContain(`CHECK WINDOW for the estimate: ${fmtClock(prepared.window[0])} to ${fmtClock(prepared.window[1])}`);
    expect(ctx).toContain("[mantzios2022]");
  });

  it("returns a checked estimate when the answer passes", async () => {
    const est = await run(good());
    expect(est).toMatchObject({ checked: true, estimatedMinutes: prepared.medianMinutes, racesUsed: ["b", "a"], engineMinutes: prepared.medianMinutes });
  });

  it("falls back, saying why, when the estimate is outside the window", async () => {
    const est = await run({ ...good(), estimatedMinutes: prepared.window[1] + 20 });
    expect(est.checked).toBe(false);
    expect(est.problems).toContain("estimateOutsideWindow");
    expect(est.engineMinutes).toBe(prepared.medianMinutes);
    expect(est.estimatedMinutes).toBeUndefined(); // the AI number never reaches the athlete
  });

  it("falls back when the reasoning cites a number that isn't in the data", async () => {
    const est = await run({ ...good(), reasoning: "You've improved 11% since last year." });
    expect(est.checked).toBe(false);
    expect(est.problems).toContain("ungroundedReasoning");
  });

  it("accepts the declared outputs in the reasoning", async () => {
    const g = good();
    const est = await run({ ...g, reasoning: `Aim for ${fmtClock(g.estimatedMinutes)}, between ${fmtClock(g.aggressiveMinutes)} and ${fmtClock(g.conservativeMinutes)}.` });
    expect(est.checked).toBe(true);
  });
});

describe("the estimate's data block", async () => {
  const { buildEstimateContext } = await import("../../api/_lib/prompts.js");
  it("reads cleanly for races without a date, temperature or elevation detail", () => {
    const bare = { id: "x", name: "Bare", sport: "Trail Running", distanceKm: 20, finishTime: "2:10:00" };
    const ctx = buildEstimateContext(prepareEstimate({ course: { distanceKm: 30, elevationM: 900 }, sport: "Trail Running", tempC: null, races: [bare] }));
    expect(ctx).not.toMatch(/undefined|NaN|\bnull|Infinity|\[object Object\]/);
    expect(ctx).toContain("date unknown");
  });
});
