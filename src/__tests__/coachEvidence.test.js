import { describe, it, expect, vi, beforeAll } from "vitest";
import { filterSources, splitCoachSources } from "../evidence/checks.js";
import { PROMPT_EVIDENCE, REGISTRY } from "../evidence/registry.js";
import { SEED_RACES } from "../constants.js";
import { mountainUltra, mountainUltraPlan } from "../__fixtures__/races/index.js";

/*
  Phase 3 (spec, section 8): every AI surface gets an EVIDENCE block, Claude
  cites sources by id, and the API keeps only ids it was given. Anthropic's
  SDK is mocked; the rest is the production path.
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
const { handleNarrative, handleCoach } = await import("../../api/claude.js");
beforeAll(() => { process.env.ANTHROPIC_API_KEY = "test-key-not-real"; });

const finding = (sources) => ({ kind: "limiter", title: "t", body: "b", evidence: [], sources });
const narrative = (sources) => ({ headline: "h", findings: [finding(sources), finding([]), finding(undefined)], recommendations: [{ action: "a", why: "w", evidence: [], sources }] });

describe("evidence sets", () => {
  it("only list registry entries that are studies, never RaceIQ's own heuristics", () => {
    for (const [surface, ids] of Object.entries(PROMPT_EVIDENCE)) {
      for (const id of ids) {
        expect(REGISTRY[id], `${surface}: ${id}`).toBeTruthy();
        expect(REGISTRY[id].kind, `${surface}: ${id}`).not.toBe("heuristic");
      }
    }
  });
});

describe("filterSources and splitCoachSources", () => {
  it("keeps given ids once and reports the rest", () => {
    expect(filterSources(["a", "x", "a", "b"], ["a", "b"])).toEqual({ kept: ["a", "b"], dropped: ["x"] });
    expect(filterSources(undefined, ["a"])).toEqual({ kept: [], dropped: [] });
  });
  it("takes the coach's last Sources line off the answer", () => {
    expect(splitCoachSources("Pace held.\n\nSources: smyth2018, [minetti2002].")).toEqual({ answer: "Pace held.", ids: ["smyth2018", "minetti2002"] });
    expect(splitCoachSources("No sources here.")).toEqual({ answer: "No sources here.", ids: [] });
  });
});

describe("debrief and plan narratives", () => {
  it("send the debrief its EVIDENCE block, and keep only the sources it was given", async () => {
    sdk.reply = JSON.stringify(narrative(["jeukendrup2014", "made-up-2024", "raceiq-fade-thresholds"]));
    const { narrative: out } = await handleNarrative({ race: mountainUltra, races: [], locale: "en" }, "debrief");
    const ctx = sdk.requests.at(-1).messages[0].content;
    expect(ctx).toContain("EVIDENCE");
    for (const id of PROMPT_EVIDENCE.debrief) expect(ctx).toContain(`[${id}]`);
    expect(out.findings[0].sources).toEqual(["jeukendrup2014"]);
    expect(out.findings[2].sources).toEqual([]);
    expect(out.recommendations[0].sources).toEqual(["jeukendrup2014"]);
  });

  it("send the plan its own EVIDENCE block", async () => {
    sdk.reply = JSON.stringify({ headline: "h", findings: [], recommendations: [{ action: "a", why: "w", evidence: [], sources: ["guest2021", "smyth2021"] }] });
    const { narrative: out } = await handleNarrative({ plan: mountainUltraPlan, races: [], locale: "en" }, "plan");
    expect(sdk.requests.at(-1).messages[0].content).toContain("[guest2021]");
    expect(out.recommendations[0].sources).toEqual(["guest2021"]); // smyth2021 isn't in the plan's block
  });
});

describe("coach", () => {
  it("gets the EVIDENCE block, and returns checked sources apart from the answer", async () => {
    sdk.reply = "Your pace drifted late in Brandywine.\nSources: smyth2018, fake-2020";
    const out = await handleCoach({ question: "Why did I slow down in my marathon?", races: SEED_RACES, contextRaceId: null, history: [], profile: null, locale: "en" });
    expect(sdk.requests.at(-1).messages.at(-1).content).toContain("[smyth2018]");
    expect(out.answer).toBe("Your pace drifted late in Brandywine.");
    expect(out.evidence).toEqual(["smyth2018"]);
  });
});
