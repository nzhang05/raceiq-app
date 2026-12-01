/*
  POST /api/claude — the only path from RaceIQ to Claude.

  Everything is behind one endpoint so auth, rate limiting, and error shaping
  live in exactly one place. The `task` field selects the surface:

    task: "coach"    { question, races, contextRaceId?, history?, profile? }
    task: "debrief"  { race, races (history), plan?, profile? }
    task: "plan"     { plan, races (history), profile? }
    task: "estimate" { course, sport, tempC, races, isCycling, profile? }

  The browser sends *data*, never prompt text — see api/_lib/prompts.js.

  Callers are either signed-in athletes (Supabase session, per-user rate limit)
  or, on a demo deployment, anonymous visitors spending a small operator-set
  budget (api/_lib/demo.js). There is no third way in.
*/

import { send, readJsonBody, bearerToken } from "./_lib/http.js";
import { authenticate } from "./_lib/auth.js";
import { checkRateLimit } from "./_lib/rateLimit.js";
import { demoConfig, clientKey, checkDemoBudget, demoBodyProblem, DEMO_LIMITS } from "./_lib/demo.js";
import { prepareEstimate, prepareNutrition } from "../src/evidence/prepare.js";
import { checkEstimate, checkNutrition, filterSources, splitCoachSources } from "../src/evidence/checks.js";
import { PROMPT_EVIDENCE } from "../src/evidence/registry.js";
import { checkGrounding } from "../src/utils/grounding.js";
import { fmtClock } from "../src/utils/clock.js";
import { callClaude, callClaudeJson, ClaudeError, isClaudeConfigured } from "./_lib/anthropic.js";
import {
  OOS_INTENTS,
  NARRATIVE_SCHEMA,
  ESTIMATE_SCHEMA,
  NUTRITION_SCHEMA,
  buildNutritionSystem,
  buildNutritionContext,
  buildEstimateSystem,
  buildEstimateContext,
  classifyIntent,
  gatherFor,
  sourceRaceIds,
  buildCoachSystem,
  buildCoachContext,
  buildNarrativeSystem,
  buildDebriefContext,
  buildPlanContext,
  fallbackAnswer,
} from "./_lib/prompts.js";
import { buildDebrief } from "../src/utils/analysis.js";
import { tFor, normalizeLocale } from "../src/i18n/server.js";

const MAX_HISTORY_TURNS = 6;

/*
  Errors go back as a catalog key plus its values, so the browser renders them
  in the athlete's language (see CoachApiError in src/lib/coachApi.js). `error`
  carries the English text too, for logs and for any client that predates this.
*/
function fail(res, status, key, values = {}) {
  return send(res, status, {
    error: tFor("en")(key, { ns: "coach", ...values }),
    errorKey: key,
    errorValues: values,
  });
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("allow", "POST");
    return fail(res, 405, "errors.methodNotAllowed");
  }

  // A demo visitor has no session to verify. Unless the operator granted a
  // live budget, they get a clear "replay only" answer and no token is spent —
  // even when ANTHROPIC_API_KEY is set. See api/_lib/demo.js.
  const demo = demoConfig();
  const isDemoRequest = demo.enabled && !bearerToken(req);

  if (isDemoRequest) {
    if (!demo.live || !isClaudeConfigured()) return fail(res, 403, "errors.demoLiveOff");
  } else {
    if (!isClaudeConfigured()) {
      return fail(res, 503, "errors.notConfigured");
    }

    const auth = await authenticate(req);
    if (auth.error) return send(res, auth.status, { error: auth.error });

    const limit = checkRateLimit(auth.user.id);
    if (!limit.ok) {
      res.setHeader("retry-after", String(limit.retryAfter));
      return fail(res, 429, "errors.rateLimited", { seconds: limit.retryAfter });
    }
  }

  let body;
  try {
    body = await readJsonBody(req);
  } catch {
    return fail(res, 400, "errors.malformedBody");
  }

  if (isDemoRequest) {
    const problem = demoBodyProblem(body);
    if (problem) return fail(res, 400, problem, { max: DEMO_LIMITS.maxQuestionChars });

    // Counted after validation, so a malformed request doesn't burn budget.
    const budget = checkDemoBudget(clientKey(req), demo);
    if (!budget.ok) {
      res.setHeader("retry-after", String(budget.retryAfter));
      return fail(res, 429, "errors.demoBudgetSpent");
    }
  }

  try {
    switch (body.task) {
      case "coach": return send(res, 200, await handleCoach(body));
      case "debrief": return send(res, 200, await handleNarrative(body, "debrief"));
      case "plan": return send(res, 200, await handleNarrative(body, "plan"));
      case "estimate": return send(res, 200, await handleEstimate(body));
      case "nutrition": return send(res, 200, await handleNutrition(body));
      default: return fail(res, 400, "errors.unknownTask", { task: String(body.task) });
    }
  } catch (err) {
    if (err instanceof ClaudeError) return send(res, err.status, { error: err.message });
    console.error("[api/claude]", err);
    return fail(res, 500, "errors.serverError");
  }
}

