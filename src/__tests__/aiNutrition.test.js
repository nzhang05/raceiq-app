import { describe, it, expect, vi, beforeAll } from "vitest";
import { prepareNutrition } from "../evidence/prepare.js";
import { checkNutrition } from "../evidence/checks.js";
import { personalizeFueling, fuelingBenchmarks } from "../utils/fueling.js";

/*
  The AI nutrition plan (spec, section 7; CLAUDE.md rule 1): the engine
  prepares the athlete's logged fueling and the bounds, Claude decides, the
  engine checks. Anthropic's SDK is mocked; the rest is the production path.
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
const { handleNutrition } = await import("../../api/claude.js");
beforeAll(() => { process.env.ANTHROPIC_API_KEY = "test-key-not-real"; });

const races = [
  { id: "a", name: "Hill 30K", date: "2025-06-01", sport: "Trail Running", finishTime: "4:10:00", tempC: 18, fueling: { carbsPerHr: 70, fluidsPerHr: 550, caffeine: 150 } },
  { id: "b", name: "Valley 50K", date: "2026-02-01", sport: "Trail Running", finishTime: "6:30:00", tempC: 9, fueling: { carbsPerHr: 95, fluidsPerHr: 500, caffeine: 200 } },
];
const prepared = prepareNutrition({ targetMinutes: 300, tempC: 14, races });
const good = () => ({
  carbsPerHr: 80,
  fluidsMlPerHr: null,
  caffeineMgPerKg: 3,
  reasons: {
    carbs: "You took 95 g/h in the Valley 50K without a fueling problem, so 80 g/h is well within what you manage.",
    fluids: "Drink to thirst; you've raced on 500 to 550 ml/h.",
    caffeine: "3 mg/kg is the low end of the evidence range.",
  },
  sources: { carbs: ["jeukendrup2014"], fluids: ["hewbutler2015"], caffeine: ["guest2021"] },
});
async function run(answer) {
  sdk.reply = JSON.stringify(answer);
  return (await handleNutrition({ targetMinutes: 300, tempC: 14, races, locale: "en" })).nutrition;
}

describe("prepareNutrition", () => {
  it("prepares the band, each race's logged fueling and whether it met its band", () => {
    expect(prepared.band).toMatchObject({ carbsLow: 60, carbsHigh: 90 });
    expect(prepared.history.map((h) => [h.id, h.carbsPerHr, h.metBand])).toEqual([["a", 70, true], ["b", 95, true]]);
  });
  it("raises the carb ceiling only to a rate the athlete has proven", () => {
    expect(prepared.bounds.carbs).toEqual([60, 95]);
    const noProof = prepareNutrition({ targetMinutes: 300, tempC: 14, races: [races[0]] });
    expect(noProof.bounds.carbs).toEqual([60, 90]);
  });
  it("allows the athlete's own fluid rate", () => expect(prepared.bounds.ownFluidsMl).toBe(525));
});

describe("checkNutrition", () => {
  it("passes a good plan", () => expect(checkNutrition(good(), prepared)).toEqual({ ok: true, problems: [] }));
  it.each([
    ["carbs above the proven ceiling", { carbsPerHr: 110 }, "carbsOutsideBounds"],
    ["carbs below the band", { carbsPerHr: 40 }, "carbsOutsideBounds"],
    ["fluids above 750 and not their own", { fluidsMlPerHr: 900 }, "fluidsOutsideBounds"],
    ["caffeine above 6 mg/kg", { caffeineMgPerKg: 8 }, "caffeineOutsideBounds"],
    ["an unknown source", { sources: { carbs: ["blog-2023"], fluids: [], caffeine: [] } }, "unknownSource"],
  ])("rejects %s", (_, patch, code) => {
    expect(checkNutrition({ ...good(), ...patch }, prepared).problems).toContain(code);
  });
  it("rejects fluids above a measured sweat rate", () => {
    const measured = prepareNutrition({ targetMinutes: 300, tempC: 14, races, sweatRateMlHr: 480 });
    expect(measured.bounds.sweatMl).toBe(480);
    expect(checkNutrition({ ...good(), fluidsMlPerHr: 520 }, measured).problems).toContain("fluidsAboveSweatRate");
    expect(checkNutrition({ ...good(), fluidsMlPerHr: 470 }, measured).ok).toBe(true);
  });

  it("accepts a fluid rate within 10% of the athlete's own, even below 450", () => {
    const low = prepareNutrition({ targetMinutes: 300, tempC: 14, races: races.map((r) => ({ ...r, fueling: { ...r.fueling, fluidsPerHr: 400 } })) });
    expect(checkNutrition({ ...good(), fluidsMlPerHr: 410 }, low).ok).toBe(true);
  });
});

describe("handleNutrition", () => {
  it("sends Claude the logged fueling, the bounds and the evidence", async () => {
    await run(good());
    const ctx = sdk.requests.at(-1).messages[0].content;
    expect(ctx).toContain("95 g/h carbs");
    expect(ctx).toContain("carbs 60–95 g/h");
    expect(ctx).toContain("[guest2021]");
  });
  it("returns a checked plan when it passes", async () => {
    expect(await run(good())).toMatchObject({ checked: true, carbsPerHr: 80, fluidsMlPerHr: null, caffeineMgPerKg: 3 });
  });
  it("falls back when a number is out of bounds, without leaking it", async () => {
    const out = await run({ ...good(), carbsPerHr: 130 });
    expect(out.checked).toBe(false);
    expect(out.problems).toContain("carbsOutsideBounds");
    expect(out.carbsPerHr).toBeUndefined();
  });
  it("falls back when a reason cites a number that isn't in the data", async () => {
    const out = await run({ ...good(), reasons: { ...good().reasons, carbs: "Elite runners average 104 g/h." } });
    expect(out.problems).toContain("ungroundedReasoning");
  });
});

describe("the engine uses a checked plan", () => {
  it("ranks it below the athlete's input and above their history, keeping its reasons", () => {
    const ai = { ...good(), checked: true };
    const p = personalizeFueling({ benchmark: fuelingBenchmarks("5:00:00"), history: races, targetMinutes: 300, ai, bodyMassKg: 60 });
    expect(p).toMatchObject({ carbsTargetNum: 80, caffeineMgPerKg: 3, caffeineMg: 180 });
    expect(p.sources).toMatchObject({ carbs: "ai", caffeine: "ai", fluids: "generic" }); // to thirst
    expect(p.aiReasons.carbs).toContain("Valley 50K");
    const manual = personalizeFueling({ benchmark: fuelingBenchmarks("5:00:00"), history: races, targetMinutes: 300, ai, manual: { carbsPerHr: 70 } });
    expect(manual.carbsTargetNum).toBe(70);
    expect(manual.sources.carbs).toBe("manual");
  });
});
