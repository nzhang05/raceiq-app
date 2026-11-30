import { T } from "../constants.js";

// The colour for a verdict. Lives here rather than in the engine
// (src/utils/ratings.js) so the engine stays free of design tokens, and so
// constants.js can use the engine to derive the sample races' verdicts
// without an import cycle.
export function verdictColor(v) {
  if (v === "strength") return T.green;
  if (v === "limiter") return T.ember;
  // "mixed" is neutral, not the accent — the accent is the same green as
  // "strength", so reusing it here would make the two verdicts look alike.
  return T.neutral;
}