export async function handleCoach({ question, races = [], contextRaceId = null, history = [], profile = null, locale }) {
  const lng = normalizeLocale(locale);
  if (typeof question !== "string" || !question.trim()) {
    return { error: "Ask a question first." };
  }

  const intent = classifyIntent(question, races, contextRaceId);

  // Medical and training-plan questions are refused deterministically — no
  // reason to spend a token round-trip to say the same sentence.
  if (OOS_INTENTS.has(intent.category)) {
    return { answer: fallbackAnswer(intent, {}, lng), intent: intent.category, sourceRaceIds: [] };
  }

  const contextRace = races.find((r) => r.id === contextRaceId) || null;
  const data = gatherFor(intent, races, contextRace);

  const priorMessages = history
    .filter((m) => m.role === "user" || m.role === "coach")
    .slice(-MAX_HISTORY_TURNS)
    .map((m) => ({ role: m.role === "coach" ? "assistant" : "user", content: String(m.content) }));

  const { text, usage } = await callClaude({
    system: buildCoachSystem(races, profile, lng),
    messages: [...priorMessages, { role: "user", content: buildCoachContext(intent, data, question, contextRaceId) }],
    effort: "low", // conversational answers; the analysis is already computed
  });

  // The coach names the EVIDENCE it used on a last "Sources:" line; it's
  // removed from the answer and only ids it was given are kept.
  const { answer, ids } = splitCoachSources(text);
  const { kept, dropped } = filterSources(ids, PROMPT_EVIDENCE.coach);
  if (dropped.length) console.warn("[api/claude] coach cited unknown sources:", dropped.join(", "));
  return {
    answer,
    intent: intent.category,
    sourceRaceIds: sourceRaceIds(intent, data),
    evidence: kept,
    usage,
  };
}

/*
  The finish-time estimate (spec, section 6; CLAUDE.md rule 1). The engine
  prepares what Claude works from (every selected race and what it predicts
  for this course), Claude decides, and the engine checks the answer: inside
  ±15% of the median prediction, a goal range 2–7% either side, only known
  races and sources, and a reasoning sentence whose numbers are all in the
  data. A failed check returns the engine's estimate, flagged, so the
  athlete sees evidence-based numbers either way.
*/
export async function handleEstimate({ course, sport, tempC, races = [], profile = null, locale }) {
  if (!course?.distanceKm) return { error: "No course supplied." };
  const prepared = prepareEstimate({ course, sport, tempC: Number.isFinite(tempC) ? tempC : null, races });
  if (!prepared) return { error: "Select at least one reference race." };

  const context = buildEstimateContext(prepared);
  const { data } = await callClaudeJson({
    system: buildEstimateSystem(profile, normalizeLocale(locale)),
    messages: [{ role: "user", content: context }],
    schema: ESTIMATE_SCHEMA,
    effort: "low",
    maxTokens: 4000,
  });

  const rounded = {
    ...data,
    estimatedMinutes: Math.round(data.estimatedMinutes),
    aggressiveMinutes: Math.round(data.aggressiveMinutes),
    conservativeMinutes: Math.round(data.conservativeMinutes),
  };
  const check = checkEstimate(rounded, prepared);
  // The reasoning is shown to the athlete, so its numbers must be grounded too.
  const declared = [rounded.estimatedMinutes, rounded.aggressiveMinutes, rounded.conservativeMinutes];
  const grounding = checkGrounding({
    data: [context, ...declared.map((m) => fmtClock(m))],
    answer: rounded.reasoning,
    locale: normalizeLocale(locale),
  });
  const problems = [...check.problems, ...(grounding.ungrounded.length ? ["ungroundedReasoning"] : [])];

  if (problems.length) {
    console.warn("[api/claude] estimate failed checks:", problems.join(", "));
    return { estimate: { checked: false, problems, engineMinutes: prepared.medianMinutes } };
  }
  return {
    estimate: {
      checked: true,
      estimatedMinutes: rounded.estimatedMinutes,
      aggressiveMinutes: rounded.aggressiveMinutes,
      conservativeMinutes: rounded.conservativeMinutes,
      reasoning: rounded.reasoning,
      racesUsed: rounded.racesUsed,
      sources: rounded.sources,
      engineMinutes: prepared.medianMinutes,
    },
  };
}

/*
  Debrief and plan share one analyst and one schema — the difference is whether
  the evidence is a race that happened or a course that hasn't yet.

  Both get the athlete's full history, so cross-race patterns ("third race
  running you've faded above 24°C") are available rather than structurally
  invisible. The debrief also gets the pre-race plan when the caller has one,
  which makes planned-vs-actual an explicit input.
*/
export async function handleNarrative(body, kind) {
  const history = Array.isArray(body.races) ? body.races : [];
  let context;

  if (kind === "debrief") {
    const race = body.race;
    if (!race?.splits?.length) return { error: "That race has no splits to analyse." };
    context = buildDebriefContext(race, buildDebrief(race, history), history, body.plan || null);
  } else {
    const plan = body.plan;
    if (!plan?.course) return { error: "No race plan supplied." };
    context = buildPlanContext(plan, history);
  }

  const { data, usage } = await callClaudeJson({
    system: buildNarrativeSystem(body.profile, normalizeLocale(body.locale)),
    messages: [{ role: "user", content: context }],
    schema: NARRATIVE_SCHEMA,
    // Measured on seed data: "high" costs ~43s and ~2.7k output tokens, "medium"
    // ~26s and ~1.8k for findings of comparable quality — both located the same
    // step change at km 20–25 and the same cross-race heat pattern. Raise this
    // to "high" if debriefs start reading thin.
    effort: "medium",
    maxTokens: 16000,
  });

  // Keep only sources Claude was given (its EVIDENCE block); log the rest.
  const allowed = PROMPT_EVIDENCE[kind === "plan" ? "plan" : "debrief"];
  const dropped = [];
  for (const item of [...(data.findings ?? []), ...(data.recommendations ?? [])]) {
    const r = filterSources(item.sources, allowed);
    item.sources = r.kept;
    dropped.push(...r.dropped);
  }
  if (dropped.length) console.warn("[api/claude] narrative cited unknown sources:", dropped.join(", "));
  return { narrative: data, usage };
}

/*
  The nutrition plan (spec, section 7; CLAUDE.md rule 1): the engine prepares
  the athlete's logged fueling, the duration band and the bounds; Claude sets
  carbohydrate, fluids and caffeine; the engine checks them and the grounding
  of each reason. A failed check returns { checked: false, problems }, and the
  form keeps the engine's plan.
*/
export async function handleNutrition({ targetMinutes, tempC, races = [], profile = null, sweatRateMlHr = null, locale }) {
  const prepared = prepareNutrition({
    targetMinutes: Number(targetMinutes),
    tempC: Number.isFinite(tempC) ? tempC : null,
    races,
    bodyMassKg: Number(profile?.weight_kg) || null,
    sweatRateMlHr: Number(sweatRateMlHr) || null,
  });
  if (!prepared) return { error: "No target time supplied." };

  const context = buildNutritionContext(prepared);
  const { data } = await callClaudeJson({
    system: buildNutritionSystem(profile, normalizeLocale(locale)),
    messages: [{ role: "user", content: context }],
    schema: NUTRITION_SCHEMA,
    effort: "low",
    maxTokens: 4000,
  });

  const plan = {
    carbsPerHr: Math.round(data.carbsPerHr),
    fluidsMlPerHr: data.fluidsMlPerHr == null ? null : Math.round(data.fluidsMlPerHr),
    caffeineMgPerKg: data.caffeineMgPerKg == null ? null : Math.round(data.caffeineMgPerKg * 10) / 10,
    reasons: data.reasons,
    sources: data.sources,
  };
  const check = checkNutrition(plan, prepared);
  const declared = [plan.carbsPerHr, plan.fluidsMlPerHr, plan.caffeineMgPerKg].filter((n) => n != null);
  const grounding = checkGrounding({ data: [context], answer: plan.reasons, locale: normalizeLocale(locale), allow: declared });
  const problems = [...check.problems, ...(grounding.ungrounded.length ? ["ungroundedReasoning"] : [])];
  if (problems.length) {
    console.warn("[api/claude] nutrition failed checks:", problems.join(", "));
    return { nutrition: { checked: false, problems } };
  }
  return { nutrition: { checked: true, ...plan } };
}

